'use strict';
(() => {
 const anniversary=/^#ANNIVERSARY-\d{4}-[A-F0-9]{12}\.[a-f0-9]{64}$/;
 if(anniversary.test(location.hash)){
  location.replace("/app/open-hug.html"+location.hash);
  return;
 }
 const get=id=>document.getElementById(id);
 const accountMatch=location.hash.match(/^#(owner|received)\.([a-f0-9]{32})$/);
 const match=location.hash.match(/^#([a-f0-9]{32})\.([a-f0-9]{64})$/);
 const api='/.netlify/functions/hugs-card-links';
 const motionMatch=location.hash.match(/^#motion-live\.([a-f0-9-]{36})$/i);
 async function openMotion(){
 const origin="https://hugslinks-card-app.netlify.app",token=motionMatch[1];
 let s;try{s=JSON.parse(sessionStorage.getItem("hugs-card-sender"))}catch{}
 if(!s?.session){get("viewerSignIn").hidden=false;throw Error("Sign in to My Cards to open your HUG.");}
 const auth={Authorization:"Bearer "+s.session};
 get("viewerBack").hidden=false;
 const r=await fetch(origin+"/.netlify/functions/card-motion-live-view",{method:"POST",headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify({token}),cache:"no-store"});
 if(!r.ok){if(r.status===401)get("viewerSignIn").hidden=false;throw Error("This HUG is unavailable for your account.");}
 const d=await r.json(),u=new URL(d.videoUrl);
 if(u.origin!==origin||u.pathname!=="/.netlify/functions/card-motion-live-video")throw Error("Invalid animation location.");
 const chunks=[];let offset=0,total;
 do{const p=await fetch(u.href,{headers:{...auth,Range:"bytes="+offset+"-"+(offset+3145727)},cache:"no-store"});const m=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(p.headers.get("Content-Range")||"");if(p.status!==206||!m||Number(m[1])!==offset||Number(m[3])>52428800)throw Error("Unable to load animation.");const b=await p.arrayBuffer();if(b.byteLength!==Number(m[2])-offset+1)throw Error("Incomplete animation.");chunks.push(b);offset=Number(m[2])+1;total=Number(m[3]);get("viewProgress").value=Math.round(100*offset/total);}while(offset<total);
 const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(new Blob(chunks,{type:"video/mp4"}));});
 const media={video:{data}};for(const [slot,value] of [["cover",d.coverUrl],["inside",d.insideArtworkUrl]]){if(value){const a=new URL(value);if(!["https://hugslinks.com",origin].includes(a.origin))throw Error("Invalid artwork location.");media[slot]={data:a.href};}}
 const card={language:"en",motion:true,canSendAgain:true,fields:{theme:"navy",title:d.title,message:d.wish||"",insideMessageStyle:d.insideMessageStyle,personalMessage:d.personalMessage},media,musicEnabled:false};
 const html=(await cardHTML(card)).replace("<head>",'<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: https://hugslinks.com '+origin+'; media-src data:; base-uri \'none\'; form-action \'none\'">');
 const frame=get("recipientFrame");frame.srcdoc=html;frame.hidden=false;get("cardLoading").hidden=true;
 window.addEventListener("message",e=>{if(e.source===frame.contentWindow&&e.origin==="null"&&e.data==="hugslinks-send-this-card")location.assign("/app/#ready");},{once:false});
 }
 let busy=false;
 async function request(action,extra=''){
  let bearer=match?.[2];if(accountMatch){try{bearer=JSON.parse(sessionStorage.getItem('hugs-card-sender'))?.session;}catch{}if(!bearer){get('viewerSignIn').hidden=false;throw Error('Sign in to HUGS Cards to open your saved card.');}}
  const r=await fetch(api+'?action='+(accountMatch?accountMatch[1]+'-'+action:action)+'&id='+(accountMatch?accountMatch[2]:match[1])+extra,{headers:{Authorization:'Bearer '+bearer},cache:'no-store',referrerPolicy:'no-referrer'});
  if(!r.ok){if(match&&r.status===401)throw Object.assign(Error('Sign in to claim this HUG.'),{claim:true});if(accountMatch&&r.status===401)get('viewerSignIn').hidden=false;let error;try{error=(await r.json()).error}catch{}throw Error(error||'Unable to load your HUG. Please try again.');}return r;
 }
 async function open(){
  if(busy)return;busy=true;get('retryCard').hidden=true;
  try{
   if(motionMatch){await openMotion();return;}
   if(!match&&!accountMatch)throw Error('This card link is incomplete. Open the full link from your email, including the part after #.');
   if(accountMatch){document.body.classList.add('owner-viewer');get('viewerBack').hidden=false;}
   get('viewStatus').textContent='Loading your private card…';get('viewProgress').value=0;
   const {card}=await (await request('view')).json();
   let loaded=0;const total=Object.values(card.media).reduce((n,m)=>n+m.size,0);
   const media={};
   for(const [slot,m] of Object.entries(card.media)){
    const chunks=[];
    for(let part=0;part<m.parts;part++){
     const bytes=await (await request('part','&slot='+slot+'&part='+part)).arrayBuffer();
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
     if(hash!==m.hashes[part])throw Error('A media upload is incomplete. Ask the sender for a new card link.');
     chunks.push(bytes);loaded+=bytes.byteLength;get('viewProgress').value=total?Math.round(loaded/total*100):100;
     get('viewStatus').textContent=`Getting your photos, video, and music ready… ${get('viewProgress').value}%`;
    }
    // A sandboxed frame has an opaque origin and cannot read parent-origin blob URLs.
    // Embed media as data URLs, as in the existing offline card export.
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Unable to prepare your card media. Please try again.'));reader.readAsDataURL(new Blob(chunks,{type:m.type}));});
    media[slot]={data};
   }
   if(match&&card.gifCard){
    const save=get('viewerBack');
    save.textContent='Save to My Cards';
    save.href='/app/#account';
    save.onclick=()=>sessionStorage.setItem('hugs-pending-custom',JSON.stringify({id:match[1],viewToken:match[2]}));
    save.hidden=false;
   }
   const s={...card,media};
   let html=await cardHTML(s);
   const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
   html=html.replace('<head>','<head><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+policy+'">');
   const frame=get('recipientFrame');frame.srcdoc=html;frame.hidden=false;get('cardLoading').hidden=true;
  }catch(e){if(e.claim){sessionStorage.setItem('hugs-pending-custom',JSON.stringify({id:match[1],viewToken:match[2]}));location.replace('/app/#account');return;}get('viewStatus').textContent=e.message;get('retryCard').hidden=!(match||accountMatch||motionMatch);}
  finally{busy=false;}
 }
 get('retryCard').onclick=open;
 open();
})();
