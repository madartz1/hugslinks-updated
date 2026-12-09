'use strict';
(()=>{
 const panel=document.getElementById('vipIssuedCounter');
 if(!panel)return;
 const output=document.getElementById('vipIssuedCount');
 const path='/.netlify/functions/vip-members-issued';
 let pending=false;
 function available(){return location.hash==='#saved'&&document.visibilityState==='visible';}
 async function refresh(){
  if(pending||!available())return;
  pending=true;
  try{
   const response=await fetch(path,{signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw new Error('Counter unavailable');
   const {issued,limit}=await response.json();
   if(!Number.isInteger(issued)||limit!==3333||issued<0||issued>limit)throw new Error('Bad count');
   const locale=document.documentElement.lang||'en';
   const format=new Intl.NumberFormat(locale);
   output.textContent=format.format(issued)+' / '+format.format(limit);
   panel.hidden=false;
  }catch{
   output.textContent='';
   panel.hidden=true;
  }finally{pending=false;}
 }
 window.addEventListener('hashchange',refresh);
 document.addEventListener('visibilitychange',refresh);
 setInterval(refresh,60000);
 refresh();
})();
