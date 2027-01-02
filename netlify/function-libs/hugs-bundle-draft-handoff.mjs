import {printfulMoneyCents} from './hugs-bundle-supplier.mjs';
import { createHash } from 'node:crypto';
import { MAX_LINES, MAX_QUANTITY, RETAIL_CENTS, lineDetail } from '../../app/hugs-bundle-model.mjs';

const acceptedEvents = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded'
]);
const cents = value => Number.isSafeInteger(value) && value >= 0 && value <= 2_000_000;
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const states = new Set('AL AZ AR CA CO CT DE DC FL GA ID IL IA IN KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));

function reject(code) {
  throw Object.assign(new Error(code), { code });
}

function expectedLines(order) {
  if (!Array.isArray(order.lines) || order.lines.length < 1 || order.lines.length > MAX_LINES) {
    reject('INVALID_ORDER');
  }
  const variants = new Set();
  const lines = order.lines.map(row => {
    const detail = row && lineDetail(row);
    if (!detail || variants.has(row.variantId) || !positiveInteger(row.quantity) ||
        row.quantity > MAX_QUANTITY) reject('INVALID_ORDER');
    variants.add(row.variantId);
    return { sku: row.variantId, unit: RETAIL_CENTS[detail.product.id], quantity: row.quantity };
  });
  if (order.card === null) return lines;
  if (!order.card || typeof order.card.sku !== 'string' ||
      !/^card:[a-z0-9-]+:[a-z0-9-]+$/.test(order.card.sku) || !cents(order.card.unit)) {
    reject('INVALID_ORDER');
  }
  if (order.card.unit > 0) lines.push({ ...order.card, quantity: 1 });
  return lines;
}

function readDestination(order, session) {
  const shipping = session.collected_information?.shipping_details ?? session.shipping_details;
  const address = shipping?.address;
  const actual = {
    address1: address?.line1, address2: address?.line2, city: address?.city,
    state_code: address?.state, country_code: address?.country, zip: address?.postal_code
  };
  const expected = cleanDestination(order.destination);
  const recipient = cleanDestination(actual);
  for (const field of ['address1', 'address2', 'city', 'state_code', 'country_code', 'zip']) {
    if (normalize(recipient[field]) !== normalize(expected[field])) reject('SHIPPING_ADDRESS_CHANGED');
  }
  const name = typeof shipping?.name === 'string' ? shipping.name.trim() : '';
  if (!name || name.length > 120 || /[\x00-\x1f\x7f]/.test(name)) reject('INVALID_SHIPPING_NAME');
  return { name, ...recipient };
}

function cleanDestination(source) {
  const clean = (value, limit) => {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > limit ||
        /[\x00-\x1f\x7f]/.test(value)) reject('INVALID_DESTINATION');
    return value.trim();
  };
  const recipient = {
    address1: clean(source?.address1, 120), city: clean(source?.city, 80),
    state_code: clean(source?.state_code, 2).toUpperCase(),
    zip: clean(source?.zip, 10), country_code: source?.country_code
  };
  if (recipient.country_code !== 'US' || !states.has(recipient.state_code) ||
      !/^\d{5}(?:-\d{4})?$/.test(recipient.zip) || recipient.zip.startsWith('00000')) reject('INVALID_DESTINATION');
  if (source.address2) recipient.address2 = clean(source.address2, 120);
  return recipient;
}

export function verifyCheckout(event, session, stripeLines, order, mode) {
  if (!['test', 'live'].includes(mode) || !acceptedEvents.has(event?.type) ||
      event.livemode !== (mode === 'live') || session?.livemode !== event.livemode ||
      !new RegExp('^cs_' + mode + '_[a-zA-Z0-9]{6,150}$').test(session?.id) ||
      event.data?.object?.id !== session.id || session.id !== order.sessionId ||
      typeof order.id !== 'string' || !/^[A-Za-z0-9_-]{10,80}$/.test(order.id) ||
      session.client_reference_id !== order.id || session.mode !== 'payment' ||
      session.currency !== 'usd' || session.metadata?.hugslinks_source !== 'bundle_checkout' ||
      session.status !== 'complete' || session.payment_status !== 'paid') {
    reject('CHECKOUT_NOT_VERIFIED');
  }
  const expected = expectedLines(order);
  const subtotal = expected.reduce((sum, row) => sum + row.unit * row.quantity, 0);
  const totals = session.total_details;
  if (!cents(order.shippingCents) || order.shippingCents === 0 || !cents(order.maxSupplierCents) ||
      order.maxSupplierCents === 0 || order.maxSupplierCents >= subtotal + order.shippingCents ||
      session.automatic_tax?.enabled !== true || session.automatic_tax?.status !== 'complete' ||
      !cents(totals?.amount_tax) || totals.amount_shipping !== order.shippingCents ||
      totals.amount_discount !== 0 || session.amount_subtotal !== subtotal ||
      session.amount_total !== subtotal + order.shippingCents + totals.amount_tax) {
    reject('CHECKOUT_TOTAL_MISMATCH');
  }
  if (!Array.isArray(stripeLines) || stripeLines.length !== expected.length ||
      !expected.every(row => stripeLines.filter(item =>
        item.price?.product?.metadata?.hugslinks_sku === row.sku &&
        item.currency === 'usd' && item.quantity === row.quantity &&
        item.price?.unit_amount === row.unit && item.amount_subtotal === row.unit * row.quantity
      ).length === 1)) reject('CHECKOUT_ITEMS_MISMATCH');
  return readDestination(order, session);
}

export function supplierReference(orderId) {
  return 'hgb-' + createHash('sha256').update(orderId).digest('hex').slice(0, 28);
}

function verifyDraft(draft, request, maximum) {
  const total=printfulMoneyCents(draft?.costs?.total);
  if (!positiveInteger(draft?.id) || draft.external_id !== request.external_id ||
      draft.status !== 'draft' || draft.shipping !== request.shipping ||
      draft.costs?.currency !== 'USD' || !cents(total) || total === 0 || total > maximum ||
      Object.keys(request.recipient).some(key =>
        normalize(request.recipient[key]) !== normalize(draft.recipient?.[key])) ||
      !Array.isArray(draft.items) || draft.items.length !== request.items.length ||
      !request.items.every(wanted => draft.items.filter(item =>
        item.sync_variant_id === wanted.sync_variant_id && item.quantity === wanted.quantity
      ).length === 1)) reject('SUPPLIER_DRAFT_NOT_VERIFIED');
  return { supplierDraftId: draft.id, supplierTotalCents: total, status: 'draft_verified' };
}

// The caller must verify the webhook signature, retrieve the session and all expanded
// line items directly from Stripe, and load the original server-stored order.
// Claim creation atomically in durable storage. A lost supplier response requires read-only
// reconciliation by external ID. Never release a claim in order to create another draft.
// The supplier interface exposes only lookup and draft creation, with no confirmation step.
export async function handOffBundleDraft({
  event, session, stripeLines, order, mode = 'test', resolveVariants, ledger, supplier
}) {
  if (!order || typeof order !== 'object') reject('INVALID_ORDER');
  const recipient = verifyCheckout(event, session, stripeLines, order, mode);
  if(session.metadata?.hugslinks_merch==='streetwear_v1'){
    const email=session.customer_details?.email?.toLowerCase();
    if(!email||email!==order.recipientEmail||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))reject('RECIPIENT_EMAIL_NOT_VERIFIED');
    recipient.email=email;
  }
  const externalId = supplierReference(order.id);
  const resolved = await resolveVariants(order.lines);
  const ids = new Set();
  if (!Array.isArray(resolved) || resolved.length !== order.lines.length ||
      !order.lines.every((line, i) => {
        const item = resolved[i];
        if (item?.sku !== line.variantId || item.quantity !== line.quantity ||
            !positiveInteger(item.syncVariantId) || ids.has(item.syncVariantId)) return false;
        ids.add(item.syncVariantId);
        return true;
      })) reject('SUPPLIER_VARIANTS_NOT_VERIFIED');
  const request = {
    external_id: externalId, shipping: 'STANDARD', recipient,
    items: resolved.map(({ syncVariantId, quantity }) => ({ sync_variant_id: syncVariantId, quantity }))
  };
  let draft = await supplier.lookup(externalId);
  if (!draft) {
    if (await ledger.claim(externalId) !== true) return { status: 'awaiting_supplier_reconciliation' };
    draft = await supplier.createDraft(request);
  }
  const summary = verifyDraft(draft, request, order.maxSupplierCents);
  await ledger.record(externalId, summary);
  return summary;
}
