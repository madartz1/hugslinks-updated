import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { makeCheckout } from '../netlify/functions/gift-stack-stripe-checkout.mjs';
import { makeWebhook } from '../netlify/functions/gift-stack-stripe-webhook.mjs';
import { SITE_ID, quote } from '../netlify/functions/_gift-stack/stripe.mjs';

const origin='https://deploy-preview-80--hugslinks-web-build.netlify.app';
const context={site:{id:SITE_ID},deploy:{context:'deploy-preview'}};
const time=Date.parse('2026-12-07T01:00:00.000Z');
const env={CONTEXT:'deploy-preview',GIFT_STRIPE_SANDBOX_ORIGIN:origin,
  GIFT_STRIPE_SANDBOX_KEY:['rk','test','fixture'].join('_'),
  GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET:['whsec','fixture'].join('_')};
const valid={sku:'warm-hug',size:'M',cardId:'winter-hug',attemptId:'1d20d060-c041-4d6c-a640-52742601986c'};
const req=(body,{url=origin,headers={}}={})=>new Request(url+'/test',{method:'POST',headers:{origin:url,'content-type':'application/json',...headers},body:JSON.stringify(body)});
const signature=raw=>createHmac('sha256',env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET).update(raw).digest('hex');
const settledType='checkout.session.async_payment_succeeded', failedType='checkout.session.async_payment_failed';

function fixture({persistGate=Promise.resolve()}={}) {
  const db=new Map(), outbound=[], stats={openStore:0,attempts:0,inserted:0};
  const store=()=>{
    stats.openStore++;
    return {setJSON:async(key,value,options)=>{
      stats.attempts++;
      assert.deepEqual(options,{onlyIfNew:true});
      await persistGate;
      if(!db.has(key)){stats.inserted++;db.set(key,structuredClone(value));}
    }, get:async(key)=>(db.get(key)??null)};
  };
  const client=()=>({checkout:{sessions:{create:async(params)=>{
    outbound.push(params);
    return {livemode:false,url:'https://checkout.stripe.com/c/pay/cs_fixture'};
  }}},webhooks:{constructEvent:(raw,sig,secret)=>{
    assert.equal(secret,env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET);
    const expected=signature(raw);
    if(sig.length!==expected.length||!timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))throw Error('not verified');
    return JSON.parse(raw);
  }}});
  const checkout=makeCheckout({env,client,store,now:()=>time});
  const webhook=makeWebhook({env,client,store,now:()=>time});
  const event=(type,payment_status,extra={})=>({livemode:false,type,data:{object:{
    object:'checkout.session',id:'cs_test_fixture',livemode:false,mode:'payment',currency:'usd',
    amount_total:quote(valid.sku).total,metadata:outbound[0].metadata,payment_status,...extra}}});
  const deliver=(e,{signed=true}={})=>webhook(req(e,{headers:{'stripe-signature':signed?signature(JSON.stringify(e)):'invalid'}}),context);
  return {checkout,webhook,stats,outbound,db,event,deliver};
}
test('hosted Checkout honors Stripe dynamic dashboard methods rather than a client or app allowlist',async()=>{
  const h=fixture();
  for(const body of [{...valid,payment_method_types:['card']},{...valid,payment_method_configuration:'untrusted'},{...valid,amount_total:1}]){
    const result=await h.checkout(req(body),context);
    assert.equal(result.status,400);
  }
  assert.equal(h.outbound.length,0);
  assert.equal((await h.checkout(req(valid),context)).status,200);
  const sent=h.outbound[0];
  assert.equal(sent.mode,'payment');
  for (const key of ['payment_method_types','excluded_payment_method_types','payment_method_configuration','allowed_payment_method_types'])
    assert.equal(Object.hasOwn(sent,key),false);
});
test('unpaid and failed method cases cannot open fulfillment store even with signed event',async()=>{
  const h=fixture();
  await h.checkout(req(valid),context);
  const events=[
    ['checkout.session.completed','unpaid','sandbox_payment_pending'],
    [settledType,'unpaid','sandbox_payment_pending'],
    ['checkout.session.completed','no_payment_required','sandbox_payment_pending'],
    [failedType,'paid','sandbox_payment_failed'],
    [failedType,'unpaid','sandbox_payment_failed']
  ];
  for(const [type,status,expected] of events){
    const r=await h.deliver(h.event(type,status,{payment_method_types:['us_bank_account']}));
    assert.equal(r.status,200);
    const data=await r.json();
    assert.equal(data.state,expected);
    assert.equal(data.fulfillment,undefined);
  }
  const forged=h.event(settledType,'paid');
  assert.equal((await h.deliver(forged,{signed:false})).status,400);
  for (const extra of [{livemode:true},{currency:'eur'},{amount_total:1},{metadata:{...h.outbound[0].metadata,variant_ids:'9999'}}])
    assert.equal((await h.deliver(h.event(settledType,'paid',extra))).status,400);
  assert.equal(h.stats.openStore,0);
  assert.equal(h.stats.inserted,0);
});
test('settled delayed payment races failed delivery and retries: one atomic rehearsal, no supplier or message dispatch',async()=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const h=fixture({persistGate:gate});
  const {receipt}=await(await h.checkout(req(valid),context)).json();
  const asyncPaid=h.event(settledType,'paid',{payment_method_types:['us_bank_account']});
  const completedPaid=h.event('checkout.session.completed','paid',{payment_method_types:['us_bank_account']});
  const actions=[h.deliver(asyncPaid),h.deliver(completedPaid),h.deliver(asyncPaid)];
  let observations;
  try {
    const early=await h.deliver(h.event(failedType,'unpaid',{payment_method_types:['us_bank_account']}));
    observations={failed:await early.json(),before:(await h.checkout(req({receipt}),context)).status,wrote:h.stats.inserted};
  } finally {release();}
  assert.equal(observations.failed.state,'sandbox_payment_failed');
  assert.equal(observations.before,202);
  assert.equal(observations.wrote,0);
  const confirmations=await Promise.all(actions);
  for(const response of confirmations){
    assert.equal(response.status,200);
    const data=await response.json();
    assert.equal(data.state,'sandbox_payment_verified');
    assert.equal(data.paidSupplierOrder,false);
    assert.equal(data.emailSent,false);
    assert.equal(data.physicalShipment,false);
  }
  assert.equal(h.stats.attempts,3);
  assert.equal(h.stats.inserted,1);
  const failLater=await h.deliver(h.event(failedType,'unpaid'));
  assert.equal((await failLater.json()).state,'sandbox_payment_failed');
  const hStatus=await(await h.checkout(req({receipt}),context)).json();
  assert.equal(hStatus.state,'fulfillment_rehearsal_recorded');
  assert.match(hStatus.rehearsalReference,/^DEMO-[A-F0-9]{12}$/);
  const record=h.db.values().next().value;
  assert.equal(record.supplierOrderCreated,false);
  assert.equal(record.physicalShipment,false);
  assert.equal(record.cardDelivered,false);
  assert.equal(record.confirmationSink.messagesSent,false);
});
test('sandbox payment entry points reject production context, production host and live keys before Stripe/store access',async()=>{
  const noClient=()=>assert.fail('unexpected Stripe access');
  const noStore=()=>assert.fail('unexpected durable write/read');
  for(const [configuration,target,platform] of [
    [env,origin,{...context,deploy:{context:'production'}}],
    [env,origin,{...context,deploy:{context:'branch-deploy'}}],
    [env,'https://hugslinks.com',context],
    [{...env,CONTEXT:'production'},origin,context],
    [{...env,GIFT_STRIPE_SANDBOX_KEY:['sk','live','fixture'].join('_')},origin,context],
    [{...env,GIFT_STRIPE_SANDBOX_KEY:['rk','live','fixture'].join('_')},origin,context]
  ]){
    const checkout=makeCheckout({env:configuration,client:noClient,store:noStore});
    assert.equal((await checkout(req(valid,{url:target}),platform)).status,503);
    const webhook=makeWebhook({env:configuration,client:noClient,store:noStore});
    assert.equal((await webhook(req({livemode:false},{url:target,headers:{'stripe-signature':'fixture'}}),platform)).status,503);
  }
});
