import test from "node:test";
import assert from "node:assert/strict";
import {makeWarmGiftShippingQuote,config} from "../netlify/functions/gift-stack-shipping-quote.mjs";
const origin="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const site="87e6d732-ba69-413e-a912-35550c6e5106";
const ctx={site:{id:site},deploy:{context:"deploy-preview"}};
const valid={size:"M",destination:{countryCode:"US",stateCode:"NY",postalCode:"10001",city:"New York"}};
function harness({fake,env:{PRINTFUL_API_TOKEN:token="PRIVATE_TOKEN",...other}={}}={}){
 const calls=[];
 const handler=makeWarmGiftShippingQuote({env:{PRINTFUL_API_TOKEN:token,...other},fetcher:async(url,opts)=>{
  calls.push([url,opts]);
  return fake?fake():Response.json({result:[{id:"EXPRESS",currency:"USD",rate:"20.12",minDeliveryDays:2,maxDeliveryDays:4},
   {id:"STANDARD",currency:"USD",rate:"11.64",minDeliveryDays:4,maxDeliveryDays:6},
   {id:"PICKUP",currency:"USD",rate:"0.00"},{id:"STANDARD",currency:"EUR",rate:"1.00"}]});
 }});
 const invoke=(payload=valid,{url=origin,ref=origin,context=ctx,method="POST",type="application/json"}={})=>
  handler(new Request(url+"/.netlify/functions/gift-stack-shipping-quote",{
   method,headers:{...(ref?{origin:ref}:{}),"Content-Type":type},...(method==="POST"?{body:typeof payload==="string"?payload:JSON.stringify(payload)}:{})
  }),context);
 return {calls,invoke};
}
test("one rate computation with only fixed catalog quantities and sanitized postal-city tuple",async()=>{
 const h=harness({env:{PRINTFUL_STORE_ID:"7184"}});
 const r=await h.invoke({...valid,destination:{...valid.destination,city:"  New  York  "}});const raw=await r.text(),x=JSON.parse(raw);
 assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store");
 assert.deepEqual(x,{ok:true,mode:"supplier_shipping_preview",supplier:"Printful",estimateOnly:true,
  finalCheckoutShipping:false,supplierTaxIncluded:false,orderCreated:false,liveCharge:false,
  currency:"USD",shippingCents:1164,minDeliveryDays:4,maxDeliveryDays:6,method:"lowest_available"});
 assert.equal(h.calls.length,1);
 const [url,opts]=h.calls[0];
 assert.equal(url,"https://api.printful.com/shipping/rates");
 assert.equal(opts.method,"POST");assert.equal(opts.redirect,"error");
 assert.equal(opts.headers.Authorization,"Bearer PRIVATE_TOKEN");
 assert.equal(opts.headers["X-PF-Store-Id"],"7184");
 assert.deepEqual(JSON.parse(opts.body),{recipient:{country_code:"US",state_code:"NY",zip:"10001",city:"New York"},
  items:[{variant_id:4012,quantity:1},{variant_id:1320,quantity:1}],currency:"USD"});
 for(const privatePart of ["New York","10001","PRIVATE_TOKEN","7184","4012","1320"])assert.ok(!raw.includes(privatePart));
 assert.ok(config.rateLimit.windowLimit>=1);
});
test("fails closed on wrong host/site/context, cross-origin, non-JSON, invalid package or unbounded payload",async()=>{
 const h=harness();
 for(const [overrides,status] of [
  [{url:"https://hugslinks.com"},404],[{url:"https://deploy-preview-81--hugslinks-web-build.netlify.app"},404],
  [{context:{...ctx,deploy:{context:"production"}}},404],[{context:{...ctx,site:{id:"other"}}},404],
  [{ref:"https://example.test"},403],[{ref:null},403],[{method:"GET"},405],[{type:"text/plain"},415]
 ])assert.equal((await h.invoke(valid,overrides)).status,status);
 assert.equal((await h.invoke({...valid,sku:"wear-a-hug"})).status,400);
 assert.equal((await h.invoke({...valid,size:"7XL"})).status,422);
 assert.equal((await h.invoke("a".repeat(4000))).status,400);
 assert.equal(h.calls.length,0);
});
test("rejects any extra personal fields, non-contiguous destinations, military ZIPs, and street-like city inputs",async()=>{
 const h=harness();
 for(const change of [
  {countryCode:"CA"},{stateCode:"AK"},{stateCode:"HI"},{stateCode:"PR"},{stateCode:"AE"},
  {stateCode:"NY",postalCode:"99501"},{postalCode:"96801"},{postalCode:"00601"},
  {postalCode:"09012"},{postalCode:"34000"},{postalCode:"96210"},{postalCode:"10001-1234"},
  {city:"25 Broadway"},{city:"person@example.invalid"},{city:""}, {name:"private"},
  {email:"private@example.invalid"},{address1:"private street"},{phone:"1234567"}
 ]){
  const x=await h.invoke({...valid,destination:{...valid.destination,...change}});
  assert.equal(x.status,422);assert.deepEqual(await x.json(),{ok:false,error:"invalid_destination"});
 }
 assert.equal(h.calls.length,0);
 assert.equal((await h.invoke({...valid,destination:{countryCode:"US",stateCode:"DC",postalCode:"20001",city:"Washington"}})).status,200);
});
test("upstream problems and unsafe rates never publish a guessed charge, tax or sensitive provider data",async()=>{
 for(const [fake,status,error] of [
  [()=>new Response("PRIVATE", {status:400}),422,"destination_not_quoted"],
  [()=>new Response("PRIVATE", {status:429}),429,"rate_limited"],
  [()=>new Response("PRIVATE", {status:401}),503,"quote_unavailable"],
  [()=>{throw Error("PRIVATE");},503,"quote_unavailable"],
  [()=>Response.json({result:[{id:"PICKUP",currency:"USD",rate:"1.00"},{id:"STANDARD",currency:"USD",rate:"999.99"}]}),422,"destination_not_quoted"]
 ]){
  const h=harness({fake}),r=await h.invoke(),raw=await r.text();
  assert.equal(r.status,status);
  assert.deepEqual(JSON.parse(raw),{ok:false,error});assert.ok(!raw.includes("PRIVATE"));
 }
 const h=harness({fake:()=>Response.json({result:[{id:"STANDARD",currency:"USD",rate:"8.125",minDeliveryDays:"PRIVATE",maxDeliveryDays:4}]})});
 const r=await h.invoke({...valid,size:"2XL"});
 const x=await r.json();assert.equal(x.shippingCents,813);assert.equal(x.minDeliveryDays,null);assert.equal(x.maxDeliveryDays,null);
 assert.equal(JSON.parse(h.calls[0][1].body).items[0].variant_id,4015);
});

test("identical concurrent quotes coalesce, inflight capacity limits other tuples, and completed quotes are not cached",async()=>{
 const resolves=[];
 const h=harness({fake:()=>new Promise(resolve=>resolves.push(()=>resolve(Response.json({result:[{id:"STANDARD",currency:"USD",rate:"3.25"}]}))))});
 const a=h.invoke(),aAgain=h.invoke();
 const b=h.invoke({...valid,size:"S"}),c=h.invoke({...valid,size:"L"});
 const d=h.invoke({...valid,size:"XL"});
 await new Promise(setImmediate);
 assert.equal(h.calls.length,3);
 assert.equal((await d).status,429);
 for(const resolve of resolves.splice(0))resolve();
 const [x,y,z,w]=await Promise.all([a,aAgain,b,c]);
 assert.equal((await x.json()).shippingCents,325);assert.equal((await y.json()).shippingCents,325);
 assert.equal(z.status,200);assert.equal(w.status,200);
 const next=h.invoke();
 await new Promise(setImmediate);assert.equal(h.calls.length,4);
 resolves.shift()();assert.equal((await next).status,200);
});
test("per-instance minute budget bounds total provider calls and resets",async()=>{
 let now=1700000000000,calls=0;
 const h=makeWarmGiftShippingQuote({env:{PRINTFUL_API_TOKEN:"fixture"},now:()=>now,fetcher:async()=>{
  calls++;return Response.json({result:[{id:"STANDARD",currency:"USD",rate:"2.00"}]});
 }});
 const go=()=>h(new Request(origin+"/test",{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(valid)}),ctx);
 for(let i=0;i<18;i++)assert.equal((await go()).status,200);
 assert.equal((await go()).status,429);assert.equal(calls,18);
 now+=60000;
 assert.equal((await go()).status,200);assert.equal(calls,19);
});
