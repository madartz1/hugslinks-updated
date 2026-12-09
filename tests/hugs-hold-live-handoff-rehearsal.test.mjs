import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {makeStandbyWebhook} from '../netlify/functions/hugs-hold-payment-webhook.mjs';
import {makeComfortPaymentHandoff,comfortPaymentRepository} from '../netlify/functions/_shared/hugs-hold-payment-handoff.mjs';
import {comfortAddress,comfortDigests} from '../netlify/functions/_shared/hugs-hold-owner-checkout.mjs';

const id='432588f9-4def-465c-893b-04927198abae', sessionId='cs_live_fixture', buyer='buyer@example.test';
const bindingKey='1'.repeat(64), pilotKey='2'.repeat(64);
const secret='whsec_fixture01234567890123', tag='hugs-hold-comfort-live-v1';
const baseEnv={HUGS_HOLD_STRIPE_WEBHOOK_SECRET:secret};
const ctx={site:{id:'87e6d732-ba69-413e-a912-35550c6e5106'},deploy:{context:'production'}};
const addr=comfortAddress({name:'Example Receiver',address1:'123 Example St',city:'New York',state_code:'NY',zip:'10001',country_code:'US'});
const binding=comfortDigests(Buffer.from(bindingKey,'hex'),buyer,addr);
const event={object:'event',livemode:true,id:'evt_fixture',type:'checkout.session.completed',data:{object:{id:sessionId,metadata:{integration:tag}}}};
const line={priceId:'price_fixture',unit:3999,quantity:1};
function request(e=event,{unsigned=false}={}){
 const body=JSON.stringify(e), ts=Math.floor(Date.now()/1000);
 const signature=createHmac('sha256',secret).update(ts+'.').update(body).digest('hex');
 return new Request('https://hugslinks.com/.netlify/functions/hugs-hold-payment-webhook',{
  method:'POST',body,headers:{'Content-Type':'application/json',...(!unsigned?{'Stripe-Signature':'t='+ts+',v1='+signature}:{})}});
}

test('live readiness gate signs and acknowledges standby but never connects to Stripe or its order database',async()=>{
 const fail=async()=>assert.fail('no live transport is allowed from standby');
 const run=makeStandbyWebhook({env:baseEnv,liveReceiver:fail});
 assert.deepEqual(await (await run(request(),ctx)).json(),{received:true,mode:'standby',dispatched:false});
 assert.equal((await run(request(event,{unsigned:true}),ctx)).status,400);
 const armed=makeStandbyWebhook({env:{...baseEnv,HUGS_HOLD_PAYMENT_HANDOFF_ENABLED:'true'},liveReceiver:fail});
 for(const e of [{...event,livemode:false},{...event,data:{object:{id:sessionId,metadata:{integration:'other-checkout'}}}}]){
  assert.deepEqual(await (await armed(request(e),ctx)).json(),{received:true,mode:'ignored',dispatched:false});
 }
});

const pgModule=process.env.HUGS_HOLD_PGLITE_MODULE;
test('signed payment fixture causes exactly one set of queued jobs; wrong buyer, other pilot, and retries cannot dispatch',{
 skip:!pgModule?'Set HUGS_HOLD_PGLITE_MODULE to run isolated PostgreSQL integration.':false,
},async()=>{
 const {PGlite}=await import(pgModule),pg=new PGlite();
 try{
  for(const f of ['hugs-hold-orders.sql','hugs-hold-payment-handoff.sql','hugs-hold-queue.sql','hugs-hold-effects.sql','hugs-hold-owner-checkout.sql'])
   await pg.exec(await readFile(new URL('../database/'+f,import.meta.url),'utf8'));
  const sql=async(strings,...params)=>(await pg.query(strings.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),params)).rows;
  await sql`INSERT INTO hugs_hold.orders(id,account_digest,mode,sku,state,merchandise_cents,quote_reference,
    quote_expires_at,shipping_cents,supplier_cost_cents,supplier_shipping_cents,stripe_session_id,stripe_expected_lines,checkout_binding,pilot_key)
    VALUES(${id},${binding.buyer},'live','comfort','awaiting_payment',3999,'fixture-order',now()+interval '1 hour',
     1358,3260,1358,${sessionId},${JSON.stringify([line])}::jsonb,${JSON.stringify(binding)}::jsonb,${pilotKey})`;
  const mockSession={id:sessionId,metadata:{integration:tag},livemode:true,client_reference_id:id,mode:'payment',
   payment_status:'paid',status:'complete',currency:'usd',amount_subtotal:3999,amount_total:5832,
   automatic_tax:{enabled:true,status:'complete'},total_details:{amount_discount:0,amount_shipping:1358,amount_tax:475},
   customer_details:{email:'wrong@example.test'},collected_information:{shipping_details:{
    name:addr.name,address:{line1:addr.address1,line2:addr.address2,city:addr.city,state:addr.state_code,
     postal_code:addr.zip,country:'US'}}}};
  const fakeStripe={checkout:{sessions:{retrieve:async()=>mockSession,listLineItems:async()=>({has_more:false,
   data:[{price:{id:line.priceId,type:'one_time'},currency:'usd',quantity:1,amount_subtotal:3999}]})}}};
  const run=activePilot=>makeStandbyWebhook({env:{...baseEnv,HUGS_HOLD_PAYMENT_HANDOFF_ENABLED:'true'},
   liveReceiver:async()=>{
    const handle=makeComfortPaymentHandoff({...comfortPaymentRepository(sql,{pilotKey:activePilot}),bindingKey,requireBinding:true});
    return e=>handle(e,fakeStripe);
   }});
  assert.equal((await run(pilotKey)(request(),ctx)).status,503);
  mockSession.customer_details.email=buyer;
  assert.equal((await run('3'.repeat(64))(request(),ctx)).status,503);
  assert.equal((await sql`SELECT id FROM hugs_hold.outbox`).length,0);
  assert.deepEqual(await (await run(pilotKey)(request(),ctx)).json(),{received:true,mode:'payment_handoff',dispatched:false});
  assert.deepEqual(await (await run(pilotKey)(request(),ctx)).json(),{received:true,mode:'payment_handoff',dispatched:false});
  assert.deepEqual((await sql`SELECT kind,state FROM hugs_hold.outbox ORDER BY kind`).map(x=>[x.kind,x.state]),
   [['deliver_card','pending'],['fulfill','pending'],['payment_confirmation','pending']]);
  assert.equal((await sql`SELECT * FROM hugs_hold.payment_events`).length,1);
 }finally{await pg.close();}
});
