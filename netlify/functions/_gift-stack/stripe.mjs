import { createHash, createHmac, randomBytes } from 'node:crypto';
import { printfulItems } from '../../../app/gift-printful-catalog.mjs';
import { buildConfirmationSink, readConfirmationSink } from './confirmation-preview.mjs';
import {buildAutomaticHandoff,publicAutomaticHandoff} from './automatic-handoff.mjs';

export const SITE_ID = '87e6d732-ba69-413e-a912-35550c6e5106';
export const LIVE_MODES_BLOCKED = Object.freeze({ mode: 'sandbox', paidSupplierOrder: false, emailSent: false, physicalShipment: false });
const previewHostname = /^deploy-preview-[1-9][0-9]*--hugslinks-web-build\.netlify\.app$/;
export const fixturePrices = Object.freeze({
  'little-hug': ['A Little HUG', 2499],
  'wear-a-hug': ['Wear a HUG', 2999],
  'carry-a-hug': ['Carry a HUG', 2999],
  'warm-hug': ['Warm HUG', 4999],
  'comfort-hug': ['Comfort HUG', 4999],
  'ultimate-hug': ['Ultimate HUG', 7499],
  'tumbler-hug': ['Tumbler HUG', 3299],
});
const CHECKOUT_TAG = 'hugslinks-gift-preview';
const REHEARSAL_KIND = 'printful-non-shipping-v1';
const cards = new Set(['winter-hug','thinking-of-you','encouragement']);
const winterOnly = new Set(['warm-hug','comfort-hug','ultimate-hug']);
const hash = value => createHash('sha256').update(value).digest('hex');
export const receiptPattern = /^[a-zA-Z0-9_-]{43}$/;
export const webhookSecretPattern = /^whsec_[A-Za-z0-9]+$/;

export function selectedGift(sku,{size,phoneModel,cardId}={}) {
  if (typeof sku!=='string' || !quote(sku) || !cards.has(cardId) ||
      (winterOnly.has(sku) && cardId!=='winter-hug') ||
      (size!==undefined && (typeof size!=='string' || !/^[A-Z0-9]{1,4}$/.test(size))) ||
      (phoneModel!==undefined && (typeof phoneModel!=='string' || !/^[a-z0-9-]{1,32}$/.test(phoneModel))) ||
      (size!==undefined && !['wear-a-hug','warm-hug','ultimate-hug'].includes(sku)) ||
      (phoneModel!==undefined && !['carry-a-hug','ultimate-hug'].includes(sku))) return null;
  const items = printfulItems(sku,size,phoneModel);
  if (!Array.isArray(items) || !items.length || items.some(x=>!Number.isSafeInteger(x.variantId) || x.variantId<=0)) return null;
  return {sku,size,phoneModel,cardId,items:items.map(({key,variantId})=>({key,variantId,quantity:1}))};
}
export function issueReceipt(config, selection, attemptId) {
  if (!attemptId) return randomBytes(32).toString('base64url');
  return createHmac('sha256',config.key).update(JSON.stringify(['gift-rehearsal-v1',config.origin,selection.sku,selection.size ?? null,selection.phoneModel ?? null,selection.cardId,attemptId])).digest('base64url');
}
export function rehearsalPrefix(origin) { return 'stripe-preview-v1/'+hash(origin)+'/'; }
export function receiptKey(origin, receipt) { return rehearsalPrefix(origin)+hash(receipt); }
export function publicRehearsal(record) {
  const captured=readConfirmationSink(record);
  const automaticHandoff=publicAutomaticHandoff(record);
  return {state:'fulfillment_rehearsal_recorded',rehearsalReference:record.reference,
    supplierSubmission:false,physicalShipment:false,cardDelivered:false,trackingCreated:false,
    ...(captured ? {sandboxConfirmationCount:2,messagesSent:false} : {}),
    ...(automaticHandoff ? {automaticHandoff} : {})};
}
export async function rehearsalStore() {
  const { getStore } = await import('@netlify/blobs');
  return getStore({name:'gift-stack-sandbox-rehearsals',consistency:'strong'});
}
export async function recordRehearsal(store, origin, {receipt,sessionId,selection}, now = Date.now,{allowAutomatic=false}={}) {
  // Stripe retries and different verified event types can refer to the same paid session.
  // A single atomic conditional write preserves the first rehearsal; no supplier is ever called.
  const sessionHash=hash(sessionId);
  const key=receiptKey(origin,receipt);
  const proposed = {schema:1,reference:'DEMO-'+hash(key+'\n'+sessionHash).slice(0,12).toUpperCase(),
    sessionHash,previewOrigin:origin,selection,status:'draft_rehearsed_not_submitted',supplier:'printful',
    supplierOrderCreated:false,physicalShipment:false,cardDelivered:false,trackingCreated:false,
    createdAt:new Date(now()).toISOString()};
  const confirmationSink=buildConfirmationSink(proposed);
  if (confirmationSink) proposed.confirmationSink=confirmationSink;
  // Apply this only within the verified webhook and exact preview scope. The simulated order
  // and two correlated tracking events are committed as part of the same atomic insert.
  if(allowAutomatic){
    const automaticHandoff=buildAutomaticHandoff(proposed);
    if(automaticHandoff)proposed.automaticHandoff=automaticHandoff;
  }
  // Capture the two no-network messages atomically with the verified order; retries cannot append duplicates.
  await store.setJSON(key,proposed,{onlyIfNew:true});
  const saved=await store.get(key,{type:'json',consistency:'strong'});
  if (saved?.schema!==1 || saved.sessionHash!==sessionHash ||
      saved.status!=='draft_rehearsed_not_submitted') throw new Error('rehearsal_not_verified');
  return publicRehearsal(saved);
}
export function quote(sku) {
  if (!Object.hasOwn(fixturePrices, sku)) return null;
  const [name, merchandise] = fixturePrices[sku];
  const shipping = 699;
  const tax = Math.round(merchandise * 0.08);
  return {name, merchandise, shipping, tax, total: merchandise + shipping + tax};
}
export function configuration(req, context, env) {
  if (context?.site?.id !== SITE_ID ||
      (context?.deploy?.context !== undefined && context.deploy.context !== 'deploy-preview') ||
      (env.CONTEXT && env.CONTEXT !== 'deploy-preview')) return null;
  // Stripe CLI claimable sandboxes issue restricted rkcs_test_ keys. Live key prefixes are always denied.
  if (!/^(?:[sr]k_test_[A-Za-z0-9]+|rkcs_test_[A-Za-z0-9_-]+)$/.test(env.GIFT_STRIPE_SANDBOX_KEY ?? '')) return null;
  let actual;
  try { actual = new URL(req.url); } catch { return null; }
  if (actual.protocol !== 'https:' || !previewHostname.test(actual.hostname) ||
      actual.origin !== env.GIFT_STRIPE_SANDBOX_ORIGIN) return null;
  return { key: env.GIFT_STRIPE_SANDBOX_KEY, origin: actual.origin, webhookSecret: env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET };
}
export function json(status, body) {
  return Response.json(body, {status, headers: {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'}});
}
export async function boundedBody(req, max) {
  if (!req.body || +(req.headers.get('content-length') ?? 0) > max) throw new Error('payload');
  const reader = req.body.getReader();
  const out = [];
  let length = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > max) { await reader.cancel(); throw new Error('payload'); }
      out.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(out, length);
}
export async function stripeClient(key) {
  const { default: Stripe } = await import('stripe');
  return new Stripe(key, {apiVersion:'2026-11-18.endive',timeout:8000,maxNetworkRetries:1});
}
export function sessionParams(sku, fixture, origin, attemptId, rehearsal) {
  const line = (name, unit_amount) => ({quantity:1,price_data:{currency:'usd',unit_amount,product_data:{name}}});
  // Stripe Checkout selects eligible Dashboard-enabled methods. Do not add a hardcoded method list.
  return {
    mode: 'payment',
    integration_identifier: CHECKOUT_TAG + '-' + Array.from(attemptId ? createHash('sha256').update(attemptId).digest().subarray(0,8) : randomBytes(8), n=>String.fromCharCode(97+n%26)).join(''),
    success_url: origin + '/gift-packages.html?stripe_preview=completed',
    cancel_url: origin + '/gift-packages.html?stripe_preview=canceled',
    customer_email: 'gift-sandbox@example.com',
    line_items: [line(fixture.name + ' (sandbox fixture)', fixture.merchandise),
      line('Sample shipping (no shipment)',fixture.shipping),
      line('Sample tax (not a tax calculation)',fixture.tax)],
    metadata:{integration:CHECKOUT_TAG,sku,preview_origin:origin,...(rehearsal ? {
      rehearsal_kind:REHEARSAL_KIND,receipt:rehearsal.receipt,card_id:rehearsal.selection.cardId,
      size:rehearsal.selection.size ?? '',phone_model:rehearsal.selection.phoneModel ?? '',
      variant_ids:rehearsal.selection.items.map(x=>x.variantId).join(',')
    } : {})}
  };
}
export function classifyEvent(event, origin) {
  if (event?.livemode !== false) return {rejected:true};
  if (!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed'].includes(event.type)) return {verified:true, ignored:true};
  const session = event.data?.object;
  const meta = session?.metadata;
  if (meta?.integration !== CHECKOUT_TAG || meta?.preview_origin !== origin) return {verified:true, ignored:true};
  const fixture = typeof meta.sku === 'string' ? quote(meta.sku) : null;
  if (!fixture || session.livemode !== false || session.mode !== 'payment' || session.currency !== 'usd' ||
      session.amount_total !== fixture.total) return {rejected:true};
  if (event.type === 'checkout.session.async_payment_failed') return {verified:true, state:'sandbox_payment_failed'};
  if (session.payment_status !== 'paid') return {verified:true, state:'sandbox_payment_pending'};
  if (!meta.rehearsal_kind) return {verified:true,state:'sandbox_payment_verified'};
  const selection=selectedGift(meta.sku,{size:meta.size||undefined,phoneModel:meta.phone_model||undefined,cardId:meta.card_id});
  if (meta.rehearsal_kind!==REHEARSAL_KIND || typeof meta.receipt!=='string' || !receiptPattern.test(meta.receipt) ||
      typeof session.id!=='string' || !/^cs_test_[A-Za-z0-9]+$/.test(session.id) || !selection ||
      selection.items.map(x=>x.variantId).join(',')!==meta.variant_ids) return {rejected:true};
  return {verified:true,state:'sandbox_payment_verified',rehearsal:{receipt:meta.receipt,sessionId:session.id,selection}};
}
