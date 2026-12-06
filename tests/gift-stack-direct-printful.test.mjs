import test from "node:test";
import assert from "node:assert/strict";
import {findRegisteredArtworkIds,makeHandler} from "../netlify/functions/gift-stack-printful.mjs";
const context={site:{id:"87e6d732-ba69-413e-a912-35550c6e5106"},deploy:{context:"deploy-preview"}};
const endpoint="https://deploy-preview-80--hugslinks-web-build.netlify.app/.netlify/functions/gift-stack-printful";
const operatorToken="a".repeat(42);
const env={GIFT_PRINTFUL_PREFLIGHT_TOKEN:operatorToken,PRINTFUL_API_TOKEN:"SECRET",PRINTFUL_STORE_ID:"123",GIFT_PRINTFUL_MUG_FILE_ID:"701",GIFT_PRINTFUL_TEE_FILE_ID:"702"};
function fixtures({bad=false,badEstimate=false}={}) {
 const calls=[];
 const fetcher=async(url,opts)=>{
  const path=new URL(url).pathname;
  calls.push([path,opts]);
  const reply=data=>Response.json({result:data});
  if(path==="/products/19"||path==="/products/71"){
   const p=Number(path.split("/").at(-1)), id=p===19?1320:4012;
   return reply({product:{id:p},variants:[{id,color:"White",size:p===19?"11 oz":"M",price:"10.01",availability_status:[{region:"US",status:"in_stock"}]}]});
  }
  if(path.startsWith("/mockup-generator/printfiles/")){
   const mug=path.endsWith("/19"),placement=mug?"default":"front";
   return reply({available_placements:{[placement]:placement},variant_printfiles:[{variant_id:mug?1320:4012,placements:{[placement]:1}}],printfiles:[{printfile_id:1,width:mug?2475:1800,height:mug?1155:2400,dpi:300}]});
  }
  if(path==="/shipping/rates")return reply([{currency:"USD",rate:"4.49"}]);
  if(path.startsWith("/files/")){
   const id=Number(path.split("/").at(-1)),mug=id===701;
   return reply({id,status:"ok",mime_type:"image/png",width:bad?1200:mug?2475:1800,height:mug?1155:2400,dpi:300,url:"https://private.invalid/source.png"});
  }
  if(path==="/orders/estimate-costs")return reply({costs:{currency:badEstimate?"EUR":"USD",subtotal:20.02,shipping:4.49,tax:2.03,total:26.54}});
  throw new Error("Unexpected endpoint");
 };
 return {calls,fetcher};
}
const invoke=(h,query="package=warm-hug&size=M&estimate=1",ctx=context,auth=true)=>h(new Request(endpoint+"?"+query,auth?{headers:{authorization:"Bearer "+operatorToken}}:undefined),ctx);

test("direct variant estimate validates private file metadata, quotes without sync template or order, and redacts response",async()=>{
 const fx=fixtures(); const h=makeHandler({env,fetcher:fx.fetcher});
 const r=await invoke(h);const raw=await r.text(),data=JSON.parse(raw);
 assert.equal(r.status,200);assert.equal(data.preflight.status,"printful_estimate");
 assert.deepEqual(data.preflight.estimate,{currency:"USD",subtotalCents:2002,shippingCents:449,taxCents:203,totalCents:2654});
 assert.equal(data.preflight.orderCreated,false);assert.equal(data.preflight.paymentTaken,false);
 assert.equal(data.salesEnabled,false);assert.equal(data.storeProductSynced,false);
 assert.ok(!/SECRET|701|702|private.invalid/.test(raw));
 assert.deepEqual(fx.calls.filter(x=>x[1].method==="POST").map(x=>x[0]),["/shipping/rates","/orders/estimate-costs"]);
 const order=JSON.parse(fx.calls.find(x=>x[0]==="/orders/estimate-costs")[1].body);
 assert.deepEqual(order.items,[{variant_id:4012,quantity:1,files:[{id:702,type:"front"}]},{variant_id:1320,quantity:1,files:[{id:701,type:"default"}]}]);
 assert.ok(!order.confirm&&!order.retail_costs&&!order.recipient.email);
});

test("unconfigured and non-requested estimates do not touch file or order endpoints",async()=>{
 const fx=fixtures();const h=makeHandler({env:{...env,GIFT_PRINTFUL_TEE_FILE_ID:undefined},fetcher:fx.fetcher});
 assert.equal((await (await invoke(h)).json()).preflight.status,"artwork_file_ids_missing");
 assert.equal((await (await invoke(h,"package=warm-hug&size=M")).json()).preflight.status,"not_requested");
 assert.ok(!fx.calls.some(x=>x[0].startsWith("/files/")||x[0].startsWith("/orders")));
});

test("wrong art dimensions stop supplier quote; unsupported currency is never shown as a valid estimate",async()=>{
 const fx=fixtures({bad:true});const h=makeHandler({env,fetcher:fx.fetcher});
 assert.equal((await (await invoke(h)).json()).preflight.status,"artwork_template_mismatch");
 assert.ok(!fx.calls.some(x=>x[0].startsWith("/orders")));
 const mm=fixtures({badEstimate:true});
 assert.equal((await (await invoke(makeHandler({env,fetcher:mm.fetcher}))).json()).preflight.status,"estimate_unavailable");
});

test("only designated preview GET and mapped variants can trigger supplier calls",async()=>{
 const fx=fixtures();const h=makeHandler({env,fetcher:fx.fetcher});
 assert.equal((await invoke(h,"package=warm-hug&size=M&estimate=1",{...context,deploy:{context:"production"}})).status,404);
 assert.equal((await h(new Request(endpoint,{method:"POST"}),context)).status,405);
 assert.equal((await invoke(h,"package=warm-hug&size=not-a-size")).status,400);
 assert.equal((await invoke(h,"package=warm-hug&size=M&estimate=1",context,false)).status,403);
 assert.equal(fx.calls.length,0);
});

test("public catalog keeps blank-product quote but exposes no supplier account estimate or file data",async()=>{
 const fx=fixtures(); const h=makeHandler({env,fetcher:fx.fetcher});
 const result=await (await invoke(h,"package=warm-hug&size=M",context,false)).json();
 assert.equal(result.mappingReady,true);assert.equal(result.items.length,2);
 assert.ok(Object.hasOwn(result,"quote")&&!Object.hasOwn(result,"preflight")&&Object.hasOwn(result.items[0],"baseCents"));
 assert.ok(!fx.calls.some(x=>x[0].startsWith("/files/")||x[0].startsWith("/orders")));
});

test("deploy-scoped artwork registry can supply IDs without environment variables",async()=>{
 const fx=fixtures();
 const h=makeHandler({env:{...env,GIFT_PRINTFUL_MUG_FILE_ID:undefined,GIFT_PRINTFUL_TEE_FILE_ID:undefined},
  fetcher:fx.fetcher,readFileIds:async keys=>{assert.deepEqual(keys,["tee","mug"]);return {mug:701,tee:702};}});
 const json=await (await invoke(h)).json();
 assert.equal(json.preflight.status,"printful_estimate");
});

test("operator diagnostic shows only normalized estimate failure classes, not Printful response text",async()=>{
 for(const [status,category] of [[400,"request_rejected"],[403,"authorization_rejected"],[429,"rate_limited"],[503,"supplier_service_error"]]){
  const fx=fixtures();
  const fetcher=(url,opts)=>new URL(url).pathname==="/orders/estimate-costs"?Response.json({error:{message:"PRIVATE"},result:"PRIVATE"},{status}):fx.fetcher(url,opts);
  const response=await invoke(makeHandler({env,fetcher}));
  const raw=await response.text();
  assert.ok(!raw.includes("PRIVATE"));
  assert.deepEqual(JSON.parse(raw).preflight.diagnostic,{category,supplierHttpStatus:status});
 }
 const fx=fixtures();
 const fetcher=(url,opts)=>new URL(url).pathname==="/orders/estimate-costs"?Response.json({result:{costs:{currency:"USD",subtotal:10,shipping:2,total:12}}}):fx.fetcher(url,opts);
 const data=await (await invoke(makeHandler({env,fetcher}))).json();
 assert.deepEqual(data.preflight.diagnostic,{category:"amounts_unusable",supplierHttpStatus:200,fields:["tax"]});
});

test("current registration wins, missing private records fall back to pinned deployment",async()=>{
 const seen=[];
 const result=await findRegisteredArtworkIds(["mug","tee","other","tee"],async path=>{
  if(path==="register/mug")return {state:"accepted",id:10};
 },async path=>{seen.push(path);return {state:"accepted",id:11};});
 assert.deepEqual(result,{mug:10,tee:11});
 assert.deepEqual(seen,["register/tee"]);
});

test("provider sub-cent USD amounts are rounded half up without a second rate request",async()=>{
 const fx=fixtures();
 const fetcher=(url,opts)=>new URL(url).pathname==="/orders/estimate-costs"?Response.json({result:{costs:{currency:"USD",subtotal:"20.020",shipping:"4.4950",tax:"2.034",total:"26.544"}}}):fx.fetcher(url,opts);
 const data=await (await invoke(makeHandler({env,fetcher}))).json();
 assert.equal(data.preflight.status,"printful_estimate");
 assert.deepEqual(data.preflight.estimate,{currency:"USD",subtotalCents:2002,shippingCents:450,taxCents:203,totalCents:2654});
 assert.equal(fx.calls.filter(x=>x[0]==="/shipping/rates").length,1); // Existing public reference quote only.
});
test("missing Printful estimate shipping uses a separate matching-destination shipping rate",async()=>{
 const fx=fixtures();
 const requests=[];
 const fetcher=(url,opts)=>{
  const path=new URL(url).pathname;
  if(path==="/orders/estimate-costs"){requests.push([path,JSON.parse(opts.body)]);return Response.json({result:{costs:{currency:"USD",subtotal:20.02,shipping:null,tax:2.03,total:22.05}}});}
  if(path==="/shipping/rates"){
   const input=JSON.parse(opts.body);requests.push([path,input]);
   return Response.json({result:input.recipient.zip==="10118"
    ? [{currency:"USD",rate:"8.125",minDeliveryDays:4,maxDeliveryDays:7},{currency:"USD",rate:10.12}]
    : [{currency:"USD",rate:"4.49"}]});
  }
  return fx.fetcher(url,opts);
 };
 const data=await(await invoke(makeHandler({env,fetcher}))).json();
 assert.equal(data.preflight.status,"printful_partial_estimate");
 assert.deepEqual(data.preflight.diagnostic,{category:"amounts_unusable",fields:["shipping"],shippingFormat:"null",supplierHttpStatus:200});
 assert.equal(data.preflight.estimate,null);
 assert.deepEqual(data.preflight.productionEstimate,{source:"printful_estimate_costs",subtotalCents:2002,currency:"USD"});
 assert.deepEqual(data.preflight.shippingQuote,{source:"printful_shipping_rates",method:"lowest_available",shippingCents:813,currency:"USD",minDeliveryDays:4,maxDeliveryDays:7});
 const e=requests.find(x=>x[0]==="/orders/estimate-costs")[1];
 const rate=requests.find(x=>x[0]==="/shipping/rates"&&x[1].recipient.zip==="10118")[1];
 assert.deepEqual(rate.recipient,e.recipient);assert.ok(!rate.recipient.email);
 assert.deepEqual(rate.items,e.items.map(({variant_id,quantity})=>({variant_id,quantity})));
 assert.ok(!Object.hasOwn(data.preflight,"totalCents")&&!Object.hasOwn(data.preflight,"taxCents"));
});
test("unusable shipping without a valid matching rate does not invent a cost or leak supplier values",async()=>{
 const fx=fixtures();
 const fetcher=(url,opts)=>{
  const path=new URL(url).pathname;
  if(path==="/orders/estimate-costs")return Response.json({result:{costs:{currency:"USD",subtotal:20.02,shipping:"SENSITIVE_DETAIL",tax:2.03,total:22.05}}});
  if(path==="/shipping/rates"&&JSON.parse(opts.body).recipient.zip==="10118")return Response.json({result:[{currency:"EUR",rate:"8.125"}]});
  return fx.fetcher(url,opts);
 };
 const res=await invoke(makeHandler({env,fetcher}));
 const raw=await res.text(),data=JSON.parse(raw);
 assert.equal(data.preflight.status,"estimate_unavailable");
 assert.equal(data.preflight.diagnostic.shippingFormat,"unusable_string");
 assert.ok(!raw.includes("SENSITIVE_DETAIL")&&!Object.hasOwn(data.preflight,"shippingQuote"));
});
