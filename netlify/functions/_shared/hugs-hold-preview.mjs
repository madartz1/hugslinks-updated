import { createHash, randomBytes } from 'node:crypto';

const item = (type,label,quantity=1,complimentary=false) => ({type,label,quantity,complimentary});
const bear = item('physical','HUGS Bear');
const mug = item('physical','HUGS coffee mug');
const tee = item('physical','HUGS T-shirt');
const card = label => item('digital',label,1,true);
export const catalog = [
  { sku:'signature-bear', name:'Signature HUGS Bear', subtotalCents:2499, items:[bear,card('Classic HUGS digital card')] },
  { sku:'personalized-bear', name:'Personalized HUGS Bear', subtotalCents:2999, items:[item('physical','HUGS Bear with personalized shirt')], personalization:true },
  { sku:'comfort-hug', name:'Comfort HUG Package', subtotalCents:3999, items:[bear,mug,card('Animated HUGS digital card')] },
  { sku:'moma-poppa-love', name:'Moma & Poppa Love Package', subtotalCents:4999, items:[item('physical','Moma Bear'),item('physical','Poppa Bear'),card('Romantic animated HUGS digital card')] },
  { sku:'ultimate-hug', name:'Ultimate HUG Package', subtotalCents:5999, items:[bear,tee,mug,card('Animated HUGS digital card')] }
];

const stages=['created','payment_simulated','fulfillment_simulated','shipment_simulated','delivery_simulated'];
const fixture=['fixture-payment','fixture-fulfillment','fixture-shipment','fixture-delivery'];
const storeKey='orders-v1';
const maxOrders=100;
const lifespan=24*60*60*1000;
const head={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
const answer=(status,data)=>Response.json(data,{status,headers:head});
const error=(status,msg)=>answer(status,{ok:false,error:msg});
const obj=x=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
const only=(x,keys)=>obj(x)&&Object.keys(x).every(y=>keys.includes(y));
const tokenHash=s=>createHash('sha256').update(s).digest('hex');
const trackingToken=req=>/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization')||'')?.[1];

export function previewContext(req,ctx){
  const u=new URL(req.url);
  const alias=/^deploy-preview-[1-9][0-9]*--hugslinks-web-build\.netlify\.app$/.test(u.hostname);
  const immutable=/^[a-f0-9]{24}--hugslinks-web-build\.netlify\.app$/.test(u.hostname)&&u.hostname.startsWith(ctx?.deploy?.id+'--');
  return ctx?.deploy?.context==='deploy-preview'&&u.protocol==='https:'&&!u.port&&(alias||immutable);
}

async function boundedJson(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')||!req.body)throw new Error('Expected JSON.');
  const rd=req.body.getReader();const dec=new TextDecoder('utf-8',{fatal:true});let len=0,raw='';
  try{
    for(;;){const {value,done}=await rd.read();if(done)break;len+=value.byteLength;
      if(len>1024){await rd.cancel();throw new Error('Request too large.');}
      raw+=dec.decode(value,{stream:true});
    }
    return JSON.parse(raw+dec.decode());
  }finally{rd.releaseLock();}
}

export function makePreviewHandler({getStore,now=Date.now,random=randomBytes}={}){
  return async (request,context)=>{
    if(!previewContext(request,context))return error(404,'Not found.');
    const url=new URL(request.url);
    if(request.method==='GET'&&url.searchParams.get('catalog')==='1'){
      return answer(200,{ok:true,mode:'fixture',salesEnabled:false,currency:'USD',products:catalog,
        limitations:{payment:'not_called',fulfillment:'not_called',email:'not_sent',shipping:'unquoted',tax:'uncalculated',vip:'not_called'}});
    }
    if(request.method!=='POST'&&request.method!=='GET')return error(405,'Method not allowed.');
    const origin=request.headers.get('origin');
    if((request.method==='POST'&&origin!==url.origin)||(origin&&origin!==url.origin))return error(403,'Use the preview storefront.');
    let body=null;
    if(request.method==='POST'){
      try{body=await boundedJson(request);}catch{return error(400,'Send only supported preview fixture fields.');}
      if(!obj(body))return error(400,'Invalid fixture request.');
    }
    const token=trackingToken(request);
    let selected,newToken,record;
    if(body?.action==='create'){
      if(!only(body,['action','sku','personalization','addCard'])||(body.addCard!==undefined&&typeof body.addCard!=='boolean'))return error(400,'Unsupported preview fields.');
      selected=catalog.find(p=>p.sku===body.sku);
      if(!selected)return error(400,'Select a preview gift.');
      if(selected.personalization){
        if(!only(body.personalization,['sample'])||!['sample-name','sample-occasion'].includes(body.personalization.sample))return error(400,'Select a sample personalization. Do not enter personal data.');
      }else if(body.personalization!==undefined)return error(400,'This gift does not use personalization.');
      newToken=random(32).toString('base64url');
      const at=now();
      record={id:'HUGS-PREVIEW-'+random(8).toString('hex').toUpperCase(),sku:selected.sku,status:'created',mode:'fixture',
        items:[...selected.items,...(body.addCard===true&&!selected.items.some(x=>x.type==='digital')?[item('requested','Optional paid HUGS card (not priced or processed in this preview)')]:[])],
        currency:'USD',subtotalCents:selected.subtotalCents,shippingCents:null,taxCents:null,totalCents:null,
        personalization:selected.personalization?body.personalization.sample:null,events:[{status:'created',at:new Date(at).toISOString()}],expiresAt:new Date(at+lifespan).toISOString()};
    }else{
      if(body&&(!only(body,['action','event'])||body.action!=='advance'||!fixture.includes(body.event)))return error(400,'Invalid fixture transition.');
      if(!token)return error(401,'A private preview tracking code is required.');
    }
    try{
      const store=await getStore();
      const key=tokenHash(newToken||token);
      for(let attempt=0;attempt<8;attempt++){
        const prior=await store.getWithMetadata(storeKey,{type:'json',consistency:'strong'});
        const data=prior?.data||{};
        if(!obj(data)||(prior&&!prior.etag))throw new Error('Invalid storage response');
        const current=now();
        const active=Object.fromEntries(Object.entries(data).filter(([,order])=>Date.parse(order.expiresAt)>current));
        let next;
        if(record){
          if(Object.keys(active).length>=maxOrders)return error(429,'This preview has reached its test order limit.');
          if(Object.hasOwn(active,key))return error(503,'Please restart this preview order.');
          next=record;
        }else{
          const order=active[key];
          if(!order)return error(404,'Preview order not found.');
          if(!body)return answer(200,{ok:true,order});
          const target=fixture.indexOf(body.event)+1, previous=stages.indexOf(order.status);
          if(target<=previous)return answer(200,{ok:true,order}); // replay is harmless
          if(target!==previous+1)return error(409,'Run the fixture stages in sequence.');
          const status=stages[target];
          next={...order,status,events:[...order.events,{status,at:new Date(current).toISOString()}]};
        }
        active[key]=next;
        const write=await store.setJSON(storeKey,active,prior?{onlyIfMatch:prior.etag}:{onlyIfNew:true});
        if(write?.modified===true)return answer(record?201:200,{ok:true,order:next,...(record?{trackingToken:newToken}:{})});
      }
      return error(409,'Preview changed concurrently. Try again.');
    }catch{return error(503,'Preview tracking is temporarily unavailable. No payment or supplier request was made.');}
  };
}
