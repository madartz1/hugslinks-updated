import test from "node:test";
import assert from "node:assert/strict";
import handler from "../netlify/functions/gift-stack-preview.mjs";
const origin="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const context={deploy:{context:"deploy-preview"},site:{id:"87e6d732-ba69-413e-a912-35550c6e5106"}};
const request=(scenario,host=origin)=>new Request(host+"/.netlify/functions/gift-stack-preview",{
 method:"POST",headers:{"Content-Type":"application/json"},
 body:JSON.stringify({scenario,packageId:"warm-hug",cardId:"winter-hug",size:"M"})
});
test("successful sample checkout exposes only the sanitized tracking rehearsal",async()=>{
 const r=await handler(request("success"),context);
 assert.equal(r.status,200);
 const data=await r.json();
 assert.equal(data.mode,"simulation");
 assert.equal(data.testOnly,true);
 assert.deepEqual(data.order.tracking.rehearsal,{
  sampleOnly:true,status:"demo_delivered",events:["shipment_sent","shipment_delivered"]
 });
});
test("declined or failed fixtures and other deploys do not get sample tracking",async()=>{
 for(const scenario of ["payment-declined","supplier-unavailable"]) {
  const d=await (await handler(request(scenario),context)).json();
  assert.equal(d.order.tracking.rehearsal,undefined);
 }
 const other=await (await handler(request("success","https://deploy-preview-81--hugslinks-web-build.netlify.app"),context)).json();
 assert.equal(other.order.tracking.rehearsal,undefined);
 assert.equal((await handler(request("success"),{...context,deploy:{context:"production"}})).status,404);
});
