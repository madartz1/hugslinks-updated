import {winterDesign} from './winter-hug-design.mjs';

const status=document.getElementById('card-preview-status');
const proof=location.hash.slice(1);
const unavailable=()=>{status.textContent='This test card link is unavailable or expired. Open a fresh link from the Comfort HUG test checkout.';};
async function openPreview(){
 if(location.origin!=='https://deploy-preview-91--hugslinks-web-build.netlify.app'||!(/^[a-f0-9]{64}\.[0-9]{13}\.[A-Za-z0-9_-]{43}$/.test(proof)))return unavailable();
 const res=await fetch('/.netlify/functions/hugs-hold-comfort-checkout',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'recipient',proof}),
  cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'
 });
 if(!res.ok)return unavailable();
 const data=await res.json();
 if(data.mode!=='sandbox'||data.design!=='winter-hug')return unavailable();
 const cover=document.getElementById('test-gift-cover'), inside=document.getElementById('test-gift-inside');
 const open=document.getElementById('test-gift-open'), video=document.getElementById('test-gift-video');
 cover.src=winterDesign.cover;
 document.getElementById('test-gift-wish').textContent=winterDesign.wish;
 document.getElementById('test-gift-card').hidden=false;
 status.textContent='Private test card unlocked.';
 open.onclick=()=>{
  inside.hidden=false;
  cover.hidden=true;
  open.hidden=true;
  video.src=winterDesign.video;
  video.play().catch(()=>{});
  video.focus();
 };
}
openPreview().catch(unavailable);
