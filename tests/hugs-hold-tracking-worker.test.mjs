import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeComfortTrackingWorker} from '../netlify/functions/_shared/hugs-hold-tracking-worker.mjs';
import {normalizeHoldShipments,printfulHoldExternalId} from '../netlify/functions/_shared/hugs-hold-printful.mjs';

const id='432588f9-4def-465c-893b-04927198abae',ext=printfulHoldExternalId(id);
const order={id,sku:'comfort',mode:'live',state:'in_fulfillment',supplierExternalId:ext};
const raw={id:47,carrier:'USPS',tracking_number:'TRACK-001',tracking_url:'https://tools.usps.com/go/TrackConfirmAction?tLabels=TRACK-001',ship_date:'2026-12-08'};
const provider={id:801,externalId:ext,status:'partial',shipments:normalizeHoldShipments([raw])};
const refuse=async()=>assert.fail('unexpected side effect');
const options={enabled:true,loadOrder:async()=>order,adapter:{tracking:async()=>provider,prepareDraft:refuse,confirmDraft:refuse},queue:{mode:'live',recordTracking:refuse}};

test('tracking cannot access storage or Printful when disabled or in test mode',async()=>{
 assert.deepEqual(await makeComfortTrackingWorker({...options,enabled:false,loadOrder:refuse})(id),{state:'disabled'});
 assert.deepEqual(await makeComfortTrackingWorker({...options,loadOrder:refuse,queue:{mode:'test'}})(id),{state:'disabled'});
});

test('tracking cannot read shipment data for the wrong order, refunded/on-hold order or SKU',async()=>{
 for(const row of [{...order,supplierExternalId:'wrong'},{...order,state:'on_hold'},{...order,sku:'ultimate'}]){
  const run=makeComfortTrackingWorker({...options,loadOrder:async()=>row,adapter:{tracking:refuse}});
  assert.deepEqual(await run(id),{state:'ignored'});
 }
});

test('tracking never records a draft or a mismatched provider order',async()=>{
 for(const row of [{...provider,status:'draft'},{...provider,externalId:'wrong'}]){
  const run=makeComfortTrackingWorker({...options,adapter:{tracking:async()=>row},queue:{mode:'live',recordTracking:async()=>{throw Error('unexpected write');}}});
  assert.deepEqual(await run(id),{state:'needs_review',reason:'supplier_tracking_not_verified'});
 }
});

test('normalized carrier data reaches the queue and can be checked on every poll',async()=>{
 const seen=new Set();
 const run=makeComfortTrackingWorker({...options,queue:{mode:'live',recordTracking:async(orderId,providerId,shipments)=>{
  assert.equal(orderId,id);assert.equal(providerId,ext);
  const [item]=normalizeHoldShipments(shipments);assert.ok(item);
  assert.equal(item.trackingNumber,raw.tracking_number);assert.equal(item.trackingUrl,raw.tracking_url);
  if(seen.has(item.id))return 0;seen.add(item.id);return 1;
 }}});
 assert.deepEqual(await run(id),{state:'checked',shipmentsAdded:1});
 assert.deepEqual(await run(id),{state:'checked',shipmentsAdded:0});
});
