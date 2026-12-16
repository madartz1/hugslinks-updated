import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareBundleStripeSession, startBundleStripeSession, prepareBundleShippingUpdate}
  from '../netlify/function-libs/hugs-bundle-checkout-session.mjs';
const now=Date.parse('2026-12-16T04:43:00Z');
const ref='hgb_'+'b'.repeat(32), sid='cs_test_checkSample';
const inputs={
  cart:{cardId:'christmas:0',lines:[{variantId:'noodle-tee:black:m',quantity:1},{variantId:'hugs-mug:white:11-oz',quantity:1}]},
  destination:{country_code:'US',state_code:'NY',city:'New York',address1:'421 8th Avenue',zip:'10001'},
  quote:async ({requestKey})=>({requestKey,quotedAt:now,shippingCents:1164,currency:'USD',method:'STANDARD',source:'printful-rates'}),
  estimateSupplier:async ()=>({currency:'USD',totalCents:3163,shippingCents:1204}),checkCard:async()=>true,now,ref
};
const prepared=await prepareBundleStripeSession(inputs);
const session={id:sid,livemode:false,mode:'payment',currency:'usd',client_reference_id:ref,payment_status:'unpaid',
  status:'open',client_secret:sid+'_secret_fixture',metadata:{hugslinks_source:'bundle_checkout'},automatic_tax:{enabled:true}};
const order={...prepared.order,sessionId:sid};
const shipping={name:'Sample Customer',address:{country:'US',state:'NY',postal_code:'10001',line1:'421 8TH AVENUE',city:'NEW YORK'}};
test('builds unique Stripe SKUs and keeps only the digital line nontaxable',()=>{
  const {params}=prepared;
  assert.equal(params.permissions.update_shipping_details,'server_only');
  assert.equal(params.automatic_tax.enabled,true);
  assert.deepEqual(params.line_items.map(x=>x.price_data.product_data.tax_code),['txcd_30011000','txcd_99999999','txcd_00000000']);
  assert.deepEqual(params.line_items.map(x=>x.price_data.product_data.metadata.hugslinks_sku),
    ['noodle-tee:black:m','hugs-mug:white:11-oz','card:christmas:0']);
  assert.equal(params.shipping_options[0].shipping_rate_data.fixed_amount.amount,1204);
  assert.equal(params.shipping_options[0].shipping_rate_data.tax_code,'txcd_92010001');
  assert.equal('payment_method_types' in params,false);
});
test('fails before Stripe if exact supplier costs would wipe out the margin',async()=>{
  await assert.rejects(prepareBundleStripeSession({...inputs,estimateSupplier:async()=>({currency:'USD',totalCents:5580,shippingCents:1204})}),
    {code:'SUPPLIER_MARGIN_TOO_LOW'});
});
test('no Checkout secret is released until the canonical handoff order exists',async()=>{
  let written=false;
  const stripe={checkout:{sessions:{create:async()=>session,expire:async()=>assert.fail('no expiry expected')}}};
  const r=await startBundleStripeSession({prepared,stripe,saveOrder:async x=>{
    assert.deepEqual(x,order);written=true;
  }});
  assert.ok(written); assert.equal(r.clientSecret,session.client_secret);
});
test('expires an unpaid session after storage rejects its order',async()=>{
  const expired=[];
  const stripe={checkout:{sessions:{create:async()=>session,expire:async id=>expired.push(id)}}};
  await assert.rejects(startBundleStripeSession({prepared,stripe,saveOrder:async()=>{throw Error('test');}}),
    {code:'CHECKOUT_ORDER_NOT_SAVED'});
  assert.deepEqual(expired,[sid]);
});
test('shipping approval matches only the existing rate and rejects stale or changed addresses',()=>{
  const params=prepareBundleShippingUpdate({order,session,shipping,now});
  assert.equal(params.collected_information.shipping_details.address.postal_code,'10001');
  assert.throws(()=>prepareBundleShippingUpdate({order,session,shipping,now:order.quoteValidUntil}),
    {code:'NEW_SHIPPING_QUOTE_REQUIRED'});
  assert.throws(()=>prepareBundleShippingUpdate({order,session,now,shipping:{...shipping,address:{...shipping.address,postal_code:'10002'}}}),
    {code:'NEW_SHIPPING_QUOTE_REQUIRED'});
});

test('pins the supplier shipping estimate, not a lower rate response',async()=>{
  assert.equal(prepared.order.shippingCents,1204);
  assert.equal(prepared.params.shipping_options[0].shipping_rate_data.fixed_amount.amount,1204);
  await assert.rejects(prepareBundleStripeSession({...inputs,
    estimateSupplier:async()=>({currency:'USD',totalCents:3163})}),
    {code:'SUPPLIER_ESTIMATE_INVALID'});
});

test('both 11 oz mugs use separate payable SKUs with no card required',async()=>{
  const lines=[{variantId:'hugs-mug:white:11-oz',quantity:1},{variantId:'fluff-mug:white:11-oz',quantity:1}];
  const result=await prepareBundleStripeSession({...inputs,cart:{cardId:null,lines},
    estimateSupplier:async({lines:quoted})=>{
      assert.deepEqual(quoted,lines);
      return {currency:'USD',totalCents:2500,shippingCents:1024};
    },
    checkCard:async()=>assert.fail('a physical-only order must not use card delivery')});
  assert.equal(result.order.card,null);
  assert.deepEqual(result.params.line_items.map(l=>[l.price_data.product_data.metadata.hugslinks_sku,l.price_data.unit_amount]),
    [['hugs-mug:white:11-oz',1899],['fluff-mug:white:11-oz',1899]]);
  assert.ok(result.params.line_items.every(l=>l.price_data.product_data.tax_code==='txcd_99999999'));
  await assert.rejects(prepareBundleStripeSession({...inputs,cart:{lines}}),{code:'INVALID_CART'});
});
