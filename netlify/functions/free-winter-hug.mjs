import { createHmac, randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { dependencies, readSession } from "./_shared/hugs-card-links.mjs";
import { winterDesign, promotionEnd } from "../../app/winter-hug-design.mjs";

const origin="https://hugslinks.com", collection="winter-hug";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const escape=v=>v.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const reply=(status,body)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
export function makeWinterHandler({deps,blobs,now=Date.now}){
 return async req=>{
  const url=new URL(req.url);
  if(req.method!=="POST")return reply(405,{error:"Method not allowed."});
  if(url.origin!==origin || req.headers.get("origin")!==origin)return reply(403,{error:"Free delivery is available on the live HUGSLinks site only."});
  if(now()>=promotionEnd)return reply(410,{error:"The free holiday promotion has ended."});
  if(!deps.configured)return reply(503,{error:"Card delivery is temporarily unavailable."});
  const senderEmail=readSession((req.headers.get("authorization")||"").replace(/^Bearer /,""),deps.secret);
  if(!senderEmail)return reply(401,{error:"Sign in with your email to send a free HUG."});
  try{
   if(Number(req.headers.get("content-length"))>8000)return reply(413,{error:"Request too large."});
   const raw=await req.text();if(raw.length>8000)return reply(413,{error:"Request too large."});
   let b;try{b=JSON.parse(raw)}catch{return reply(400,{error:"Invalid request."})}
   const email=clean(b?.recipientEmail,255).toLowerCase(),phone=clean(b?.recipientPhone,40);
   if(!uuid.test(b?.id||"")||email.length>254||!emailPattern.test(email)||/[\r\n]/.test(email)|| (phone&&!/^\+?[0-9 ()-]{7,40}$/.test(phone)))return reply(400,{error:"Enter a valid recipient email and optional phone number."});
   const payload={card:0,color:"navy",collection,recipient:clean(b.recipient,80),sender:clean(b.sender,80),message:clean(b.message,600)};
   const store=blobs({name:"birthday-admin-sends",consistency:"strong"});
   const digest=v=>createHmac("sha256",deps.secret).update(v).digest("hex");
   const key="winter-send/"+digest(senderEmail)+"/"+b.id;
   let saved=await store.get(key,{type:"json"});
   if(!saved){
    await deps.store.init();
    await deps.store.limit("winter-sender:"+digest(senderEmail),3,86400);
    await deps.store.limit("winter-recipient:"+digest(email),5,86400);
    await deps.store.limit("winter-global",250,86400);
    await store.setJSON(key,{email,senderEmail,payload,phone,token:randomUUID()},{onlyIfNew:true});
    saved=await store.get(key,{type:"json"});
   }
   if(!saved||saved.email!==email||saved.phone!==phone||JSON.stringify(saved.payload)!==JSON.stringify(payload))return reply(409,{error:"Card details changed. Start a new send."});
   const token=saved.token,link=origin+"/app/winter-hug.html#complimentary="+token;
   await store.setJSON("card/"+token,payload,{onlyIfNew:true});
   await store.setJSON("recipient/"+token,{email,collection},{onlyIfNew:true});
   await store.setJSON("sender/"+token,{email:senderEmail},{onlyIfNew:true});
   if(!saved.sent){
    const sender=escape(payload.sender||"Someone thinking of you");
    await deps.send(email,{subject:"A free Winter HUG from HUGSLinks",html:'<div style="background:#0b1c42;color:#fff;padding:24px;text-align:center;font-family:Arial,sans-serif;max-width:520px;margin:auto"><h1>You received a Winter HUG</h1><p>From '+sender+'</p><a href="'+link+'"><img src="'+winterDesign.cover+'" alt="A Winter HUG for You" width="320" style="max-width:100%;height:auto"></a><p><a style="color:#b5edff" href="'+link+'">Open Your HUG</a></p><p>Sign in with this email to open your private card.</p></div>'},"winter/"+token+"/recipient");
    saved={...saved,sent:true};await store.setJSON(key,saved);
   }
   for(const [address,direction] of [[email,"received"],[senderEmail,"sent"]]){
    if(address===senderEmail&&direction==="received")continue;
    await store.setJSON("library/"+digest(address)+"/"+token,{token,collection,title:winterDesign.title,received:direction==="received",direction,createdAt:new Date(now()).toISOString()},{onlyIfNew:true});
   }
   if(!saved.confirmed){
    await deps.send(senderEmail,{subject:"Your free Winter HUG was sent",html:'<p>Your free holiday HUG was accepted for email delivery. No payment was required.</p><p><a href="'+link+'">Open your sent HUG</a></p>'},"winter/"+token+"/sender");
    await store.setJSON(key,{...saved,confirmed:true});
   }
   return reply(200,{ok:true,link,recipientPhone:phone});
  }catch(e){const status=e?.status===429||e?.statusCode===429?429:502;return reply(status,{error:status===429?"Daily free-send limit reached. Try again tomorrow.":"Delivery could not be fully confirmed. Retry the same send."});}
 };
}
export default req=>makeWinterHandler({deps:dependencies(),blobs:getStore})(req);
