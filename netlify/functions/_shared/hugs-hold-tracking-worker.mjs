import {printfulHoldExternalId} from './hugs-hold-printful.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const storedStates=new Set(['in_fulfillment','shipped','delivered']);
const supplierStates=new Set(['pending','inprocess','partial','fulfilled']);

// Only call with a server-owned ledger lookup and the store-scoped Printful adapter.
// This worker reads Printful; it cannot create or confirm an order or send a notice.
export function makeComfortTrackingWorker({loadOrder,adapter,queue,enabled=false}){
 return async orderId=>{
  if(enabled!==true||queue?.mode!=='live')return {state:'disabled'};
  if(typeof orderId!=='string'||!uuid.test(orderId))return {state:'ignored'};
  const ext=printfulHoldExternalId(orderId);
  try{
   const order=await loadOrder(orderId);
   if(order?.id!==orderId||order.sku!=='comfort'||order.mode!=='live'||
      !storedStates.has(order.state)||order.supplierExternalId!==ext)
     return {state:'ignored'};
   const provider=await adapter.tracking(orderId);
   if(!provider||provider.externalId!==ext||!Number.isSafeInteger(provider.id)||provider.id<1||
      (order.supplierOrderId!=null&&provider.id!==order.supplierOrderId)||!supplierStates.has(provider.status)||!Array.isArray(provider.shipments))
     return {state:'needs_review',reason:'supplier_tracking_not_verified'};
   // The adapter returns normalized fields. Translate them to the queue's input
   // shape so it can independently revalidate carrier links and dedupe shipments.
   const shipments=provider.shipments.slice(0,50).filter(s=>s&&typeof s==='object').map(s=>({
    id:s.id,carrier:s.carrier,tracking_number:s.trackingNumber,tracking_url:s.trackingUrl,
    ship_date:s.shipDate,reshipment:s.reshipment,
   }));
   const added=await queue.recordTracking(orderId,ext,shipments);
   return {state:'checked',shipmentsAdded:added};
  }catch{return {state:'needs_review',reason:'supplier_or_tracking_ledger_unverified'};}
 };
}
