/* Two visual beats on a Classic HUG: original illustration, then its slowly
   revealed message. Artwork is never duplicated or obscured; no video or audio.
   Keep the semantic text and sender's personal note intact. */
const story=document.getElementById("story");
const inside=story?.querySelector(".story-wish");
const wish=document.getElementById("wish");
const art=document.getElementById("wish-art");
if(story&&inside&&wish&&art){
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  let active=false, timers=[], letter=null, visual=null, personal=null, lastText="";
  function cancel(){
    for(const timer of timers)clearTimeout(timer);
    timers=[];active=false;lastText="";
    wish.classList.remove("classic-typing");
    if(visual){visual.hidden=true;visual.textContent=""}
    letter?.classList.remove("classic-waiting","classic-shown");
    personal?.classList.remove("classic-personal-waiting","classic-personal-shown");
  }
  function eligible(){
    // Fail closed: anything with an active video/GIF/audio or unknown mode
    // keeps the established reader, including complimentary motion designs.
    return story.dataset.classicStory==="true" && !story.classList.contains("signature-story") &&
      !art.hidden && !!art.getAttribute("src") && !/\.gif(?:[?#]|$)/i.test(art.getAttribute("src")) &&
      !Array.from(inside.querySelectorAll("video,audio")).some(media=>!media.hidden || media.hasAttribute("src"));
  }
  function prepare(){
    letter=wish.closest(".approved-letter,.classic-letter");
    if(!letter){letter=document.createElement("div");wish.before(letter);letter.append(wish)}
    letter.classList.add("classic-letter");
    visual=letter.querySelector(".classic-reveal");
    if(!visual){visual=document.createElement("p");visual.className="classic-reveal";visual.setAttribute("aria-hidden","true");visual.hidden=true;letter.append(visual)}
    personal=inside.querySelector(".approved-personal,.hugs-signature-note");
  }
  function restore(){
    cancel();
    if(letter&&!letter.classList.contains("approved-letter")&&letter.contains(wish)){
      letter.before(wish);letter.remove();letter=null;visual=null;
    }
  }
  function later(fn,delay){timers.push(setTimeout(fn,delay))}
  function sync(){
    if(!eligible()){delete story.dataset.classicActive;restore();return}
    story.dataset.classicActive='true';
    if(inside.hidden||story.hidden){cancel();return}
    const text=wish.textContent;
    if(active&&lastText===text)return;
    cancel();prepare();active=true;lastText=text;
    if(motion.matches||!text)return;
    // First beat: see the art after the page fold. Second: read its
    // original message; a personalized closing is revealed separately.
    if(story.classList.contains("hugs-paper-turn-active")){
      active=false;return;
    }
    letter.classList.add("classic-waiting");
    personal?.classList.add("classic-personal-waiting");
    const chars=Array.from(text);
    later(()=>{
      letter.classList.remove("classic-waiting");letter.classList.add("classic-shown");
      visual.hidden=false;wish.classList.add("classic-typing");
      let i=0;
      function type(){
        if(!active||!eligible()||inside.hidden||story.hidden){cancel();return}
        visual.textContent=chars.slice(0,++i).join("");
        if(i<chars.length){later(type,/[.!?]/.test(chars[i-1])?240:55);return}
        wish.classList.remove("classic-typing");visual.hidden=true;
        later(()=>{personal?.classList.remove("classic-personal-waiting");personal?.classList.add("classic-personal-shown")},420);
      }
      type();
    },850);
  }
  const observer=new MutationObserver(sync);
  observer.observe(story,{attributes:true,attributeFilter:["hidden","data-classic-story"]});
  observer.observe(inside,{attributes:true,attributeFilter:["hidden"]});
  observer.observe(art,{attributes:true,attributeFilter:["src","hidden"]});
  observer.observe(wish,{childList:true,characterData:true,subtree:true});
  inside.querySelectorAll("video,audio").forEach(media=>observer.observe(media,{attributes:true,attributeFilter:["src","hidden"]}));
  story.addEventListener("hugs-page-turn-complete",sync);
  motion.addEventListener?.("change",()=>{cancel();sync()});
  // Reveal immediately if a reader focuses or interacts with the message area.
  inside.addEventListener("focusin",event=>{if(active&&event.target!==document.getElementById("wish-heading"))cancel()});
  inside.addEventListener("click",event=>{if(active&&letter?.contains(event.target))cancel()});
  sync();
}
