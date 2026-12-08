import {comfortSandboxNotices} from '../../../app/hugs-hold-comfort-notices.mjs';

const preview='https://deploy-preview-91--hugslinks-web-build.netlify.app';
const sink='delivered@resend.dev';
const base='https://api.resend.com/emails';
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const proofPattern=/^\/app\/comfort-hug-card-preview\.html#[a-f0-9]{64}\.[0-9]{13}\.[A-Za-z0-9_-]{43}$/;
const validKey=s=>/^re_[a-z0-9_-]+$/i.test(s??'');
const allowedStates=new Set(['delivered','sent','queued','scheduled','delivery_delayed','bounced','failed','suppressed','complained']);

export function makeComfortSandboxMail({key,from,fetchImpl=fetch}={}){
 const sender=/^(?:[^<>\r\n]{1,60} <)?[a-z0-9._+-]+@(?:[a-z0-9-]+\.)*hugslinks\.com>?$/i.test(from??'')?from:'HUGSLinks Test <onboarding@resend.dev>';
 async function api(url,init={}){
  if(!validKey(key))throw Error('sandbox_mail_unconfigured');
  return fetchImpl(url,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4000),
    headers:{Authorization:'Bearer '+key,Accept:'application/json',...init.headers}});
 }
 return {
  async send(orderRef,cardPath){
   if(!/^[a-f0-9]{64}$/.test(orderRef??'')||!proofPattern.test(cardPath??''))throw Error('sandbox_card_unverified');
   const draft=comfortSandboxNotices('sandbox_paid').find(item=>item.kind==='recipient');
   const response=await api(base,{method:'POST',
    headers:{'Content-Type':'application/json','Idempotency-Key':'comfort-card-sandbox-v1-'+orderRef},
    body:JSON.stringify({from:sender,to:[sink],subject:draft.subject,text:draft.body+'\n\n'+draft.label+': '+preview+cardPath+
      '\n\nDelivery simulation only. No customer inbox was contacted.'})});
   const result=await response.json();
   if(!response.ok||!idPattern.test(result?.id??''))throw Error('sandbox_mail_unverified');
   return result.id;
  },
  async status(id){
   if(!idPattern.test(id??''))return 'unverified';
   const response=await api(base+'/'+id);
   if(!response.ok)return 'unverified';
   const result=await response.json();
   if(result?.id!==id||!Array.isArray(result.to)||result.to.length!==1||result.to[0]!==sink||
      !allowedStates.has(result.last_event))return 'unverified';
   return result.last_event;
  }
 };
}

// After verified sandbox payment and quote only. A browser can never supply an email address.
export async function runComfortSandboxMail({provider,store,orderRef,order,cardPath,now}){
 if(order?.supplierQuoteVerified!==true||!cardPath)return {status:409,error:'sandbox_quote_required'};
 const k='email-probe/'+orderRef;
 const seen=await store.get(k,{type:'json',consistency:'strong'});
 if(seen?.delivered)return {mailState:'delivered'};
 if(seen?.id){
  const slot=await store.setJSON('email-poll/'+orderRef+'/'+Math.floor(now/15000),{poll:true},{onlyIfNew:true});
  if(!slot.modified)return {mailState:'accepted'};
  let state;
  try{state=await provider.status(seen.id);}catch{return {mailState:'accepted'};}
  if(state==='delivered'){
   await store.setJSON(k,{id:seen.id,delivered:true});
   return {mailState:'delivered'};
  }
  if(['bounced','failed','suppressed','complained'].includes(state))return {mailState:'failed'};
  return {mailState:'accepted'};
 }
 if(seen)return {status:409,error:'sandbox_mail_already_attempted'};
 const own=await store.setJSON(k,{claimed:true},{onlyIfNew:true});
 if(!own.modified)return {status:409,error:'sandbox_mail_already_attempted'};
 const day=new Date(now).toISOString().slice(0,10);
 let budget=false;
 for(let i=0;i<2;i++){
  if((await store.setJSON('email-quota/'+day+'/'+i,{ref:orderRef},{onlyIfNew:true})).modified){budget=true;break;}
 }
 if(!budget)return {status:429,error:'sandbox_mail_limit'};
 try{
  const id=await provider.send(orderRef,cardPath);
  await store.setJSON(k,{id});
  return {mailState:'accepted'};
 }catch{return {status:502,error:'sandbox_mail_unverified'};}
}
