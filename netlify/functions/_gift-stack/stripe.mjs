import { createHash, randomBytes } from 'node:crypto';

export const SITE_ID = '87e6d732-ba69-413e-a912-35550c6e5106';
export const LIVE_MODES_BLOCKED = Object.freeze({ mode: 'sandbox', paidSupplierOrder: false, emailSent: false });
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
export function quote(sku) {
  if (!Object.hasOwn(fixturePrices, sku)) return null;
  const [name, merchandise] = fixturePrices[sku];
  const shipping = 699;
  const tax = Math.round(merchandise * 0.08);
  return {name, merchandise, shipping, tax, total: merchandise + shipping + tax};
}
export function configuration(req, context, env) {
  if (context?.site?.id !== SITE_ID || env.CONTEXT && env.CONTEXT !== 'deploy-preview') return null;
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
export function sessionParams(sku, fixture, origin, attemptId) {
  const line = (name, unit_amount) => ({quantity:1,price_data:{currency:'usd',unit_amount,product_data:{name}}});
  return {
    mode: 'payment',
    integration_identifier: CHECKOUT_TAG + '-' + Array.from(attemptId ? createHash('sha256').update(attemptId).digest().subarray(0,8) : randomBytes(8), n=>String.fromCharCode(97+n%26)).join(''),
    success_url: origin + '/gift-packages.html?stripe_preview=completed',
    cancel_url: origin + '/gift-packages.html?stripe_preview=canceled',
    customer_email: 'gift-sandbox@example.com',
    line_items: [line(fixture.name + ' (sandbox fixture)', fixture.merchandise),
      line('Sample shipping (no shipment)',fixture.shipping),
      line('Sample tax (not a tax calculation)',fixture.tax)],
    metadata:{integration:CHECKOUT_TAG,sku,preview_origin:origin}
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
  return {verified:true, state:'sandbox_payment_verified'};
}
