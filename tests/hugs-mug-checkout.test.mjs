import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeMugCheckout} from '../netlify/functions/hugs-mug-checkout.mjs';

const origin='https://hugslinks.com', route=origin+'/.netlify/functions/hugs-mug-checkout';
const ctx={site:{id:'87e6d732-ba69-413e-a912-35550c6e5106'},deploy:{context:'production'},ip:'192.0.2.2'};
const code='deadbeef'.repeat(5), now=Date.parse('2026-12-16T18:44:00Z');
const env={HUGS_MUG_CHECKOUT_MODE:'pilot',HUGS_MUG_PILOT_SHA256:createHash('sha256').update(code).digest('hex'),
 HUGS_BUNDLE_DRAFTS_ENABLED:'true',HUGS_BUNDLE_CONFIRM_ENABLED:'true',HUGS_MUG_RELEASE_VERIFIED:'true',
 HUGS_MUG_STRIPE_PUBLISHABLE_KEY:'pk_live_mockOnly'};
const destination={country_code:'US',state_code:'NY',city:'New York',zip:'10001',address1:'421 8th Avenue'};
const lineA={variantId:'hugs-mug:white:11-oz',quantity:1}, lineB={variantId:'fluff-mug:white:11-oz',quantity:1};
const body={lines:[lineA,lineB],name:'Fixture Buyer',email:'test@example.invalid',destination};
function req(input=body,headers={}){
 return new Request(route,{method:'POST',headers:{origin,'content-type':'application/json','x-hugs-mug-access':code,...headers},body:JSON.stringify(input)});
}
function make({settings=env,update={},rate=true,save=true}={}){
 const ops=[];let created;
 const id='cs_live_mockOnly';
 const stripe={checkout:{sessions:{
  create:async p=>{
   ops.push('session');
   assert.equal(p.customer_email,body.email);
   assert.equal(p.payment_intent_data.receipt_email,body.email);
   assert.equal(p.permissions.update_shipping_details,'server_only');
   assert.deepEqual(p.line_items.map(x=>x.price_data.unit_amount),[1899,1899]);
   created={id,livemode:true,client_reference_id:p.client_reference_id,payment_status:'unpaid',
    status:'open',mode:'payment',currency:'usd',metadata:p.metadata,automatic_tax:{enabled:true},
    client_secret:id+'_secret_fixture'};
   return created;
  },update:async(k,p)=>{
   assert.equal(k,id);ops.push('lock_address');
   return {...created,...p,automatic_tax:{enabled:true,status:'complete'},
    amount_subtotal:3798,total_details:{amount_shipping:1024,amount_tax:428},amount_total:5250,...update};
  },expire:async k=>{assert.equal(k,id);ops.push('expire');}
 }}};
 return {ops,run:makeMugCheckout({env:settings,now:()=>now,dependencies:async()=>{
  ops.push('dependencies');
  return {stripe,limit:async()=>rate,saveOrder:async order=>{
   ops.push('save');assert.equal(order.card,null);assert.deepEqual(order.destination,destination);
   if(!save)throw Error('offline');
  },quote:async({requestKey})=>({requestKey,source:'printful-rates',method:'STANDARD',quotedAt:now,currency:'USD',shippingCents:1019}),
  estimateSupplier:async()=>({currency:'USD',shippingCents:1024,totalCents:2480})};
 }})};
}
test('payable secret follows saved snapshots and server-locked shipping/tax on the same checkout',async()=>{
 const {run,ops}=make();
 const r=await run(req(),ctx);
 assert.equal(r.status,200);
 assert.deepEqual((await r.json()).totals,{items:3798,shipping:1024,tax:428,total:5250});
 assert.deepEqual(ops,['dependencies','session','save','lock_address']);
});
test('unavailable gates, preview, wrong access and other product never reach payments',async()=>{
 const mock=make();
 for(const [r,c,status] of [[req(body,{'x-hugs-mug-access':'wrong'}),ctx,404],
    [req(),{...ctx,deploy:{context:'deploy-preview'}},404],
    [req({...body,lines:[{variantId:'noodle-tee:black:m',quantity:1}]}),ctx,400],
    [req({...body,lines:[lineA,lineA]}),ctx,400]])assert.equal((await mock.run(r,c)).status,status);
 assert.deepEqual(mock.ops,[]);
 const off=make({settings:{...env,HUGS_BUNDLE_CONFIRM_ENABLED:'false'}});
 assert.equal((await off.run(req(),ctx)).status,503);assert.deepEqual(off.ops,[]);
});
test('incomplete tax, unlocked address, or missing storage expires unpaid checkout without revealing its secret',async()=>{
 for(const mock of [make({save:false}),make({update:{automatic_tax:{status:'requires_location_inputs'}}}),
                    make({update:{collected_information:{shipping_details:null}}})]){
  const r=await mock.run(req(),ctx);assert.equal(r.status,503);assert.equal((await r.json()).clientSecret,undefined);
  assert.equal(mock.ops.at(-1),'expire');
 }
});
test('rate cap stops before session creation',async()=>{
 const capped=make({rate:false});assert.equal((await capped.run(req(),ctx)).status,429);
 assert.deepEqual(capped.ops,['dependencies']);
});

test('production readiness uses only checks authorized by its private code',async()=>{
 const {makeMugReadiness}=await import('../netlify/functions/hugs-mug-readiness.mjs');
 const access='12'.repeat(32), events=[];
 const rcheck=makeMugReadiness({env:{HUGS_MUG_READINESS_SHA256:createHash('sha256').update(access).digest('hex')},
  checkSupplier:async()=>{events.push('supplier');return {standardAvailable:true}},
  checkDatabase:async()=>{events.push('db');return {missingTables:['checkout_limits']}},
  checkStripe:async()=>{events.push('stripe');return {charges:true,payouts:true}}});
 const call=k=>new Request(origin+'/.netlify/functions/hugs-mug-readiness',{method:'POST',headers:{origin,authorization:'Bearer '+k}});
 assert.equal((await rcheck(call('34'.repeat(32)),ctx)).status,404);
 assert.deepEqual(events,[]);
 const answer=await rcheck(call(access),ctx);
 assert.deepEqual(events,['supplier','db','stripe']);
 assert.equal(answer.status,200);
 assert.deepEqual(await answer.json(),{supplier:{standardAvailable:true},database:{missingTables:['checkout_limits']},
  stripe:{charges:true,payouts:true},checkoutMode:'off',checkoutOrOrderCreated:false});
});
