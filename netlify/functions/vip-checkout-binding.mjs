import {readSession} from "./_shared/hugs-card-links.mjs";
import {normalizeVipEmail} from "./_shared/vip-membership.mjs";
import {issueVipProof,productionVipRequest,vipAccountSecret,vipLiveKey,vipLaunchEnabled} from "./_shared/vip-checkout-proof.mjs";

const reply=(status,body)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"}});
export function makeBinding({env=process.env,verify=readSession,now=Date.now}={}){
 return async (req,context)=>{
  if(req.method!=="POST")return reply(405,{error:"Method not allowed."});
  if(!vipLaunchEnabled(env)||!productionVipRequest(req,context,env)||!vipLiveKey(env.STRIPE_SECRET_KEY))return reply(404,{error:"VIP checkout binding unavailable."});
  const secret=vipAccountSecret(env),token=req.headers.get("authorization")||"";
  if(!secret||!token.startsWith("Bearer ")||token.length>8192)return reply(401,{error:"Verify your HUGS Cards account first."});
  const email=normalizeVipEmail(verify(token.slice(7),secret,now()));
  if(!email)return reply(401,{error:"Verify your HUGS Cards account first."});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||"")||
    Number(req.headers.get("content-length"))>1024)return reply(400,{error:"Invalid card checkout."});
  let input;try{const raw=await req.text();if(raw.length>1024)throw Error();input=JSON.parse(raw);}catch{return reply(400,{error:"Invalid card checkout."});}
  if(!input||Array.isArray(input)||typeof input!=="object"||Object.keys(input).some(k=>!["flow","orderId","amountCents","email","termsAccepted","termsVersion"].includes(k))||
    (input.email===undefined?input.flow!=="anniversary-motion":normalizeVipEmail(input.email)!==email))return reply(400,{error:"Checkout email does not match HUGS Cards."});
  const binding=issueVipProof(secret,{...input,email},now());
  return binding?reply(200,{binding,email}):reply(400,{error:"This checkout does not qualify."});
 };
}
export default makeBinding();
