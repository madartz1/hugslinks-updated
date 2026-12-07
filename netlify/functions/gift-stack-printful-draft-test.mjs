import {createHash,timingSafeEqual} from "node:crypto";
import {boundedBody} from "./_gift-stack/stripe.mjs";
import {cents} from "./_gift-stack/printful-preflight.mjs";

const ORIGIN="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const SITE_ID="87e6d732-ba69-413e-a912-35550c6e5106";
const MAX_AUTH_MS=15*60*1000;
const EXTERNAL_ID="hl-p80-warm-hug-draft-v1";
const STORE_NAME="hugslinks\u0027s Store";
const ORDER_BASE="https://api.printful.com/orders/";
const V2_BASE="https://api.printful.com/v2/orders/";
const FIND_URL=ORDER_BASE+"@"+EXTERNAL_ID;
const ATTEMPT=EXTERNAL_ID+"/create",CLEANUP=EXTERNAL_ID+"/cleanup";
const itemSpecs=Object.freeze([
 {key:"tee",variant:4012,type:"front",w:1800,h:2400,dpi:150},
 {key:"mug",variant:1320,type:"default",w:2700,h:1050,dpi:300}
]);
const recipient=Object.freeze({name:"HUGSLinks Draft Test",address1:"19749 Dearborn St",city:"Chatsworth",state_code:"CA",country_code:"US",zip:"91311"});
const actions=new Set(["read-approved-draft"]);
const int=n=>Number.isSafeInteger(n)&&n>0;
const idShape=/^[1-9][0-9]{0,14}$/;
const body=(status,data,extra={})=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",Vary:"Authorization",...extra}});
const read=(store,key)=>store.get(key,{type:"json",consistency:"strong"});
function parseGrant(value,now){
 try{
  if(typeof value!=="string"||value.length>512)return null;
  const grant=JSON.parse(value);
  if(!grant||Array.isArray(grant)||Object.keys(grant).sort().join()!=="allowCleanup,expiresAt,operatorTokenSha256"||
   typeof grant.allowCleanup!=="boolean"||
   !/^[a-f0-9]{64}$/.test(grant.operatorTokenSha256??"")||
   typeof grant.expiresAt!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(grant.expiresAt))return null;
  const expiry=Date.parse(grant.expiresAt);
  if(!Number.isFinite(expiry)||new Date(expiry).toISOString()!==grant.expiresAt||expiry<=now||expiry-now>MAX_AUTH_MS)return null;
  return {...grant,expiry};
 }catch{return null;}
}
function auth(req,grant){
 const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get("authorization")??"");
 return !!match&&timingSafeEqual(createHash("sha256").update(match[1]).digest(),Buffer.from(grant.operatorTokenSha256,"hex"));
}
function supplier(fetcher,token,storeId){
 return async url=>{
  try{
   const r=await fetcher(url,{method:"GET",redirect:"error",signal:AbortSignal.timeout(5500),
    headers:{Authorization:"Bearer "+token,...(storeId?{"X-PF-Store-Id":storeId}:{}),Accept:"application/json"}});
   if(!r.ok||r.status===204)return {code:r.status};
   let parsed;try{parsed=await r.json();}catch{return {code:r.status};}
   return {code:r.status,data:url.startsWith(V2_BASE)?parsed?.data:parsed?.result,paging:parsed?.paging};
  }catch{return {code:0};}
 };
}
async function openDraftLedger(){
 const {getStore}=await import("@netlify/blobs");
 return getStore({name:"gift-stack-preview-supplier-draft-v1",consistency:"strong"});
}
const safeState=new Set(["create_requested","draft_verified","provider_rejected","create_uncertain","draft_deleted","cleanup_uncertain"]);
function addressVerified(r){
 const normalized=x=>typeof x==="string"?x.toLowerCase().trim().replace(/\s+/g," ").replace(/\.$/,""):"";
 const street=x=>normalized(x).replace(/ street$/," st");
 const name=x=>normalized(x).replace(/[-_]/g," ").replace(/\s+/g," ");
 return street(r?.address1)===street(recipient.address1)&&normalized(r?.city)===normalized(recipient.city)&&r.state_code===recipient.state_code&&
  r.country_code===recipient.country_code&&/^91311(?:-\d{4})?$/.test(r.zip??"")&&
  (!r.name||name(r.name)===name(recipient.name))&&!r.email&&!r.phone;
}
function evidence(data,storeId,ids){
 // Both documented V1 create and GET return a flat result with items on the order.
 const o=data;
 const valid=int(o?.id)&&o.external_id===EXTERNAL_ID&&String(o.store)===storeId&&addressVerified(o.recipient);
 if(!valid)return null;
 const lines=Array.isArray(o.items)&&o.items.length===2?itemSpecs.map(s=>o.items.filter(v=>v?.variant_id===s.variant&&v.quantity===1)):[];
 const variantsVerified=lines.length===2&&lines.every(line=>line.length===1);
 const recognized=variantsVerified&&lines.every(([line],i)=>{
  const spec=itemSpecs[i],file=Array.isArray(line.files)&&line.files.length===1?line.files[0]:null;
  const typeOK=file?.type===spec.type||(spec.key==="tee"&&file?.type==="default");
  return int(ids?.[spec.key])&&file?.id===ids[spec.key]&&typeOK&&file.status==="ok";
 });
 return {id:o.id,status:o.status,recognized,variantsVerified,order:o};
}
function safeEvidence(e){
 const c=e?.order?.costs;
 const amounts=c?.currency==="USD"?{subtotalCents:cents(c.subtotal),shippingCents:cents(c.shipping),taxCents:cents(c.tax),totalCents:cents(c.total)}:null;
 return {supplier:"Printful",testOnly:true,
  draftStatus:e?.status==="draft"?"draft":e?.status==="canceled"||e?.status==="cancelled"?"cancelled":"not_verified",
  itemCount:e?.variantsVerified?2:null,designsRecognized:e?.recognized===true,
  costs:amounts&&Object.values(amounts).some(x=>x!==null)?{currency:"USD",...amounts}:null,
  confirmationRequested:false,fulfillmentRequested:false,paymentRequested:false,emailsRequested:false};
}
const readStatus=new Set(["draft","failed","pending","inprocess","onhold","partial","fulfilled","cancelled","canceled","archived","removed","deleted"]);
const shipmentState=value=>Array.isArray(value)?(value.length?"present":"none"):"not_reported";
function lookupState(code){return code===404?"not_found":code===401||code===403?"access_denied":code===200?"found":"unavailable";}
function projectRead(r,id,storeId){
 const lookup=lookupState(r.code);
 if(lookup!=="found")return {lookup};
 const x=r.data;
 if(!x||x.id!==id||x.external_id!=null&&x.external_id!==EXTERNAL_ID||
   (x.store??x.store_id)!=null&&String(x.store??x.store_id)!==storeId)return {lookup:"identity_not_verified"};
 const status=readStatus.has(x.status)?(x.status==="canceled"?"cancelled":x.status):"unrecognized";
 return {lookup:"found",status,shipments:shipmentState(x.shipments)};
}
function shipmentProjection(r){
 const lookup=lookupState(r.code);
 if(lookup!=="found")return {lookup};
 return {lookup,shipments:shipmentState(r.data)};
}
async function resolveStore(fetcher,token,configured){
 const r=await supplier(fetcher,token,null)("https://api.printful.com/stores");
 if(r.code!==200||!Array.isArray(r.data)||r.paging?.offset>0||
  Number.isFinite(r.paging?.total)&&r.paging.total!==r.data.length)return null;
 const found=r.data.filter(s=>s?.name===STORE_NAME);
 if(found.length!==1||!int(found[0].id)||found[0].type!=="native")return null;
 const id=String(found[0].id);
 return (!configured||configured===id)?id:null;
}
export function makeGiftDraftTest({env=process.env,now=Date.now,openLedger=openDraftLedger,fetcher=globalThis.fetch}={}){
 return async (req,context)=>{
  if(new URL(req.url).origin!==ORIGIN||context?.site?.id!==SITE_ID||context?.deploy?.context!=="deploy-preview")
   return body(404,{error:"not_available"});
  if(req.method!=="POST")return body(405,{error:"method_not_allowed"},{Allow:"POST"});
  if(req.headers.has("origin")&&req.headers.get("origin")!==ORIGIN)return body(403,{error:"same_origin_required"});
  const grant=parseGrant(env.GIFT_STACK_PRINTFUL_DRAFT_TEST_APPROVAL,now());
  if(!grant)return body(404,{error:"not_available"});
  if(!auth(req,grant))return body(401,{error:"operator_unauthorized"});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")??""))return body(415,{error:"json_required"});
  let action;
  try{
   const x=JSON.parse((await boundedBody(req,256)).toString("utf8"));
   if(!x||Array.isArray(x)||Object.keys(x).join()!=="action"||!actions.has(x.action))throw Error();
   action=x.action;
  }catch{return body(400,{error:"fixed_action_required"});}
  const token=env.PRINTFUL_API_TOKEN?.trim(),configuredId=env.PRINTFUL_STORE_ID?.trim();
  if(!token||/[\r\n]/.test(token)||configuredId&&!idShape.test(configuredId))return body(503,{error:"preview_supplier_not_configured"});
  try{
   const store=await openLedger(), prior=await read(store,ATTEMPT);
   const storeId=await resolveStore(fetcher,token,configuredId);
   if(!storeId||prior&&prior.storeId!==storeId)return body(409,{error:"named_supplier_store_not_verified"});
   const request=supplier(fetcher,token,storeId);
    if(!prior)return body(404,{error:"draft_not_attempted"});
    const legacyExternal=await request(FIND_URL);
    const fresh=evidence(legacyExternal.data,storeId,prior.fileIds);
    if(fresh&&prior.orderId&&prior.orderId!==fresh.id)return body(409,{error:"draft_identity_mismatch"});
    const known=int(prior.orderId)?prior.orderId:fresh?.id;
    if(!int(known))return body(409,{error:"draft_not_verified",...safeEvidence()});
    const [legacyInternal,current,shipments]=await Promise.all([
     request(ORDER_BASE+String(known)),request(V2_BASE+String(known)),request(V2_BASE+String(known)+"/shipments")
    ]);
    const project=r=>projectRead(r,known,storeId);
    const legacy=project(legacyInternal),v2=project(current),external=project(legacyExternal);
    const shipmentRead=shipmentProjection(shipments);
    const terminal=new Set(["deleted","removed","archived","cancelled"]);
    const legacyTerminal=terminal.has(legacy.status)||terminal.has(external.status);
    const v2Gone=v2.lookup==="not_found";
    const v1Gone=legacy.lookup==="not_found"&&external.lookup==="not_found";
    const classification=v2Gone&&(v1Gone||legacyTerminal)?"no_active_draft_legacy_record_may_remain":
      v2Gone?"not_found_in_v2_legacy_state_needs_review":"provider_state_reported";
    return body(200,{...safeEvidence(fresh),ledgerState:safeState.has(prior.state)?prior.state:"create_uncertain",
     reconciliation:{classification,legacyExternal:external,legacyInternal:legacy,v2Internal:v2,v2Shipments:shipmentRead,
      cleanupAttempted:!!await read(store,CLEANUP),cleanupVerified:prior.state==="draft_deleted"&&v2Gone&&v1Gone}});
  }catch{return body(503,{error:"one_shot_state_uncertain"});}
 };
}
export default makeGiftDraftTest();
