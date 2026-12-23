/* The original images remain as the no-script/loading fallback. */
(function(){
"use strict";
const DURATION=1480;
const logo='<svg viewBox="0 0 80 80" aria-hidden="true"><path d="M16 37L40 16 64 37M23 32V62H57V32" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M40 53C16 39 35 30 40 40C45 30 64 39 40 53" fill="currentColor"/></svg>';
const front='<svg viewBox="0 0 300 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0V160H300V0L150 106Z" fill="var(--env-dark)" stroke="var(--env-trim)" stroke-opacity=".62" stroke-width="1.25"/><path d="M0 160L150 59 300 160Z" fill="var(--env-light)" fill-opacity=".45" stroke="var(--env-trim)" stroke-opacity=".7" stroke-width="1.2"/><path d="M0 0L150 106 300 0" fill="none" stroke="var(--env-trim)" stroke-opacity=".45" stroke-width="1"/></svg>';
const flap='<svg viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H300L150 110Z" fill="var(--env-light)" stroke="var(--env-trim)" stroke-width="1.5"/><path d="M4 3H296L150 106Z" fill="var(--env-dark)" fill-opacity=".25"/></svg>';
function mount(art){
 if(!art||art.querySelector(".hugs-envelope-stage"))return;
 const stage=document.createElement("span");stage.className="hugs-envelope-stage";stage.setAttribute("aria-hidden","true");
 stage.innerHTML='<span class="hugs-envelope-body"><span class="hugs-envelope-pocket"></span><span class="hugs-envelope-letter">'+logo+'</span><span class="hugs-envelope-front">'+front+'</span><span class="hugs-envelope-flap">'+flap+'</span><span class="hugs-envelope-seal">'+logo+'</span></span>';
 art.append(stage);art.classList.add("hugs-envelope-ready","hugs-envelope-art");
}
 function reset(art){if(!art)return;art.classList.remove("hugs-opening");const letter=art.querySelector(".hugs-envelope-letter");if(letter)letter.innerHTML=logo;}
 function open(art,cover,reveal){
  if(!art)return setTimeout(reveal,0);
  mount(art);reset(art);
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){reveal();return null;}
  const letter=art.querySelector(".hugs-envelope-letter");
  const source=cover?.matches?.("img")?cover:cover?.querySelector?.("img");
  if(source?.complete&&source.naturalWidth){const image=document.createElement("img");image.src=source.currentSrc||source.src;image.alt="";letter.replaceChildren(image);}
  art.classList.add("hugs-opening");
  return setTimeout(()=>{if(art.isConnected&&art.classList.contains("hugs-opening"))reveal();},DURATION);
 }
 function arrival(el){if(!el)return;el.classList.remove("hugs-envelope-cover-arrival");void el.offsetWidth;el.classList.add("hugs-envelope-cover-arrival");}
 window.hugsEnvelope={mount,reset,open,arrival,duration:DURATION};
 document.querySelectorAll("#envelope, #winter-envelope-art, .gift-open .envelope-art").forEach(mount);
})();
