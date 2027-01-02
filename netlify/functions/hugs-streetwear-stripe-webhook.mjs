import {streetwearSupplier} from '../function-libs/streetwear-supplier.mjs';
import { confirmBundleFromLedger } from '../function-libs/hugs-bundle-confirm-fulfillment.mjs';
import { handOffBundleDraft, verifyCheckout } from '../function-libs/hugs-bundle-draft-handoff.mjs';
import { bundleOrderRepository } from '../function-libs/hugs-bundle-order-repository.mjs';


const origin = 'https://hugslinks.com';
const siteId = '87e6d732-ba69-413e-a912-35550c6e5106';
const route = '/.netlify/functions/hugs-streetwear-stripe-webhook';
const maxBytes = 256 * 1024;
const supported = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);
const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function stripeInstance(env) {
  const key = env.HUGS_STREETWEAR_STRIPE_LIVE_KEY;
  if (!/^rk_live_[A-Za-z0-9]+$/.test(key ?? '')) throw new Error('STRIPE_KEY_REQUIRED');
  const { default: Stripe } = await import('stripe');
  return new Stripe(key, { apiVersion: '2026-12-16.endive', timeout: 7000, maxNetworkRetries: 0 });
}

async function productionAdapters(env) {
  if (!/^postgres(?:ql)?:\/\//.test(env.HUGS_HOLD_DATABASE_URL ?? '')) throw new Error('DATABASE_REQUIRED');
  const { neon } = await import('@neondatabase/serverless');
  const supplier=streetwearSupplier({token:env.PRINTFUL_API_TOKEN},{allowConfirmation:env.HUGS_STREETWEAR_CONFIRM_ENABLED==='true'});
  return { orders: bundleOrderRepository(neon(env.HUGS_HOLD_DATABASE_URL)), supplier };
}

async function readBody(request) {
  if (!request.body || Number(request.headers.get('content-length')) > maxBytes) throw new Error('BODY_SIZE');
  const reader = request.body.getReader();
  let length = 0;
  const parts = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error('BODY_SIZE');
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!length) throw new Error('BODY_SIZE');
  return Buffer.concat(parts);
}

export function makeStreetwearWebhook({ env = process.env, stripeFactory = stripeInstance, adapters = productionAdapters } = {}) {
  return async (request, context) => {
    const url = new URL(request.url);
    if (context?.site?.id !== siteId || context?.deploy?.context !== 'production' ||
        url.origin !== origin || url.pathname !== route || url.search) return reply(404, { error: 'unavailable' });
    if (request.method !== 'POST') return reply(405, { error: 'post_required' });
    const signature = request.headers.get('stripe-signature');
    if (!signature || signature.length > 2048 ||
        !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
      return reply(400, { error: 'invalid_request' });
    }
    const secret = env.HUGS_STREETWEAR_WEBHOOK_SECRET;
    if (!/^whsec_[A-Za-z0-9_-]{16,128}$/.test(secret ?? '')) return reply(503, { error: 'signing_unavailable' });
    let stripe;
    try {
      stripe = await stripeFactory(env);
    } catch {
      return reply(503, { error: 'stripe_unavailable' });
    }
    let event;
    try {
      event = await stripe.webhooks.constructEventAsync(await readBody(request), signature, secret, 300);
    } catch {
      return reply(400, { error: 'unverified_event' });
    }
    const summary = event?.data?.object;
    if (event?.livemode !== true || !supported.has(event.type) ||
        summary?.metadata?.hugslinks_source !== 'bundle_checkout' || summary?.metadata?.hugslinks_merch !== 'streetwear_v1') return reply(200, { received: true });
    if (!/^cs_live_[A-Za-z0-9]{6,150}$/.test(summary.id ?? '') ||
        !/^[A-Za-z0-9_-]{10,80}$/.test(summary.client_reference_id ?? '')) {
      return reply(400, { error: 'invalid_checkout_reference' });
    }
    if (env.HUGS_STREETWEAR_DRAFTS_ENABLED !== 'true') return reply(503, { error: 'bundle_drafts_inactive' });
    try {
      
      const { orders, supplier } = await adapters(env);
      const order = await orders.getOrder(summary.client_reference_id, summary.id);
      if (!order) return reply(503, { error: 'order_not_recorded' });
      const session = await stripe.checkout.sessions.retrieve(summary.id, {
        expand: ['payment_intent.latest_charge']
      });
      if (session.payment_status === 'unpaid') return reply(200, { received: true });
      if(session.metadata?.hugslinks_merch!=='streetwear_v1'||typeof order.recipientEmail!=='string'||session.customer_details?.email?.toLowerCase()!==order.recipientEmail) return reply(503,{error:'streetwear_order_not_verified'});
      const intent = session.payment_intent;
      const charge = intent?.latest_charge;
      if (charge?.refunded === true || charge?.amount_refunded > 0 || charge?.disputed === true) {
        return reply(200, { received: true });
      }
      if (intent?.status !== 'succeeded' || !charge || charge.paid !== true ||
          charge.refunded !== false || charge.amount_refunded !== 0 || charge.disputed !== false ||
          charge.currency !== 'usd' || charge.amount !== session.amount_total ||
          charge.livemode !== true || intent.livemode !== true) return reply(503, { error: 'payment_not_verified' });
      const items = await stripe.checkout.sessions.listLineItems(summary.id, {
        limit: 100, expand: ['data.price.product']
      });
      if (items.has_more !== false || !Array.isArray(items.data)) return reply(503, { error: 'incomplete_checkout_items' });
      if (env.HUGS_STREETWEAR_CONFIRM_ENABLED === 'true') {
        const recipient = verifyCheckout(event, session, items.data, order, 'live');
        const recorded = await orders.recordedDraft(order.id) ?? await handOffBundleDraft({
          event,session,stripeLines:items.data,order,mode:'live',
          resolveVariants:supplier.resolveVariants,ledger:orders.forOrder(order.id),supplier
        });
        if (!recorded.supplierDraftId) return reply(503,{error:'draft_pending'});
        const result = await confirmBundleFromLedger({
          enabled:true,order:{...order,...recorded,recipientName:recipient.name},ledger:orders,
          resolveVariants:supplier.resolveVariants,lookup:supplier.lookup,confirm:supplier.confirm,
          readPayment:async id=>{
            const checked=await stripe.checkout.sessions.retrieve(id,{expand:['payment_intent.latest_charge']});
            if (checked?.payment_status!=='paid') return checked;
            verifyCheckout(event,checked,items.data,order,'live');
            if(checked.metadata?.hugslinks_merch!=='streetwear_v1'||checked.customer_details?.email?.toLowerCase()!==order.recipientEmail)throw Error('STREETWEAR_ORDER_MISMATCH');
            return checked;
          }
        });
        return result.status==='supplier_accepted'
          ? reply(200,{received:true,supplierAccepted:true})
          : reply(503,{error:'supplier_confirmation_pending'});
      }
      const result = await handOffBundleDraft({
        event, session, stripeLines: items.data, order, mode: 'live',
        resolveVariants: supplier.resolveVariants, ledger: orders.forOrder(order.id), supplier
      });
      if (result.status === 'awaiting_supplier_reconciliation') return reply(503, { error: 'draft_pending' });
      return reply(200, { received: true, draftRecorded: true });
    } catch {
      return reply(503, { error: 'bundle_draft_not_recorded' });
    }
  };
}

export default makeStreetwearWebhook();
