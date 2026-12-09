import {isHoldUuid,holdMailKinds} from './hugs-hold-effects.mjs';
import {normalizeHoldShipments} from './hugs-hold-printful.mjs';

const mail=x=>typeof x==='string'&&x.length<=254&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(x);
const cents=x=>Number.isSafeInteger(x)&&x>=0&&x<=2_000_000;
const usd=x=>'$'+(x/100).toFixed(2);
const origin='https://hugslinks.com';
const card=x=>typeof x==='string'&&/^https:\/\/hugslinks\.com\/app\/view-card\.html#[a-f0-9]{32}\.[a-f0-9]{64}$/.test(x);
const help=origin+'/app/#saved';

function notice(job,order){
 if(order?.id!==job.orderId||order.mode!=='live'||order.sku!=='comfort'||order.paymentVerified!==true||
    order.refunded!==false||order.disputed!==false||!['paid','in_fulfillment','shipped','delivered'].includes(order.state)||
    order.merchandiseCents!==3999) return null;
 if(job.kind==='deliver_card'){
  if(job.dedupeKey!=='paid-v1'||!mail(order.recipientEmail)||!card(order.privateCardUrl)||order.cardRecipientVerified!==true) return null;
  return {to:order.recipientEmail,subject:'An animated HUG is waiting for you',text:
   'Someone sent you a Comfort HUG. Open your private animated HUGSLinks card:\n'+order.privateCardUrl+
   '\n\nYour bear and mug may arrive in separate packages.'};
 }
 if(!mail(order.buyerEmail)||order.buyerEmailVerified!==true) return null;
 if(job.kind==='payment_confirmation'){
  if(job.dedupeKey!=='paid-v1'||![order.shippingCents,order.taxCents,order.totalCents].every(cents)||
     order.totalCents!==3999+order.shippingCents+order.taxCents) return null;
  return {to:order.buyerEmail,subject:'Your Comfort HUG order is confirmed',text:
   'Thanks for sending a Comfort HUG: one HUGSLinks bear, one 11 oz mug, and an animated card.\n\n'+
   'Bundle: $39.99\nShipping: '+usd(order.shippingCents)+'\nTax: '+usd(order.taxCents)+'\nTotal paid: '+usd(order.totalCents)+
   '\n\nThe bear and mug may ship separately. We’ll email tracking for each package when it’s available.'};
 }
 if(job.kind==='shipping_confirmation'){
  const [s]=normalizeHoldShipments([order.shipment]);
  if(!s?.trackingNumber||!s?.trackingUrl||s.reshipment||job.dedupeKey!=='carrier-'+s.id||
     !['shipped','delivered'].includes(order.state))return null;
  return {to:order.buyerEmail,subject:'A package from your Comfort HUG has shipped',text:
    'Track this package with '+s.carrier+':\n'+s.trackingUrl+'\nTracking number: '+s.trackingNumber+
    '\n\nYour bear and mug may arrive separately.'};
 }
 return null;
}

// Requires server-owned order/contact lookups and the existing HUGS Cards sender.
// No customer address, link, content or email target is accepted from a request body.
export function makeComfortCustomerMail({loadNoticeOrder,effects,send,enabled=false}){
 return async job=>{
  if(enabled!==true)return {state:'disabled'};
  if(!isHoldUuid(job?.orderId)||job?.state!=='running'||!holdMailKinds.has(job.kind))return {state:'ignored'};
  try{
   const order=await loadNoticeOrder(job);
   const draft=notice(job,order);
   if(!draft)return {state:'needs_review',reason:'notice_data_unverified'};
   const claim=await effects.claim(job,job.kind,job.dedupeKey);
   if(claim==='accepted')return {state:'completed'};
   if(claim!=='claimed')return {state:'needs_review',reason:'mail_effect_requires_review'};
   const provider=await send(draft.to,{subject:draft.subject,text:draft.text+'\n\nHUGSLinks Cards: '+help},
     'hugs-hold/'+job.orderId+'/'+job.kind+'/'+job.dedupeKey);
   if(!isHoldUuid(provider)||!(await effects.acceptMail(job,provider)))
    return {state:'reconcile',reason:'mail_acceptance_not_recorded'};
   return {state:'completed'};
  }catch{return {state:'reconcile',reason:'mail_outcome_unverified'};}
 };
}
