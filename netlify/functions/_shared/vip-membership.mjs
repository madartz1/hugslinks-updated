import {createHash} from "node:crypto";

export const VIP_CAP=3333;
export const hashVipValue=(kind,value)=>createHash("sha256").update("hugslinks:vip:v1\0"+kind+"\0"+value).digest("hex");
export function normalizeVipEmail(value){
 if(typeof value!=="string")return null;
 const normalized=value.trim().toLowerCase();
 return normalized.length<=254&&/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(normalized)?normalized:null;
}
export const legacyTokenHash=token=>typeof token==="string"&&/^[a-f0-9]{48}$/.test(token)?hashVipValue("legacy-token",token):null;
export const vipSessionHash=session=>typeof session==="string"&&/^cs_(?:live|test)_[A-Za-z0-9]{1,250}$/.test(session)?hashVipValue("stripe-session",session):null;
function safeNumber(number){return Number.isInteger(number)&&number>=1&&number<=VIP_CAP;}
function vm(row){
 if(!safeNumber(row?.number))return null;
 const createdAt=new Date(row.created_at);
 return Number.isFinite(createdAt.getTime())?{number:row.number,displayNumber:String(row.number).padStart(4,"0")+"/3333",createdAt:createdAt.toISOString()}:null;
}
// The caller must bind the verified account to the Stripe Checkout session. This
// helper deliberately does not accept buyer-entered checkout/contact email as proof.
export async function allocateVipMembership(sql,{verifiedAccountEmail,checkoutSessionId,paidAmountCents,currency,paidAt}={}){
 const email=normalizeVipEmail(verifiedAccountEmail);
 const session=vipSessionHash(checkoutSessionId);
 if(!email||!session||!checkoutSessionId.startsWith("cs_live_")||
  currency!=="usd"||!Number.isInteger(paidAmountCents)||paidAmountCents<=0||paidAmountCents>2147483647)
  throw new TypeError("A verified live paid VIP Checkout proof is required.");
 const time=paidAt==null?null:new Date(paidAt);
 if(time&&!Number.isFinite(time.getTime()))throw new TypeError("Invalid verified checkout time.");
 const account=hashVipValue("account",email);
 const [row]=await sql`SELECT status,number FROM hugs_vip_allocate(${account}::text,${session}::text,${paidAmountCents}::int,${time?.toISOString()??null}::timestamptz,${email}::text)`;
 if(!row||(["issued","existing"].includes(row.status)?!safeNumber(row.number):
  !["sold_out","reconciliation_required","ineligible"].includes(row.status)||row.number!==null))throw new Error("VIP allocation result could not be verified.");
 return {status:row.status,number:row.number};
}
export async function getVipByEmail(sql,email){
 const normalized=normalizeVipEmail(email);
 if(!normalized)return null;
 const [row]=await sql`SELECT number,created_at FROM hugs_vip_active_accounts
  WHERE identity_sha256=${hashVipValue("account",normalized)}`;
 return vm(row);
}
export async function getVipByLegacyToken(sql,token){
 const digest=legacyTokenHash(token);
 if(!digest)return null;
 const [row]=await sql`SELECT a.number,c.created_at FROM hugs_vip_legacy_credentials a
  JOIN hugs_vip_active_claims c USING(number)
  WHERE a.token_sha256=${digest}`;
 return vm(row);
}

export async function recordVipPaymentReversal(sql,{checkoutSessionId,eventId,kind,occurredAt}={}){
 const session=vipSessionHash(checkoutSessionId);
 if(!session||!checkoutSessionId.startsWith("cs_live_")||typeof eventId!=="string"||
  !/^evt_[A-Za-z0-9]{1,250}$/.test(eventId)||!["full_refund","fraud"].includes(kind))
  throw new TypeError("A verified live VIP reversal event is required.");
 const time=occurredAt==null?null:new Date(occurredAt);
 if(time&&!Number.isFinite(time.getTime()))throw new TypeError("Invalid verified reversal time.");
 const event=hashVipValue("stripe-reversal",eventId);
 const [row]=await sql`SELECT hugs_vip_reverse_payment(${session}::text,${event}::text,${kind}::text,${time?.toISOString()??null}::timestamptz) AS status`;
 if(!["recorded","already_recorded","reconciliation_required"].includes(row?.status))
  throw new Error("VIP reversal result could not be verified.");
 return {status:row.status};
}

// Once cutover is open, a missing canonical credential may be a revoked legacy
// award. Do not fallback to the old Blob bearer lookup in that case.
export async function isVipLegacyCutoverOpen(sql){
 const [row]=await sql`SELECT reconciled_at IS NOT NULL AS ready FROM hugs_vip_control WHERE singleton`;
 return row?.ready===true;
}
