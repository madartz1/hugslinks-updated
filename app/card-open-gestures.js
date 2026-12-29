/* Direct cover interaction, using the existing reader controls. No payment or send actions. */
(function(){"use strict";
 function setup(){
  const get=id=>document.getElementById(id),gallery=get("cards"),editor=get("card-editor"),selected=get("selected-cover"),cover=get("preview-cover"),preview=get("preview-full-card"),envelope=get("open-envelope"),intro=get("preview-intro"),story=get("story"),next=get("next-page"),prev=get("previous-page");
  if(!gallery||!editor||!selected||!cover||!preview||!envelope||!intro||!story||!next||!prev)return;
  let swipeAt=0,start=null,up=null; const reduced=matchMedia("(prefers-reduced-motion: reduce)");


  /* A short-lived, noninteractive visual copy of the outgoing sheet folds over
     the real incoming page. No media is played twice and no reader data is changed. */
  if(typeof story.animate==="function"){
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    story.classList.add("hugs-paper-turn-enabled");
    let transition=null;
    const activePage=()=>story.hidden?null:story.querySelector(":scope > .story-page:not([hidden])");
    const visualProps=[
      "display","position","top","right","bottom","left","box-sizing","width","height","min-width","min-height","max-width","max-height",
      "padding","margin","border","border-radius","background","box-shadow","color",
      "font-family","font-size","font-weight","font-style","line-height","letter-spacing","text-align","text-decoration","white-space","overflow-wrap",
      "align-content","align-items","align-self","justify-content","justify-items","justify-self","gap","grid-template-columns","grid-template-rows","grid-area",
      "flex-direction","flex-wrap","flex","object-fit","object-position","overflow","opacity","visibility","filter"
    ];
    function copyVisual(from,to){
      const style=getComputedStyle(from);
      for(const key of visualProps){const value=style.getPropertyValue(key);if(value)to.style.setProperty(key,value)}
      to.style.setProperty("animation","none","important");
      to.style.setProperty("transition","none","important");
      to.removeAttribute("id");to.removeAttribute("tabindex");
    }
    function snapshot(panel){
      const rect=panel.getBoundingClientRect(),stage=story.getBoundingClientRect();
      if(!rect.width||!rect.height)return null;
      const clone=panel.cloneNode(true);
      const originals=[panel,...panel.querySelectorAll("*")],copies=[clone,...clone.querySelectorAll("*")];
      originals.forEach((node,i)=>copyVisual(node,copies[i]));
      for(const media of clone.querySelectorAll("video")){
        if(media.hidden||media.style.display==="none"){media.remove();continue}
        const image=document.createElement("img");
        const source=media.getAttribute("poster")||panel.querySelector(".inside-art, #wish-art")?.currentSrc;
        if(source)image.src=source;
        image.alt="";image.style.cssText=media.style.cssText;media.replaceWith(image);
      }
      clone.querySelectorAll("script,audio,iframe,form,button,input,select,textarea,.hugs-farewell,.hugs-connection-fx").forEach(node=>node.remove());
      clone.className="hugs-fold-snapshot";
      clone.removeAttribute("hidden");
      clone.setAttribute("aria-hidden","true");
      clone.inert=true;
      Object.assign(clone.style,{position:"absolute",left:(rect.left-stage.left)+"px",top:(rect.top-stage.top)+"px",
        right:"auto",bottom:"auto",width:panel.offsetWidth+"px",height:panel.offsetHeight+"px",minHeight:"0",maxHeight:"none",maxWidth:"none",
        margin:"0",transform:"none",opacity:"1",visibility:"visible",zIndex:"20",pointerEvents:"none"});
      return clone;
    }
    function finishTurn(){
      const turn=transition;if(!turn)return;
      transition=null;
      turn.animation?.cancel();turn.sheet.remove();
      story.classList.remove("hugs-paper-turn-active");
      story.dispatchEvent(new Event("hugs-page-turn-complete"));
      if(!story.hidden&&typeof hugsSignatureMotion==="function")hugsSignatureMotion(story,{hearts:false});
    }
    function startTurn(event){
      if(transition){event.preventDefault();event.stopImmediatePropagation();return}
      if(motion.matches)return;
      const panel=activePage();if(!panel)return;
      const panels=[...story.querySelectorAll(":scope > .story-page")],index=panels.indexOf(panel);
      const backward=event.currentTarget===prev;
      // Replay opens the already-approved sealed envelope instead of folding a page.
      if(index<0||(backward?index===0:index===panels.length-1))return;
      let sheet;try{sheet=snapshot(panel)}catch{return}
      if(!sheet)return;
      const turn={sheet,panel,animation:null};
      transition=turn;
      story.classList.add("hugs-paper-turn-active");
      story.append(sheet);
      // Native navigation still runs immediately. The new page sits below the visual sheet.
      setTimeout(()=>{
        if(transition!==turn)return;
        if(story.hidden||activePage()===panel||motion.matches){finishTurn();return}
        const angle=backward?-88:88,hinge=backward?"right center":"left center";
        try {
          turn.animation=sheet.animate([
            {transform:"rotateY(0deg)",transformOrigin:hinge,filter:"brightness(1)",opacity:1},
            {transform:"rotateY("+(angle*.48)+"deg)",transformOrigin:hinge,filter:"brightness(.94)",opacity:1,offset:.42},
            {transform:"rotateY("+(angle*.88)+"deg)",transformOrigin:hinge,filter:"brightness(.82)",opacity:.94,offset:.82},
            {transform:"rotateY("+angle+"deg)",transformOrigin:hinge,filter:"brightness(.76)",opacity:0}
          ],{duration:700,easing:"cubic-bezier(.4,0,.2,1)",fill:"forwards"});
          turn.animation.onfinish=()=>{if(transition===turn)finishTurn()};
        }catch{finishTurn()}
      },0);
    }
    next.addEventListener("click",startTurn,true);
    prev.addEventListener("click",startTurn,true);
    new MutationObserver(()=>{if(story.hidden)finishTurn()}).observe(story,{attributes:true,attributeFilter:["hidden"]});
    motion.addEventListener?.("change",()=>{if(motion.matches)finishTurn()});
  }

  const visible=el=>el&&!el.hidden&&el.getClientRects().length>0;
  function enter(){if(!visible(editor)||!visible(intro))return;preview.click();}
  function keyboard(el,fn,label){el.setAttribute("role","button");el.tabIndex=0;el.setAttribute("aria-label",label);el.addEventListener("click",()=>{if(Date.now()-swipeAt>400)fn()});el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();fn()}})}
  const scene=get("envelope"),sealed=get("envelope-sealed"),unfolded=get("envelope-open");
  if(scene&&sealed&&unfolded){
    const letter=document.createElement("img"),pocket=document.createElement("img");letter.className="cinematic-letter";letter.alt="";pocket.className="cinematic-pocket";pocket.alt="";pocket.src=unfolded.src;scene.append(letter,pocket);
    envelope.addEventListener("click",()=>{if(envelope.disabled||reduced.matches)return;if(typeof hugsSignatureMotion==="function")hugsSignatureMotion(scene);if(!unfolded.complete||!unfolded.naturalWidth)return;const face=cover.matches("img")?cover:cover.querySelector("img")||selected.querySelector("img");if(face?.src)letter.src=face.currentSrc||face.src;else letter.removeAttribute("src");scene.classList.add("cinematic-opening");},true);
    new MutationObserver(()=>{if(envelope.hidden||!envelope.disabled){scene.classList.remove("cinematic-opening");scene.querySelectorAll(".hugs-connection-fx").forEach(n=>n.remove());}}).observe(envelope,{attributes:true,attributeFilter:["hidden","disabled"]});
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
    function sync(){const shown=visible(video)&&visible(story)&&!video.error;actions.hidden=!shown;if(shown&&!active&&!story.classList.contains("hugs-paper-turn-active")){active=true;video.muted=true;label();if(!reduced.matches)start()}else if(!shown&&active){active=false;video.pause()}}
    new MutationObserver(sync).observe(story,{subtree:true,attributes:true,attributeFilter:["hidden","src"]});video.addEventListener("error",sync);story.addEventListener("hugs-page-turn-complete",sync);next.addEventListener("click",sync);prev.addEventListener("click",sync);sync();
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