import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comfortSite} from '../netlify/functions/_shared/hugs-hold-owner-checkout.mjs';
import {makeComfortOwnerShippingQuote} from '../netlify/functions/_shared/hugs-hold-owner-shipping-quote.mjs';
const cfg={enable:true,owner:'owner@example.com',maxShipping:2000};
const ctx={site:{id:comfortSite},deploy:{context:'production'}};
const sample={shipping:{address1:'100 Example St',city:'New York',zip:'10001',state_code:'NY',country_code:'US'},requestShippingEstimate:true};
const req=(body=sample,origin='https://hugslinks.com')=>new Request('https://hugslinks.com/.netlify/functions/hugs-hold-owner-shipping-quote',
 {method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
const fail=async()=>assert.fail('estimate should not run');
test('quote-only stays off in preview, for outsiders, and without consent',async()=>{
 const handler=makeComfortOwnerShippingQuote({config:cfg,identify:async()=>cfg.owner,quote:fail});
 assert.equal((await handler(req(),{...ctx,deploy:{context:'deploy-preview'}})).status,404);
 assert.equal((await handler(req(sample,'https://outside.example'),ctx)).status,403);
 assert.equal((await makeComfortOwnerShippingQuote({config:cfg,identify:async()=>null,quote:fail})(req(),ctx)).status,403);
 assert.equal((await handler(req({...sample,requestShippingEstimate:false}),ctx)).status,400);
 assert.equal((await handler(req({...sample,shipping:{...sample.shipping,email:'recipient@example.com'}}),ctx)).status,400);
});
test('seller gets shipping estimate only, with no personal name, payment, or order side effect',async()=>{
 const handler=makeComfortOwnerShippingQuote({config:cfg,identify:async()=>cfg.owner,quote:async ({recipient})=>{
    assert.equal(recipient.name,'HUGSLinks shipping estimate');assert.equal(recipient.email,undefined);
    assert.equal(recipient.zip,'10001');return {shipping:1358,currency:'USD'};
 }});
 const r=await handler(req(),ctx);assert.equal(r.status,200);
 assert.deepEqual(await r.json().then(({estimatedUntil,...rest})=>rest),{merchandiseCents:3999,shippingCents:1358,
  beforeTaxCents:5357,taxCents:null,currency:'USD',checkoutCreated:false,paid:false,orderCreated:false});
});
