import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getDeployStore } from '@netlify/blobs';
import { handOffBundleDraft } from '../function-libs/hugs-bundle-draft-handoff.mjs';

const digest = 'b3bd2b03ff0d8334edc488f9d7c4526311896c65c6edc77691a9d67f6f8f51a8';
const deadline = Date.parse('2026-12-19T05:19:43.771Z');
const site = '87e6d732-ba69-413e-a912-35550c6e5106';
const path = '/.netlify/functions/private-hugs-bundle-preview';
const tokenCookie = '__Secure-hugsQa';
const runCookie = '__Secure-hugsQaRun';
const hex = (n,s) => typeof s==='string' && s.length===n && /^[a-f0-9]+$/.test(s);
const hmac = (k,v)=>createHmac('sha256',k).update(v).digest('hex');
const testAddress = {address1:'421 8th Avenue',city:'New York',state_code:'NY',country_code:'US',zip:'10001'};
const couponFree = 0;
const viewLine = [
  {sku:'noodle-tee:black:m',name:'Noodle Night Tee · Black / M',cents:2499},
  {sku:'hugs-mug:white:11-oz',name:'HUGSLinks Mug · White / 11 oz',cents:1899},
  {sku:'card:christmas:0',name:'Digital HUGS Card',cents:222}
];
const usd = n=>'$'+(n/100).toFixed(2);
function valid(t){
  return hex(64,t) && timingSafeEqual(Buffer.from(digest,'hex'),createHash('sha256').update(t).digest());
}
const response = (status,body,headers={})=>new Response(body,{status,headers:{
  'Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow, noarchive',
  'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Type':'text/html; charset=utf-8',...headers
}});
const cookie = (key,value)=>key+'='+value+'; Path='+path+'; HttpOnly; Secure; SameSite=Strict; Max-Age='+Math.max(0,Math.floor((deadline-Date.now())/1000));
function page(content, javascript=''){
  const nonce=randomBytes(18).toString('base64');
  const csp="default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'";
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HUGSLinks · Private checkout rehearsal</title><style nonce="'+nonce+'">'+
    'html{background:#f2f6fb;color:#112343;font:16px/1.45 system-ui,sans-serif}body{margin:0}header{padding:22px 20px;background:#0b2344;color:#fff}main{max-width:700px;padding:18px 14px;margin:auto}.box{background:#fff;border:1px solid #c8d6ea;border-radius:14px;padding:18px;margin-block:14px}h1{line-height:1.15;font-size:1.85rem;margin:6px 0}.tag{text-transform:uppercase;letter-spacing:.12em;font-size:.75rem;font-weight:700;color:#bcdbf8}.col{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:9px 0;border-bottom:1px solid #dbe6f2}.sub{font-weight:750}.total{background:#e9f4ff;padding:10px;border-radius:8px;border:none}.actions{display:flex;flex-wrap:wrap;gap:10px}button{padding:10px 14px;border:1px solid #2b517b;border-radius:9px;background:#fff;color:#0b2344;font:inherit;font-weight:700}button[type=submit].main{background:#102f57;color:#fff}button:focus-visible,input:focus-visible{outline:3px solid #3185d8;outline-offset:2px}input{max-width:100%;font:inherit;padding:8px;border:1px solid #899db7;border-radius:7px}h2{line-height:1.2;margin:0 0 10px}p{margin:10px 0}small{color:#3c5674}</style></head><body><header><div class="tag">HUGSLinks · Private rehearsal</div><h1>Tee and mug checkout</h1><p>No payment or real order in this preview.</p></header><main>'+content+
    '</main>'+(javascript?'<script nonce="'+nonce+'">'+javascript+'</script>':'')+'</body></html>';
  return response(200,html,{'Content-Security-Policy':csp});
}
function unlock(){
  return page('<section class="box"><h2>Owner preview</h2><p>Open the private access link to continue, or enter the provided access code.</p><form method="post"><input type="hidden" name="op" value="unlock"><label for="preview-code">Access code</label><br><input id="preview-code" name="key" type="password" required maxlength="64" pattern="[a-f0-9]{64}" autocomplete="off"><p><button type="submit" class="main">Open checkout rehearsal</button></p></form></section>',
    "const token=location.hash.slice(1);if(/^[a-f0-9]{64}$/.test(token)){history.replaceState(null,'',location.pathname);let code=document.getElementById('preview-code');code.value=token;code.form.requestSubmit();}");
}
function review(receipt=null,reason=''){
 const fixtures=viewLine.map(({name,cents})=>'<div class="col"><span>'+name+'</span><strong>'+usd(cents)+'</strong></div>').join('');
 const rows='<div class="col sub"><span>Subtotal</span><span>$46.20</span></div><div class="col"><span>Shipping paid by customer</span><strong>$11.64</strong></div><div class="col"><span>Sample sales tax</span><strong>$2.72</strong></div><div class="col total"><strong>Sample total</strong><strong>$60.56</strong></div>';
 const outcome=reason?'<section class="box" id="outcome" role="status"><h2>'+reason+'</h2><ul><li>Simulated Printful draft: '+(receipt?1:0)+'</li><li>Simulated digital card delivery: '+(receipt?1:0)+'</li><li>Simulated buyer receipt: '+(receipt?1:0)+'</li></ul><small>Preview ledger only. Nothing was sent.</small></section>':'';
 return page('<section class="box"><h2>Checkout review</h2><p>Sample destination: New York, NY 10001</p>'+fixtures+rows+
 '<p><small>US shipping. Only merchandise ships and it may arrive separately. The digital card has no tax in this example. Amounts are fixed rehearsal data previously checked in the Stripe sandbox.</small></p></section><form method="post" class="actions"><button name="op" value="unpaid">Simulate unpaid</button><button name="op" value="paid" class="main" type="submit">Simulate paid</button><button name="op" value="duplicate">Replay paid notification</button></form>'+outcome);
}
async function readPost(req){
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get('content-type')??'')||!req.body)throw Error('Bad request');
 const reader=req.body.getReader();const parts=[];let len=0;
 try{
  for(;;){const {value,done}=await reader.read();if(done)break;len+=value.byteLength;
    if(len>400){await reader.cancel();throw Error('Oversized form');}
    parts.push(value);
  }
  return new URLSearchParams(Buffer.concat(parts).toString());
 }finally{reader.releaseLock();}
}
function simulate(run,op,store){
 const rid='qa_'+run, sid='cs_test_rehearsal'+run;
 const status=op==='unpaid'?'unpaid':'paid';
 const order={id:rid,sessionId:sid,destination:testAddress,lines:[{variantId:viewLine[0].sku,quantity:1},{variantId:viewLine[1].sku,quantity:1}],
   card:{sku:viewLine[2].sku,unit:222},shippingCents:1164,maxSupplierCents:3500};
 const session={id:sid,livemode:false,client_reference_id:rid,mode:'payment',currency:'usd',metadata:{hugslinks_source:'bundle_checkout'},
   status:'complete',payment_status:status,automatic_tax:{enabled:true,status:'complete'},amount_subtotal:4620,amount_total:6056,
   total_details:{amount_shipping:1164,amount_discount:couponFree,amount_tax:272},
   collected_information:{shipping_details:{name:'Sample Recipient',address:{line1:testAddress.address1,city:testAddress.city,country:'US',state:'NY',postal_code:'10001'}}}};
 const event={type:op==='duplicate'?'checkout.session.async_payment_succeeded':'checkout.session.completed',livemode:false,data:{object:{id:sid}}};
 const stripeLines=viewLine.map(x=>({price:{product:{metadata:{hugslinks_sku:x.sku}},unit_amount:x.cents},currency:'usd',quantity:1,amount_subtotal:x.cents}));
 return handOffBundleDraft({event,session,stripeLines,order,mode:'test',
   resolveVariants:async lines=>lines.map(({variantId,quantity},i)=>({sku:variantId,quantity,syncVariantId:96+i})),
   ledger:{claim:async id=>(await store.setJSON(id+'-claim',{simulated:true},{onlyIfNew:true})).modified===true,
     record:async (id,summary)=>{await store.setJSON(id+'-effects',summary,{onlyIfNew:true});}},
   supplier:{lookup:async id=>store.get(id+'-draft',{type:'json',consistency:'strong'}),
     createDraft:async request=>{
       const draft={...request,id:92,status:'draft',costs:{currency:'USD',total:'31.63'}};
       const r=await store.setJSON(request.external_id+'-draft',draft,{onlyIfNew:true});
       if(!r.modified)throw Error('Duplicate test supplier write');
       return draft;
     }}});
}
export default async function(request,context){
 const url=new URL(request.url);
 if(context?.site?.id!==site || context?.deploy?.context!=='deploy-preview' ||
    !/^deploy-preview-\d+--hugslinks-web-build\.netlify\.app$/.test(url.hostname)||
    url.pathname!==path||url.search||url.protocol!=='https:'||Date.now()>=deadline)return response(404,'Unavailable');
 const cookies=Object.fromEntries((request.headers.get('cookie')??'').split(';').map(v=>v.trim().split('=')));
 const token=cookies[tokenCookie], [run,sig]=String(cookies[runCookie]??'').split('.');
 const authed=valid(token)&&hex(32,run)&&hex(64,sig)&&
   timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(hmac(token,run),'hex'));
 if(request.method==='GET')return authed?review():unlock();
 if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return response(403,'Unavailable');
 let data;try{data=await readPost(request);}catch{return response(400,'Invalid request');}
 const op=data.get('op');
 if(op==='unlock'){
   const key=data.get('key');
   if(!valid(key))return response(403,'Invalid or expired preview access');
   const nonce=randomBytes(16).toString('hex');
   const headers=new Headers({Location:path});
   headers.append('Set-Cookie',cookie(tokenCookie,key));
   headers.append('Set-Cookie',cookie(runCookie,nonce+'.'+hmac(key,nonce)));
   return new Response(null,{status:303,headers});
 }
 if(!authed||!['unpaid','paid','duplicate'].includes(op))return response(403,'Unavailable');
 try{
   const store=getDeployStore('private-cart-fixture');
   const id='hgb-'+createHash('sha256').update('qa_'+run).digest('hex').slice(0,28);
   const before=await store.get(id+'-effects',{type:'json',consistency:'strong'});
   if(op==='duplicate'&&!before)return review(null,'Run the simulated payment first');
   try {
     const r=await simulate(run,op,store);
     if(r.status==='awaiting_supplier_reconciliation')return review(before,'Simulation is still being recorded');
   }catch(e){
     if(op==='unpaid'&&e.code==='CHECKOUT_NOT_VERIFIED')return review(before,'Unpaid notification rejected');
     throw e;
   }
   const after=await store.get(id+'-effects',{type:'json',consistency:'strong'});
   if(!after)return response(503,'Preview record unavailable');
   return review(after,before?'Duplicate ignored':'Simulated payment recorded');
 }catch{return response(503,'Rehearsal storage unavailable');}
}
