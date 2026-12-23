/* Direct cover interaction, using the existing reader controls. No payment or send actions. */
(function(){"use strict";
 function setup(){
  const get=id=>document.getElementById(id),gallery=get("cards"),editor=get("card-editor"),selected=get("selected-cover"),cover=get("preview-cover"),preview=get("preview-full-card"),envelope=get("open-envelope"),intro=get("preview-intro"),story=get("story"),next=get("next-page"),prev=get("previous-page");
  if(!gallery||!editor||!selected||!cover||!preview||!envelope||!intro||!story||!next||!prev)return;
  let swipeAt=0,start=null;
  const visible=el=>el&&!el.hidden&&el.getClientRects().length>0;
  function enter(){if(!visible(editor)||!visible(intro))return;preview.click();if(visible(envelope)&&!envelope.disabled)envelope.click();}
  function keyboard(el,fn,label){el.setAttribute("role","button");el.tabIndex=0;el.setAttribute("aria-label",label);el.addEventListener("click",()=>{if(Date.now()-swipeAt>400)fn()});el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();fn()}})}
  keyboard(selected,enter,"Open selected HUG card");
  keyboard(cover,()=>{if(visible(cover)&&visible(next)&&!next.disabled)next.click()},"Open the card and read inside");
  gallery.addEventListener("click",e=>{const btn=e.target.closest("button.cover");if(!btn||/create your own/i.test(btn.getAttribute("aria-label")||""))return;enter()});
  story.addEventListener("pointerdown",e=>{if(e.isPrimary&&e.button===0)start={x:e.clientX,y:e.clientY,id:e.pointerId}});
  story.addEventListener("pointercancel",()=>{start=null});
  story.addEventListener("pointerup",e=>{if(!start||e.pointerId!==start.id)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)<48||Math.abs(dx)<Math.abs(dy)*1.3)return;let b=dx<0?next:prev;if(!visible(b)||b.disabled)return;swipeAt=Date.now();b.click()});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});else setup();
})();