import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBundleWebhook } from '../netlify/functions/hugs-bundle-stripe-webhook.mjs';
import { bundleSupplier } from '../netlify/function-libs/hugs-bundle-supplier.mjs';

const context = { site: { id: '87e6d732-ba69-413e-a912-35550c6e5106' }, deploy: { context: 'production' } };
const url = 'https://hugslinks.com/.netlify/functions/hugs-bundle-stripe-webhook';
const request = (signature = 'test-signature') => new Request(url, {
  method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': signature }, body: '{}'
});

function fixture() {
  const order = {
    id: 'bundle_connection_fixture', sessionId: 'cs_live_bundleFixture',
    shippingCents: 1204, maxSupplierCents: 3163,
    lines: [{ variantId: 'noodle-tee:black:m', quantity: 1 }, { variantId: 'hugs-mug:white:11-oz', quantity: 1 }],
    card: { sku: 'card:christmas:0', unit: 222 },
    destination: { address1: '100 Example St', city: 'New York', state_code: 'NY', country_code: 'US', zip: '10001' }
  };
  const session = {
    id: order.sessionId, livemode: true, client_reference_id: order.id, mode: 'payment',
    metadata: { hugslinks_source: 'bundle_checkout' }, status: 'complete', payment_status: 'paid',
    automatic_tax: { enabled: true, status: 'complete' }, currency: 'usd',
    amount_subtotal: 4620, amount_total: 6321,
    total_details: { amount_discount: 0, amount_tax: 497, amount_shipping: 1204 },
    payment_intent: {
      livemode: true, status: 'succeeded', latest_charge: {
        livemode: true, paid: true, disputed: false, refunded: false, amount_refunded: 0,
        amount: 6321, currency: 'usd'
      }
    },
    collected_information: { shipping_details: { name: 'Fixture Recipient', address: {
      line1: order.destination.address1, city: 'New York', state: 'NY', country: 'US', postal_code: '10001'
    } } }
  };
  const items = { has_more: false, data: [
    ['noodle-tee:black:m', 2499], ['hugs-mug:white:11-oz', 1899], ['card:christmas:0', 222]
  ].map(([sku, unit]) => ({
    quantity: 1, currency: 'usd', amount_subtotal: unit,
    price: { unit_amount: unit, product: { metadata: { hugslinks_sku: sku } } }
  })) };
  const data = {
    env: { HUGS_BUNDLE_STRIPE_WEBHOOK_SECRET: 'whsec_examplefixture1234', HUGS_BUNDLE_DRAFTS_ENABLED: 'true' },
    event: {
      livemode: true, type: 'checkout.session.completed',
      data: { object: { id: session.id, metadata: { ...session.metadata }, client_reference_id: order.id } }
    },
    order, session, items, calls: [], draft: null
  };
  data.webhook = makeBundleWebhook({
    env: data.env,
    stripeFactory: async () => ({
      webhooks: { constructEventAsync: async (body, signature) => {
        assert.equal(body.toString(), '{}');
        if (signature !== 'test-signature') throw new Error('invalid signature');
        return data.event;
      } },
      checkout: { sessions: {
        async retrieve(id) { assert.equal(id, session.id); data.calls.push('retrieve'); return data.session; },
        async listLineItems() { data.calls.push('line_items'); return data.items; }
      } }
    }),
    adapters: async () => ({
      orders: {
        async getOrder() { data.calls.push('lookup_order'); return data.order; },
        forOrder: () => ({
          async claim() { data.calls.push('claim'); return true; },
          async record() { data.calls.push('record'); }
        })
      },
      supplier: {
        async resolveVariants(lines) { return lines.map((item, index) => ({
          sku: item.variantId, quantity: item.quantity, syncVariantId: index + 101
        })); },
        async lookup() { return data.draft; },
        async createDraft(payload) {
          data.calls.push('draft');
          data.draft = { ...payload, id: 1, status: 'draft', costs: { currency: 'USD', total: '31.63' } };
          return data.draft;
        }
      }
    })
  });
  return data;
}

test('production-shaped verified notifications retrieve Stripe lines and record one Printful draft', async () => {
  const fixtureData = fixture();
  for (const type of ['checkout.session.completed', 'checkout.session.async_payment_succeeded']) {
    fixtureData.event.type = type;
    const response = await fixtureData.webhook(request(), context);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { received: true, draftRecorded: true });
  }
  assert.equal(fixtureData.calls.filter(call => call === 'draft').length, 1);
  assert.equal(fixtureData.calls.filter(call => call === 'record').length, 2);
});

test('preview, invalid signatures, unrelated payments and disabled draft mode never access an order', async () => {
  const f = fixture();
  assert.equal((await f.webhook(request(), { ...context, deploy: { context: 'deploy-preview' } })).status, 404);
  assert.equal((await f.webhook(request('wrong'), context)).status, 400);
  f.env.HUGS_BUNDLE_DRAFTS_ENABLED = 'false';
  assert.equal((await f.webhook(request(), context)).status, 503);
  f.event.data.object.metadata.hugslinks_source = 'digital_card';
  assert.equal((await f.webhook(request(), context)).status, 200);
  assert.deepEqual(f.calls, []);
});

test('missing durable order, unpaid order, refund, and incomplete line items cannot reach Printful', async () => {
  for (const [change, status] of [
    [f => { f.order = null; }, 503],
    [f => { f.session.payment_status = 'unpaid'; }, 200],
    [f => { f.session.payment_intent.latest_charge.amount_refunded = 1; }, 200],
    [f => { f.items.has_more = true; }, 503]
  ]) {
    const f = fixture();
    change(f);
    assert.equal((await f.webhook(request(), context)).status, status);
    assert.ok(!f.calls.includes('claim'));
    assert.ok(!f.calls.includes('draft'));
  }
});

test('Printful order adapter only looks up the reference and sends an explicitly unconfirmed draft', async () => {
  const calls = [];
  const supplier = bundleSupplier({
    token: 'local-fixture-token', storeId: 42, variants: {},
    request: async (url, init) => {
      calls.push([new URL(url).pathname + new URL(url).search, init.method]);
      return calls.length === 1
        ? Response.json({ code: 404 }, { status: 404 })
        : Response.json({ code: 200, result: { id: 1, status: 'draft' } });
    }
  });
  const external_id = 'hgb-' + 'a'.repeat(28);
  assert.equal(await supplier.lookup(external_id), null);
  assert.equal((await supplier.createDraft({ external_id })).status, 'draft');
  assert.deepEqual(calls, [
    ['/orders/@' + external_id, 'GET'], ['/orders?confirm=false&update_existing=false', 'POST']
  ]);
});
