import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTaxSandbox } from '../netlify/functions/gift-stack-tax-sandbox.mjs';
import { SITE_ID } from '../netlify/functions/_gift-stack/stripe.mjs';

const origin='https://deploy-preview-80--hugslinks-web-build.netlify.app';
const env={CONTEXT:'deploy-preview',GIFT_STRIPE_SANDBOX_ORIGIN:origin,GIFT_STRIPE_SANDBOX_KEY:['rkcs','test','fixture'].join('_')};
const home={site:{id:SITE_ID}};
const req=(body,options={})=>new Request((options.url??origin)+'/test',{
  method:'POST',headers: {'content-type':'application/json',origin:options.from??origin},body:JSON.stringify(body)
});
function harness({settings={livemode:false,status:'active'},regs,calc,permission=false}={}) {
  const calls=[];
  const defaultRegs={data:[{livemode:false,status:'active',country:'US',country_options:{us:{state:'NY'}}}],has_more:false};
  const tax={
    settings:{retrieve:async()=>{calls.push('settings');if(permission)throw Object.assign(new Error('not returned'),{statusCode:403});return settings;}},
    registrations:{list:async opts=>{calls.push(['registrations',opts]);return regs??defaultRegs;}},
    calculations:{create:async arg=>{
      calls.push(['calc',arg]);
      return calc??{livemode:false,currency:'usd',amount_total:3421,tax_amount_exclusive:223,tax_amount_inclusive:0,
        tax_breakdown:[{amount:223,inclusive:false,taxability_reason:'standard_rated'}]};
    }}
  };
  return {calls,tax};
}
const mug={sku:'little-hug',region:'ny'};
test('no live context, cross-origin, real customer address, or unsupported product can call Stripe',async()=>{
 const client=()=>assert.fail('must not contact Stripe');
 for (const config of [{...env,CONTEXT:'production'},{...env,GIFT_STRIPE_SANDBOX_KEY:['sk','live','fixture'].join('_')}])
   assert.equal((await makeTaxSandbox({env:config,client})(req(mug),home)).status,503);
 const fn=makeTaxSandbox({env,client});
 assert.equal((await fn(req(mug,{url:'https://hugslinks.com'}),home)).status,503);
 assert.equal((await fn(req(mug,{from:'https://example.com'}),home)).status,403);
 assert.equal((await fn(req({...mug,address:{}}),home)).status,422);
 assert.equal((await fn(req({...mug,sku:'warm-hug'}),home)).status,422);
 assert.equal((await fn(req({...mug,region:'anything'}),home)).status,422);
});
test('settings and registration are checked before a calculation; missing prerequisites never return zero',async()=>{
 for(const [h,expected,numberOfCalls] of [
   [harness({settings:{livemode:false,status:'pending'}}),'tax_settings_pending',1],
   [harness({regs:{data:[],has_more:false}}),'sandbox_registration_missing',2],
   [harness({permission:true}),'tax_scope_unavailable',1],
   [harness({settings:{livemode:true,status:'active'}}),'tax_result_unverified',1]
 ]) {
  const fn=makeTaxSandbox({env,client:()=>({tax:h.tax})});
  const out=await (await fn(req(mug),home)).json();
  assert.equal(out.status,expected);
  assert.equal(out.taxCents,undefined);
  assert.equal(h.calls.length,numberOfCalls);
 }
});
test('verified retail price/shipping tax calculation uses samples only and never changes checkout',async()=>{
 const h=harness();
 const result=await makeTaxSandbox({env,client:()=>({tax:h.tax})})(req(mug),home);
 assert.equal(result.status,200);
 const out=await result.json();
 assert.deepEqual(out,{mode:'stripe_tax_sandbox',sampleOnly:true,checkoutChanged:false,chargeCreated:false,taxTransactionCreated:false,
  status:'sandbox_calculated',location:'New York, NY 10018',currency:'usd',merchandiseCents:2499,shippingCents:699,taxCents:223,totalCents:3421,taxabilityReasons:['standard_rated']});
 const args=h.calls[2][1];
 assert.equal(args.line_items[0].tax_code,'txcd_99999999');
 assert.equal(args.shipping_cost.tax_code,'txcd_92010001');
 assert.equal(args.customer_details.address_source,'shipping');
 assert.equal(args.customer_details.address.country,'US');
 assert.equal(JSON.stringify(out).includes('476 5th Avenue'),false);
});
test('registered exempt-zero result can be legitimate but not_collecting, inconsistent total and live results are blocked',async()=>{
 for(const [calc,expected] of [
   [{amount_total:3198,tax_breakdown:[{amount:0,inclusive:false,taxability_reason:'product_exempt'}]},true],
   [{amount_total:3198,tax_breakdown:[{amount:0,inclusive:false,taxability_reason:'not_collecting'}]},false],
   [{amount_total:3199,tax_breakdown:[{amount:0,inclusive:false,taxability_reason:'product_exempt'}]},false],
   [{livemode:true,amount_total:3198,tax_breakdown:[{amount:0,inclusive:false,taxability_reason:'product_exempt'}]},false]
 ]) {
  const h=harness({calc:{livemode:false,currency:'usd',tax_amount_exclusive:0,tax_amount_inclusive:0,...calc}});
  const result=await makeTaxSandbox({env,client:()=>({tax:h.tax})})(req(mug),home);
  assert.equal(result.status,expected?200:409);
  assert.equal((await result.json()).taxCents,expected?0:undefined);
 }
});
