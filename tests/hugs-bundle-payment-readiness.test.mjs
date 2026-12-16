import test from 'node:test';
import assert from 'node:assert/strict';
import { getBundlePaymentDraft, bindBundlePrintfulQuote } from '../netlify/function-libs/hugs-bundle-payment-readiness.mjs';

const now = Date.parse('2026-12-16T03:08:00Z');
const cart = {cardId:'christmas:0', lines:[{variantId:'noodle-tee:black:m',quantity:1,unitAmount:1},
  {variantId:'hugs-mug:white:11-oz',quantity:1}]};
const destination = {address1:'421 8th Avenue',city:'New York',state_code:'NY',zip:'10001',country_code:'US'};
const rate = {shippingCents:1164,currency:'USD',method:'STANDARD',source:'printful-rates',quotedAt:now};
const quote = async ({requestKey}) => ({...rate,requestKey});
const make = options => getBundlePaymentDraft({cart,destination,quote,checkCard:async () => true,
  now,...options});
test('server prices and an authenticated-response rate shape the checkout draft, not browser prices',async()=>{
  const draft = await make();
  assert.equal(draft.subtotalCents,4620); assert.equal(draft.shippingCents,1164);
  assert.deepEqual(draft.lines.map(({taxCode})=>taxCode),['txcd_30011000','txcd_99999999','txcd_00000000']);
});
test('an explicitly invalid digital tax classification stops the quote call',async()=>{
  await assert.rejects(make({cardTaxCode:null,quote: async()=>assert.fail()}),{code:'CARD_TAX_CLASSIFICATION_REQUIRED'});
});
test('delivery readiness and exact variants are required',async()=>{
  await assert.rejects(make({checkCard:async()=>false}),{code:'CARD_DELIVERY_UNAVAILABLE'});
  await assert.rejects(make({cart:{...cart,lines:[{variantId:'comfort-bear',quantity:1}]}}),{code:'INVALID_CART'});
});
test('address mismatch and stale rates cannot enter checkout',async()=>{
  await assert.rejects(make({quote:async()=>({...rate,requestKey:'other'})}),{code:'UNVERIFIED_SHIPPING'});
  await assert.rejects(make({quote:async ({requestKey})=>({...rate,requestKey,quotedAt:now-20*60*1000})}),
    {code:'UNVERIFIED_SHIPPING'});
});
test('the actual quote adapter rejects a mismatched quote fingerprint without network access',async()=>{
  const quote = bindBundlePrintfulQuote({fetchImpl:()=>assert.fail('supplier should not be called')},()=>now);
  await assert.rejects(quote({lines:cart.lines,destination,requestKey:'not-the-cart-rate-key'}),
    {code:'UNVERIFIED_SHIPPING'});
});

