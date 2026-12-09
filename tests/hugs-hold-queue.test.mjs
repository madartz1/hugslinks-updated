import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeComfortQueueRunner,comfortQueue} from '../netlify/functions/_shared/hugs-hold-queue.mjs';
import {makeComfortTrackingWorker} from '../netlify/functions/_shared/hugs-hold-tracking-worker.mjs';
import {normalizeHoldShipments,printfulHoldExternalId} from '../netlify/functions/_shared/hugs-hold-printful.mjs';

test('the runner will not even query or touch the live queue unless explicitly armed',async()=>{
 const run=makeComfortQueueRunner({queue:{mode:'live',claim:()=>assert.fail(),flagExpired:()=>assert.fail()}});
 assert.deepEqual(await run(),{state:'disabled'});
});
test('uncertain job effects are held rather than retried automatically',async()=>{
 const job={kind:'fulfill'};
 let final;
 const run=makeComfortQueueRunner({queue:{mode:'test',claim:async()=>job,flagExpired:async()=>{},close:async(j,outcome)=>{assert.equal(j,job);final=outcome;return true;}},
   handlers:{fulfill:async()=>{throw Error('unknown response');}}});
 assert.deepEqual(await run(),{state:'needs_review',kind:'fulfill'});
 assert.equal(final.reason,'handler_outcome_unverified');
});

const pgModule=process.env.HUGS_HOLD_PGLITE_MODULE;
test('PostgreSQL: a paid test order drains once, ambiguous leases hold, and carrier notices do not duplicate',{
 skip:!pgModule?'Set HUGS_HOLD_PGLITE_MODULE to run isolated PostgreSQL integration.':false,
},async()=>{
 const {PGlite}=await import(pgModule);
 const pg=new PGlite();
 try{
  for(const file of ['hugs-hold-orders.sql','hugs-hold-payment-handoff.sql','hugs-hold-queue.sql','hugs-hold-queue.sql'])
    await pg.exec(await readFile(new URL('../database/'+file,import.meta.url),'utf8'));
  const sql=async(strings,...params)=>(await pg.query(strings.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),params)).rows;
  const testOrder='555e00af-8c92-4790-954d-c1c8ea913d32', liveFixture='432588f9-4def-465c-893b-04927198abae';
  const ext=printfulHoldExternalId(liveFixture);
  async function seed(id,mode,state,sid,provider){
   await sql`INSERT INTO hugs_hold.orders(id,account_digest,mode,sku,state,merchandise_cents,quote_reference,
      quote_expires_at,shipping_cents,supplier_cost_cents,supplier_shipping_cents,stripe_session_id,tax_cents,paid_at,supplier_external_id)
    VALUES(${id},repeat('a',64),${mode},'comfort',${state},3999,'fixture-quote',now()+interval '1 hour',1358,3400,1358,${sid},475,now(),${provider})`;
  }
  await seed(testOrder,'test','paid','cs_test_fixture',null);
  await seed(liveFixture,'live','in_fulfillment','cs_live_fixture',ext);
  await sql`INSERT INTO hugs_hold.outbox(order_id,kind,dedupe_key) VALUES
   (${testOrder},'fulfill','test'),(${testOrder},'deliver_card','test'),(${testOrder},'payment_confirmation','test'),
   (${liveFixture},'deliver_card','fixture')`;
  const q=comfortQueue(sql), worked=[];
  const effect=async job=>{ assert.equal(job.orderId,testOrder); worked.push(job.kind); return {state:'dry_run'}; };
  const run=makeComfortQueueRunner({queue:q,handlers:{fulfill:effect,deliver_card:effect,payment_confirmation:effect}});
  await Promise.all([run(),run(),run(),run()]);
  assert.deepEqual(worked.sort(),['deliver_card','fulfill','payment_confirmation']);
  assert.deepEqual(await run(),{state:'empty'});
  const [s]=await sql`SELECT count(*)::int AS n FROM hugs_hold.outbox WHERE order_id = ${testOrder} AND state = 'done'`;
  assert.equal(s.n,3);
  const [live]=await sql`SELECT state FROM hugs_hold.outbox WHERE order_id = ${liveFixture}`;
  assert.equal(live.state,'pending');

  await sql`INSERT INTO hugs_hold.outbox(order_id,kind,dedupe_key) VALUES (${testOrder},'fulfill','expired')`;
  const lease=await q.claim();
  await sql`UPDATE hugs_hold.outbox SET locked_until = now()-interval '1 second' WHERE id = ${lease.id}`;
  assert.equal(await q.close(lease,{state:'completed'}),false);
  assert.equal(await q.flagExpired(),1);
  assert.equal(await q.claim(),null);

  const liveQ=comfortQueue(sql,{mode:'live'});
  const shipping={id:47,carrier:'USPS',tracking_number:'TRACK-001',tracking_url:'https://tools.usps.com/go/TrackConfirmAction?tLabels=TRACK-001',ship_date:'2026-12-08'};
  assert.equal(await q.recordTracking(liveFixture,ext,[shipping]),0);
  assert.equal(await liveQ.recordTracking(liveFixture,'HH'+'b'.repeat(30),[shipping]),0);
  assert.equal(await liveQ.recordTracking(liveFixture,ext,[{...shipping,tracking_url:'https://example.invalid/xyz'}]),0);
  let shipments=normalizeHoldShipments([shipping]);
  const sync=makeComfortTrackingWorker({enabled:true,queue:liveQ,
   loadOrder:async()=>({id:liveFixture,mode:'live',sku:'comfort',state:'in_fulfillment',supplierExternalId:ext}),
   adapter:{tracking:async()=>({id:501,externalId:ext,status:'partial',shipments})}});
  assert.deepEqual(await sync(liveFixture),{state:'checked',shipmentsAdded:1});
  assert.deepEqual(await sync(liveFixture),{state:'checked',shipmentsAdded:0});
  shipments=normalizeHoldShipments([shipping,{...shipping,id:48,tracking_number:'TRACK-002'}]);
  assert.deepEqual(await sync(liveFixture),{state:'checked',shipmentsAdded:1});
  const [tracked]=await sql`SELECT state,(SELECT count(*)::int FROM hugs_hold.shipments WHERE order_id = ${liveFixture}) AS n,
    (SELECT count(*)::int FROM hugs_hold.outbox WHERE order_id = ${liveFixture} AND kind='shipping_confirmation') AS notices
     FROM hugs_hold.orders WHERE id = ${liveFixture}`;
  assert.deepEqual(tracked,{state:'shipped',n:2,notices:2});
 }finally{await pg.close();}
});
