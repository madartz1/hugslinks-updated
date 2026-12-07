import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {makeGiftDraftTest} from "../netlify/functions/gift-stack-printful-draft-test.mjs";
const ORIGIN="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const SITE_ID="87e6d732-ba69-413e-a912-35550c6e5106";
const context={site:{id:SITE_ID},deploy:{context:"deploy-preview"}};
const now=Date.parse("2026-12-07T03:00:00.000Z");
const secret="s".repeat(43),storeId="219045",external="hl-p80-warm-hug-draft-v1",orderId=84472317;
const fileIds={tee:1119901,mug:1119902};
const allow=opts=>JSON.stringify({allowCleanup:true,expiresAt:new Date(now+600_000).toISOString(),operatorTokenSha256:createHash("sha256").update(secret).digest("hex"),...opts});
const env={PRINTFUL_API_TOKEN:"PRIVATE-PRINTFUL-SECRET",GIFT_STACK_PRINTFUL_DRAFT_TEST_APPROVAL:allow()};
function environment(options={}){
 let exists=false,deleted=false,orderStatus="draft";
 const calls=[],keys=new Map();
 const ledger={get:async key=>keys.get(key),setJSON:async(key,value,o)=>{
  if(o?.onlyIfNew&&keys.has(key))return {modified:false};
  keys.set(key,structuredClone(value));return {modified:true};
 }};
 const done=result=>Response.json({result});
 const fakeRecipient={name:"HUGSLinks Draft-Test",address1:"19749 Dearborn STREET",city:"CHATSWORTH",state_code:"CA",country_code:"US",zip:"91311-0001"};
 const order=()=>({id:orderId,store:Number(storeId),external_id:external,status:orderStatus,recipient:fakeRecipient,costs:{currency:"USD",subtotal:"17.99",shipping:null,tax:null,total:null},items:[
  {variant_id:4012,quantity:1,files:[{id:fileIds.tee,type:"front",status:options.unverifiedArt?"waiting":"ok"}]},
  {variant_id:1320,quantity:1,files:[{id:fileIds.mug,type:"default",status:"ok"}]}
 ]});
 const fetcher=async(url,opts)=>{
  const parsed=new URL(url);calls.push([parsed,opts]);
  const p=parsed.pathname;
  if(p==="/stores")return Response.json({result:options.stores??[{id:Number(storeId),name:"hugslinks\u0027s Store",type:"native"}],paging:{offset:0,total:options.stores?.length??1}});
  if(p==="/files/"+fileIds.tee)return done({id:fileIds.tee,width:1800,height:2400,dpi:150,status:"ok",mime_type:"image/png"});
  if(p==="/files/"+fileIds.mug)return done({id:fileIds.mug,width:2700,height:1050,dpi:300,status:"ok",mime_type:"image/png"});
  if((p==="/orders/@"+external||p==="/orders/"+orderId)&&opts.method==="GET")return exists&&!deleted?done(order()):new Response(null,{status:404});
  if(p==="/orders"&&opts.method==="POST"){
   exists=true;
   if(options.createUncertain)throw Error("PRIVATE");
   return done(order());
  }
  if(p==="/v2/orders/"+orderId&&opts.method==="DELETE"){
   if(options.deleteUncertain)throw Error("PRIVATE");
   deleted=true;return new Response(null,{status:204});
  }
  throw Error("Unexpected path");
 };
 const handler=makeGiftDraftTest({env:{...env,...options.env},now:()=>now,openLedger:async()=>ledger,readFileIds:async()=>fileIds,fetcher});
 const call=(action,overrides={})=>handler(new Request((overrides.origin??ORIGIN)+"/.netlify/functions/gift-stack-printful-draft-test",{
  method:overrides.method??"POST",headers:{authorization:"Bearer "+(overrides.secret??secret),"content-type":"application/json"},
  ...((overrides.method??"POST")==="POST"?{body:JSON.stringify(overrides.raw??{action})}:{})
 }),overrides.context??context);
 return {call,calls,keys,changeStatus:s=>{orderStatus=s;},setExisting:()=>{exists=true;}};
}
const mutations=x=>x.calls.filter(([,opts])=>opts.method!=="GET");
const create="create-approved-draft",read="read-approved-draft",cleanup="cleanup-approved-draft";

test("dry data arrives at official v1 draft-only path once and no private fields are returned",async()=>{
 const f=environment();
 const response=await f.call(create),raw=await response.text(),data=JSON.parse(raw);
 assert.equal(response.status,200);assert.equal(data.draftStatus,"draft");
 assert.equal(data.designsRecognized,true);assert.equal(data.itemCount,2);
 assert.equal(data.costs.subtotalCents,1799);assert.equal(data.costs.totalCents,null);
 assert.equal(data.paymentRequested,false);assert.equal(data.fulfillmentRequested,false);assert.equal(data.emailsRequested,false);
 for(const prohibited of [storeId,orderId,fileIds.tee,fileIds.mug,"Dearborn","PRIVATE-PRINTFUL-SECRET",external])assert.ok(!raw.includes(String(prohibited)));
 const [u,opts]=mutations(f)[0];
 assert.equal(u.href,"https://api.printful.com/orders");
 const sent=JSON.parse(opts.body);assert.deepEqual(Object.keys(sent).sort(),["external_id","items","recipient","shipping"]);
 assert.equal(sent.recipient.email,undefined);assert.equal(sent.recipient.phone,undefined);
 assert.deepEqual(sent.items,[{variant_id:4012,quantity:1,files:[{id:fileIds.tee,type:"front"}]},{variant_id:1320,quantity:1,files:[{id:fileIds.mug,type:"default"}]}]);
 assert.equal((await f.call(create)).status,409);assert.equal(mutations(f).length,1);
 assert.equal((await (await f.call(read)).json()).draftStatus,"draft");
});
test("only a fresh owned draft is deletable through v2; 204 plus GET 404 verifies removal",async()=>{
 const f=environment();await f.call(create);
 const res=await f.call(cleanup);
 assert.equal(res.status,200);assert.equal((await res.json()).cleanupVerified,true);
 assert.equal(mutations(f)[1][0].href,"https://api.printful.com/v2/orders/"+orderId);
 assert.equal(mutations(f)[1][1].method,"DELETE");
 assert.equal((await (await f.call(read)).json()).draftStatus,"deleted");
 assert.equal((await f.call(cleanup)).status,409);
 assert.equal(mutations(f).length,2);
 const charged=environment();await charged.call(create);charged.changeStatus("pending");
 assert.equal((await charged.call(cleanup)).status,409);
 assert.equal(mutations(charged).length,1);
});
test("outcomes uncertain never result in duplicate creates or deletes",async()=>{
 const f=environment({createUncertain:true,deleteUncertain:true});
 assert.equal((await f.call(create)).status,409);
 assert.equal((await f.call(create)).status,409);
 const current=await (await f.call(read)).json();
 assert.equal(current.draftStatus,"draft");assert.equal(current.ledgerState,"create_uncertain");
 assert.equal((await f.call(cleanup)).status,503);
 assert.equal((await f.call(cleanup)).status,409);
 assert.equal(mutations(f).length,2);
});
test("blocks cross-site/production, stale grant, disallowed input, existing draft and store mismatch",async()=>{
 for(const [f,overrides,status] of [
  [environment(),{origin:"https://hugslinks.com"},404],
  [environment(),{context:{...context,deploy:{context:"production"}}},404],
  [environment(),{context:{...context,site:{id:"other"}}},404],
  [environment({env:{GIFT_STACK_PRINTFUL_DRAFT_TEST_APPROVAL:allow({expiresAt:new Date(now).toISOString()})}}),{},404],
  [environment(),{secret:"z".repeat(43)},401],
  [environment(),{raw:{action:create,confirm:false}},400],
  [environment(),{raw:{action:"confirm",supplierRecipient:"x"}},400],
  [environment({env:{PRINTFUL_STORE_ID:"bad"}}),{},503]
 ]){
  assert.equal((await f.call(create,overrides)).status,status);
  assert.equal(f.calls.length,0);
 }
 const f=environment();f.setExisting();
 assert.equal((await f.call(create)).status,409);assert.equal(mutations(f).length,0);
});
test("on racing clicks only one claim can issue the supplier create request",async()=>{
 const f=environment();const statuses=(await Promise.all([f.call(create),f.call(create)])).map(x=>x.status).sort();
 assert.deepEqual(statuses,[200,409]);assert.equal(mutations(f).length,1);
});

test("authenticated store list must uniquely identify the native named store, and all later calls are pinned",async()=>{
 const none=environment({stores:[{id:7,name:"different",type:"native"}]});
 assert.equal((await none.call(create)).status,409);assert.equal(none.calls.length,1);
 const duplicate=environment({stores:[{id:7,name:"hugslinks's Store",type:"native"},{id:8,name:"hugslinks's Store",type:"native"}]});
 assert.equal((await duplicate.call(create)).status,409);assert.equal(duplicate.calls.length,1);
 const mismatched=environment({env:{PRINTFUL_STORE_ID:"7"}});
 assert.equal((await mismatched.call(create)).status,409);assert.equal(mismatched.calls.length,1);
 const f=environment();assert.equal((await f.call(create)).status,200);
 assert.equal(f.calls[0][0].pathname,"/stores");assert.equal(f.calls[0][1].headers["X-PF-Store-Id"],undefined);
 assert.ok(f.calls.slice(1).every(([,x])=>x.headers["X-PF-Store-Id"]===storeId));
});

test("cleanup can delete the same untouched draft when Printful has not confirmed a file yet",async()=>{
 const f=environment({unverifiedArt:true});
 const res=await f.call(create),data=await res.json();
 assert.equal(res.status,409);assert.equal(data.draftStatus,"draft");assert.equal(data.itemCount,2);
 assert.equal(data.designsRecognized,false);
 const cleanupResult=await f.call(cleanup);
 assert.equal(cleanupResult.status,200);
 assert.equal((await cleanupResult.json()).cleanupVerified,true);
 assert.equal(mutations(f).length,2);
});
