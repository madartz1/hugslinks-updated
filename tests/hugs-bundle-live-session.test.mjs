import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { bundleOrderRepository } from '../netlify/function-libs/hugs-bundle-order-repository.mjs';
import { prepareLiveBundleCheckout } from '../netlify/function-libs/hugs-bundle-live-session.mjs';
import { handOffBundleDraft } from '../netlify/function-libs/hugs-bundle-draft-handoff.mjs';

test('disabled live checkout never requests a supplier quote or a Checkout session', async () => {
  const never = () => assert.fail('External operation reached');
  await assert.rejects(prepareLiveBundleCheckout({
    sql: never, quote: never, stripe: {checkout:{sessions:{create:never}}},
    checkReleaseReady: async () => false
  }), /BUNDLE_CHECKOUT_INACTIVE/);
});

const runSql = process.env.HUGS_TEST_PGLITE;
test('aborts a production-shaped unpaid session if its snapshot cannot be saved', async () => {
  let expired = false;
  const sid = 'cs_live_fixtureRef';
  const inputs = fixture(async () => { throw Error('Storage unavailable'); }, sid);
  inputs.stripe.checkout.sessions.expire = async id => {
    assert.equal(id,sid);
    expired = true;
  };
  await assert.rejects(prepareLiveBundleCheckout(inputs), {code: 'CHECKOUT_ORDER_NOT_SAVED'});
  assert.equal(expired,true);
});
test('the actual SQL schema persists a private checkout snapshot and deduplicates handoff', {skip: !runSql}, async () => {
  const {PGlite} = await import(runSql);
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL('../database/hugs-bundle-drafts.sql', import.meta.url), 'utf8'));
    const sql = async (strings,...params) =>
      (await db.query(strings.reduce((result, part, i) => result+(i ? '$'+i : '')+part,''),params)).rows;
    const sid = 'cs_live_fixtureRef';
    const inputs = fixture(sql,sid);
    const started = await prepareLiveBundleCheckout(inputs);
    const {params, session} = inputs.captured();
    const orders = bundleOrderRepository(sql);
    const order = await orders.getOrder(params.client_reference_id,started.sessionId);
    assert.equal(order.card.unit,222);
    assert.equal(order.shippingCents,1204);
    assert.deepEqual(order.lines,inputs.cart.lines);
    const saved = await sql`SELECT quoted_order FROM hugs_bundle.orders`;
    assert.equal(Object.hasOwn(saved[0].quoted_order,'sessionId'),false);
    assert.equal(JSON.stringify(saved).includes('secret'),false);
    await orders.saveQuotedOrder(order);
    await assert.rejects(orders.saveQuotedOrder({...order,shippingCents:1}),/CHECKOUT_ORDER_CONFLICT/);
    await assert.rejects(orders.saveQuotedOrder({...order,sessionId:'cs_test_sampleOnly'}),/INVALID_LIVE_ORDER/);

    const stripeLines = params.line_items.map(({price_data,quantity}) => ({
      quantity,currency:'usd',amount_subtotal:price_data.unit_amount * quantity,
      price:{unit_amount:price_data.unit_amount, product:{metadata:price_data.product_data.metadata}}
    }));
    const event = {type:'checkout.session.completed',livemode:true,data:{object:{id:sid}}};
    let draft, draftCount = 0;
    const supplier = {
      lookup: async () => draft,
      createDraft: async body => {
        draftCount++;
        return draft = {...body,id:1,status:'draft',costs:{currency:'USD',total:'31.63'}};
      }
    };
    const pay = () => handOffBundleDraft({
      event,session,stripeLines,order,mode:'live',ledger:orders.forOrder(order.id),supplier,
      resolveVariants:async lines=>lines.map(({variantId,quantity},i)=>({sku:variantId,quantity,syncVariantId:i+1}))
    });
    await assert.rejects(pay(),{code:'CHECKOUT_NOT_VERIFIED'});
    Object.assign(session,{payment_status:'paid',status:'complete',amount_subtotal:4620,amount_total:6099,
      automatic_tax:{enabled:true,status:'complete'},
      total_details:{amount_tax:275,amount_shipping:1204,amount_discount:0},
      collected_information:{shipping_details:{name:'Sample Customer',address:{
        country:'US',state:'NY',city:'New York',line1:'421 8th Avenue',postal_code:'10001'
      }}}
    });
    assert.equal((await pay()).status,'draft_verified');
    assert.equal((await pay()).status,'draft_verified');
    assert.equal(draftCount,1);
    assert.equal((await sql`SELECT id FROM hugs_bundle.orders`).length,1);
    assert.equal((await sql`SELECT supplier_draft_id FROM hugs_bundle.drafts`).length,1);
  } finally { await db.close(); }
});

function fixture(sql,id) {
  let capture;
  return {
    sql,checkReleaseReady:async()=>true,checkCard:async()=>true,
    cart:{cardId:'christmas:0',lines:[{variantId:'noodle-tee:black:m',quantity:1},{variantId:'hugs-mug:white:11-oz',quantity:1}]},
    destination:{country_code:'US',state_code:'NY',city:'New York',address1:'421 8th Avenue',zip:'10001'},
    quote:async ({requestKey})=>({requestKey,quotedAt:Date.now(),shippingCents:1164,currency:'USD',method:'STANDARD',source:'printful-rates'}),
    estimateSupplier:async()=>({currency:'USD',totalCents:3163,shippingCents:1204}),
    stripe:{checkout:{sessions:{async create(params) {
      const session={id,livemode:true,client_reference_id:params.client_reference_id, metadata:params.metadata, mode:'payment',
        currency:'usd',payment_status:'unpaid',status:'open',automatic_tax:{enabled:true},client_secret:id+'_secret_fixture'};
      capture={params,session};
      return session;
    }}}},
    captured:()=>capture
  };
}
