/* Direct cover interaction, using the existing reader controls. No payment or send actions. */
(function(){"use strict";
 function setup(){
  const get=id=>document.getElementById(id),gallery=get("cards"),editor=get("card-editor"),selected=get("selected-cover"),cover=get("preview-cover"),preview=get("preview-full-card"),envelope=get("open-envelope"),intro=get("preview-intro"),story=get("story"),next=get("next-page"),prev=get("previous-page");
  if(!gallery||!editor||!selected||!cover||!preview||!envelope||!intro||!story||!next||!prev)return;
  let swipeAt=0,start=null,up=null; const reduced=matchMedia("(prefers-reduced-motion: reduce)");

  /* Animate the reader's sheet itself, never its artwork, video or checkout controls.
     The previous/next and swipe behavior remains native to the existing reader. */
  if(typeof story.animate==="function"){
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    story.classList.add("hugs-paper-turn-enabled");
    let currentPanel=null, paperTurn=null;
    function stopTurn(){if(paperTurn){paperTurn.cancel();paperTurn=null}}
    function syncPaperTurn(){
      const incoming=story.hidden?null:story.querySelector(".story-page:not([hidden])");
      if(incoming===currentPanel)return;
      const outgoing=currentPanel; currentPanel=incoming; stopTurn();
      // The first reveal belongs to the already-approved envelope animation.
      if(!incoming||!outgoing||motion.matches)return;
      const back=story.dataset.direction==="back", angle=back?45:-45;
      const hinge=back?"right center":"left center";
      paperTurn=story.animate([
        {transform:"perspective(1050px) rotateY("+angle+"deg)",transformOrigin:hinge,filter:"brightness(.91)",opacity:.94},
        {transform:"perspective(1050px) rotateY("+(angle*.22)+"deg)",transformOrigin:hinge,filter:"brightness(.99)",opacity:1,offset:.58},
        {transform:"perspective(1050px) rotateY(0deg)",transformOrigin:hinge,filter:"none",opacity:1}
      ],{duration:620,easing:"cubic-bezier(.22,.66,.24,1)",fill:"none"});
    }
    new MutationObserver(syncPaperTurn).observe(story,{subtree:true,attributes:true,attributeFilter:["hidden"]});
    motion.addEventListener?.("change",()=>{if(motion.matches)stopTurn()});
    syncPaperTurn();
  }

  const visible=el=>el&&!el.hidden&&el.getClientRects().length>0;
  function enter(){if(!visible(editor)||!visible(intro))return;preview.click();}
  function keyboard(el,fn,label){el.setAttribute("role","button");el.tabIndex=0;el.setAttribute("aria-label",label);el.addEventListener("click",()=>{if(Date.now()-swipeAt>400)fn()});el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();fn()}})}
  const scene=get("envelope"),sealed=get("envelope-sealed"),unfolded=get("envelope-open");
  if(scene&&sealed&&unfolded){
    const letter=document.createElement("img"),pocket=document.createElement("img");letter.className="cinematic-letter";letter.alt="";pocket.className="cinematic-pocket";pocket.alt="";pocket.src=unfolded.src;scene.append(letter,pocket);
    envelope.addEventListener("click",()=>{if(envelope.disabled||reduced.matches||!unfolded.complete||!unfolded.naturalWidth)return;const face=cover.matches("img")?cover:cover.querySelector("img")||selected.querySelector("img");if(face?.src)letter.src=face.currentSrc||face.src;else letter.removeAttribute("src");scene.classList.add("cinematic-opening");},true);
    new MutationObserver(()=>{if(envelope.hidden||!envelope.disabled)scene.classList.remove("cinematic-opening");}).observe(envelope,{attributes:true,attributeFilter:["hidden","disabled"]});
    envelope.addEventListener("pointerdown",e=>{if(e.isPrimary&&e.button===0)up={x:e.clientX,y:e.clientY,id:e.pointerId}});envelope.addEventListener("pointercancel",()=>up=null);envelope.addEventListener("pointerup",e=>{if(!up||up.id!==e.pointerId)return;const dx=e.clientX-up.x,dy=e.clientY-up.y;up=null;if(dy< -48&&-dy>Math.abs(dx)*1.3&&!envelope.disabled)envelope.click()});
  }
  const video=story.querySelector("video");
  if(video){
    const actions=document.createElement("div");actions.className="card-media-actions";actions.hidden=true;
    const play=document.createElement("button"),sound=document.createElement("button");play.type=sound.type="button";actions.append(play,sound);get("page-controls").after(actions);
    video.controls=false;video.playsInline=true;video.muted=true;video.disablePictureInPicture=true;video.disableRemotePlayback=true;
    let active=false;const label=()=>{play.textContent=video.ended?"Replay animation":video.paused?"Play animation":"Pause animation";sound.textContent=video.muted?"Sound off":"Sound on";sound.setAttribute("aria-pressed",String(!video.muted))};
    const start=()=>video.play().catch(label);
    play.addEventListener("click",()=>{if(!video.paused&&!video.ended)video.pause();else {if(video.ended)video.currentTime=0;start()}});sound.addEventListener("click",()=>{video.muted=!video.muted;label();if(video.paused)start()});
    ["play","pause","ended","volumechange"].forEach(event=>video.addEventListener(event,label));
    function sync(){const shown=visible(video)&&visible(story)&&!video.error;actions.hidden=!shown;if(shown&&!active){active=true;video.muted=true;label();if(!reduced.matches)start()}else if(!shown&&active){active=false;video.pause()}}
    new MutationObserver(sync).observe(story,{subtree:true,attributes:true,attributeFilter:["hidden","src"]});video.addEventListener("error",sync);next.addEventListener("click",sync);prev.addEventListener("click",sync);sync();
  }
  keyboard(selected,enter,"Open selected HUG card");
  keyboard(cover,()=>{if(visible(cover)&&visible(next)&&!next.disabled)next.click()},"Open the card and read inside");
  gallery.addEventListener("click",e=>{const btn=e.target.closest("button.cover");if(!btn||/create your own/i.test(btn.getAttribute("aria-label")||""))return;enter()});
  story.addEventListener("pointerdown",e=>{if(e.isPrimary&&e.button===0)start={x:e.clientX,y:e.clientY,id:e.pointerId}});
  story.addEventListener("pointercancel",()=>{start=null});
  story.addEventListener("pointerup",e=>{if(!start||e.pointerId!==start.id)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)<48||Math.abs(dx)<Math.abs(dy)*1.3)return;let b=dx<0?next:prev;if(!visible(b)||b.disabled)return;swipeAt=Date.now();b.click()});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});else setup();
})();