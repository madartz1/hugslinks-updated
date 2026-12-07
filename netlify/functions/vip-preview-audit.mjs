import {createHash,timingSafeEqual} from 'node:crypto';
import {getStore} from '@netlify/blobs';
import {planVipReconciliation,readVipLegacySources} from '../../scripts/vip-legacy-reconciliation.mjs';
import {membershipMail} from './_shared/vip-membership-mail.mjs';
import memberCard from './member-card.mjs';
import {proveVipPreview} from './_shared/vip-preview-proof.mjs';
import {sessionFor} from './_shared/hugs-card-links.mjs';

const preview='deploy-preview-82--hugslinks-web-build.netlify.app';
const expires=Date.parse('2026-12-09T00:00:00Z');
const digest=(s)=>createHash('sha256').update(s).digest();
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}});
export default async request=>{
 const url=new URL(request.url);
 const key=process.env.HUGS_VIP_PR82_AUDIT_KEY;
 if(url.hostname!==preview||request.method!=='POST'||Date.now()>=expires||!key||
  !timingSafeEqual(digest(request.headers.get('authorization')||''),digest('Bearer '+key)))return reply({ok:false},404);
 try{
  if(url.searchParams.get('check')==='approved-owner-inbox'){
   if(!process.env.HUGS_VIP_PR82_DATABASE_URL||Date.now()>=Date.parse('2026-12-07T08:00:00Z'))return reply({ok:false},404);
   const to=(request.headers.get('x-vip-test-recipient')||'').trim().toLowerCase();
   if(digest(to).toString('hex')!=='837a1b2d7f6586eafff1ee69c2f4e61c1bbc078a81429aa81f95a54f23e08ae7')return reply({ok:false},404);
   const e=process.env;
   const from=e.HUGS_MEMBER_FROM_EMAIL||e.HUGS_CARDS_EMAIL_FROM||e.HL_STUDIO_EMAIL_FROM;
   const key=e.HUGS_CARDS_RESEND_API_KEY||e.HL_STUDIO_RESEND_API_KEY||e.RESEND_API_KEY;
   if(!from||!key)return reply({ok:false,reason:'sender_not_available_in_preview'},503);
   const sample=membershipMail(1);
   const label='This is a delivery test. No membership was issued.';
   const send=await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'hugs-vip-pr82-approved-owner-sample-20261207-v1'},
    body:JSON.stringify({from,to:[to],subject:'[TEST] '+sample.subject,text:label+'\n\n'+sample.text,html:sample.html.replace('<h1>','<p>'+label+'</p><h1>')})
   });
   if(!send.ok)return reply({ok:false,reason:'provider_rejected',providerStatus:send.status},502);
   const {id}=await send.json();
   return reply({accepted:Boolean(id)},id?200:502);
  }
  if(url.searchParams.get('check')==='synthetic-purchase'){
   const result=await proveVipPreview(process.env.HUGS_VIP_PR82_DATABASE_URL);
   return reply(result,Object.values(result).every(Boolean)?200:502);
  }
  if(url.searchParams.get('check')==='synthetic-account'){
   const auth=process.env.HUGS_CARDS_AUTH_SECRET||process.env.HL_STUDIO_AUTH_SECRET;
   if(!auth||!process.env.HUGS_VIP_PR82_DATABASE_URL)return reply({ok:false,reason:'preview_not_configured'},503);
   const endpoint=url.origin+'/.netlify/functions/member-card?account=1';
   const fixture=async address=>memberCard(new Request(endpoint,{headers:{authorization:'Bearer '+sessionFor(address,auth)}}));
   const [allow,deny,anonymous]=await Promise.all([fixture('vip-buyer-fixture@example.invalid'),fixture('vip-other-fixture@example.invalid'),memberCard(new Request(endpoint))]);
   const allowed=await allow.json();
   const result={verifiedFixture:allow.status===200&&allowed.member?.number===1&&allowed.member?.displayNumber==='0001/3333',wrongAccountDenied:deny.status===404,unauthenticatedDenied:anonymous.status===401};
   return reply(result,Object.values(result).every(Boolean)?200:502);
  }
  // Reads the two existing site-wide stores without modifying or exporting any records.
  const findings=planVipReconciliation(await readVipLegacySources(name=>getStore({name,consistency:'strong'})));
  const issueCounts={};
  for(const finding of findings.issues)issueCounts[finding.code]=(issueCounts[finding.code]||0)+1;
  return reply({ready:findings.ready,counts:findings.counts,sourceCounts:findings.sourceCounts,issueCounts});
 }catch{return reply({ok:false,reason:'read_could_not_be_verified'},503);}
};
