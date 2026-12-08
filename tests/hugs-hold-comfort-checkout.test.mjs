import test from 'node:test';
import assert from 'node:assert/strict';
import {COMFORT_ORIGIN,COMFORT_SITE,comfortSessionParams,makeComfortCheckout,verifyComfortSandboxPayment} from '../netlify/functions/_shared/hugs-hold-comfort-checkout.mjs';
const id='cs_test_A1';
const paid={id,livemode:false,status:'complete',payment_status:'paid',mode:'payment',currency:'usd',client_reference_id:'ref',amount_total:5832,amount_subtotal:5832,metadata:comfortSessionParams('ref').metadata,total_details:{amount_discount:0,amount_shipping:0,amount_tax:0}};
const lines={has_more:false,data:comfortSessionParams('ref').line_items.map(x=>({description:x.price_data.product_data.name,currency:'usd',quantity:1,price:{type:'one_time',unit_amount:x.price_data.unit_amount},amount_subtotal:x.price_data.unit_amount,amount_total:x.price_data.unit_amount}))};
test('verifies only the exact three lines for the paid sandbox order',()=>{
 assert.equal(verifyComfortSandboxPayment(paid,lines,id,'ref'),true);
 for(const changes of [{livemode:true},{amount_total:5831},{payment_status:'unpaid'},{mode:'subscription'},{client_reference_id:'wrong'}]){
   assert.equal(verifyComfortSandboxPayment({...paid,...changes},lines,id,'ref'),false);
 }
 assert.equal(verifyComfortSandboxPayment(paid,{...lines,data:[lines.data[0],lines.data[0]]},id,'ref'),false);
 assert.equal(verifyComfortSandboxPayment(paid,{...lines,has_more:true},id,'ref'),false);
});
test('rejects production, wrong Origin and live keys before touching external services',async()=>{
 const context={site:{id:COMFORT_SITE},deploy:{context:'deploy-preview'}};
 const run=makeComfortCheckout({env:{GIFT_STRIPE_SANDBOX_KEY:'sk_live_notallowed'}});
 const request=(url,origin)=>new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
 assert.equal((await run(request('https://hugslinks.com/test','https://hugslinks.com'),context)).status,404);
 assert.equal((await run(request(COMFORT_ORIGIN+'/test','https://hugslinks.com'),context)).status,403);
 assert.equal((await run(request(COMFORT_ORIGIN+'/test',COMFORT_ORIGIN),context)).status,503);
});
test('calculates sample NYC tax on both merchandise and shipping',async()=>{
 const p=await import('../app/hugs-hold-comfort-pricing.mjs');
 assert.deepEqual([p.SAMPLE_SUBTOTAL,p.SAMPLE_TAX,p.SAMPLE_TOTAL],[5357,475,5832]);
 assert.equal(verifyComfortSandboxPayment(paid,{...lines,data:lines.data.slice(0,2)},id,'ref'),false);
 assert.equal(verifyComfortSandboxPayment(paid,{...lines,data:lines.data.map((x,i)=>i===2?{...x,description:'Wrong tax detail'}:x)},id,'ref'),false);
});
