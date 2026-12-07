import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {makeGiftDraftTest} from "../netlify/functions/gift-stack-printful-draft-test.mjs";
const origin="https://deploy-preview-80--hugslinks-web-build.netlify.app",site="87e6d732-ba69-413e-a912-35550c6e5106";
const context={site:{id:site},deploy:{context:"deploy-preview"}};
const id=991725,storeId="277133",external="hl-p80-warm-hug-draft-v1";
const now=Date.parse("2026-12-07T03:00:00.000Z"),token="k".repeat(43);
const conf=JSON.stringify({allowCleanup:true,expiresAt:new Date(now+60_000).toISOString(),operatorTokenSha256:createHash("sha256").update(token).digest("hex")});
const redactedOrder={id,external_id:external,store:Number(storeId),status:"archived",
 recipient:{name:"HUGSLinks Draft Test",address1:"19749 Dearborn St",city:"Chatsworth",state_code:"CA",country_code:"US",zip:"91311"},
 items:[],shipments:[]};
function setup({v2=404,legacy=200,prior=true,ledgerState="draft_verified"}={}){
 const calls=[];
 const ledger={get:async key=>!prior?null:key.endsWith("/cleanup")?{state:"cleanup_uncertain"}:{schema:1,state:ledgerState,orderId:id,storeId,fileIds:{tee:88811,mug:88812}}};
 const fetcher=async(url,opts)=>{
  assert.equal(opts.method,"GET"); assert.equal(opts.body,undefined);
  calls.push(url);
  const path=new URL(url).pathname;
  if(path==="/stores"){assert.equal(opts.headers["X-PF-Store-Id"],undefined);
   return Response.json({result:[{id:Number(storeId),name:"hugslinks's Store",type:"native"}]});
  }
  assert.equal(opts.headers["X-PF-Store-Id"],storeId);
  if(path==="/orders/@"+external||path==="/orders/"+id)return legacy===404?new Response(null,{status:404}):Response.json({result:redactedOrder});
  if(path==="/v2/orders/"+id)return v2===404?new Response(null,{status:404}):Response.json({data:{id,external_id:external,store_id:Number(storeId),status:"draft"}});
  if(path==="/v2/orders/"+id+"/shipments")return v2===404?new Response(null,{status:404}):Response.json({data:[{tracking_number:"DO-NOT-ECHO",id:42,shipping_address:"PRIVATE"}]});
  throw Error("Unexpected fixture call");
 };
 const app=makeGiftDraftTest({env:{PRINTFUL_API_TOKEN:"PRIVATE-SUPPLIER-CREDENTIAL",GIFT_STACK_PRINTFUL_DRAFT_TEST_APPROVAL:conf},now:()=>now,openLedger:async()=>ledger,fetcher});
 const call=(action="read-approved-draft",ctx=context)=>app(new Request(origin+"/.netlify/functions/gift-stack-printful-draft-test",{
  method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({action})
 }),ctx);
 return {call,calls};
}
test("reports archived legacy projection distinctly from V2 404; no identifiers or private details",async()=>{
 const f=setup(),res=await f.call(),raw=await res.text();
 assert.equal(res.status,200);
 for(const s of [id,storeId,external,"Dearborn","PRIVATE","88811"])assert.ok(!raw.includes(String(s)));
 const r=JSON.parse(raw).reconciliation;
 assert.equal(r.classification,"no_active_draft_legacy_record_may_remain");
 assert.deepEqual(r.legacyInternal,{lookup:"found",status:"archived",shipments:"none"});
 assert.deepEqual(r.v2Internal,{lookup:"not_found"});
 assert.deepEqual(r.v2Shipments,{lookup:"not_found"});
 assert.equal(r.cleanupAttempted,true);assert.equal(r.cleanupVerified,false);
});
test("parses documented V2 data and checks only for shipment array presence",async()=>{
 const f=setup({v2:200}),raw=await(await f.call()).text(),r=JSON.parse(raw).reconciliation;
 assert.deepEqual(r.v2Internal,{lookup:"found",status:"draft",shipments:"not_reported"});
 assert.deepEqual(r.v2Shipments,{lookup:"found",shipments:"present"});
 assert.ok(!raw.includes("DO-NOT-ECHO")&&!raw.includes("PRIVATE"));
 assert.equal(r.cleanupVerified,false);
});
test("mutation intents fail before network and non-preview context fails closed",async()=>{
 const f=setup();
 for(const action of ["create-approved-draft","cleanup-approved-draft","confirm-approved-draft"])
  assert.equal((await f.call(action)).status,400);
 assert.equal((await f.call("read-approved-draft",{...context,deploy:{context:"production"}})).status,404);
 assert.equal(f.calls.length,0);
});
test("confirmed deletion ledger plus two absent API projections verifies cleanup",async()=>{
 const f=setup({legacy:404,ledgerState:"draft_deleted"});
 const r=(await(await f.call()).json()).reconciliation;
 assert.equal(r.cleanupVerified,true);
 assert.equal(r.legacyInternal.lookup,"not_found");
});
