import {createHash,timingSafeEqual} from 'node:crypto';
import {previewContext} from './_shared/hugs-hold-preview.mjs';
const expires=Date.parse('2026-12-08T03:54:09.000Z');
const check=Buffer.from('448d8232f58b85bc9c222ea25ff01704824ff74b5f34e2cef324eafac83d77b1','hex');
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
const payloads={signature:[[20425,1]],personalized:[[20425,1]],comfort:[[20425,1],[1320,1]],love:[[20425,2]],ultimate:[[20425,1],[1320,1],[4012,1]]};
const safeRate=x=>x?.currency==='USD'&&typeof x?.rate==='string'&&/^\d{1,5}(?:\.\d{1,2})?$/.test(x.rate);
export default async (req,ctx)=>{
 const digest=createHash('sha256').update((req.headers.get('Authorization')||'').replace(/^Bearer /,'')).digest();
 if(req.method!=='POST'||!previewContext(req,ctx)||Date.now()>=expires||!timingSafeEqual(check,digest))return Response.json({},{status:404,headers});
 const token=process.env.PRINTFUL_API_TOKEN;
 if(!token)return Response.json({configured:false},{headers});
 let storeId;
 const call=async(path,body)=>{
  try {const r=await fetch(new URL(path,'https://api.printful.com'),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{}),...(storeId?{'X-PF-Store-Id':String(storeId)}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(6000)});
  return {status:r.status,data:r.ok?(await r.json()).result:null}; } catch {return {status:0,data:null};}
 };
 const stores=await call('/stores');
 const matches=Array.isArray(stores.data)?stores.data.filter(x=>x?.name==="hugslinks's Store"&&Number.isSafeInteger(x.id)&&x.id>0):[];
 if(matches.length!==1)return Response.json({stores:stores.status,exactApiStore:false},{headers});
 storeId=matches[0].id;
 const [files,products,...all]=await Promise.all([call('/mockup-generator/printfiles/805'),call('/store/products?limit=100'),...Object.values(payloads).map(items=>call('/shipping/rates',{recipient:{country_code:'US',state_code:'NY',city:'New York',zip:'10001'},items:items.map(([variant_id,quantity])=>({variant_id,quantity})),currency:'USD'}))]);
 const quotes=Object.fromEntries(Object.keys(payloads).map((sku,i)=>{const r=all[i];const live=Array.isArray(r.data)?r.data.filter(safeRate).map(x=>({cents:Math.round(Number(x.rate)*100),method:typeof x.id==='string'&&/^[A-Za-z0-9_-]{1,25}$/.test(x.id)?x.id:null})).sort((a,b)=>a.cents-b.cents):[];return [sku,{status:r.status,standard:live.find(x=>x.method==='STANDARD')?.cents??live[0]?.cents??null}];}));
 const variantFile=files.data?.variant_printfiles?.find(x=>x.variant_id===20425);
 const printfile=files.data?.printfiles?.find(x=>x.printfile_id===variantFile?.placements?.front);
 const art=printfile;
 return Response.json({exactApiStore:true,productListStatus:products.status,bearListingNamesFound:Array.isArray(products.data)?products.data.filter(x=>/\bbear\b/i.test(x.name||'')).length:null,printFileStatus:files.status,frontPrintPixels:art&&Number.isSafeInteger(art.width)&&Number.isSafeInteger(art.height)?[art.width,art.height]:null,quotes},{headers});
};
