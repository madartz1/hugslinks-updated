import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDeployStore } from "@netlify/blobs";

const host="deploy-preview-80--hugslinks-web-build.netlify.app";
const site="87e6d732-ba69-413e-a912-35550c6e5106";
const route="/.netlify/functions/gift-stack-artwork";
const operatorDigest="c30c34579ae4082775e0d07fbb739141d418e934f2b6f608c9066e3f79e24223";
const files=Object.freeze({
  mug:{product:19,variant:1320,placement:"default",size:1057787,hash:"1a4c9c3330972442902929234f7aafc11b373ea413b06dd7d450b56b61dddb31",name:"HUGSLinks-Printful-11oz-Mug-Wrap.png"},
  tee:{product:71,variant:4012,placement:"front",size:1819906,hash:"c9e4dffc068930d3bd6faf3980bb87e3f665a1febac548fa553043568ace4232",name:"HUGSLinks-Printful-3001-Tee-Front.png"}
});
const ttl=20*60_000;
const operatorEnds=Date.parse("2026-12-06T23:30:00Z");
const sha=value=>createHash("sha256").update(value).digest("hex");
const same=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===64&&b.length===64&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const sign=(secret,item,nonce,expires)=>createHmac("sha256",secret).update([host,item,nonce,expires].join("|")).digest("hex");
const responseHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow, noarchive","Referrer-Policy":"no-referrer"};
const json=(data,status=200)=>Response.json(data,{status,headers:responseHeaders});
const hidden=()=>json({ok:false},404);
const stage=(error,status=400,upstreamStatus)=>json({ok:false,error,...(Number.isInteger(upstreamStatus)?{upstreamStatus}:{})},status);
const taskId=v=>typeof v==="string"&&/^[a-z0-9_-]{1,64}$/i.test(v);
const fileId=v=>Number.isSafeInteger(v)&&v>0;
function publicMockupUrl(value) {
  try {
    const u=new URL(value);
    return u.protocol==="https:"&&!u.username&&!u.password&&
      (u.hostname.endsWith(".printful.com")||/^printful-upload\.s3(?:-accelerate|[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(u.hostname))?u.href:null;
  } catch {return null;}
}
async function pngBytes(req,length,hash){
  const declared=req.headers.get("content-length");
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)!==length))return null;
  if(!["image/png","application/octet-stream"].includes(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase())||!req.body)return null;
  const data=new Uint8Array(length);
  const reader=req.body.getReader();
  let pos=0;
  try {
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(pos+value.length>length){await reader.cancel();return null;}
      data.set(value,pos);pos+=value.length;
    }
  } finally {reader.releaseLock();}
  if(pos!==length||!same(sha(data),hash)||!Buffer.from(data.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10])))return null;
  return data.buffer;
}
function blobKey(item,record){return "art/"+item+"/"+record.nonce;}
function sourceUrl(secret,item,record){
  const token=sign(secret,item,record.nonce,record.expires);
  const q=new URLSearchParams({action:"source",item,ticket:token+".png"});
  return "https://"+host+route+"?"+q;
}
function getOperator(req,digest){
  const m=req.headers.get("authorization")?.match(/^Bearer ([0-9a-f]{64})$/);
  return m&&same(sha(m[1]),digest)?m[1]:null;
}
async function callPrintful(request,env,path,body){
  const token=env.PRINTFUL_API_TOKEN?.trim(), id=env.PRINTFUL_STORE_ID?.trim();
  if(!token)return {status:0};
  try {
    const r=await request("https://api.printful.com/"+path,{
      method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json",...(id&&/^\d+$/.test(id)?{"X-PF-Store-Id":id}:{}),...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(7000)
    });
    return {status:r.status,...(r.ok?{result:(await r.json()).result}:{})};
  } catch {return {status:0};}
}
async function verifyStore(request,env){
  const configured=env.PRINTFUL_STORE_ID?.trim();
  if(configured&&!/^\d+$/.test(configured))return {status:0};
  const r=await callPrintful(request,env,configured?"stores/"+configured:"stores");
  const rows=configured?(r.result?[r.result]:[]):Array.isArray(r.result)?r.result:[];
  const list=rows.filter(v=>typeof v?.name==="string"&&v.name.trim().replace(/[\u2018\u2019]/g,"'").toLowerCase()==="hugslinks's store"&&/^\d+$/.test(String(v.id))&&(!configured||String(v.id)===configured));
  if(list.length!==1)return {status:r.status};
  const found=list[0];
  return {status:r.status,storeId:String(found.id),name:found.name};
}
function getState(store,key){return store.get(key,{type:"json",consistency:"strong"});}
async function supplierState(store,request,env,item){
  const [task,file]=await Promise.all([getState(store,"mockup/"+item),getState(store,"register/"+item)]);
  const [t,f]=await Promise.all([
    taskId(task?.id)?callPrintful(request,env,"mockup-generator/task?"+new URLSearchParams({task_key:task.id})):null,
    fileId(file?.id)?callPrintful(request,env,"files/"+file.id):null
  ]);
  const tp=["pending","completed","failed"].includes(t?.result?.status)?t.result.status:null;
  const fp=["waiting","ok","failed"].includes(f?.result?.status)?f.result.status:null;
  const variant=files[item].variant;
  const mockups=Array.isArray(t?.result?.mockups)?t.result.mockups.filter(v=>v?.variant_ids?.includes(variant)).map(v=>publicMockupUrl(v.mockup_url)).filter(Boolean).slice(0,12):[];
  return {
    mockup:{state:tp??task?.state??"not_started",...(mockups.length?{urls:mockups}:{}),...(t&&!tp?{upstreamStatus:t.status}:{})},
    file:{state:fp??file?.state??"not_started",...(fp==="ok"&&fileId(file?.id)?{fileId:file.id}:{}),...(f&&!fp?{upstreamStatus:f.status}:{})}
  };
}

export function makeGiftArtworkHandler({getStore=()=>getDeployStore({name:"gift-artwork-private-v1",consistency:"strong"}),request=fetch,env=process.env,now=Date.now,nonce=()=>randomBytes(32).toString("hex"),digest=operatorDigest}={}){
  return async(req,context)=>{
    const url=new URL(req.url);
    if(url.protocol!=="https:"||url.hostname!==host||url.pathname!==route||context?.site?.id!==site||context?.deploy?.context!=="deploy-preview")return hidden();
    const action=url.searchParams.get("action"),item=url.searchParams.get("item");
    if(!Object.hasOwn(files,item))return hidden();
    const spec=files[item], key="state/"+item;
    try{
      if(action==="source"){
        if(req.method!=="GET"&&req.method!=="HEAD")return hidden();
        const t=url.searchParams.get("ticket")?.match(/^([0-9a-f]{64})\.png$/);
        if(!t)return hidden();
        const store=getStore(),record=await getState(store,key);
        if(!record||now()>=record.expires||!same(sha(t[1]),record.ticketDigest))return hidden();
        const data=await store.get(blobKey(item,record),{type:"arrayBuffer",consistency:"strong"});
        if(!data||data.byteLength!==spec.size)return hidden();
        return new Response(req.method==="HEAD"?null:data,{headers:{...responseHeaders,"Content-Type":"image/png","Content-Length":String(spec.size),"Content-Disposition":'inline; filename="'+spec.name+'"'}});
      }
      const secret=getOperator(req,digest);
      if(!secret||now()>=operatorEnds)return hidden();
      const store=getStore();
      if(action==="cleanup"&&req.method==="DELETE"){
        const record=await getState(store,key);
        if(!record)return json({ok:true,item,removed:true});
        if(now()>=record.expires){
          await store.delete(blobKey(item,record));
          await store.delete(key);
          return json({ok:true,item,removed:true});
        }
      }
      if(!env.PRINTFUL_API_TOKEN?.trim())return stage("supplier_not_configured",503);
      const verified=await verifyStore(request,env);
      if(!verified.storeId)return stage("expected_store_not_verified",503,verified.status);
      if(action==="verify"&&req.method==="GET")return json({ok:true,storeId:verified.storeId,name:verified.name});
      const scopedEnv={PRINTFUL_API_TOKEN:env.PRINTFUL_API_TOKEN,PRINTFUL_STORE_ID:verified.storeId};
      if(action==="status"&&req.method==="GET")return json({ok:true,item,...await supplierState(store,request,scopedEnv,item)});
      if(action==="cleanup"&&req.method==="DELETE"){
        const record=await getState(store,key);
        if(!record)return json({ok:true,item,removed:true});
        const state=await supplierState(store,request,scopedEnv,item);
        if(now()<record.expires&&(state.mockup.state!=="completed"||state.file.state!=="ok"))return stage("supplier_still_processing",409);
        await store.delete(blobKey(item,record));
        await store.delete(key);
        return json({ok:true,item,removed:true});
      }
      if(!["mockup","register"].includes(action)||req.method!=="POST")return hidden();
      let record=await getState(store,key);
      if(action==="mockup"){
        const bytes=await pngBytes(req,spec.size,spec.hash);
        if(!bytes)return stage("artwork_does_not_match",400);
        if(!record){
          const candidate={nonce:nonce(),expires:now()+ttl};
          candidate.ticketDigest=sha(sign(secret,item,candidate.nonce,candidate.expires));
          // Only the conditional-write winner owns the deployed session.
          const won=await store.setJSON(key,candidate,{onlyIfNew:true});
          record=won.modified?candidate:await getState(store,key);
        }
        if(!record||now()>=record.expires)return stage("source_session_expired",409);
        await store.set(blobKey(item,record),bytes,{onlyIfNew:true});
      }else if(!record||now()>=record.expires||!await store.get(blobKey(item,record),{type:"arrayBuffer",consistency:"strong"})){
        return stage("source_not_ready",409);
      }
      const jobKey=action+"/"+item;
      // Never submit again for a request whose upstream outcome is unknown.
      const claim=await store.setJSON(jobKey,{state:"submitting"},{onlyIfNew:true});
      if(!claim.modified)return json({ok:true,item,...await supplierState(store,request,scopedEnv,item)},202);
      const urlForSupplier=sourceUrl(secret,item,record);
      const answer=action==="mockup"?
        await callPrintful(request,scopedEnv,"mockup-generator/create-task/"+spec.product,{variant_ids:[spec.variant],format:"jpg",width:1000,files:[{placement:spec.placement,image_url:urlForSupplier}]}):
        await callPrintful(request,scopedEnv,"files",{type:spec.placement,url:urlForSupplier,filename:spec.name,visible:false});
      const id=action==="mockup"?answer.result?.task_key:answer.result?.id;
      if(!(action==="mockup"?taskId(id):fileId(id))){
        await store.setJSON(jobKey,{state:answer.status?"upstream_error":"outcome_unknown"});
        return stage("supplier_did_not_confirm",502,answer.status);
      }
      await store.setJSON(jobKey,{state:"accepted",id});
      return json({ok:true,item,action,status:"accepted"},202);
    }catch{return stage("preview_artwork_operation_failed",503);}
  };
}
export default makeGiftArtworkHandler();
