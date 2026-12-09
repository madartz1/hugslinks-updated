import {comfortQueue,makeComfortQueueRunner} from './hugs-hold-queue.mjs';
import {comfortEffects} from './hugs-hold-effects.mjs';
import {makeComfortCustomerMail} from './hugs-hold-customer-mail.mjs';
import {makeComfortFulfillmentWorker} from './hugs-hold-fulfillment-worker.mjs';
import {makeComfortFreshPayment} from './hugs-hold-fresh-payment.mjs';
import {createHoldPrintfulAdapter} from './hugs-hold-printful.mjs';

// Private composition for a server runner. No scheduled/public route enables it.
// Lookups must load immutable checkout data and verify current Stripe state,
// including refund/dispute status, and must bind the card/recipient to this order.
export function makeComfortOperations({sql,loadPaidOrder,loadNoticeOrder,authorizeSupplier,
  stripe,printful,send,pilotKey=null,enableRunner=false,enableSupplier=false,enableMail=false}){
 if(enableRunner!==true||enableSupplier!==true||enableMail!==true)return async()=>({state:'disabled'});
 if([sql,loadPaidOrder,loadNoticeOrder,authorizeSupplier,send,stripe?.checkout?.sessions?.retrieve,
     stripe?.paymentIntents?.retrieve,stripe?.charges?.retrieve,stripe?.refunds?.list].some(x=>typeof x!=='function')||
    typeof printful?.token!=='string'||!printful.token||!Number.isSafeInteger(printful?.storeId)||printful.storeId<1)
  return async()=>({state:'disabled'});
 const queue=comfortQueue(sql,{mode:'live',pilotKey});
 const effects=comfortEffects(sql);
 const freshPaid=makeComfortFreshPayment({sql,stripe});
 const mail=makeComfortCustomerMail({loadNoticeOrder:async job=>await freshPaid(job.orderId)===true?loadNoticeOrder(job):null,effects,send,enabled:enableMail});
 return makeComfortQueueRunner({queue,liveEnabled:true,handlers:{
  deliver_card:mail,payment_confirmation:mail,shipping_confirmation:mail,
  fulfill:async job=>{
   let order;
   const adapter=createHoldPrintfulAdapter({
     token:printful?.token,storeId:printful?.storeId,fetchImpl:printful?.fetch,
     permitLiveDraft:true,permitLiveConfirm:true,
     verifyPaidOrder:async(input,action)=>{
       if(!order||input.orderId!==job.orderId||await freshPaid(job.orderId)!==true)return null;
       const proof=await authorizeSupplier(input,action);
       if(!proof||!Number.isSafeInteger(proof.maxSupplierCostCents))return null;
       return {...proof,maxSupplierCostCents:Math.min(order.maxSupplierCostCents,proof.maxSupplierCostCents)};
     },
     claimWrite:async(externalId,action)=>await effects.claim(job,'supplier_'+action,externalId)==='claimed',
   });
   return makeComfortFulfillmentWorker({loadPaidOrder:async id=>(order=await freshPaid(id)===true?await loadPaidOrder(id):null),adapter,liveWrites:true,
     recordFulfillment:result=>effects.recordFulfillment(job,result)})(job);
  }
 }});
}
