import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {confirmBundleFromLedger} from '../netlify/function-libs/hugs-bundle-confirm-fulfillment.mjs';
const id='hgb_'+'a'.repeat(32),sessionId='cs_live_sample2',supplierDraftId=1234567;
const destination={country_code:'US',state_code:'NY',address1:'421 8th Avenue',city:'NYC',zip:'10001'};
const order={id,sessionId,supplierDraftId,destination,maxSupplierCents:3500,supplierTotalCents:3163,
 lines:[{variantId:'noodle-tee:black:m',quantity:1}]};
const draft={id:supplierDraftId,external_id:'hgb-'+createHash('sha256').update(id).digest('hex').slice(0,28),
  status:'draft',shipping:'STANDARD',costs:{currency:'USD',total:'31.63'},recipient:destination,
  items:[{sync_variant_id:456,quantity:1}]};
const session={id:sessionId,client_reference_id:id,livemode:true,mode:'payment',status:'complete',payment_status:'paid',
 currency:'usd',amount_total:6056,metadata:{hugslinks_source:'bundle_checkout'},
 payment_intent:{livemode:true,status:'succeeded',latest_charge:{livemode:true,status:'succeeded',paid:true,
 captured:true,refunded:false,amount_refunded:0,disputed:false,currency:'usd',amount:6056}}};
function fixture(){
 let claimed=false, posts=0, records=0;
 const options={enabled:true,order,lookup:async()=>draft,readPayment:async()=>session,
   resolveVariants:async()=>[{sku:'noodle-tee:black:m',quantity:1,syncVariantId:456}],
   confirm:async()=>{posts++;return {...draft,status:'pending'};},
   ledger:{claimConfirmation:async()=>{if(claimed)return false;claimed=true;return true;},
     recordConfirmation:async()=>{records++;}}};
 return {options,stats:()=>({posts,records})};
}
test('confirmation is off by default and never uses a sandbox or unpaid charge',async()=>{
 const f=fixture();
 assert.equal((await confirmBundleFromLedger({resolveVariants:()=>assert.fail()})).status,'disabled');
 for(const patch of [{livemode:false},{payment_status:'unpaid'}]){
  const r=await confirmBundleFromLedger({...f.options,readPayment:async()=>({...session,...patch})});
  assert.equal(r.status,'payment_unavailable');
 }
 assert.equal(f.stats().posts,0);
});
test('concurrent deliveries can confirm a verified supplier draft only once',async()=>{
 const f=fixture();
 const r=await Promise.all([confirmBundleFromLedger(f.options),confirmBundleFromLedger(f.options)]);
 assert.deepEqual(r.map(x=>x.status).sort(),['reconcile_only','supplier_accepted']);
 assert.deepEqual(f.stats(),{posts:1,records:1});
});
test('a lost Printful response is reconciled read-only, never resubmitted',async()=>{
 const f=fixture();
 assert.equal((await confirmBundleFromLedger({...f.options,confirm:async()=>{throw Error('lost response');}})).status,'reconcile_only');
 assert.equal((await confirmBundleFromLedger(f.options)).status,'reconcile_only');
 assert.equal((await confirmBundleFromLedger({...f.options,lookup:async()=>({...draft,status:'pending'})})).status,'supplier_accepted');
 assert.equal(f.stats().posts,0);
});
test('changed variants, charged cost or refunds stop Printful confirmation',async()=>{
 const f=fixture();
 assert.equal((await confirmBundleFromLedger({...f.options,lookup:async()=>({...draft,
  costs:{currency:'USD',total:'31.64'}})})).status,'supplier_mismatch');
 let calls=0;
 const refund=structuredClone(session); refund.payment_intent.latest_charge.amount_refunded=1;
 assert.equal((await confirmBundleFromLedger({...f.options,readPayment:async()=>calls++?refund:session})).status,'payment_unavailable');
 assert.equal(f.stats().posts,0);
});

test('production-shaped storage claims once and only against a matching recorded Printful draft',
 {skip: !process.env.HUGS_TEST_PGLITE},async()=>{
 const {PGlite}=await import(process.env.HUGS_TEST_PGLITE);
 const {readFile}=await import('node:fs/promises');
 const {bundleOrderRepository}=await import('../netlify/function-libs/hugs-bundle-order-repository.mjs');
 const db=new PGlite();
 try{
   await db.exec(await readFile(new URL('../database/hugs-bundle-drafts.sql',import.meta.url),'utf8'));
   const sql=async(strings,...params)=>(await db.query(strings.reduce((s,x,i)=>s+(i?'$'+i:'')+x,''),params)).rows;
   const ledger=bundleOrderRepository(sql);
   await sql`INSERT INTO hugs_bundle.orders (id,stripe_session_id,quoted_order) VALUES (${id},${sessionId},'{}')`;
   assert.equal(await ledger.claimConfirmation(id,supplierDraftId),false);
   const store=ledger.forOrder(id);
   await store.claim(draft.external_id);
   await store.record(draft.external_id,{supplierDraftId,supplierTotalCents:3163});
   assert.equal(await ledger.claimConfirmation(id,supplierDraftId+1),false);
   assert.deepEqual((await Promise.all([ledger.claimConfirmation(id,supplierDraftId),ledger.claimConfirmation(id,supplierDraftId)])).sort(),[false,true]);
   await ledger.recordConfirmation(id,supplierDraftId,'pending');
   await ledger.recordConfirmation(id,supplierDraftId,'fulfilled');
   await assert.rejects(ledger.recordConfirmation(id,supplierDraftId+1,'pending'),/CONFIRMATION_LEDGER_MISMATCH/);
   const confirmations=await sql`SELECT supplier_status FROM hugs_bundle.confirmations`;
   assert.deepEqual(confirmations,[{supplier_status:'pending'}]);
 }finally{await db.close();}
});
