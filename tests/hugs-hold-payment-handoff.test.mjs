import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeComfortPaymentHandoff} from '../netlify/functions/_shared/hugs-hold-payment-handoff.mjs';

const id='c8b0940a-2dc6-4258-b219-c85f486807ed';
const sid='cs_live_example';
const metadata={integration:'hugs-hold-comfort-live-v1'};
const sampleOrder={id,sku:'comfort',mode:'live',state:'awaiting_payment',merchandiseCents:3999,stripeSessionId:sid,subtotal:5357,
  lines:[{priceId:'price_gift',unit:3999,quantity:1},{priceId:'price_shipping',unit:1358,quantity:1}]};
const sampleSession={id:sid,metadata,livemode:true,client_reference_id:id,mode:'payment',payment_status:'paid',status:'complete',currency:'usd',
  amount_subtotal:5357,amount_total:5832,automatic_tax:{enabled:true,status:'complete'},
  total_details:{amount_discount:0,amount_shipping:0,amount_tax:475}};
const sampleEvent={id:'evt_example',type:'checkout.session.completed',livemode:true,data:{object:{id:sid,metadata}}};
function fixture({order=sampleOrder,session=sampleSession,more=false,changed=false,saved=true}={}){
  const calls={retrieves:0,commits:[]};
  const handler=makeComfortPaymentHandoff({loadOrder:async()=>order,commitPayment:async x=>{calls.commits.push(x);return saved;}});
  const stripe={checkout:{sessions:{retrieve:async()=>{calls.retrieves++;return session;},
    listLineItems:async()=>({has_more:more,data:sampleOrder.lines.map(l=>({price:{type:'one_time',id:l.priceId},currency:'usd',quantity:1,amount_subtotal:l.unit+(changed?1:0)}))})
  }}};
  return {calls,run:(e=sampleEvent)=>handler(e,stripe)};
}
test('records only verified live Comfort payments, including delayed success',async()=>{
  for(const type of ['checkout.session.completed','checkout.session.async_payment_succeeded']){
    const f=fixture();
    assert.equal(await f.run({...sampleEvent,type}),'recorded');
    assert.deepEqual(f.calls.commits,[{id,sessionId:sid,eventId:'evt_example',tax:475,subtotal:5357,lines:sampleOrder.lines}]);
  }
});
test('ignores other integrations, failure events and sandbox events before fetching payment',async()=>{
  const f=fixture();
  for(const e of [{...sampleEvent,livemode:false},{...sampleEvent,type:'checkout.session.async_payment_failed'},
      {...sampleEvent,data:{object:{id:sid,metadata:{integration:'hugs-vip'}}}}]) assert.equal(await f.run(e),'ignored');
  assert.equal(f.calls.retrieves,0);
  assert.deepEqual(f.calls.commits,[]);
});
test('does not queue unpaid, replayed, held, unmatched, incomplete or repriced orders',async()=>{
  for(const [input,result] of [
    [{session:{...sampleSession,payment_status:'unpaid'}},'awaiting_payment'],
    [{order:{...sampleOrder,state:'paid'}},'already_recorded'],
    [{order:{...sampleOrder,state:'on_hold'}},'review'],
    [{order:{...sampleOrder,merchandiseCents:3998}},'review'],
    [{order:null},'review'],
    [{session:{...sampleSession,automatic_tax:{enabled:true,status:'failed'}}},'review'],
    [{more:true},'review'],[{changed:true},'review']]){
    const f=fixture(input);
    assert.equal(await f.run(),result);
    assert.deepEqual(f.calls.commits,[]);
  }
  const f=fixture({saved:false});
  assert.equal(await f.run(),'retry');
});

import {makeComfortWebhook} from '../netlify/functions/_shared/hugs-hold-webhook-handler.mjs';
test('webhook must be explicitly enabled on production and authenticate original bytes',async()=>{
  const env={HUGS_HOLD_PAYMENT_HANDOFF_ENABLED:'true',HUGS_HOLD_STRIPE_LIVE_KEY:'rk_live_fixture',HUGS_HOLD_STRIPE_WEBHOOK_SECRET:'whsec_fixture'};
  const context={site:{id:'87e6d732-ba69-413e-a912-35550c6e5106'},deploy:{context:'production'}};
  let verified=0;
  const body='{ "sample": true }';
  const handler=makeComfortWebhook({env,createStripe:()=>({webhooks:{constructEvent:(buf,sig,secret)=>{
    assert.equal(buf.toString(),body);
    assert.equal(secret,env.HUGS_HOLD_STRIPE_WEBHOOK_SECRET);
    if(sig!=='fixture') throw Error();
    return sampleEvent;
  }}}),handleVerifiedEvent:async event=>{assert.deepEqual(event,sampleEvent);verified++;return 'retry';}});
  const req=(signature='fixture')=>new Request('https://hugslinks.com/.netlify/functions/hugs-hold-payment-webhook',{method:'POST',headers:{'stripe-signature':signature},body});
  assert.equal((await handler(req(),{...context,deploy:{context:'deploy-preview'}})).status,404);
  assert.equal((await handler(req('invalid'),context)).status,400);
  assert.equal(verified,0);
  assert.equal((await handler(req(),context)).status,503);
  assert.equal(verified,1);
  env.HUGS_HOLD_PAYMENT_HANDOFF_ENABLED='false';
  assert.equal((await handler(req(),context)).status,404);
  assert.equal(verified,1);
});
