import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,timingSafeEqual} from 'node:crypto';
import { makeCheckout } from '../netlify/functions/gift-stack-stripe-checkout.mjs';
import { makeWebhook } from '../netlify/functions/gift-stack-stripe-webhook.mjs';
import { makeAdminGiftRehearsals } from '../netlify/functions/admin-gift-stack-rehearsals.mjs';
import { openRecipientCapability } from '../netlify/functions/_gift-stack/recipient-preview.mjs';
import { SITE_ID,quote,rehearsalPrefix } from '../netlify/functions/_gift-stack/stripe.mjs';

const origin='https://deploy-preview-80--hugslinks-web-build.netlify.app';
const context={site:{id:SITE_ID}};
const env={CONTEXT:'deploy-preview',GIFT_STRIPE_SANDBOX_ORIGIN:origin,
  GIFT_STRIPE_SANDBOX_KEY:['rk','test','fixture'].join('_'),GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET:['whsec','fixture'].join('_')};
const valid={sku:'warm-hug',size:'M',cardId:'winter-hug',attemptId:'1d20d060-c041-4d6c-a640-52742601986c'};
function req(body,headers={}) {
  return new Request(origin+'/request',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
}
function harness() {
  const attempts=[],records=new Map();
  const store=()=>({
    setJSON:async(k,v,options)=>{
      assert.deepEqual(options,{onlyIfNew:true});
      if (!records.has(k)) records.set(k,structuredClone(v));
    },
    get:async(k,options)=>{assert.equal(options.type,'json');return records.get(k)??null;},
    async *list({prefix,paginate}) {
      assert.equal(paginate,true);
      yield {blobs:[...records.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))};
    }
  });
  const sig=body=>'t=1,v1='+createHmac('sha256',env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET).update('1.'+body).digest('hex');
  const client=()=>({
    checkout:{sessions:{create:async(params,options)=>{
      attempts.push({params,options});
      return {livemode:false,url:'https://checkout.stripe.com/c/pay/cs_fixture'};
    }}},
    webhooks:{constructEvent:(raw,signature,secret,tolerance)=>{
      assert.equal(secret,env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET);
      assert.equal(tolerance,300);
      const expected=sig(raw.toString());
      if (expected.length!==signature.length || !timingSafeEqual(Buffer.from(expected),Buffer.from(signature))) throw new Error('bad signature');
      return JSON.parse(raw);
    }}
  });
  const checkout=makeCheckout({env,client,store});
  const webhook=makeWebhook({env,client,store,now:()=>1000});
  function callWebhook(event,signature=sig(JSON.stringify(event))) {
    return webhook(req(event,{'stripe-signature':signature}),context);
  }
  function event(metadata,session={},type='checkout.session.completed') {
    return {type,livemode:false,data:{object:{id:'cs_test_fixture',livemode:false,mode:'payment',
      payment_status:'paid',currency:'usd',amount_total:quote(metadata.sku).total,metadata,...session}}};
  }
  return {checkout,webhook,callWebhook,attempts,records,event,client,store};
}
test('selected catalog variants and card reach Stripe; unsupported or incomplete selections never create a session',async()=>{
  const {checkout,attempts}=harness();
  for (const body of [{...valid,size:'7XL'},{...valid,size:undefined},{...valid,cardId:'encouragement'},
    {sku:'carry-a-hug',cardId:'winter-hug',phoneModel:'iphone-15'}, {...valid,phoneModel:'iphone-15'}])
    assert.equal((await checkout(req(body),context)).status,422);
  assert.equal(attempts.length,0);
  const result=await (await checkout(req(valid),context)).json();
  const retried=await (await checkout(req(valid),context)).json();
  assert.deepEqual(attempts[0],attempts[1]);
  assert.equal(result.receipt,retried.receipt);
  assert.match(result.receipt,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(attempts[0].params.metadata.variant_ids,'4012,1320');
  assert.equal(attempts[0].params.metadata.card_id,'winter-hug');
  assert.equal(attempts[0].params.metadata.receipt,result.receipt);
  assert.ok(!attempts[0].params.success_url.includes(result.receipt));
});
test('only signed paid events atomically record one rehearsal and reveal sanitized verification by opaque receipt',async()=>{
  const {checkout,callWebhook,attempts,records,event}=harness();
  const {receipt}=await(await checkout(req(valid),context)).json();
  const {params:{metadata}}=attempts[0];
  const find=()=>checkout(req({receipt}),context);
  assert.equal((await find()).status,202);
  assert.equal((await callWebhook(event(metadata),'fake')).status,400);
  assert.equal((await callWebhook(event(metadata,{payment_status:'unpaid'}))).status,200);
  assert.equal((await callWebhook(event(metadata,{},'checkout.session.async_payment_failed'))).status,200);
  assert.equal((await callWebhook(event({...metadata,variant_ids:'9999'}))).status,400);
  assert.equal(records.size,0);
  const bait={customer_details:{email:'ignore-payer@example.invalid',address:{line1:'ignore-address'}},
    customer_email:'ignore-payer@example.invalid',receipt_url:'https://example.invalid/never-copy'};
  const confirmations=await Promise.all([callWebhook(event({...metadata,recipient_email:'ignore-recipient@example.invalid'},bait)),
    callWebhook(event(metadata,bait,'checkout.session.async_payment_succeeded'))]);
  for (const confirmation of confirmations) assert.equal(confirmation.status,200);
  assert.equal(records.size,1);
  const record=records.values().next().value;
  assert.deepEqual(record.selection.items,[{key:'tee',variantId:4012,quantity:1},{key:'mug',variantId:1320,quantity:1}]);
  assert.equal(record.supplierOrderCreated,false);
  assert.equal(record.cardDelivered,false);
  assert.equal(record.physicalShipment,false);
  const sink=record.confirmationSink;
  assert.equal(sink.mode,'sandbox_no_network');
  assert.equal(sink.messagesSent,false);
  assert.deepEqual(Object.keys(sink.messages),['sender','recipient']);
  assert.equal(sink.messages.sender.state,'not_sent');
  assert.equal(sink.messages.recipient.state,'not_sent');
  assert.match(sink.messages.sender.body[0],/verified for Warm HUG/);
  assert.equal(sink.messages.recipient.link.path,'/app/winter-hug.html');
  assert.doesNotMatch(JSON.stringify(sink),/ignore-|example\.invalid|receipt_url|cs_test_fixture/);
  assert.doesNotMatch(JSON.stringify(sink.messages.recipient),/reference|payment|Stripe|\$|amount|payer/i);
  assert.equal(JSON.stringify(record).includes(receipt),false);
  const listed=await (await find()).json();
  assert.match(listed.rehearsalReference,/^DEMO-[A-F0-9]{12}$/);
  assert.equal(listed.state,'fulfillment_rehearsal_recorded');
  assert.equal(listed.physicalShipment,false);
  assert.equal(listed.sandboxConfirmationCount,2);
  assert.equal(listed.messagesSent,false);
  assert(!JSON.stringify(listed).includes('/app/winter-hug.html'));
  assert(!Object.hasOwn(listed,'confirmations'));
  assert.equal(Object.hasOwn(listed,'selection'),false);
  assert.equal((await checkout(req({receipt},{origin:'https://example.com'}),context)).status,403);
  assert.equal((await callWebhook(event(metadata,{id:'cs_test_other'}))).status,503);
  assert.equal(records.size,1);
});
test('durability failures retry and historical signed events still verify without writing',async()=>{
  const {checkout,callWebhook,attempts,records,event,client}=harness();
  await checkout(req(valid),context);
  const {params:{metadata}}=attempts[0];
  const old={integration:metadata.integration,sku:metadata.sku,preview_origin:metadata.preview_origin};
  const legacy=await (await callWebhook(event(old))).json();
  assert.equal(legacy.state,'sandbox_payment_verified');
  assert.equal(records.size,0);
  const failure=makeWebhook({env,client,store:()=>{throw new Error('unavailable');}});
  const body=event(metadata);
  const sig='t=1,v1='+createHmac('sha256',env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET).update('1.'+JSON.stringify(body)).digest('hex');
  const response=await failure(req(body,{'stripe-signature':sig}),context);
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,'rehearsal_persistence_failed');
});

test('capture is owner-only, Warm/Winter only, and absent for historical records',async()=>{
  const {checkout,callWebhook,attempts,records,event,store}=harness();
  await checkout(req(valid),context);
  await callWebhook(event(attempts[0].params.metadata));
  await checkout(req({...valid,sku:'little-hug',size:undefined}),context);
  await callWebhook(event(attempts[1].params.metadata,{id:'cs_test_fixtureother'}));
  assert.equal(records.size,2);
  assert.equal([...records.values()].filter(row=>row.confirmationSink).length,1);
  const prefix=rehearsalPrefix(origin);
  let clock=2000;
  const admin=makeAdminGiftRehearsals({open:async()=>({store:store(),prefix}),
    token:()=> 'mock-owner-token',loadTracking:async()=>()=>null,env,now:()=>clock});
  const adminCtx={site:{id:SITE_ID},deploy:{context:'deploy-preview'}};
  assert.equal((await admin(new Request(origin+'/admin'),adminCtx)).status,401);
  const adminRequest=()=>new Request(origin+'/admin',{headers:{authorization:'Bearer mock-owner-token'}});
  const {records:projected}=await (await admin(adminRequest(),adminCtx)).json();
  assert.equal(projected.find(row=>row.packageId==='warm-hug').confirmationMode,'sandbox_no_network');
  const recipient=projected.find(row=>row.packageId==='warm-hug').confirmations.recipient;
  assert.equal(recipient.link.kind,'private-card');
  const link=new URL(recipient.link.path,origin);
  assert.equal(link.pathname,'/app/gift-stack-recipient.html');
  assert.equal(link.search,'');
  const fragment=new URLSearchParams(link.hash.slice(1)).get('gift');
  const decoded=openRecipientCapability({origin,webhookSecret:env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET},fragment,clock);
  assert(records.has(decoded.blobKey));
  assert(!JSON.stringify([...records.values()]).includes(fragment));
  clock=1000+24*60*60*1000;
  const expired=(await (await admin(adminRequest(),adminCtx)).json()).records.find(row=>row.packageId==='warm-hug');
  assert(!Object.hasOwn(expired.confirmations.recipient,'link'));
  assert(!Object.hasOwn(projected.find(row=>row.packageId==='little-hug'),'confirmationMode'));
  delete [...records.values()].find(row=>row.selection.sku==='warm-hug').confirmationSink;
  const {records:legacy}=await (await admin(adminRequest(),adminCtx)).json();
  assert(!Object.hasOwn(legacy.find(row=>row.packageId==='warm-hug'),'confirmationMode'));
});
