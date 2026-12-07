import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDeployStore } from "@netlify/blobs";

const host="deploy-preview-80--hugslinks-web-build.netlify.app";
const site="87e6d732-ba69-413e-a912-35550c6e5106";
const route="/gift-stack-private-artwork";
const sourcePrefix="/gift-stack-private-art/";
const legacyDeploy="6b15cd8a718f7694e825aad9";
const storeName="gift-artwork-private-v1";
// Scope both routes to the exact preview and site inside the handler.
export const config={path:["/gift-stack-private-artwork","/gift-stack-private-art/:image"]};
const operatorDigest="a6454507725a314c257c2e3e0113afa2e529853cdb6ea5fb65774dc821c7a691";
const files=Object.freeze({
  mug:{product:19,variant:1320,placement:"default",width:2700,height:1050,size:1057787,hash:"1a4c9c3330972442902929234f7aafc11b373ea413b06dd7d450b56b61dddb31",name:"HUGSLinks-Printful-11oz-Mug-Wrap.png"},
  tee:{product:71,variant:4012,placement:"front",width:1800,height:2400,size:1819906,hash:"c9e4dffc068930d3bd6faf3980bb87e3f665a1febac548fa553043568ace4232",name:"HUGSLinks-Printful-3001-Tee-Front.png"}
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
function blobKey(item,record){return "art/"+item+"/"+record.nonce;}
function sourceUrl(secret,item,record){
  const token=sign(secret,item,record.nonce,record.expires);
  return "https://"+host+sourcePrefix+item+".png?"+new URLSearchParams({ticket:token});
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
    if(r.ok)return {status:r.status,result:(await r.json()).result};
    let reason;
    if(r.status===400&&path.startsWith("mockup-generator/create-task/")){
      try{
        const reader=r.body?.getReader();
        if(reader){
          try{
            const {value}=await reader.read();
            if(value)reason=classifyMockupError(new TextDecoder().decode(value.subarray(0,4096)));
          }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
        }
      }catch{}
      reason??="supplier_validation";
    }
    return {status:r.status,...(reason?{reason}:{})};
  } catch {return {status:0};}
}
function classifyMockupError(message){
  if(/(?:could not|cannot|can't|failed to|unable to).{0,50}(?:download|fetch|load)|(?:invalid|unavailable|unreachable).{0,40}(?:https?:|url|image|file)|image_url/i.test(message))return "source_fetch_or_validation";
  if(/position|ratio|dimension|print area|dpi|resolution/i.test(message))return "artwork_geometry";
  if(/placement|placement_type/i.test(message))return "placement";
  if(/variant|catalog product|product.{0,20}(?:not found|not supported)/i.test(message))return "product_or_variant";
  if(/format|width|option_groups/i.test(message))return "mockup_option";
  if(/permission|scope|authoriz|store/i.test(message))return "store_permission";
  return "supplier_validation";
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
    mockup:{state:tp??task?.state??"not_started",...(mockups.length?{urls:mockups}:{}),...(t&&!tp?{upstreamStatus:t.status}:{}),...(task?.upstreamStatus===400?{submissionStatus:400,category:task.category}:{} )},
    file:{state:fp??file?.state??"not_started",...(fp==="ok"&&fileId(file?.id)?{fileId:file.id}:{}),...(f&&!fp?{upstreamStatus:f.status}:{})}
  };
}

export function makeGiftArtworkHandler({getStore=()=>getDeployStore({name:storeName,consistency:"strong"}),getLegacyStore=()=>getDeployStore(storeName,{siteID:site,deployID:legacyDeploy,consistency:"strong"}),request=fetch,env=process.env,now=Date.now,nonce=()=>randomBytes(32).toString("hex"),digest=operatorDigest}={}){
  return async(req,context)=>{
    const url=new URL(req.url);
    if(url.protocol!=="https:"||url.hostname!==host||context?.site?.id!==site||context?.deploy?.context!=="deploy-preview")return hidden();
    const source=url.pathname.match(/^\/gift-stack-private-art\/(mug|tee)\.png$/);
    if(!source&&url.pathname!==route)return hidden();
    const action=source?"source":url.searchParams.get("action"),item=source?source[1]:url.searchParams.get("item");
    if(!Object.hasOwn(files,item))return hidden();
    const spec=files[item], key="state/"+item;
    try{
      if(action==="source"){
        if(!source||(req.method!=="GET"&&req.method!=="HEAD"))return hidden();
        const t=url.searchParams.get("ticket")?.match(/^([0-9a-f]{64})$/);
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
      if(!["recover","retry-mockup"].includes(action)||req.method!=="POST")return hidden();
      const legacy=getLegacyStore();
      const [previousFile,previousMockup]=await Promise.all([getState(legacy,"register/"+item),getState(legacy,"mockup/"+item)]);
      if(previousFile?.state!=="accepted"||!fileId(previousFile?.id))return stage("old_registration_not_found",409);
      // Read only. Never re-register files on this recovery endpoint.
      const checked=await callPrintful(request,scopedEnv,"files/"+previousFile.id);
      const details=checked.result;
      if(checked.status!==200||Number(details?.id)!==previousFile.id)return stage("existing_file_not_verified",409,checked.status);
      if(details.status!=="ok")return json({ok:false,error:"existing_file_not_ready",supplierFileState:["waiting","failed"].includes(details.status)?details.status:"unknown"},409);
      if(Number(details.width)!==spec.width||Number(details.height)!==spec.height)return stage("existing_file_dimensions_mismatch",409);
      const reg=await store.setJSON("register/"+item,{state:"accepted",id:previousFile.id},{onlyIfNew:true});
      if(!reg.modified&&(await getState(store,"register/"+item))?.id!==previousFile.id)return stage("registration_conflict",409);
      if(action==="recover")return json({ok:true,item,file:{state:"ok",fileId:previousFile.id},recovered:true});
      // These exact two legacy jobs both received operator-observed explicit HTTP 400.
      // Never retry accepted, pending, failed-to-process, or transport-unknown jobs.
      if(previousMockup?.state!=="upstream_error")return stage("legacy_400_not_confirmed",409);
      const existing=await getState(store,"mockup/"+item);
      if(existing){
        if(existing.state!=="rejected_400"||existing.upstreamStatus!==400)return json({ok:true,item,...await supplierState(store,request,scopedEnv,item)},202);
        // The patch attempts only one correction after the legacy known rejection.
        return json({ok:false,error:"retry_already_rejected",upstreamStatus:400,category:existing.category},409);
      }
      const oldRecord=await getState(legacy,key);
      if(!oldRecord||!(/^[a-f0-9]{64}$/).test(oldRecord.nonce))return stage("old_source_not_found",409);
      const oldBytes=await legacy.get(blobKey(item,oldRecord),{type:"arrayBuffer",consistency:"strong"});
      if(!oldBytes||oldBytes.byteLength!==spec.size||!same(sha(Buffer.from(oldBytes)),spec.hash))return stage("old_source_does_not_match",409);
      const claim=await store.setJSON("mockup/"+item,{state:"submitting"},{onlyIfNew:true});
      if(!claim.modified)return json({ok:true,item,...await supplierState(store,request,scopedEnv,item)},202);
      const record={nonce:nonce(),expires:now()+ttl};
      record.ticketDigest=sha(sign(secret,item,record.nonce,record.expires));
      await store.set(blobKey(item,record),oldBytes,{onlyIfNew:true});
      await store.setJSON(key,record);
      const answer=await callPrintful(request,scopedEnv,"mockup-generator/create-task/"+spec.product,{
        variant_ids:[spec.variant],format:"jpg",
        files:[{placement:spec.placement,image_url:sourceUrl(secret,item,record),
          position:{area_width:spec.width,area_height:spec.height,width:spec.width,height:spec.height,top:0,left:0}}]
      });
      const id=answer.result?.task_key;
      if(!taskId(id)){
        const definite=answer.status===400;
        await store.setJSON("mockup/"+item,{state:definite?"rejected_400":"outcome_unknown",upstreamStatus:answer.status,...(definite?{category:answer.reason}:{} )});
        return json({ok:false,error:"supplier_did_not_confirm",upstreamStatus:answer.status,...(definite?{category:answer.reason}:{} )},502);
      }
      await store.setJSON("mockup/"+item,{state:"accepted",id});
      return json({ok:true,item,action,status:"accepted"},202);
    }catch{return stage("preview_artwork_operation_failed",503);}
  };
}
export default makeGiftArtworkHandler();
