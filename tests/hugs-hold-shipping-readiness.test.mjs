import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeComfortShippingReadiness} from '../netlify/functions/_shared/hugs-hold-shipping-readiness.mjs';
const origin='https://deploy-preview-91--hugslinks-web-build.netlify.app';
const ctx={site:{id:'87e6d732-ba69-413e-a912-35550c6e5106'},deploy:{context:'deploy-preview'}};
const request=(extra={})=>new Request(origin+'/.netlify/functions/hugs-hold-shipping-readiness',{method:'POST',headers:{origin},...extra});
test('only Preview #91 and an empty same-origin request can obtain the sample estimate',async()=>{
 const fail=()=>assert.fail('unapproved estimate');
 const run=makeComfortShippingReadiness({getStore:fail,quote:fail});
 assert.equal((await run(request(),{...ctx,deploy:{context:'production'}})).status,404);
 assert.equal((await run(request({headers:{origin:'https://hugslinks.com'}}),ctx)).status,403);
 assert.equal((await run(request({body:'private data'}),ctx)).status,403);
});
test('readiness exposes shipping only and will not retry upstream in the same hour',async()=>{
 let data=null,etag=null,calls=0;
 const run=makeComfortShippingReadiness({now:()=>123456789,getStore:()=>({
  getWithMetadata:async()=>data?{data,etag}:null,
  setJSON:async(_k,next,opts)=>{if(data?opts.onlyIfMatch!==etag:!opts.onlyIfNew)return {modified:false};
   etag=String(Number(etag)+1);data=next;return {modified:true,etag};}
 }),quote:async()=>{calls++;return {verified:true,currency:'USD',shippingCents:1358,privateCost:4600};}});
 const first=await run(request(),ctx);assert.equal(first.status,200);
 const result={mode:'sample_estimate_only',currency:'USD',shippingCents:1358,quoteVerified:true,orderCreated:false,paymentCreated:false,emailSent:false};
 assert.deepEqual(await first.json(),result);
 assert.deepEqual(await (await run(request(),ctx)).json(),result);
 assert.equal(calls,1);
});
