import {neon} from "@neondatabase/serverless";
import {allocateVipMembership,recordVipPaymentReversal} from "./vip-membership.mjs";
import {verifiedVipFromEvent,verifiedVipFromSession,vipAccountSecret,vipDatabaseUrl,vipLaunchEnabled,vipCardPaymentLink} from "./vip-checkout-proof.mjs";

const validStripeId=(value,kind)=>typeof value==="string"&&value.startsWith(kind+"_")&&/^[A-Za-z0-9_]{5,260}$/.test(value);
const intentId=value=>typeof value==="string"?value:value?.id;
const validCents=value=>Number.isSafeInteger(value)&&value>=0;
function reversalFromEvent(event){
 if(event?.livemode!==true||!validStripeId(event.id,"evt")||!Number.isSafeInteger(event.created))return null;
 const item=event.data?.object, paymentIntentId=intentId(item?.payment_intent);
 if(item?.livemode!==true||!validStripeId(paymentIntentId,"pi"))return null;
 if(event.type==="charge.refunded"&&item.object==="charge"&&item.currency==="usd"&&
   validStripeId(item.id,"ch")&&item.paid===true&&item.captured===true&&item.refunded===true&&
   validCents(item.amount_captured)&&item.amount_captured>0&&item.amount_refunded===item.amount_captured)
  return {checkoutAmount:item.amount_captured,paymentIntentId,kind:"full_refund"};
 if(event.type==="charge.dispute.created"&&item.object==="dispute"&&item.currency==="usd"&&
   validStripeId(item.id,"dp")&&item.reason==="fraudulent"&&validStripeId(intentId(item.charge),"ch"))
  return {paymentIntentId,kind:"fraud"};
 return null;
}
export function makeVipPurchaseHook({env=process.env,makeSql=neon,allocate=allocateVipMembership,reverse=recordVipPaymentReversal}={}){
 return async (event,stripe)=>{
  if(!vipLaunchEnabled(env))return null;
  const secret=vipAccountSecret(env);
  const link=vipCardPaymentLink(env);
  const trusted=verifiedVipFromEvent(secret,event,link);
  const reversal=trusted?null:reversalFromEvent(event);
  if(!trusted&&!reversal)return null;
  const db=vipDatabaseUrl(env);
  if(!db||!stripe)throw new Error("VIP payment verification unavailable.");
  if(reversal){
   const {data,has_more}=await stripe.checkout.sessions.list({payment_intent:reversal.paymentIntentId,limit:2});
   if(!Array.isArray(data)||has_more||data.length!==1)return null;
   const source=verifiedVipFromSession(secret,data[0],event.created,link);
   if(!source||source.paymentIntentId!==reversal.paymentIntentId||
     (reversal.checkoutAmount!==undefined&&source.paidAmountCents!==reversal.checkoutAmount))return null;
   return reverse(makeSql(db),{checkoutSessionId:source.checkoutSessionId,eventId:event.id,kind:reversal.kind,occurredAt:source.paidAt});
  }
  const {paymentIntentId,...proof}=trusted;
  // Stripe Checkout remains paid after a later refund. Verify the currently retained charge,
  // not merely the event snapshot, before giving away an account entitlement.
  const intent=await stripe.paymentIntents.retrieve(paymentIntentId,{expand:["latest_charge"]});
  const charge=intent?.latest_charge;
  if(intent?.id!==paymentIntentId||intent.livemode!==true||intent.status!=="succeeded"||intent.currency!=="usd"||
    intent.amount_received!==proof.paidAmountCents||charge?.livemode!==true||charge.currency!=="usd"||
    intentId(charge.payment_intent)!==paymentIntentId||charge.paid!==true||charge.captured!==true||
    charge.disputed!==false||charge.refunded!==false||charge.amount_captured!==proof.paidAmountCents||
    !validCents(charge.amount_refunded)||charge.amount_refunded>=proof.paidAmountCents)return null;
  return allocate(makeSql(db),proof);
 };
}
export const awardVipForPaidEvent=makeVipPurchaseHook();
