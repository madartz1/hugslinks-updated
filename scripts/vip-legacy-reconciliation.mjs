import {hashVipValue, legacyTokenHash, normalizeVipEmail, vipSessionHash} from "../netlify/functions/_shared/vip-membership.mjs";

export const legacyStores=Object.freeze({
 originals:"hugs-original-333", campaign:"hugs-333-members",
 indexes:"hugs-333-member-emails", payments:"hugs-333-payments"
});
const safeTime=value=>{
 const d=typeof value==="string"?new Date(value):null;
 return d&&Number.isFinite(d.getTime())?d.toISOString():null;
};
const number=value=>{
 if(typeof value==="string"&&!/^\d{1,3}$/.test(value))return null;
 if(typeof value!=="string"&&typeof value!=="number")return null;
 const n=Number(value);return Number.isInteger(n)&&n>=1&&n<=333?n:null;
};
const account=value=>{
 const normalized=normalizeVipEmail(value);
 return normalized?hashVipValue("account",normalized):null;
};
// No report contains emails, raw Stripe IDs, passwords, or bearer tokens. The
// separate plan is still private, since it contains pseudonymous identity hashes.
export function planVipReconciliation({originalMembers,originalTokens,campaignMembers,campaignIndexes,campaignPayments}={}){
 const issues=[],claims=new Map(),members=new Map(),credentials=new Map(),receiptMap=new Map(),duplicates=[];
 const originalByNumber=new Map();
 const problem=(code,source,n)=>issues.push({code,source,...(Number.isInteger(n)?{number:n}:{})});
 const input=[originalMembers,originalTokens,campaignMembers,campaignIndexes,campaignPayments];
 if(input.some(x=>!Array.isArray(x)))return {ready:false,issues:[{code:"incomplete_source_scan",source:"legacy"}]};
 function reserve(n,identity,createdAt,source){
  const old=claims.get(n);
  if(old&&old.identity_sha256!==identity){problem("number_claimed_by_distinct_identities",source,n);return false;}
  if(!old||createdAt<old.created_at)claims.set(n,{number:n,identity_sha256:identity,created_at:createdAt});
  return true;
 }
 function link(n,identity,source){
  const older=members.get(identity);
  if(older&&older.number!==n){problem("identity_claimed_distinct_numbers",source,n);return;}
  members.set(identity,{identity_sha256:identity,number:n});
 }
 function token(n,id,source){
  const existing=credentials.get(id);
  if(existing&&existing.number!==n)problem("token_claimed_distinct_numbers",source,n);
  else credentials.set(id,{token_sha256:id,number:n});
 }
 function receipt(rawSession,n,identity,createdAt,amount,source){
  if(rawSession===undefined||rawSession===null||rawSession==="")return;
  const session=vipSessionHash(rawSession);
  if(!session||!rawSession.startsWith("cs_live_")){problem("legacy_receipt_session_unverified",source,n);return;}
  const prior=receiptMap.get(session);
  if(prior&&(prior.number!==n||prior.identity_sha256!==identity||
   prior.paid_amount_cents!=null&&amount!=null&&prior.paid_amount_cents!==amount)){
    problem("receipt_claimed_distinct_members",source,n);return;
  }
  receiptMap.set(session,{session_sha256:session,number:n,identity_sha256:identity,paid_at:prior?.paid_at&&prior.paid_at<createdAt?prior.paid_at:createdAt,
   paid_amount_cents:amount??prior?.paid_amount_cents??null});
 }
 for(const {key,value:v} of originalMembers){
  const n=number(v?.number), when=safeTime(v?.createdAt);
  const legacyToken=legacyTokenHash(v?.token);
  if(!n||key!=="member:"+String(n).padStart(3,"0")||!when||!legacyToken){problem("original_member_unverified","original",n);continue;}
  // A legacy token may exist without an account mailbox. Preserve its credential
  // and unique number but do not grant it to any account.
  const activeIdentity=account(v.email),identity=activeIdentity??hashVipValue("legacy-without-account","original:"+n);
  if(!reserve(n,identity,when,"original"))continue;
  originalByNumber.set(n,{identity,activeIdentity});
  if(activeIdentity)link(n,identity,"original");
  token(n,legacyToken,"original");
  receipt(v.stripeSessionId,n,identity,when,null,"original");
 }
 for(const {key,value:v} of originalTokens){
  const n=number(v?.number), tokenDigest=legacyTokenHash(v?.token), old=originalByNumber.get(n);
  if(!n||!tokenDigest||key!=="token:"+v.token||!old||old.activeIdentity!==account(v?.email)){
   problem("original_token_owner_conflict","original",n);continue;
  }
  token(n,tokenDigest,"original");
  receipt(v.stripeSessionId,n,old.identity,safeTime(v?.createdAt)??claims.get(n).created_at,null,"original");
 }
 for(const {key,value:v} of campaignMembers){
  const n=number(v?.member_number),when=safeTime(v?.joined_at),identity=account(v?.email);
  if(!n||key!=="member-"+String(n).padStart(3,"0")||!when||!identity||!["active","duplicate-email-reservation"].includes(v?.status)||
    v.payment_status!=="paid"||!Number.isSafeInteger(v.amount_total)||v.amount_total<=0||
    typeof v.stripe_session_id!=="string"||!v.stripe_session_id.startsWith("cs_live_")){
   problem("campaign_member_unverified","campaign",n);continue;
  }
  if(!reserve(n,identity,when,"campaign"))continue;
  if(v.status==="duplicate-email-reservation"){
   duplicates.push({n,canonical:number(v.replaced_by_member_number),identity,when,session:v.stripe_session_id,amount:v.amount_total});
  }else{
   link(n,identity,"campaign");
   receipt(v.stripe_session_id,n,identity,when,v.amount_total,"campaign");
  }
 }
 for(const dup of duplicates){
  if(!dup.canonical||dup.canonical===dup.n||members.get(dup.identity)?.number!==dup.canonical)
   problem("orphaned_duplicate_reservation","campaign",dup.n);
  else receipt(dup.session,dup.canonical,dup.identity,dup.when,dup.amount,"campaign");
 }
 for(const {key,value:v} of campaignIndexes){
  const n=number(v?.member_number),email=normalizeVipEmail(v?.email),identity=account(email);
  if(!n||!email||key!==encodeURIComponent(email)||members.get(identity)?.number!==n)
   problem("campaign_email_index_conflict","campaign",n);
 }
 for(const {key,value:v} of campaignPayments){
  if(!v?.member_number)continue;
  const n=number(v.member_number),identity=account(v.email)??claims.get(n)?.identity_sha256;
  const time=safeTime(v.created_at??v.completed_at)??claims.get(n)?.created_at;
  if(!n||!identity||!time||key!==v.stripe_session_id||members.get(identity)?.number!==n){
   problem("campaign_payment_link_conflict","campaign",n);continue;
  }
  receipt(key,n,identity,time,null,"campaign");
 }
 const plan={
  claims:[...claims.values()].sort((a,b)=>a.number-b.number),
  accounts:[...members.values()].sort((a,b)=>a.number-b.number),
  credentials:[...credentials.values()].sort((a,b)=>a.token_sha256.localeCompare(b.token_sha256)),
  receipts:[...receiptMap.values()].sort((a,b)=>a.session_sha256.localeCompare(b.session_sha256))
 };
 const counts=Object.fromEntries(Object.entries(plan).map(([k,v])=>[k,v.length]));
 const sourceCounts=Object.fromEntries(["originalMembers","originalTokens","campaignMembers","campaignIndexes","campaignPayments"].map((name,i)=>[name,input[i].length]));
 if(issues.length)return {ready:false,issues,counts,sourceCounts};
 const fingerprint=hashVipValue("legacy-snapshot",JSON.stringify(plan));
 return {ready:true,issues:[],counts,sourceCounts,fingerprint,plan};
}
// Read-only helpers for a separately authorized operator in the correct site
// context. Do not run this against a deploy without explicit source access.
export async function readVipLegacySources(openStore){
 async function collect(name,prefix,max){
  const store=await openStore(name), keys=new Set();
  for await(const page of store.list({...(prefix?{prefix}:{}),paginate:true})){
   if(!Array.isArray(page?.blobs))throw Error("Incomplete VIP legacy inventory.");
   for(const row of page.blobs){
    if(typeof row?.key!=="string"||(prefix&&!row.key.startsWith(prefix))||keys.has(row.key)||keys.size>=max)
     throw Error("Incomplete VIP legacy inventory.");
    keys.add(row.key);
   }
  }
  const rows=[];
  for(let i=0;i<keys.size;i+=12){
   const current=[...keys].slice(i,i+12);
   const batch=await Promise.all(current.map(async key=>({key,value:await store.get(key,{type:"json",consistency:"strong"})})));
   if(batch.some(row=>!row.value||typeof row.value!=="object"||Array.isArray(row.value)))
    throw Error("VIP inventory changed during scan.");
   rows.push(...batch);
  }
  return rows;
 }
 const [originalMembers,originalTokens,campaignMembers,campaignIndexes,campaignPayments]=await Promise.all([
  collect(legacyStores.originals,"member:",333),collect(legacyStores.originals,"token:",1000),
  collect(legacyStores.campaign,"member-",333),collect(legacyStores.indexes,"",1000),collect(legacyStores.payments,"",10000)
 ]);
 return {originalMembers,originalTokens,campaignMembers,campaignIndexes,campaignPayments};
}
