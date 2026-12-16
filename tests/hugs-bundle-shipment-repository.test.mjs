import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reconcileBundleShipments} from '../netlify/function-libs/hugs-bundle-shipment-repository.mjs';
const externalId='hgb-'+'1'.repeat(28);
const packageA={id:601,carrier:'USPS',tracking_number:'SAMPLE-BUNDLE-TEE'};
const packageB={id:602,carrier:'UPS',tracking_number:'SAMPLE-BUNDLE-MUG'};
const order={id:105,external_id:externalId,status:'partial',shipments:[packageA]};
test('does not accept unrelated supplier orders or untracked packages', async () => {
 const db=async(strings)=>{
  assert.match(strings.join(' '),/SELECT supplier_draft_id/);
  return [{supplier_draft_id:105}];
 };
 const run=lookup=>reconcileBundleShipments({sql:db,externalId,lookup});
 await assert.rejects(run(async()=>({...order,id:106})),/Supplier order mismatch/);
 await assert.rejects(run(async()=>({...order,shipments:[{...packageA,tracking_number:''}]})),/Invalid supplier shipment/);
 await assert.rejects(run(async()=>({...order,shipments:[packageA,packageA]})),/Invalid supplier shipment/);
 assert.deepEqual(await run(async()=>({...order,status:'draft',shipments:[]})),{status:'awaiting_shipment',inserted:0});
});
const engine=process.env.HUGS_TEST_PGLITE;
test('first package, second package, and replay reconcile separately against the real schema', {skip:!engine},async()=>{
 const {PGlite}=await import(engine);
 const db=new PGlite();
 try{
  await db.exec(await readFile(new URL('../database/hugs-bundle-drafts.sql',import.meta.url),'utf8'));
  const sql=async(strings,...params)=>(await db.query(strings.reduce((s,x,i)=>s+(i?'$'+i:'')+x,''),params)).rows;
  await db.exec("INSERT INTO hugs_bundle.orders(id,stripe_session_id,quoted_order) VALUES ('hgb_sample_order','cs_live_fixture','{}')");
  await sql`INSERT INTO hugs_bundle.drafts(external_id,order_id,supplier_draft_id,supplier_total_cents,recorded_at)
    VALUES (${externalId},'hgb_sample_order',105,3163,now())`;
  const run=value=>reconcileBundleShipments({externalId,sql,lookup:async ref=>{assert.equal(ref,externalId);return value;}});
  assert.equal((await run(order)).inserted,1);
  const both={...order,status:'fulfilled',shipments:[packageA,packageB]};
  assert.equal((await run(both)).inserted,1);
  assert.equal((await run(both)).inserted,0);
  assert.equal((await run(order)).inserted,0);
  const items=await sql`SELECT carrier,tracking_number FROM hugs_bundle.shipments ORDER BY shipment_id`;
  assert.deepEqual(items,[{carrier:'USPS',tracking_number:'SAMPLE-BUNDLE-TEE'},{carrier:'UPS',tracking_number:'SAMPLE-BUNDLE-MUG'}]);
 }finally{await db.close();}
});
