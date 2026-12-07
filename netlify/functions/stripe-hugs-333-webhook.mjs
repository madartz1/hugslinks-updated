// Historical routes now share one verified paid-card issuer. Legacy member records are read-only.
import Stripe from "stripe";
import {makeVipPurchaseHook} from "./_shared/vip-purchase-hook.mjs";
import {productionVipRequest,vipLaunchEnabled,vipLiveKey} from "./_shared/vip-checkout-proof.mjs";

const reply=(status,body)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const limit=1024*1024;
async function body(req){
 if(Number(req.headers.get("content-length"))>limit||!req.body)throw Error();
 const reader=req.body.getReader(),chunks=[];
 let size=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;
    size+=value.byteLength;if(size>limit){await reader.cancel();throw Error();}
    chunks.push(value);
  }
 }finally{reader.releaseLock();}
 return Buffer.concat(chunks,size);
}
export function makeVipWebhook({env=process.env,client=key=>new Stripe(key),award=makeVipPurchaseHook({env})}={}){
 return async (req,context)=>{
  if(req.method!=="POST")return reply(405,{error:"Method not allowed."});
  if(!vipLaunchEnabled(env)||!productionVipRequest(req,context,env)||!vipLiveKey(env.STRIPE_SECRET_KEY)||
    !/^whsec_[A-Za-z0-9]+$/.test(env.HUGS_333_STRIPE_WEBHOOK_SECRET||""))return reply(404,{error:"VIP checkout activation unavailable."});
  const sig=req.headers.get("stripe-signature");
  if(!sig)return reply(400,{error:"Signature required."});
  let event,stripe;
  try {stripe=client(env.STRIPE_SECRET_KEY);event=stripe.webhooks.constructEvent(await body(req),sig,env.HUGS_333_STRIPE_WEBHOOK_SECRET);}
  catch{return reply(400,{error:"Invalid signature."});}
  try{
   const result=await award(event,stripe);
   if(result?.status==="reconciliation_required")return reply(503,{error:"VIP activation pending."});
   return reply(200,{received:true});
  }catch{return reply(503,{error:"VIP checkout unavailable; retry delivery."});}
 };
}
export default makeVipWebhook();
