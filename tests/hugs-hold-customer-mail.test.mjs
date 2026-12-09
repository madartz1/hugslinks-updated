import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeComfortCustomerMail} from '../netlify/functions/_shared/hugs-hold-customer-mail.mjs';
import {makeComfortOperations} from '../netlify/functions/_shared/hugs-hold-comfort-operations.mjs';
import {comfortEffects} from '../netlify/functions/_shared/hugs-hold-effects.mjs';
import {makeComfortFreshPayment} from '../netlify/functions/_shared/hugs-hold-fresh-payment.mjs';
import {comfortQueue} from '../netlify/functions/_shared/hugs-hold-queue.mjs';
import {printfulHoldExternalId} from '../netlify/functions/_shared/hugs-hold-printful.mjs';

const id='432588f9-4def-465c-893b-04927198abae', mailId='de4ab44f-0a59-433c-b5ac-056dbae52a98';
const receipt={orderId:id,kind:'payment_confirmation',state:'running',dedupeKey:'paid-v1'};
const card={...receipt,kind:'deliver_card'};
const live={id,mode:'live',sku:'comfort',state:'paid',paymentVerified:true,refunded:false,disputed:false,
 buyerEmail:'buyer@example.test',buyerEmailVerified:true,recipientEmail:'recipient@example.test',cardRecipientVerified:true,
 privateCardUrl:'https://hugslinks.com/app/view-card.html#'+'a'.repeat(32)+'.'+'b'.repeat(64),
 merchandiseCents:3999,shippingCents:1358,taxCents:475,totalCents:5832};
const shipped={...live,state:'shipped',shipment:{id:47,carrier:'USPS',tracking_number:'TRACK-001',
 tracking_url:'https://tools.usps.com/go/TrackConfirmAction?tLabels=TRACK-001',ship_date:'2026-12-08'}};
const ship={...receipt,kind:'shipping_confirmation',dedupeKey:'carrier-47'};
const fail=()=>assert.fail('not authorized to use this dependency');

test('runner and email worker are dark by default',async()=>{
 assert.deepEqual(await makeComfortOperations({sql:fail})(),{state:'disabled'});
 assert.deepEqual(await makeComfortCustomerMail({loadNoticeOrder:fail,send:fail})(receipt),{state:'disabled'});
});

test('receipt and shipment go to verified buyer; the private card goes only to its verified recipient',async()=>{
 const sent=[];
 const run=makeComfortCustomerMail({enabled:true,loadNoticeOrder:async j=>j.kind===ship.kind?shipped:live,
 effects:{claim:async()=> 'claimed',acceptMail:async()=>true},
 send:async(to,body,key)=>{sent.push({to,...body,key});return mailId;}});
 for(const j of [receipt,card,ship])assert.deepEqual(await run(j),{state:'completed'});
 assert.deepEqual(sent.map(x=>x.to),['buyer@example.test','recipient@example.test','buyer@example.test']);
 assert.match(sent[0].text,/Total paid: \$58\.32/);
 assert.doesNotMatch(sent[0].text,/view-card|recipient@example/);
 assert.match(sent[1].text,/view-card/);
 assert.match(sent[2].text,/tools\.usps\.com/);
 assert.equal(new Set(sent.map(x=>x.key)).size,3);
});

test('bad payment, bad recipient, untrusted URLs, and guessed shipment IDs do not reserve or send',async()=>{
 const cases=[[receipt,{...live,mode:'test'}],[receipt,{...live,refunded:true}],
  [receipt,{...live,disputed:true}],[receipt,{...live,totalCents:5833}],[card,{...live,cardRecipientVerified:false}],
  [card,{...live,privateCardUrl:live.privateCardUrl.replace('hugslinks.com','example.test')}],
  [{...ship,dedupeKey:'carrier-48'},shipped],[ship,{...shipped,shipment:{...shipped.shipment,tracking_url:'https://example.test/track'}}]];
 for(const [job,order] of cases){
  const run=makeComfortCustomerMail({enabled:true,loadNoticeOrder:async()=>order,effects:{claim:fail},send:fail});
  assert.deepEqual(await run(job),{state:'needs_review',reason:'notice_data_unverified'});
 }
});

test('unknown mail outcome is held and not sent twice',async()=>{
 let claim='claimed',n=0;
 const run=makeComfortCustomerMail({enabled:true,loadNoticeOrder:async()=>live,
  effects:{claim:async()=>{const x=claim;claim='reconcile';return x;},acceptMail:fail},
  send:async()=>{n++;throw Error('response lost');}});
 assert.deepEqual(await run(receipt),{state:'reconcile',reason:'mail_outcome_unverified'});
 assert.deepEqual(await run(receipt),{state:'needs_review',reason:'mail_effect_requires_review'});
 assert.equal(n,1);
});

const pgModule=process.env.HUGS_HOLD_PGLITE_MODULE;
test('Postgres: paid-only leases reserve each vendor effect once and record supplier and email outcomes',{
 skip:!pgModule?'Set HUGS_HOLD_PGLITE_MODULE to run isolated PostgreSQL integration.':false,
},async()=>{
 const {PGlite}=await import(pgModule);
 const pg=new PGlite();
 try{
  for(const f of ['hugs-hold-orders.sql','hugs-hold-payment-handoff.sql','hugs-hold-queue.sql','hugs-hold-effects.sql','hugs-hold-effects.sql'])
   await pg.exec(await readFile(new URL('../database/'+f,import.meta.url),'utf8'));
  const sql=async(strings,...params)=>(await pg.query(strings.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),params)).rows;
  await sql`INSERT INTO hugs_hold.orders(id,account_digest,mode,sku,state,merchandise_cents,quote_reference,
    quote_expires_at,shipping_cents,supplier_cost_cents,supplier_shipping_cents,stripe_session_id,tax_cents,paid_at)
    VALUES(${id},repeat('a',64),'live','comfort','paid',3999,'fixture-quote',now()+interval '1 hour',1358,3400,1358,'cs_live_fixture',475,now())`;
  await sql`INSERT INTO hugs_hold.outbox(order_id,kind,dedupe_key) VALUES(${id},'fulfill','paid-v1')`;
  const queue=comfortQueue(sql,{mode:'live'}), effects=comfortEffects(sql), ext=printfulHoldExternalId(id);
  const job=await queue.claim();
  assert.equal(await effects.claim(job,'supplier_draft',ext),'denied');
  await sql`INSERT INTO hugs_hold.payment_events(stripe_event_id,order_id) VALUES('evt_fixture',${id})`;
  assert.equal(await effects.claim({...job,lease:mailId},'supplier_confirm',ext),'denied');
  assert.equal(await effects.claim(job,'supplier_confirm',ext.replace(/.$/,'z')),'denied');
  assert.equal(await effects.recordFulfillment(job,{orderId:id,externalId:ext,supplierOrderId:456}),false);
  assert.deepEqual((await Promise.all([effects.claim(job,'supplier_draft',ext),effects.claim(job,'supplier_draft',ext)])).sort(),
    ['claimed','reconcile']);
  assert.equal(await effects.claim(job,'supplier_confirm',ext),'claimed');
  assert.equal(await effects.recordFulfillment(job,{orderId:id,externalId:ext,supplierOrderId:456}),true);
  assert.equal(await effects.recordFulfillment(job,{orderId:id,externalId:ext,supplierOrderId:456}),true);
  assert.equal(await effects.recordFulfillment(job,{orderId:id,externalId:ext,supplierOrderId:457}),false);
  await sql`INSERT INTO hugs_hold.outbox(order_id,kind,dedupe_key) VALUES(${id},'payment_confirmation','paid-v1')`;
  const mailJob=await queue.claim(), sendOk=[];
  const deliver=makeComfortCustomerMail({enabled:true,effects,loadNoticeOrder:async()=>({...live,state:'in_fulfillment'}),
   send:async(...args)=>{sendOk.push(args);return mailId;}});
  assert.deepEqual(await deliver(mailJob),{state:'completed'});
  assert.deepEqual(await deliver(mailJob),{state:'completed'});
  assert.equal(sendOk.length,1);
  assert.equal(await effects.claim(mailJob,'payment_confirmation','paid-v1'),'accepted');
 }finally{await pg.close();}
});

test('isolated paid order runs through Printful draft, confirmation and both customer emails without duplicate effects',{
 skip:!pgModule?'Set HUGS_HOLD_PGLITE_MODULE to run isolated PostgreSQL integration.':false,
},async()=>{
 const {PGlite}=await import(pgModule), pg=new PGlite();
 try{
  for(const f of ['hugs-hold-orders.sql','hugs-hold-payment-handoff.sql','hugs-hold-queue.sql','hugs-hold-effects.sql'])
   await pg.exec(await readFile(new URL('../database/'+f,import.meta.url),'utf8'));
  const sql=async(strings,...params)=>(await pg.query(strings.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),params)).rows;
  await sql`INSERT INTO hugs_hold.orders(id,account_digest,mode,sku,state,merchandise_cents,quote_reference,
    quote_expires_at,shipping_cents,supplier_cost_cents,supplier_shipping_cents,stripe_session_id,tax_cents,paid_at)
    VALUES(${id},repeat('a',64),'live','comfort','paid',3999,'fixture-quote',now()+interval '1 hour',1358,3400,1358,'cs_live_fixture',475,now())`;
  await sql`INSERT INTO hugs_hold.payment_events(stripe_event_id,order_id) VALUES('evt_fixture',${id})`;
  await sql`INSERT INTO hugs_hold.outbox(order_id,kind,dedupe_key)
   VALUES(${id},'fulfill','paid-v1'),(${id},'payment_confirmation','paid-v1'),(${id},'deliver_card','paid-v1')`;
  const recipient={name:'Example Gift',address1:'100 Example St',city:'New York',state_code:'NY',country_code:'US',zip:'10001'};
  const lines=[{catalogVariantId:20425,syncVariantId:201,quantity:1,mappingVerified:true},
   {catalogVariantId:1320,syncVariantId:202,quantity:1,mappingVerified:true}];
  const ext=printfulHoldExternalId(id), costs={currency:'USD',total:'46.18',subtotal:'32.60',shipping:'13.58'};
  const fixture={id:901,external_id:ext,shipping:'STANDARD',recipient,costs,
   items:lines.map(l=>({sync_variant_id:l.syncVariantId,variant_id:l.catalogVariantId,quantity:1}))};
  const order={...live,recipient,lines,fulfillmentAllowed:true,maxSupplierCostCents:4700,shipping:'STANDARD'};
  let printState=null,drafts=0,confirms=0;
  const reply=x=>Response.json({code:200,result:x});
  const res=[];
  const run=makeComfortOperations({sql,enableRunner:true,enableSupplier:true,enableMail:true,
   stripe:fixtureStripe(),
   loadPaidOrder:async x=>x===id?order:null,
   loadNoticeOrder:async j=>({...live,state:'in_fulfillment'}),
   authorizeSupplier:async(input,phase)=>{
    assert.equal(input.orderId,id); assert.ok(['draft','confirm'].includes(phase));
    return {verified:true,livemode:true,paid:true,refunded:false,disputed:false,orderId:id,currency:'USD',
     maxSupplierCostCents:4700,fulfillmentAllowed:true};
   },
   printful:{token:'fixture-token-not-real',storeId:900,fetch:async(url,req)=>{
    const u=new URL(url);assert.equal(u.origin,'https://api.printful.com');
    const p=u.pathname;
    if(p==='/orders/@'+ext)return printState?reply({...fixture,status:printState}):Response.json({code:404},{status:404});
    if(p==='/orders/estimate-costs')return reply({costs});
    if(p.startsWith('/store/variants/')){
     const l=lines.find(x=>p.endsWith('/'+x.syncVariantId));assert.ok(l);
     return reply({sync_variant:{id:l.syncVariantId,variant_id:l.catalogVariantId,availability_status:'active',is_ignored:false}});
    }
    if(p==='/orders'&&u.searchParams.get('confirm')==='false'){assert.equal(printState,null);drafts++;printState='draft';return reply({...fixture,status:printState});}
    if(p==='/orders/901/confirm'){assert.equal(printState,'draft');confirms++;printState='pending';return reply({...fixture,status:printState});}
    assert.fail('unexpected supplier call');
   }},
   send:async(to,content,key)=>{res.push({to,key});return mailId;}
  });
  assert.deepEqual(await run(),{state:'completed',kind:'fulfill'});
  assert.deepEqual(await run(),{state:'completed',kind:'payment_confirmation'});
  assert.deepEqual(await run(),{state:'completed',kind:'deliver_card'});
  assert.deepEqual(await run(),{state:'empty'});
  assert.deepEqual([drafts,confirms,res.length],[1,1,2]);
  assert.deepEqual(res.map(x=>x.to),['buyer@example.test','recipient@example.test']);
  const [saved]=await sql`SELECT state,supplier_order_id::int AS n FROM hugs_hold.orders WHERE id=${id}`;
  assert.deepEqual(saved,{state:'in_fulfillment',n:901});
 }finally{await pg.close();}
});

function fixtureStripe({session={},intent={},charge={},refunds={}}={}){
 return {checkout:{sessions:{retrieve:async()=>({id:'cs_live_fixture',livemode:true,mode:'payment',status:'complete',
  payment_status:'paid',currency:'usd',amount_total:5832,client_reference_id:id,metadata:{integration:'hugs-hold-comfort-live-v1'},
  payment_intent:'pi_fixture',...session})}},
  paymentIntents:{retrieve:async()=>({id:'pi_fixture',livemode:true,status:'succeeded',currency:'usd',amount:5832,amount_received:5832,latest_charge:'ch_fixture',...intent})},
  charges:{retrieve:async()=>({id:'ch_fixture',livemode:true,payment_intent:'pi_fixture',currency:'usd',status:'succeeded',paid:true,
    captured:true,amount:5832,amount_captured:5832,refunded:false,amount_refunded:0,disputed:false,...charge})},
  refunds:{list:async({charge})=>{assert.equal(charge,'ch_fixture');return {has_more:false,data:[],...refunds};}}};
}

test('fresh Stripe proof holds authorization-only, mismatched, disputed, partially refunded and pending-refund payments',async()=>{
 const sql=async()=>[{session:'cs_live_fixture',total:5832}];
 assert.equal(await makeComfortFreshPayment({sql,stripe:fixtureStripe()})(id),true);
 for(const data of [{session:{livemode:false}},{session:{client_reference_id:mailId}},
     {intent:{amount_received:5800}},{charge:{captured:false}},{charge:{disputed:true}},
     {charge:{amount_refunded:1}},{refunds:{data:[{status:'pending'}]}}]){
  assert.equal(await makeComfortFreshPayment({sql,stripe:fixtureStripe(data)})(id),false);
 }
 assert.equal(await makeComfortFreshPayment({sql:async()=>[],stripe:{checkout:{sessions:{retrieve:fail}}}})(id),false);
});
