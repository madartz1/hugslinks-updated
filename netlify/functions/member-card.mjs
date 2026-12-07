import { getStore } from '@netlify/blobs';
import { vipAccountDatabase } from './_shared/vip-account-database.mjs';
import { readSession } from './_shared/hugs-card-links.mjs';
import { getVipByEmail, getVipByLegacyToken, isVipLegacyCutoverOpen } from './_shared/vip-membership.mjs';

const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const json=(body,status=200)=>Response.json(body,{status,headers});
const project=(member)=>({number:member.number,
  displayNumber:String(member.number).padStart(4,'0')+'/3333',
  name:member.name||'',createdAt:member.createdAt||null});

export function makeMemberCardHandler({secret,findByEmail,findByToken,cutoverOpen,legacyToken}){
 return async request=>{
  if(request.method!=='GET')return json({ok:false},405);
  const url=new URL(request.url);
  if(url.searchParams.get('account')==='1'){
   const bearer=request.headers.get('authorization')||'';
   const owner=secret&&bearer.startsWith('Bearer ')?readSession(bearer.slice(7),secret):null;
   if(!owner)return json({ok:false},401);
   if(!findByEmail)return json({ok:false},503);
   try{
    const member=await findByEmail(owner);
    return member?json({ok:true,member:project(member)}):json({ok:false},404);
   }catch{return json({ok:false},503);}
  }
  const token=url.searchParams.get('token')||'';
  if(!/^[a-f0-9]{48}$/.test(token))return json({ok:false},400);
  // After cutover, only the canonical entitlement can authorize a legacy token.
  // A stale Blob must never restore a revoked credential.
  try{
   if(findByToken&&cutoverOpen&&await cutoverOpen()){
    const member=await findByToken(token);
    if(!member)return json({ok:false},404);
    let original;
    try{original=await legacyToken(token);}catch{/* Name is optional. */}
    const name=original?.number===member.number?original.name:'';
    return json({ok:true,member:project({...member,name})});
   }
   const member=await legacyToken(token);
   return member?json({ok:true,member:project(member)}):json({ok:false},404);
  }catch{return json({ok:false},503);}
 };
}
export default async request=>{
 const db=vipAccountDatabase(request.url);
 const live=['hugslinks.com','www.hugslinks.com','hugslinks-web-build.netlify.app'].includes(new URL(request.url).hostname);
 return makeMemberCardHandler({
  secret:process.env.HUGS_CARDS_AUTH_SECRET||process.env.HL_STUDIO_AUTH_SECRET,
  findByEmail:db?email=>getVipByEmail(db,email):null,
  findByToken:db?token=>getVipByLegacyToken(db,token):null,
  cutoverOpen:db?()=>isVipLegacyCutoverOpen(db):null,
  legacyToken:live?token=>getStore({name:'hugs-original-333',consistency:'strong'}).get('token:'+token,{type:'json'}):async()=>null
 })(request);
};
