import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { makeCheckout } from '../netlify/functions/gift-stack-stripe-checkout.mjs';
import { makeWebhook } from '../netlify/functions/gift-stack-stripe-webhook.mjs';
import { makeRecipientPreview } from '../netlify/functions/gift-stack-recipient-preview.mjs';
import { SITE_ID, quote, receiptKey } from '../netlify/functions/_gift-stack/stripe.mjs';
import { RECIPIENT_PREVIEW_ORIGIN as origin } from '../netlify/functions/_gift-stack/recipient-preview.mjs';

const env={CONTEXT:'deploy-preview',GIFT_STRIPE_SANDBOX_ORIGIN:origin,GIFT_STRIPE_SANDBOX_KEY:['rkcs','test','testFixture'].join('_'),GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET:['whsec','testFixture'].join('_')};
const context={site:{id:SITE_ID}};
const referenceTime=Date.parse('2026-12-07T01:00:00.000Z');
const hours=24*60*60*1000;
const warm={sku:'warm-hug',size:'M',cardId:'winter-hug',attemptId:'1d20d060-c041-4d6c-a640-52742601986c'};
const req=(body,{from=origin,url=origin,headers={}}={})=>new Request(url+'/test',{method:'POST',headers:{origin:from,'content-type':'application/json',...headers},body:JSON.stringify(body)});

function harness() {
  let at=referenceTime, writes=0,stripeCalls=0;
  const entries=new Map(), params=[];
  const now=()=>at;
  const store=()=>({
    get:async(key)=>entries.get(key),
    setJSON:async(key,value,options)=>{assert.equal(options.onlyIfNew,true);if(!entries.has(key)){writes++;entries.set(key,structuredClone(value));}}
  });
  const sig=body=>createHmac('sha256',env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET).update(body).digest('hex');
  const client=()=>({
    checkout:{sessions:{create:async(p)=>{stripeCalls++;params.push(p);return {livemode:false,url:'https://checkout.stripe.com/c/pay/cs_fixture'};}}},
    webhooks:{constructEvent:(raw,signature)=>{if(sig(raw)!==signature)throw new Error('bad signature');return JSON.parse(raw);}}
  });
  const checkout=makeCheckout({env,client,store,now});
  const webhook=makeWebhook({env,client,store,now});
  const recipient=makeRecipientPreview({env,store,now});
  const complete=(index=0,{payment_status='paid',badSig=false,type='checkout.session.completed',overrides={}}={})=>{
    const {metadata}=params[index];
    const e={livemode:false,type,data:{object:{id:'cs_test_fixture'+index,mode:'payment',currency:'usd',
      livemode:false,amount_total:quote(metadata.sku).total,metadata,payment_status,...overrides}}};
    return webhook(req(e,{headers:{'stripe-signature':badSig?'bad':sig(JSON.stringify(e))}}),context);
  };
  return {checkout,recipient,complete,entries,store,now,advance:ms=>{at+=ms;},writes:()=>writes,stripeCalls:()=>stripeCalls};
}

test('only a verified paid Warm HUG produces an isolated private test link; opening never writes or pays',async()=>{
  const h=harness();
  const create=await h.checkout(req(warm),context);
  assert.equal(create.status,200);
  const {receipt}=await create.json();
  const check=()=>h.checkout(req({receipt}),context);
  assert.equal((await check()).status,202);
  assert.equal((await h.complete(0,{badSig:true})).status,400);
  assert.equal((await h.complete(0,{overrides:{livemode:true}})).status,400);
  assert.equal((await h.complete(0,{payment_status:'unpaid'})).status,200);
  assert.equal((await check()).status,202);
  assert.equal(h.writes(),0);
  assert.equal((await h.complete()).status,200);
  assert.equal((await h.complete()).status,200);
  assert.equal(h.writes(),1);
  const sender=await(await check()).json();
  assert.equal(sender.state,'fulfillment_rehearsal_recorded');
  const {fragment,expiresAt}=sender.recipientPreview;
  assert.match(fragment,/^[A-Za-z0-9_-]{92}$/);
  assert.notEqual(fragment,receipt);
  assert.equal(expiresAt,'2026-12-08T01:00:00.000Z');
  assert.equal((await h.checkout(req({receipt:fragment}),context)).status,400);
  assert.equal((await h.recipient(req({capability:receipt}),context)).status,404);
  const response=await h.recipient(req({capability:fragment}),context);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  const view=await response.json();
  assert.deepEqual(view,{mode:'sandbox-recipient-preview',cardId:'winter-hug',title:'A Winter HUG for You',
    expiresAt,privatePreview:true,deliverySent:false});
  assert.equal(h.writes(),1);
  assert.equal(h.stripeCalls(),1);
});
test('recipient capability rejects tampering, missing row, changed signing key, expired time, and other origins',async()=>{
  const h=harness();
  const {receipt}=await(await h.checkout(req(warm),context)).json();
  await h.complete();
  const initial=await(await h.checkout(req({receipt}),context)).json();
  const fragment=initial.recipientPreview.fragment;
  const changed=fragment[0]+(fragment[1]==='A'?'B':'A')+fragment.slice(2);
  for (const response of [
    await h.recipient(req({capability:changed}),context),
    await h.recipient(req({capability:fragment,receipt}),context),
    await h.recipient(req({capability:fragment},{from:'https://example.com'}),context),
    await h.recipient(req({capability:fragment},{url:'https://hugslinks.com'}),context),
    await h.recipient(req({capability:fragment},{url:'https://deploy-preview-81--hugslinks-web-build.netlify.app'}),context),
    await makeRecipientPreview({env:{...env,GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET:['whsec','rotated'].join('_')},store:h.store,now:h.now})(req({capability:fragment}),context)
  ]) {
    assert.equal(response.status,404);
    assert.deepEqual(await response.json(),{error:'recipient_preview_unavailable'});
  }
  h.advance(hours-1);
  const bumped=await(await h.checkout(req({receipt}),context)).json();
  assert.equal(bumped.recipientPreview.expiresAt,initial.recipientPreview.expiresAt);
  h.advance(1);
  assert.equal((await h.recipient(req({capability:fragment}),context)).status,404);
  const expired=await(await h.checkout(req({receipt}),context)).json();
  assert.equal(expired.recipientPreview,undefined);
  assert.equal(expired.state,'fulfillment_rehearsal_recorded');
});
test('no card link for other paid selections, and a prior stored Warm row still works without migration',async()=>{
  const h=harness();
  const {receipt}=await(await h.checkout(req({sku:'little-hug',cardId:'thinking-of-you'}),context)).json();
  await h.complete();
  const other=await(await h.checkout(req({receipt}),context)).json();
  assert.equal(other.state,'fulfillment_rehearsal_recorded');
  assert.equal(other.recipientPreview,undefined);
  const knownReceipt='F'.repeat(43);
  const blobKey=receiptKey(origin,knownReceipt);
  h.entries.set(blobKey,{
    schema:1,reference:'DEMO-CAFEBABE1234',sessionHash:'a'.repeat(64),previewOrigin:origin,
    status:'draft_rehearsed_not_submitted',supplier:'printful',
    supplierOrderCreated:false,physicalShipment:false,cardDelivered:false,trackingCreated:false,
    createdAt:new Date(referenceTime-60000).toISOString(),selection:{sku:'warm-hug',cardId:'winter-hug'}
  });
  const old=await(await h.checkout(req({receipt:knownReceipt}),context)).json();
  assert.ok(old.recipientPreview.fragment);
  assert.equal((await h.recipient(req({capability:old.recipientPreview.fragment}),context)).status,200);
  h.entries.delete(blobKey);
  assert.equal((await h.recipient(req({capability:old.recipientPreview.fragment}),context)).status,404);
});
