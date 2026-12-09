const origin='https://deploy-preview-91--hugslinks-web-build.netlify.app';
const site='87e6d732-ba69-413e-a912-35550c6e5106';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}});
export function makeComfortShippingReadiness({getStore,quote,now=Date.now}){
 return async(req,ctx)=>{
  if(new URL(req.url).origin!==origin||ctx?.site?.id!==site||ctx?.deploy?.context!=='deploy-preview')
   return reply(404,{error:'unavailable'});
  if(req.method!=='POST'||req.headers.get('origin')!==origin||req.body!==null)
   return reply(403,{error:'readiness_request_only'});
  try{
   const store=await getStore(), bucket=Math.floor(now()/3600000), key='comfort-quote-readiness-v1';
   const prior=await store.getWithMetadata(key,{type:'json',consistency:'strong'});
   if(prior?.data?.bucket===bucket){
    if(prior.data.result)return reply(200,prior.data.result);
    return reply(409,{error:'quote_already_attempted_this_hour'});
   }
   if(prior&&!prior.etag)return reply(503,{error:'readiness_unavailable'});
   const lock=await store.setJSON(key,{bucket},prior?{onlyIfMatch:prior.etag}:{onlyIfNew:true});
   if(lock?.modified!==true)return reply(409,{error:'quote_already_attempted_this_hour'});
   const q=await quote();
   if(q?.verified!==true||q.currency!=='USD'||!Number.isSafeInteger(q.shippingCents)||q.shippingCents<1||q.shippingCents>100000)
    return reply(502,{error:'quote_unverified'});
   const result={mode:'sample_estimate_only',currency:q.currency,shippingCents:q.shippingCents,
    quoteVerified:true,orderCreated:false,paymentCreated:false,emailSent:false};
   if(lock.etag)await store.setJSON(key,{bucket,result},{onlyIfMatch:lock.etag});
   return reply(200,result);
  }catch{return reply(502,{error:'quote_unverified'});}
 };
}
