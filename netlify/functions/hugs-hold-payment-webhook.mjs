import {makeComfortPaymentHandoff,comfortPaymentRepository} from './_shared/hugs-hold-payment-handoff.mjs';
import {createHmac,timingSafeEqual} from 'node:crypto';

const site='87e6d732-ba69-413e-a912-35550c6e5106';
const origin='https://hugslinks.com';
const bytesLimit=256*1024;
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
async function raw(req){
 if(!req.body||Number(req.headers.get('Content-Length'))>bytesLimit)throw Error('invalid_size');
 const rd=req.body.getReader(),parts=[];
 let size=0;
 try{
  for(;;){const {done,value}=await rd.read();if(done)break;size+=value.byteLength;
   if(size>bytesLimit){await rd.cancel();throw Error('invalid_size');}
   parts.push(value);
  }
 }finally{rd.releaseLock();}
 if(!size)throw Error('invalid_size');
 return Buffer.concat(parts);
}
function verify(header,bytes,secret,current){
 if(!header||header.length>2048)return false;
 let timestamp=null;const signed=[];
 for(const value of header.split(',')){
  const [name,part]=value.trim().split('=');
  if(name==='t'){
   if(timestamp!==null||!/^[0-9]{10,12}$/.test(part??''))return false;
   timestamp=part;
  }
  if(name==='v1'&&/^[0-9a-f]{64}$/.test(part??''))signed.push(Buffer.from(part,'hex'));
 }
 if(!timestamp||!signed.length||Math.abs(Math.floor(current/1000)-Number(timestamp))>300)return false;
 const sig=createHmac('sha256',secret).update(timestamp+'.').update(bytes).digest();
 let valid=false;
 for(const one of signed)valid=timingSafeEqual(sig,one)||valid;
 return valid;
}

// Unless explicitly armed, verified callbacks are only acknowledged. Even when
// armed the notification handler can only write one payment receipt and outbox jobs.
const tag='hugs-hold-comfort-live-v1';
async function makeLiveReceiver(env){
 const config=JSON.parse(env.HUGS_HOLD_PILOT_CONFIG??'null');
 const pilotKey=config?.pilotKey,key=env.HUGS_HOLD_STRIPE_LIVE_KEY,
   bindingKey=env.HUGS_HOLD_CHECKOUT_SECRET,db=env.HUGS_HOLD_DATABASE_URL;
 if(!/^[0-9a-f]{64}$/.test(pilotKey??'')||
    !/^[0-9a-f]{64}$/.test(bindingKey??'')||
    !/^rk_live_[A-Za-z0-9]+$/.test(key??'')||!/^postgres(?:ql)?:\/\//.test(db??''))throw Error('missing_config');
 const [{default:Stripe},{neon}]=await Promise.all([import('stripe'),import('@neondatabase/serverless')]);
 const stripe=new Stripe(key,{apiVersion:'2026-11-18.endive',timeout:6500,maxNetworkRetries:0});
 const apply=makeComfortPaymentHandoff({...comfortPaymentRepository(neon(db),{pilotKey}),bindingKey,requireBinding:true});
 return event=>apply(event,stripe);
}
export function makeStandbyWebhook({env=process.env,now=Date.now,liveReceiver=makeLiveReceiver}={}){
 return async(req,ctx)=>{
  if(ctx?.site?.id!==site||ctx?.deploy?.context!=='production'||new URL(req.url).origin!==origin)
   return reply(404,{error:'unavailable'});
  if(req.method!=='POST')return reply(405,{error:'post_required'});
  const secret=env.HUGS_HOLD_STRIPE_WEBHOOK_SECRET;
  if(!/^whsec_[a-zA-Z0-9_-]{16,128}$/.test(secret??''))
   return reply(503,{error:'standby_signing_not_configured'});
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')??''))return reply(415,{error:'json_required'});
  const header=req.headers.get('stripe-signature');
  if(!header)return reply(400,{error:'signature_required'});
  let data;
  try{
   data=await raw(req);
   if(!verify(header,data,secret,now()))return reply(400,{error:'invalid_signature'});
  }catch{return reply(400,{error:'invalid_payload'});}
  if(env.HUGS_HOLD_PAYMENT_HANDOFF_ENABLED!=='true')return reply(200,{received:true,mode:'standby',dispatched:false});
  let event;
  try{event=JSON.parse(data.toString('utf8'));}catch{return reply(400,{error:'invalid_payload'});}
  if(event?.object!=='event'||event.livemode!==true||event.type!=='checkout.session.completed'||
     event.data?.object?.metadata?.integration!==tag)return reply(200,{received:true,mode:'ignored',dispatched:false});
  try{
   const receive=await liveReceiver(env);
   const outcome=await receive(event);
   if(!['recorded','already_recorded','awaiting_payment','ignored'].includes(outcome))
    return reply(503,{error:'payment_reconciliation_required'});
   return reply(200,{received:true,mode:'payment_handoff',dispatched:false});
  }catch{return reply(503,{error:'payment_handoff_unavailable'});}
 };
}
export default makeStandbyWebhook();
