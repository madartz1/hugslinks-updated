import {createHmac, randomUUID} from 'node:crypto';
import {getStore} from '@netlify/blobs';
import {readSession} from './_shared/hugs-card-links.mjs';
import {winterDesign, promotionEnd} from '../../app/winter-hug-design.mjs';

const origin='https://hugslinks.com';
const id='winter-hug';
const campaign='winter-2026-welcome';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[a-f0-9]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export function makeWelcomeHug({blobs=getStore,env=process.env,now=Date.now,verify=readSession,newId=randomUUID}={}){
 return async(request,context)=>{
  if(request.method!=='POST')return reply(405,{error:'Method not allowed.'});
  if(new URL(request.url).origin!==origin||request.headers.get('origin')!==origin||
    (env.CONTEXT&&env.CONTEXT!=='production')||(context?.deploy?.context&&context.deploy.context!=='production'))
   return reply(403,{error:'Free claims are available on the live HUGSLinks site only.'});
  if(now()>=promotionEnd)return reply(410,{error:'The free Winter HUG offer has ended.'});
  const secret=env.HUGS_CARDS_AUTH_SECRET||env.HL_STUDIO_AUTH_SECRET;
  if(!secret)return reply(503,{error:'Free HUGs are temporarily unavailable.'});
  const identity=verify((request.headers.get('authorization')||'').replace(/^Bearer /,''),secret,now());
  if(!identity)return reply(401,{error:'Verify your email in My Cards to claim your free HUG.'});
  try{
   const store=blobs({name:'birthday-admin-sends',consistency:'strong'});
   const ownerKey=createHmac('sha256',secret).update(identity).digest('hex');
   const claimKey='welcome/'+campaign+'/'+ownerKey;
   let saved=await store.get(claimKey,{type:'json'});
   if(!saved){
    await store.setJSON(claimKey,{token:newId(),createdAt:new Date(now()).toISOString()},{onlyIfNew:true});
    saved=await store.get(claimKey,{type:'json'});
   }
   if(!uuid.test(saved?.token||''))throw Error('Claim unavailable');
   const token=saved.token;
   await store.setJSON('card/'+token,{card:0,color:'navy',collection:id,recipient:'',sender:'HUGSLinks',message:'A little warmth from HUGSLinks. Welcome to My Cards!'},{onlyIfNew:true});
   await store.setJSON('recipient/'+token,{email:identity,collection:id},{onlyIfNew:true});
   await store.setJSON('library/'+ownerKey+'/'+token,{token,collection:id,title:winterDesign.title,received:true,direction:'received',createdAt:saved.createdAt},{onlyIfNew:true});
   return reply(200,{ok:true,link:'/app/winter-hug.html#complimentary='+token});
  }catch{
   return reply(503,{error:'We could not save your free HUG. Please try again.'});
  }
 };
}
export default makeWelcomeHug();
