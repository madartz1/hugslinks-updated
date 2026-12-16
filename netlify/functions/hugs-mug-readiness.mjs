import {createHash,timingSafeEqual} from 'node:crypto';
import {quoteMappedPrintfulBundle,estimateMappedPrintfulBundle} from '../function-libs/hugs-bundle-shipping.mjs';
const site='87e6d732-ba69-413e-a912-35550c6e5106', origin='https://hugslinks.com';
const path='/.netlify/functions/hugs-mug-readiness';
const products=[['hugs-mug:white:11-oz',505542132],['fluff-mug:white:11-oz',509533925]];
const destination={address1:'421 8th Avenue',city:'New York',state_code:'NY',country_code:'US',zip:'10001'};
const json=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
const required=['orders','drafts','confirmations','checkout_limits'];
const fail=x=>{throw Error(x);};
async function variant({token,storeId,fetchImpl},id){
 const r=await fetchImpl('https://api.printful.com/store/products/'+id,{redirect:'error',signal:AbortSignal.timeout(5300),
  headers:{Authorization:'Bearer '+token,'X-PF-Store-Id':String(storeId),Accept:'application/json'}});
 if(!r.ok)fail('printful_product_read_failed_'+r.status);
 const {code,result}=await r.json();
 const v=result?.sync_variants?.[0];
 if(code!==200||result?.sync_product?.id!==id||result.sync_product.is_ignored!==false||result.sync_variants.length!==1||
   v.variant_id!==1320||v.sync_product_id!==id||v.synced!==true||v.is_ignored!==false||
   v.availability_status!=='active'||v.retail_price!=='18.99'||!/^[A-Za-z0-9_-]{6,50}$/.test(v.external_id??''))
   fail('printful_variant_not_ready');
 const files=v.files?.filter(f=>f.type==='default'&&f?.status==='ok'&&Number.isSafeInteger(f.id)&&f.id>0&&typeof f.filename==='string'&&f.filename.length);
 if(files?.length!==1)fail('printful_print_file_not_ready');
 return {productId:id,catalogVariantId:1320,externalId:v.external_id,placement:'default',file:files[0].filename,fileId:files[0].id};
}
async function supplier(env,fetchImpl){
 const storeId=Number(env.HUGS_BUNDLE_PRINTFUL_STORE_ID),token=env.PRINTFUL_API_TOKEN;
 if(storeId!==18621017||!token)fail('printful_config_missing');
 const config={token,storeId,fetchImpl};
 const variants=Object.fromEntries(await Promise.all(products.map(async ([sku,id])=>[sku,await variant(config,id)])));
 if(variants[products[0][0]].fileId===variants[products[1][0]].fileId)fail('printful_artwork_not_distinct');
 const lines=products.map(([variantId])=>({variantId,quantity:1}));
 let observedCosts=null;
 try{
  const rates=await quoteMappedPrintfulBundle({destination,lines},{...config,variants});
  let estimate;
  try{estimate=await estimateMappedPrintfulBundle({destination,lines,method:'STANDARD'},{...config,variants,
    fetchImpl:async(url,opts)=>{
     const r=await fetchImpl(url,opts);
     if(url.endsWith('/orders/estimate-costs')){
      const body=await r.clone().json().catch(()=>null), costs=body?.result?.costs;
      const safe=x=>typeof x==='number'&&Number.isFinite(x)||typeof x==='string'&&/^\d{1,5}(?:\.\d{1,4})?$/.test(x)?x:null;
      observedCosts={currency:costs?.currency==='USD'?'USD':null,total:safe(costs?.total),
       shipping:safe(costs?.shipping),subtotal:safe(costs?.subtotal),tax:safe(costs?.tax)};
     }
     return r;
    }});}catch(e){return {variants,standardAvailable:true,rateCents:rates.shippingCents,estimateCosts:observedCosts,
      quoteIssue:e?.code==='SUPPLIER_ESTIMATE_INVALID'?'SUPPLIER_ESTIMATE_INVALID':'SUPPLIER_ESTIMATE_UNAVAILABLE'};}
  return {variants,sampleShippingCents:estimate.shippingCents,standardAvailable:rates.method==='STANDARD',sampleSupplierTotalCents:estimate.totalCents};
 }catch(e){
  const code=String(e?.code??e?.message??'');
  return {variants,quoteIssue:/^[A-Z_]{3,64}$/.test(code)?code:'QUOTE_NOT_AVAILABLE'};
 }
}
async function database(env){
 if(!/^postgres(?:ql)?:\/\//.test(env.HUGS_HOLD_DATABASE_URL??''))fail('database_config_missing');
 const {neon}=await import('@neondatabase/serverless');
 const sql=neon(env.HUGS_HOLD_DATABASE_URL);
 const rows=await sql`SELECT table_name FROM information_schema.tables WHERE table_schema='hugs_bundle'`;
 const u=new URL(env.HUGS_HOLD_DATABASE_URL);
 return {missingTables:required.filter(n=>!rows.some(r=>r.table_name===n)),
   targetFingerprint:createHash('sha256').update(u.hostname.replace('-pooler.','.')+u.pathname).digest('hex')};
}
async function stripe(env){
 const key=env.HUGS_MUG_STRIPE_LIVE_KEY??env.HUGS_HOLD_STRIPE_LIVE_KEY;
 if(!/^rk_live_/.test(key??''))fail('stripe_live_config_missing');
 const {default:Stripe}=await import('stripe');
 const s=new Stripe(key,{apiVersion:'2026-11-18.endive',timeout:5100,maxNetworkRetries:0});
 let a;
 try{a=await s.accounts.retrieve();}catch(e){
  return {error:'stripe_account_not_readable',httpStatus:Number.isInteger(e?.statusCode)?e.statusCode:null,
   reason:/^[a-z_]{3,50}$/.test(e?.code??'')?e.code:'account_read_error'};
 }
 const tax=await s.tax.registrations.list({status:'active',limit:25}).then(r=>({
  newYork:r.data.some(x=>x.country==='US'&&x.country_options?.us?.state==='NY')
 })).catch(()=>({readUnavailable:true}));
 return {charges:a.charges_enabled===true,payouts:a.payouts_enabled===true,
  expectedAccount:a.id===env.HUGS_MUG_STRIPE_ACCOUNT,tax};
}
export function makeMugReadiness({env=process.env,fetchImpl=fetch,checkSupplier=supplier,checkDatabase=database,checkStripe=stripe}={}){
 return async(req,ctx)=>{
  const u=new URL(req.url), bearer=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization')??'');
  const hash=env.HUGS_MUG_READINESS_SHA256??'';
  if(u.origin!==origin||u.pathname!==path||u.search||req.method!=='POST'||req.body!==null||
      req.headers.get('origin')!==origin||ctx?.site?.id!==site||ctx?.deploy?.context!=='production'||
      !bearer||!/^[0-9a-f]{64}$/.test(hash)||
      !timingSafeEqual(createHash('sha256').update(bearer[1]).digest(),Buffer.from(hash,'hex')))
    return json(404,{error:'unavailable'});
  const all=await Promise.allSettled([checkSupplier(env,fetchImpl),checkDatabase(env),checkStripe(env)]);
  const safe=(r,fallback)=>r.status==='fulfilled'?r.value:{error:/^(printful_(?:config_missing|product_read_failed_[0-9]{3}|variant_not_ready|print_file_not_ready|artwork_not_distinct)|stripe_live_config_missing|database_config_missing)$/.test(r.reason?.message??'')?r.reason.message:fallback};
  return json(200,{supplier:safe(all[0],'supplier_readiness_failed'),database:safe(all[1],'database_readiness_failed'),
    stripe:safe(all[2],'stripe_readiness_failed'),checkoutMode:env.HUGS_MUG_CHECKOUT_MODE==='pilot'?'pilot':env.HUGS_MUG_CHECKOUT_MODE==='public'?'public':'off',
    checkoutOrOrderCreated:false});
 };
}
export default makeMugReadiness();
