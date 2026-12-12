import {createHmac,timingSafeEqual} from 'node:crypto';

export const origin='https://hugslinks.com';
export const slug='heres-a-hug-original';
const life=1800, tryFor=600;
const domain='hugslinks:motion-owner-test:v1:';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const email=value=>typeof value==='string'&&value.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim())?value.trim().toLowerCase():'';
const answer=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const fail=(status,error)=>answer(status,{ok:false,error});
const seconds=()=>Math.floor(Date.now()/1000);
const sign=(key,value)=>createHmac('sha256',key).update(domain+value).digest('hex');
const safeEqual=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
const enabled=(r,context,env)=>new URL(r.url).origin===origin&&(!context?.deploy?.context||context.deploy.context==='production')&&
 (!env.CONTEXT||env.CONTEXT==='production')&&env.HUGS_MOTION_TEST_ENABLED==='1'&&(env.HUGS_MOTION_TEST_SECRET||'').length>=32;
function ownerIsAuthorized(r,env){
 const authorization=r.headers.get('authorization')||'';
 return Boolean(env.HUGS_ADMIN_TOKEN)&&authorization.startsWith('Bearer ')&&authorization.length<=2048&&safeEqual(authorization.slice(7).trim(),env.HUGS_ADMIN_TOKEN);
}
function issue(key,issued,id){const piece=issued+'.'+id;return piece+'.'+sign(key,piece)}
function accepts(key,value,now){
 if(typeof value!=='string'||value.length>130)return false;
 const [time,id,proof,extra]=value.split('.');
 if(extra!==undefined||!/^\d{10}$/.test(time)||!uuid.test(id)||!(/^[a-f0-9]{64}$/.test(proof||'')))return false;
 const issued=Number(time);
 return issued<=now+15&&now<issued+life&&safeEqual(proof,sign(key,time+'.'+id));
}
function readyCard(card){return card?.slug===slug&&card.published===true&&card.archived!==true&&Array.isArray(card.scenes)&&card.scenes.length>0}
async function readBody(r){
 if(!/^application\/json(?:;|$)/i.test(r.headers.get('content-type')||'')||Number(r.headers.get('content-length'))>1000)return null;
 try{const s=await r.text();return s.length<=1000?JSON.parse(s):null}catch{return null}
}
export function makeSend({env=process.env,now=seconds,readCard,send}){
 return async (request,context)=>{
  if(request.method!=='POST')return fail(405,'Method not allowed.');
  if(!enabled(request,context,env))return fail(404,'Live motion email testing is off.');
  if(request.headers.get('origin')!==origin||!ownerIsAuthorized(request,env))return fail(401,'Open the Owner Workspace to run this test.');
  const body=await readBody(request),recipient=email(body?.recipient),sender=email(body?.sender),time=now();
  if(!uuid.test(body?.id||'')||!Number.isSafeInteger(body?.issued)||body.issued>time+15||time-body.issued>=tryFor||body.confirmed!==true)return fail(400,'Confirm a fresh motion delivery test.');
  const inboxes=new Set((env.HUGS_MOTION_TEST_INBOXES||'').split(',').map(email).filter(Boolean));
  if(!recipient||!sender||!inboxes.has(recipient)||!inboxes.has(sender))return fail(403,'Use approved owner test inboxes for both messages.');
  try{
   if(!readyCard(await readCard()))return fail(409,'The original motion story is not available.');
   const token=issue(env.HUGS_MOTION_TEST_SECRET,body.issued,body.id);
   const link=origin+'/motion-hug.html#motion-test='+encodeURIComponent(token);
   const base='hugs-motion-test-'+sign(env.HUGS_MOTION_TEST_SECRET,[body.id,body.issued,recipient,sender].join(':'));
   // Keep the same signed link and provider deduplication keys for retries.
   const recipientId=await send(recipient,{subject:'[HUGSLinks test] Here’s a Hug',text:'This is a no-payment HUGSLinks test, not an order. Open the original motion story and tap Play Full HUG to check the scenes and music. The link expires after 30 minutes.\n\n'+link},base+'-recipient');
   if(!recipientId)throw new Error('recipient');
   const senderId=await send(sender,{subject:'[HUGSLinks test] Motion HUG sender confirmation',text:'The email service accepted your Here’s a Hug test for sending. No payment or membership number was created. Confirm delivery by opening the recipient’s email and playing the motion card.'},base+'-sender');
   if(!senderId)throw new Error('sender');
   return answer(200,{ok:true,recipientAccepted:true,senderAccepted:true});
  }catch{return fail(502,'Both test emails could not be confirmed. Retry from this open form to avoid a duplicate.')}
 };
}
export function makeAccess({env=process.env,now=seconds,readCard,project}){
 return async (request,context)=>{
  if(request.method!=='POST')return fail(405,'Method not allowed.');
  if(!enabled(request,context,env))return fail(404,'Motion test links are not available.');
  const body=await readBody(request);
  if(!accepts(env.HUGS_MOTION_TEST_SECRET,body?.token,now()))return fail(403,'This motion test link is invalid or expired.');
  try{
   const card=await readCard();
   return readyCard(card)?answer(200,{ok:true,test:true,card:project(card,false)}):fail(404,'The motion test card is not available.');
  }catch{return fail(503,'Could not open this motion test.')}
 };
}
