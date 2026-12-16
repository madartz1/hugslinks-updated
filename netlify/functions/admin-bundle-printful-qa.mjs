import {createHash,timingSafeEqual} from 'node:crypto';

const deadline=Date.parse('2026-12-16T01:15:27.161539+00:00');
const codeHash=Buffer.from('31e986257f27131595414f99bdac3b2ffa0d14933239c8f3292065e400f18190','hex');
const origin='https://hugslinks.com';
const site='87e6d732-ba69-413e-a912-35550c6e5106';
const store='18621017';
const path='/.netlify/functions/admin-bundle-printful-qa';
const fixture=[
 {productId:509230848,external:'6b21d954ef06f3',catalog:4017,price:'24.99',file:'Noodle-Night---Black---DTG-Front.png',fileId:1146675242},
 {productId:505542132,external:'hugslinks-comfort-mug-v1-s',catalog:1320,price:'18.99',file:'HUGSLinks-Printful-11oz-Mug-Wrap.png'}
];
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
const bad=(code)=>{throw Error(code);};
function authorized(req,ctx,now){
 const u=new URL(req.url),a=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization')||'');
 if(!a||now>=deadline||ctx?.site?.id!==site||ctx?.deploy?.context!=='production'||u.origin!==origin||
  u.pathname!==path||u.search||req.method!=='POST'||req.headers.get('origin')!==origin||
  req.headers.get('x-hugslinks-qa')!=='quote-only'||req.body!==null)return false;
 return timingSafeEqual(createHash('sha256').update(a[1]).digest(),codeHash);
}
export function makeRateQa({now=Date.now,token=()=>process.env.PRINTFUL_API_TOKEN,fetchImpl=fetch}={}){
 return async(req,ctx)=>{
  if(!authorized(req,ctx,now()))return json({error:'unavailable'},404);
  const credential=token();
  if(typeof credential!=='string'||credential.length<16||/\s/.test(credential))return json({error:'supplier_credential_unavailable'},503);
  async function supplier(part,step,body){
   let r;
   try{
    r=await fetchImpl('https://api.printful.com'+part,{method:body?'POST':'GET',
     redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6500),
     headers:{Authorization:'Bearer '+credential,'X-PF-Store-Id':store,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},
     ...(body?{body:JSON.stringify(body)}:{})});
   }catch{bad(step+'_transport');}
   if(!r.ok)bad(step+'_http_'+r.status);
   let data;try{data=await r.json();}catch{bad(step+'_response');}
   if(data?.code!==200||data.result==null)bad(step+'_response');
   return data.result;
  }
  try{
   const details=await Promise.all(fixture.map(async (m,i)=>{
    const step=i?'mug':'tee';
    const p=await supplier('/store/products/'+m.productId,step);
    if(p?.sync_product?.id!==m.productId||p.sync_product.is_ignored===true||!Array.isArray(p.sync_variants))bad(step+'_product_mismatch');
    const entries=p.sync_variants.filter(v=>v?.external_id===m.external);
    if(entries.length!==1)bad(step+'_reference_mismatch');
    const v=entries[0];
    if(v.variant_id!==m.catalog||v.sync_product_id!==m.productId||!Number.isSafeInteger(v.id)||v.id<1)bad(step+'_variant_mismatch');
    if(v.synced!==true||v.is_ignored===true||v.availability_status!=='active')bad(step+'_variant_not_active');
    if(String(v.retail_price)!==m.price)bad(step+'_retail_price_mismatch');
    if(!Array.isArray(v.files)||!v.files.some(f=>f?.filename===m.file&&(!m.fileId||f.id===m.fileId)&&f.status==='ok'))bad(step+'_artwork_mismatch');
    return {external_variant_id:m.external,quantity:1};
   }));
   const rates=await supplier('/shipping/rates','rates',{recipient:{address1:'421 8th Avenue',city:'New York',state_code:'NY',zip:'10001',country_code:'US'},items:details,currency:'USD',locale:'en_US'});
   const standard=Array.isArray(rates)&&rates.filter(r=>r?.id==='STANDARD');
   if(!standard||standard.length!==1)bad('standard_rate_missing');
   const r=standard[0],s=typeof r.rate==='string'&&r.rate.match(/^(\d{1,4})(?:\.(\d{1,2}))?$/);
   if(r.currency!=='USD'||!s)bad('rate_invalid');
   const cents=Number(s[1])*100+Number((s[2]||'').padEnd(2,'0'));
   if(cents<1||cents>15000)bad('rate_outside_expected_range');
   return json({kind:'owner_shipping_diagnostic',sampleDestination:'New York, NY 10001',shippingCents:cents,method:'STANDARD',currency:'USD',taxVerified:false,checkoutEnabled:false,orderCreated:false});
  }catch(e){
   const code=e?.message;
   return json({error:typeof code==='string'&&/^(tee|mug|rates|standard|rate)_[a-z0-9_]{1,65}$/.test(code)?code:'quote_unavailable',orderCreated:false,checkoutEnabled:false},502);
  }
 };
}
export default makeRateQa();
