import test from 'node:test';
import assert from 'node:assert/strict';
import {COMFORT_ORIGIN,COMFORT_SITE,comfortSessionParams,makeComfortCheckout,verifyComfortSandboxPayment} from '../netlify/functions/_shared/hugs-hold-comfort-checkout.mjs';
const id='cs_test_A1';
export const shippingAddress={state:'NY',country:'US',postal_code:'10001',line1:'421 8th Avenue'};
const paid={id,livemode:false,status:'complete',payment_status:'paid',mode:'payment',currency:'usd',client_reference_id:'ref',
 amount_total:5832,amount_subtotal:3999,metadata:comfortSessionParams('ref').metadata,total_details:{amount_discount:0,amount_shipping:1358,amount_tax:475},
 automatic_tax:{enabled:true,status:'complete'},collected_information:{shipping_details:{address:shippingAddress}}};
const lines={has_more:false,data:[{description:'Comfort HUG Package (test only)',currency:'usd',quantity:1,price:{type:'one_time',unit_amount:3999},amount_subtotal:3999,amount_total:4354,amount_tax:355}]};
test('requires completed Stripe automatic tax, correct checkout lines and exact sample ZIP',()=>{
 assert.equal(verifyComfortSandboxPayment(paid,lines,id,'ref'),true);
 for(const changes of [{livemode:true},{amount_total:5831},{payment_status:'unpaid'},{mode:'subscription'},{client_reference_id:'wrong'},
   {automatic_tax:{enabled:true,status:'requires_location_inputs'}},{total_details:{...paid.total_details,amount_tax:0}},
   {collected_information:{shipping_details:{address:{...shippingAddress,postal_code:'98104'}}}}])
   assert.equal(verifyComfortSandboxPayment({...paid,...changes},lines,id,'ref'),false);
 assert.equal(verifyComfortSandboxPayment(paid,{...lines,data:[]},id,'ref'),false);
 assert.equal(verifyComfortSandboxPayment(paid,{...lines,has_more:true},id,'ref'),false);
});
test('uses Stripe automatic tax on the taxable gift and shipping, without a fake tax item',()=>{
 const p=comfortSessionParams('ref');
 assert.equal(p.automatic_tax.enabled,true);
 assert.equal(Object.hasOwn(p,'payment_method_types'),false);
 assert.deepEqual(p.allowed_payment_method_types,['card']);
 assert.equal(p.shipping_options[0].shipping_rate_data.tax_code,'txcd_92010001');
 assert.equal(p.shipping_options[0].shipping_rate_data.fixed_amount.amount,1358);
 assert.deepEqual(p.shipping_address_collection.allowed_countries,['US']);
 assert.equal(p.line_items.length,1);
 assert.equal(p.line_items[0].price_data.unit_amount,3999);
});
test('rejects production, wrong Origin, live keys and another sandbox before creating checkout',async()=>{
 const context={site:{id:COMFORT_SITE},deploy:{context:'deploy-preview'}};
 const run=makeComfortCheckout({env:{HUGS_COMFORT_STRIPE_SANDBOX_KEY:'sk_live_notallowed'}});
 const req=(url,origin,body={})=>new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await run(req('https://hugslinks.com/test','https://hugslinks.com'),context)).status,404);
 assert.equal((await run(req(COMFORT_ORIGIN+'/test','https://hugslinks.com'),context)).status,403);
 assert.equal((await run(req(COMFORT_ORIGIN+'/test',COMFORT_ORIGIN),context)).status,503);
 const mismatch=makeComfortCheckout({env:{HUGS_COMFORT_STRIPE_SANDBOX_KEY:'sk_test_another'},getStore:()=>({}),
  stripeClient:()=>({accounts:{retrieve:async()=>({id:'acct_other',object:'account'})}})});
 const err=await mismatch(req(COMFORT_ORIGIN+'/test',COMFORT_ORIGIN,{action:'start',attempt:'62bc2140-abc0-42df-85fb-a502f696f6df'}),context);
 assert.deepEqual(await err.json(),{error:'sandbox_account_mismatch'});
});
