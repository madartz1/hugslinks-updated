import {getStore} from '@netlify/blobs';
import {CARD_STORE,CATALOG_KEY,seedCard} from './_motion-hugs.mjs';
import {slug} from './motion-owner-test.mjs';
export async function readOriginal(){
 const store=getStore({name:CARD_STORE,consistency:'strong'});
 const saved=await store.get(CATALOG_KEY,{type:'json',consistency:'strong'});
 if(saved===null)return seedCard;
 return Array.isArray(saved?.cards)?saved.cards.find(c=>c?.slug===slug):null;
}
export async function sendTestEmail(to,message,key){
 const from=process.env.HUGS_CARDS_EMAIL_FROM, apiKey=process.env.HUGS_CARDS_RESEND_API_KEY||process.env.HL_STUDIO_RESEND_API_KEY||process.env.RESEND_API_KEY;
 if(!from||!apiKey)throw new Error('mail configuration');
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':key},
  body:JSON.stringify({from,to:[to],...message})});
 if(!response.ok)throw new Error('mail provider');
 return (await response.json()).id;
}
