import {createHmac,timingSafeEqual} from "node:crypto";
import {normalizeVipEmail} from "./vip-membership.mjs";

export const VIP_CHECKOUT_ORIGIN="https://hugslinks.com";
export const VIP_CHECKOUT_TERMS="founding-vip-3333-v2";
const consentVersions=Object.freeze({1:"founding-vip-3333-v1",2:VIP_CHECKOUT_TERMS});
const purpose="hugslinks:founding-vip:checkout:v1";
const proofShape=/^v([12])\.([1-9]\d{9})\.([a-f0-9]{64})$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const motion=/^MOTION-\d{4}-[A-F0-9]{12}$/;
const anniversary=/^ANNIVERSARY-\d{4}-[A-F0-9]{12}$/;
const traditional=new Set(["all_infinity_live_v1","anytime_hugs_live_v1","birthday_hugs_live_v1","christmas_live_v1",
 "gen_z_holiday_hugs_live_v1","thanksgiving_live_v1","thanksgiving_truth_live_v1","thinking_of_you_live_v1"]);
const personalized=/^HUG-VIP-[A-F0-9]{32}$/;
const success=new Set(["checkout.session.completed","checkout.session.async_payment_succeeded"]);
const metadataFlag="hugs_vip_v1";
export const VIP_LEGACY_CARD_URL="https://buy.stripe.com/cNi4gy1yA0s00e30488ww04";
export const vipCardPaymentLink=env=>/^plink_[A-Za-z0-9]{5,250}$/.test(env.HUGS_MEMBER_PAYMENT_LINK_ID||"")?env.HUGS_MEMBER_PAYMENT_LINK_ID:null;
const paymentLinkReference=/^vip([12])_([1-9]\d{9})_([a-f0-9]{24})_([a-f0-9]{64})$/;
function signPaymentLink(key,paymentLink,issued,nonce,email,terms){
 return createHmac("sha256",key).update(JSON.stringify([purpose,terms,"legacy-card-payment-link",paymentLink,699,issued,nonce,email])).digest("hex");
}
export function issueVipPaymentLinkReference(key,{paymentLink,nonce,email,termsAccepted,termsVersion},now=Date.now()){
 email=normalizeVipEmail(email);
 const issued=Math.floor(now/1000);
 if(!key||!email||!/^plink_[A-Za-z0-9]{5,250}$/.test(paymentLink||"")||!/^[a-f0-9]{24}$/.test(nonce||"")||
  termsAccepted!==true||termsVersion!==VIP_CHECKOUT_TERMS||!Number.isInteger(issued)||issued<1_000_000_000||issued>9_999_999_999)return null;
 return "vip2_"+issued+"_"+nonce+"_"+signPaymentLink(key,paymentLink,issued,nonce,email,VIP_CHECKOUT_TERMS);
}
export const vipLaunchEnabled=env=>env.HUGS_VIP_3333_ENABLED==="true";
export const vipLiveKey=key=>typeof key==="string"&&/^(sk|rk)_live_[A-Za-z0-9_-]+$/.test(key);
export const vipLiveStripeKey=env=>[env.HUGS_VIP_LIVE_STRIPE_KEY,env.STRIPE_SECRET_KEY].find(vipLiveKey)||"";
export const vipAccountSecret=env=>env.HUGS_CARDS_AUTH_SECRET||env.HL_STUDIO_AUTH_SECRET||"";
export const vipDatabaseUrl=env=>env.HUGS_VIP_DATABASE_URL||"";
export function productionVipRequest(request,context,env){
 try{
  return new URL(request.url).origin===VIP_CHECKOUT_ORIGIN&&
    (!env.CONTEXT||env.CONTEXT==="production")&&
    (!context?.deploy?.context||context.deploy.context==="production");
 }catch{return false;}
}

function permitted(flow,orderId,amountCents){
 if(typeof flow!=="string"||typeof orderId!=="string"||!Number.isSafeInteger(amountCents)||amountCents<100||amountCents>2147483647)return false;
 if(flow==="motion-story")return motion.test(orderId);
 if(flow==="nyc-personalized-vip")return personalized.test(orderId)&&amountCents===1699;
 if(flow==="anniversary-motion")return anniversary.test(orderId)&&amountCents===399;
 if(flow==="motion_live_v1")return uuid.test(orderId)&&amountCents===699;
 if(["new_year_2027_live_v1","hugs_music_live_v1"].includes(flow))return uuid.test(orderId)&&amountCents===444;
 if(!traditional.has(flow)||!uuid.test(orderId))return false;
 return (flow==="birthday_hugs_live_v1"?[222,299,333,399,444,499]:[222,299]).includes(amountCents);
}
function sign(key,issued,{flow,orderId,amountCents,email},terms){
 return createHmac("sha256",key).update(JSON.stringify([purpose,terms,true,issued,flow,orderId,amountCents,"usd",email])).digest("hex");
}
export function issueVipProof(key,{flow,orderId,amountCents,email,termsAccepted,termsVersion},now=Date.now()){
 email=normalizeVipEmail(email);
 if(!key||!email||termsAccepted!==true||termsVersion!==VIP_CHECKOUT_TERMS||!permitted(flow,orderId,amountCents))return null;
 const issued=Math.floor(now/1000);
 if(!Number.isSafeInteger(issued)||issued<1_000_000_000||issued>9_999_999_999)return null;
 return "v2."+issued+"."+sign(key,issued,{flow,orderId,amountCents,email},VIP_CHECKOUT_TERMS);
}
function verifiedFlow(session){
 const meta=session.metadata||{};
 // Never trust a metadata marker by itself; it must match the signed checkout binding.
 if((meta.owner_test&&meta.owner_test!=="0")||(meta.test_mode&&meta.test_mode!=="0")||session.payment_link)return null;
 if(typeof meta.hugs_flow==="string"&&!meta.hugs_product_type&&(traditional.has(meta.hugs_flow)||meta.hugs_flow==="motion_live_v1"||meta.hugs_flow==="hugs_music_live_v1")&&
   (!session.client_reference_id||session.client_reference_id===meta.order))return {flow:meta.hugs_flow,orderId:meta.order};
 if(!meta.hugs_flow&&["motion-story","anniversary-motion","nyc-personalized-vip"].includes(meta.hugs_product_type)&&
   session.client_reference_id===meta.order_id)return {flow:meta.hugs_product_type,orderId:meta.order_id};
 return null;
}
export function verifiedVipFromEvent(key,event,expectedPaymentLink){
 if(event?.livemode!==true||!success.has(event.type))return null;
 return verifiedVipFromSession(key,event.data?.object,event.created,expectedPaymentLink);
}
export function verifiedVipFromSession(key,session,paidAt,expectedPaymentLink){
 if(!key)return null;
 const sessionId=session?.id;
 const paymentIntent=typeof session?.payment_intent==="string"?session.payment_intent:session?.payment_intent?.id;
 if(session?.object!=="checkout.session"||session.livemode!==true||session.mode!=="payment"||
   session.status!=="complete"||session.payment_status!=="paid"||session.currency!=="usd"||
   typeof sessionId!=="string"||!/^cs_live_[A-Za-z0-9]{1,250}$/.test(sessionId)||
   typeof paymentIntent!=="string"||!/^pi_[A-Za-z0-9]{1,250}$/.test(paymentIntent))return null;
 const original=session.amount_subtotal,total=session.amount_total;
 const discount=session.total_details?.amount_discount??0;
 if(!Number.isSafeInteger(original)||!Number.isSafeInteger(total)||total<=0||!Number.isSafeInteger(discount)||discount<0||
   original-total!==discount||(session.total_details?.amount_tax??0)!==0||(session.total_details?.amount_shipping??0)!==0)return null;
 const created=session.created;
 if(!Number.isSafeInteger(created)||!Number.isSafeInteger(paidAt)||paidAt<created)return null;
 if(session.payment_link){
  const actual=typeof session.payment_link==="string"?session.payment_link:session.payment_link.id;
  const reference=paymentLinkReference.exec(session.client_reference_id||"");
  const email=normalizeVipEmail(session.customer_details?.email);
  const issued=Number(reference?.[2]);
  if(!expectedPaymentLink||actual!==expectedPaymentLink||original!==699||!reference||!email||
    (session.customer_email&&normalizeVipEmail(session.customer_email)!==email)||created<issued-60||created>issued+3600)return null;
  const expected=signPaymentLink(key,actual,issued,reference[3],email,consentVersions[reference[1]]);
  if(!timingSafeEqual(Buffer.from(reference[4],"hex"),Buffer.from(expected,"hex")))return null;
  return {verifiedAccountEmail:email,checkoutSessionId:sessionId,paidAmountCents:total,currency:"usd",
   paidAt:new Date(paidAt*1000),paymentIntentId:paymentIntent};
 }
 const descriptor=verifiedFlow(session);
 const email=normalizeVipEmail(session.customer_email),customerEmail=normalizeVipEmail(session.customer_details?.email);
 if(!descriptor||!email||(session.customer_details?.email!=null&&customerEmail!==email)||
   !permitted(descriptor.flow,descriptor.orderId,original))return null;
 const proof=typeof session.metadata?.[metadataFlag]==="string"?proofShape.exec(session.metadata[metadataFlag]):null;
 if(!proof||!Number.isSafeInteger(created)||!Number.isSafeInteger(paidAt)||paidAt<created||
   created<Number(proof[2])-60||created>Number(proof[2])+3600)return null;
 const expected=sign(key,Number(proof[2]),{...descriptor,amountCents:original,email},consentVersions[proof[1]]);
 if(!timingSafeEqual(Buffer.from(proof[3],"hex"),Buffer.from(expected,"hex")))return null;
 return {verifiedAccountEmail:email,checkoutSessionId:sessionId,paidAmountCents:session.amount_total,
   currency:"usd",paidAt:new Date(paidAt*1000),paymentIntentId:paymentIntent};
}

