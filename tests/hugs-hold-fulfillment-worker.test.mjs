import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeComfortFulfillmentWorker} from '../netlify/functions/_shared/hugs-hold-fulfillment-worker.mjs';
import {printfulHoldExternalId} from '../netlify/functions/_shared/hugs-hold-printful.mjs';

const id='606277d3-45d7-48a0-9b3d-62640d4928c3';
const externalId=printfulHoldExternalId(id);
const order={id,sku:'comfort',mode:'live',state:'paid',paymentVerified:true,refunded:false,disputed:false,fulfillmentAllowed:true,
 merchandiseCents:3999,recipient:{country_code:'US'},shipping:'STANDARD',maxSupplierCostCents:4900,
 lines:[{catalogVariantId:20425,syncVariantId:202,quantity:1,mappingVerified:true},{catalogVariantId:1320,syncVariantId:303,quantity:1,mappingVerified:true}]};
const job={orderId:id,kind:'fulfill',state:'running'};
function build({actual=order,liveWrites=false,quote=4793,draft={id:20,externalId,status:'draft'},confirm={id:20,externalId,status:'pending'},saved=true}={}){
 const calls=[];
 const run=makeComfortFulfillmentWorker({liveWrites,loadPaidOrder:async()=>actual,adapter:{
   quote:async()=>{calls.push('quote');return {currency:'USD',totalCents:quote};},
   prepareDraft:async()=>{calls.push('draft');return draft;},
   confirmDraft:async()=>{calls.push('confirm');if(confirm instanceof Error)throw confirm;return confirm;}
 },recordFulfillment:async(x)=>{calls.push(x);return saved;}});
 return {calls,run:(j=job)=>run(j)};
}
test('default is quote-only and rejects an unclaimed job, wrong package, sandbox or refunded payment',async()=>{
 const f=build();
 assert.deepEqual(await f.run(),{state:'dry_run',supplierCostCents:4793});
 assert.equal((await f.run({...job,state:'pending'})).state,'ignored');
 assert.deepEqual(f.calls,['quote']);
 for(const actual of [{...order,refunded:true},{...order,disputed:true},{...order,paymentVerified:false},{...order,mode:'test'},
     {...order,lines:[{...order.lines[0]}, {...order.lines[1],catalogVariantId:20426}]}]){
   const g=build({actual,liveWrites:true});
   assert.equal((await g.run()).state,'needs_review');
   assert.deepEqual(g.calls,[]);
 }
});
test('recent quote above cap prevents all supplier writes',async()=>{
 const f=build({quote:4910,liveWrites:true});
 assert.deepEqual(await f.run(),{state:'needs_review',reason:'supplier_quote_over_cap'});
 assert.deepEqual(f.calls,['quote']);
});
test('a confirmed supplier record persists once and replays never confirm it again',async()=>{
 const f=build({liveWrites:true});
 assert.equal((await f.run()).state,'completed');
 assert.deepEqual(f.calls,['quote','draft','confirm',{orderId:id,externalId,supplierOrderId:20}]);
 const g=build({liveWrites:true,draft:{id:20,externalId,status:'pending'}});
 assert.equal((await g.run()).state,'completed');
 assert.deepEqual(g.calls,['quote','draft',{orderId:id,externalId,supplierOrderId:20}]);
});
test('an uncertain supplier response or ledger failure is marked for reconciliation',async()=>{
 const f=build({liveWrites:true,confirm:Error('ambiguous')});
 assert.equal((await f.run()).state,'reconcile');
 assert.deepEqual(f.calls,['quote','draft','confirm']);
 const g=build({liveWrites:true,saved:false});
 assert.deepEqual(await g.run(),{state:'reconcile',reason:'supplier_confirmed_ledger_pending'});
 const h=build({liveWrites:true,draft:{id:20,externalId:'wrong',status:'draft'}});
 assert.equal((await h.run()).state,'needs_review');
 assert.deepEqual(h.calls,['quote','draft']);
});
