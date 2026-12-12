import Stripe from "stripe";
import { getStore } from "@netlify/blobs";
import {readSession} from "./_shared/hugs-card-links.mjs";
import {normalizeVipEmail} from "./_shared/vip-membership.mjs";
import {issueVipProof,productionVipRequest,vipAccountSecret,vipLaunchEnabled,vipLiveStripeKey} from "./_shared/vip-checkout-proof.mjs";
import { ANNIVERSARY_PAGE,ANNIVERSARY_SLUG,clean,hashSecret,json,motionCardForSale,ORDER_STORE,publicCard,readCards } from "../function-libs/_motion-hugs.mjs";

export default async (request,context)=>{
  if(request.method!=="POST")return json({ok:false,error:"Method not allowed."},405);
  try{
    if(!process.env.STRIPE_SECRET_KEY)return json({ok:false,error:"Checkout is not configured."},503);
    const body=await request.json();
    const slug=String(body?.card_slug||"").trim().toLowerCase();
    const email=String(body?.customer_email||"").trim().toLowerCase().slice(0,254);
    const personalization={
      recipient_name:clean(body?.recipient_name,80),
      sender_name:clean(body?.sender_name,80),
      message:clean(body?.message,300)
    };
    if(!personalization.recipient_name||!personalization.sender_name){
      return json({ok:false,error:"Recipient name and sender name are required."},400);
    }
    const card=(await readCards()).find(c=>c.slug===slug&&motionCardForSale(c));
    if(!card)return json({ok:false,error:"This Motion Story HUG is unavailable."},404);
    const isAnniversary = slug === ANNIVERSARY_SLUG;
    if (isAnniversary && (new URL(request.url).origin !== "https://hugslinks.com" ||
        !/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY))) {
      return json({ok:false,error:"Open the Anniversary Card on hugslinks.com to purchase it."},503);
    }
    const orderId="MOTION-"+new Date().getFullYear()+"-"+crypto.randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
    const vipBearer=request.headers.get("authorization")||"";
    const vipSecret=vipAccountSecret(process.env);
    const vipAccount=vipLaunchEnabled(process.env)&&vipLiveStripeKey(process.env)&&
      productionVipRequest(request,context,process.env)&&vipSecret&&vipBearer.startsWith("Bearer ")&&vipBearer.length<=8192
      ?normalizeVipEmail(readSession(vipBearer.slice(7),vipSecret)):null;
    const vipBinding=(!email||email===vipAccount)&&(card.currency||"usd")==="usd"?issueVipProof(vipSecret,{
      flow:"motion-story",orderId,amountCents:card.price_cents,email:vipAccount,termsAccepted:body?.vipTermsAccepted,
      termsVersion:body?.vipTermsVersion
    }):null;
    const buyerEmail=vipBinding?vipAccount:email;
    const accessKey=crypto.randomUUID().replaceAll("-")+crypto.randomUUID().replaceAll("-");
    const accessHash=await hashSecret(accessKey);
    const site=(process.env.URL||"https://hugslinks.com").replace(/\/$/,"");
    const returnSite = isAnniversary ? "https://hugslinks.com" : site;
    const page = isAnniversary ? ANNIVERSARY_PAGE : "/motion-hug.html";
    const productImage=card.cover_url.startsWith("/")?site+card.cover_url:card.cover_url;
    const lineItem=card.stripe_price_id
      ?{price:card.stripe_price_id,quantity:1}
      :{price_data:{currency:card.currency||"usd",unit_amount:card.price_cents,product_data:{name:card.title+" — Motion Story HUG",description:card.description||"Interactive HUGSLinks Motion Story Card",images:/^https:\/\//.test(productImage)?[productImage]:[]}},quantity:1};
    const snapshot=publicCard(card);
    const order={
      order_id:orderId,product_type:"motion-story",card_id:card.id,card_slug:card.slug,card_title:card.title,
      card_snapshot:snapshot,personalization,price_cents:card.price_cents,currency:card.currency||"usd",
      customer_email:buyerEmail||"",access_hash:accessHash,payment_status:"awaiting-payment",
      fulfillment_status:"pending",created_at:new Date().toISOString()
    };
    const store=getStore({name:ORDER_STORE,consistency:"strong"});
    await store.setJSON(orderId,order);
    const stripe=new Stripe(vipBinding?vipLiveStripeKey(process.env):process.env.STRIPE_SECRET_KEY);
    const session=await stripe.checkout.sessions.create({
      mode:"payment",...(isAnniversary ? {payment_method_types:["card"]} : {}),client_reference_id:orderId,customer_email:buyerEmail||undefined,line_items:[lineItem],
      metadata:{hugs_product_type:"motion-story",order_id:orderId,card_slug:card.slug,...(vipBinding?{hugs_vip_v1:vipBinding}:{})},
      success_url:returnSite+page+"?order="+encodeURIComponent(orderId)+"&access="+encodeURIComponent(accessKey)+"&session_id={CHECKOUT_SESSION_ID}",
      cancel_url:returnSite+page+"?card="+encodeURIComponent(card.slug)+"&checkout=cancelled"
    });
    if (isAnniversary && !session.livemode) return json({ok:false,error:"Live checkout is unavailable."},503);
    order.stripe_session_id=session.id;
    await store.setJSON(orderId,order);
    return json({ok:true,order_id:orderId,checkout_url:session.url});
  }catch(error){
    console.error("Motion HUG checkout error",error);
    return json({ok:false,error:"Could not start secure checkout."},500);
  }
};
