import assert from 'node:assert/strict';
import test from 'node:test';
import { handOffBundleDraft, verifyCheckout } from '../netlify/function-libs/hugs-bundle-draft-handoff.mjs';

function rehearsal() {
  const order = {
    id: 'bundle_qa_first_drop',
    sessionId: 'cs_test_firstdrop123',
    card: { sku: 'card:christmas:0', unit: 222 },
    lines: [
      { variantId: 'noodle-tee:black:m', quantity: 1 },
      { variantId: 'hugs-mug:white:11-oz', quantity: 1 }
    ],
    shippingCents: 1204,
    maxSupplierCents: 3163,
    destination: {
      address1: '100 Example Street', city: 'New York', state_code: 'NY',
      country_code: 'US', zip: '10001'
    }
  };
  const session = {
    id: order.sessionId, livemode: false, client_reference_id: order.id, mode: 'payment',
    currency: 'usd', status: 'complete', payment_status: 'paid',
    metadata: { hugslinks_source: 'bundle_checkout' },
    automatic_tax: { enabled: true, status: 'complete' },
    amount_subtotal: 4620, amount_total: 6321,
    total_details: { amount_tax: 497, amount_shipping: 1204, amount_discount: 0 },
    collected_information: { shipping_details: { name: 'HUGSLinks QA', address: {
      line1: order.destination.address1, city: 'New York', state: 'NY',
      country: 'US', postal_code: '10001'
    } } }
  };
  const stripeLines = [
    ['noodle-tee:black:m', 2499], ['hugs-mug:white:11-oz', 1899], ['card:christmas:0', 222]
  ].map(([sku, unit]) => ({
    price: { unit_amount: unit, product: { metadata: { hugslinks_sku: sku } } },
    amount_subtotal: unit, quantity: 1, currency: 'usd'
  }));
  const operations = { create: 0, records: 0, requests: [] };
  const drafts = new Map();
  const claims = new Set();
  const ledger = {
    async claim(id) {
      if (claims.has(id)) return false;
      claims.add(id);
      return true;
    },
    async record() { operations.records++; }
  };
  const supplier = {
    async lookup(id) { return drafts.get(id) ?? null; },
    async createDraft(payload) {
      operations.create++;
      operations.requests.push(payload);
      const result = {
        ...structuredClone(payload), id: 10001, status: 'draft',
        costs: { currency: 'USD', total: '31.63' }
      };
      drafts.set(payload.external_id, result);
      return result;
    }
  };
  const event = { type: 'checkout.session.completed', livemode: false, data: { object: { id: session.id } } };
  const resolveVariants = async lines => lines.map((line, i) => ({
    sku: line.variantId, quantity: line.quantity, syncVariantId: i + 100
  }));
  return { input: { event, session, stripeLines, order, ledger, supplier, resolveVariants }, operations };
}

test('tee and mug produce one unpaid draft with no digital card or payment details sent to Printful', async () => {
  const { input, operations } = rehearsal();
  assert.deepEqual(await handOffBundleDraft(input), {
    status: 'draft_verified', supplierDraftId: 10001, supplierTotalCents: 3163
  });
  assert.deepEqual(operations.requests[0].items, [
    { sync_variant_id: 100, quantity: 1 }, { sync_variant_id: 101, quantity: 1 }
  ]);
  assert.deepEqual(Object.keys(operations.requests[0]).sort(), ['external_id', 'items', 'recipient', 'shipping']);
  assert.match(operations.requests[0].external_id, /^hgb-[a-f0-9]{28}$/);
  assert.equal(operations.create, 1);
});

test('concurrent and duplicate notifications use one supplier draft', async () => {
  const { input, operations } = rehearsal();
  const results = await Promise.all([handOffBundleDraft(input), handOffBundleDraft(input)]);
  assert.ok(results.some(result => result.status === 'draft_verified'));
  assert.equal((await handOffBundleDraft(input)).status, 'draft_verified');
  assert.equal(operations.create, 1);
});

test('lost supplier response is reconciled by reference rather than creating another draft', async () => {
  const { input, operations } = rehearsal();
  const create = input.supplier.createDraft;
  input.supplier.createDraft = async request => {
    await create(request);
    throw new Error('simulated response lost');
  };
  await assert.rejects(handOffBundleDraft(input), /response lost/);
  assert.equal((await handOffBundleDraft(input)).status, 'draft_verified');
  assert.equal(operations.create, 1);
});

test('an unresolved supplier write requires reconciliation and never retries creation', async () => {
  const { input } = rehearsal();
  let attempts = 0;
  input.supplier.createDraft = async () => {
    attempts++;
    throw new Error('simulated supplier outage');
  };
  await assert.rejects(handOffBundleDraft(input), /supplier outage/);
  assert.deepEqual(await handOffBundleDraft(input), { status: 'awaiting_supplier_reconciliation' });
  assert.equal(attempts, 1);
});

const invalidCheckoutCases = [
  ['unpaid', 'CHECKOUT_NOT_VERIFIED', input => { input.session.payment_status = 'unpaid'; }],
  ['live event on test path', 'CHECKOUT_NOT_VERIFIED', input => { input.event.livemode = true; }],
  ['incorrect session', 'CHECKOUT_NOT_VERIFIED', input => { input.order.sessionId = 'cs_test_another123'; }],
  ['tax not calculated', 'CHECKOUT_TOTAL_MISMATCH', input => { input.session.automatic_tax.status = 'requires_location_inputs'; }],
  ['shipping undercharge', 'CHECKOUT_TOTAL_MISMATCH', input => { input.session.total_details.amount_shipping = 0; }],
  ['duplicate card line', 'CHECKOUT_ITEMS_MISMATCH', input => { input.stripeLines[0] = input.stripeLines[2]; }],
  ['address changed', 'SHIPPING_ADDRESS_CHANGED', input => {
    input.session.collected_information.shipping_details.address.postal_code = '10002';
  }],
  ['unexpected supplier variant order', 'SUPPLIER_VARIANTS_NOT_VERIFIED', input => {
    const original = input.resolveVariants;
    input.resolveVariants = async lines => (await original(lines)).reverse();
  }]
];
for (const [name, code, mutate] of invalidCheckoutCases) {
  test(`rejects ${name} before contacting Printful for a draft`, async () => {
    const { input, operations } = rehearsal();
    mutate(input);
    input.supplier.lookup = async () => assert.fail('unexpected supplier order lookup');
    await assert.rejects(handOffBundleDraft(input), { code });
    assert.equal(operations.create, 0);
  });
}

test('rejects an existing non-draft or a draft priced above the supplier cap', async () => {
  for (const change of [
    draft => { draft.status = 'pending'; },
    draft => { draft.costs.total = '31.64'; }
  ]) {
    const { input, operations } = rehearsal();
    const create = input.supplier.createDraft;
    input.supplier.createDraft = async request => {
      const draft = await create(request);
      change(draft);
      return draft;
    };
    await assert.rejects(handOffBundleDraft(input), { code: 'SUPPLIER_DRAFT_NOT_VERIFIED' });
    assert.equal(operations.create, 1);
    assert.equal(operations.records, 0);
  }
});

test('paid two-mug order requires both exact SKUs and no surprise card line',()=>{
  const {input:{order,session,stripeLines}}=rehearsal();
  order.card=null;
  order.lines=[{variantId:'hugs-mug:white:11-oz',quantity:1},{variantId:'fluff-mug:white:11-oz',quantity:1}];
  const cozy=stripeLines[1];
  const fluff={...cozy,price:{...cozy.price,product:{metadata:{hugslinks_sku:'fluff-mug:white:11-oz'}}}};
  session.amount_subtotal=3798;
  session.amount_total=3798+1204+497;
  const event={livemode:false,type:'checkout.session.completed',data:{object:{id:session.id}}};
  assert.equal(verifyCheckout(event,session,[cozy,fluff],order,'test').zip,'10001');
  assert.throws(()=>verifyCheckout(event,session,[cozy,cozy],order,'test'),{code:'CHECKOUT_ITEMS_MISMATCH'});
  assert.throws(()=>verifyCheckout(event,session,[cozy,fluff,stripeLines[2]],order,'test'),{code:'CHECKOUT_ITEMS_MISMATCH'});
});
