import {neon} from '@neondatabase/serverless';
import {drainVipMail,membershipMailQueue} from './_shared/vip-membership-mail.mjs';

export const config={schedule:'*/5 * * * *'};
export default async function(){
 const e=process.env;
 const db=e.HUGS_VIP_DATABASE_URL,key=e.HUGS_CARDS_RESEND_API_KEY||e.HL_STUDIO_RESEND_API_KEY||e.RESEND_API_KEY;
 const from=e.HUGS_MEMBER_FROM_EMAIL||e.HUGS_CARDS_EMAIL_FROM||e.HL_STUDIO_EMAIL_FROM;
 // Deploy previews must never email customers, even when inherited variables exist.
 if(e.CONTEXT!=='production'||e.HUGS_VIP_EMAIL_ENABLED!=='1'||!db||!key||!from)return new Response(null,{status:204});
 try{
  await drainVipMail(membershipMailQueue(neon(db)),async(to,content,idempotencyKey)=>{
   const result=await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},
    body:JSON.stringify({from,to:[to],...content})
   });
   if(!result.ok)throw Error('Provider did not accept confirmation');
   return (await result.json()).id;
  });
  return new Response(null,{status:204});
 }catch{
  console.error('VIP membership email queue unavailable');
  return new Response(null,{status:503});
 }
}
