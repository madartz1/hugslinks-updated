const origin='https://api.printful.com';
const fixtures=[
 {externalId:'hugslinks-comfort-signature-v1', variant:20425, filename:'hugs-hold-comfort-bear-print.png'},
 {externalId:'hugslinks-comfort-mug-v1', variant:1320, file:1135714435},
];
const sample={name:'Comfort HUG Quote Test',address1:'421 8th Avenue',city:'New York',state_code:'NY',country_code:'US',zip:'10001'};
const goodId=x=>Number.isSafeInteger(x)&&x>0;
const cost=x=>typeof x==='string'||typeof x==='number'?(/^\d{1,6}(\.\d{1,2})?$/.test(String(x))?Math.round(Number(x)*100):null):null;

export function makeComfortSandboxQuote({token,fetchImpl=fetch,includeShipping=false}={}){
 return async ()=>{
  if(typeof token!=='string'||token.length<16||/\s/.test(token))throw Error('provider_not_configured');
  async function ask(path,{storeId,payload}={}){
   const response=await fetchImpl(origin+path,{method:payload?'POST':'GET',redirect:'error',cache:'no-store',
     signal:AbortSignal.timeout(2750),headers:{Authorization:'Bearer '+token,Accept:'application/json',
     ...(storeId?{'X-PF-Store-Id':String(storeId)}:{}),...(payload?{'Content-Type':'application/json'}:{})},
     ...(payload?{body:JSON.stringify(payload)}:{})});
   const data=await response.json();
   if(!response.ok||data?.code!==response.status||!data.result)throw Error('provider_response_unverified');
   return data.result;
  }
  const stores=await ask('/stores');
  if(!Array.isArray(stores))throw Error('store_unverified');
  const match=stores.filter(s=>s.name==="hugslinks's Store"&&goodId(s.id));
  if(match.length!==1)throw Error('store_unverified');
  const storeId=match[0].id;
  const items=await Promise.all(fixtures.map(async x=>{
   const p=await ask('/store/products/@'+x.externalId,{storeId});
   const v=p.sync_variants?.[0], f=v?.files?.find(i=>i.type==='default');
   if(p.sync_product?.external_id!==x.externalId||!goodId(p.sync_product?.id)||p.sync_variants.length!==1||
      !goodId(v?.id)||v.external_id!==x.externalId+'-s'||v.variant_id!==x.variant||v.synced!==true||
      v.is_ignored!==false||v.availability_status!=='active'||f?.status!=='ok'||!goodId(f.id)||
      (x.file?f.id!==x.file:!(f.filename===x.filename||f.url==='https://deploy-preview-91--hugslinks-web-build.netlify.app/assets/'+x.filename)))
     throw Error('product_unverified');
   return {sync_variant_id:v.id,quantity:1};
  }));
  if(items[0].sync_variant_id===items[1].sync_variant_id)throw Error('product_unverified');
  // Estimate only: never create or confirm an order and never share a shopper address.
  const answer=await ask('/orders/estimate-costs',{storeId,payload:{recipient:sample,shipping:'STANDARD',items}});
  const total=cost(answer.costs?.total),prod=cost(answer.costs?.subtotal),shipping=cost(answer.costs?.shipping);
  if(answer.costs?.currency!=='USD'||!total||!prod||!shipping||total<prod+shipping)throw Error('quote_unverified');
  // No store identifiers or supplier wholesale costs leave the server.
  return includeShipping?{verified:true,shippingCents:shipping,currency:'USD'}:true;
 };
}
