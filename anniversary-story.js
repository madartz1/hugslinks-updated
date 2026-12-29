"use strict";

function mountAnniversaryStory(container, card) {
  container.innerHTML = `
    <div class="gift-arrival">
      <button class="gift-open" type="button">
        <span class="envelope-art">
          <img class="envelope-sealed" src="/assets/envelope-fully-sealed.webp" alt="">
          <img class="envelope-open" src="https://hugslinks-card-app.netlify.app/assets/anniversary/envelope-open.webp" alt="" hidden>
        </span>
        <span class="gift-open-label">Open Your HUG</span>
      </button>
    </div>
    <div class="story-card" hidden>
      <article class="story-page story-cover">
        <div class="story-ribbon">A love that lasts</div>
        <div class="story-rule"></div>
        <div class="story-heart" aria-hidden="true">♡</div>
        <h2 tabindex="-1">Happy Anniversary,<br>My Love</h2>
        <div class="story-ornament" aria-hidden="true">✦ ♡ ✦</div>
        <p>Every love story is beautiful. Ours is my favorite.</p>
      </article>
      <article class="story-page story-inside hugs-with-note" hidden>
        <video class="story-film" playsinline preload="metadata"
          aria-label="HUGSLinks Happy Anniversary animated card"
          poster="https://hugslinks-card-app.netlify.app/assets/anniversary/motion-poster.webp"
          src="https://cdn.pika.art/v2/media/creation_36956de0-2d4b-4915-9764-1dc3a18d73b3/output.mp4"></video>
        <h2 tabindex="-1">Still Choosing You</h2>
        <p>In every season of life, love brings us back to each other.</p>
        <p class="story-film-error" role="status" hidden>The animation couldn’t load. You can still read your card.</p>
        <div class="story-bears" hidden>
          <img src="https://hugslinks-card-app.netlify.app/assets/anniversary/poppa.webp" alt="Poppa Bear" width="640" height="768">
          <span aria-hidden="true">♥</span>
          <img src="https://hugslinks-card-app.netlify.app/assets/anniversary/moma.webp" alt="Moma Bear" width="640" height="768">
        </div>
      <div class="hugs-signature-note"><h3>To My Forever Love</h3><p class="story-to"></p>
        <div class="story-rule"></div>
        <blockquote></blockquote>
        <div class="story-rule"></div>
        <p>Forever yours, <span class="story-signature"></span></p></div></article>
      <article class="story-page story-message hugs-signature-back" hidden><h2 class="hugs-signature-heading" tabindex="-1">Card back</h2><img class="hugs-signature-art" src="/assets/hugs-signature-back.webp" width="900" height="1200" alt="HUGSCARDS. Give a Hug. Get a Hug. HUGSLinks.com."><div class="hugs-farewell" aria-hidden="true"><span>♥</span><span>♡</span><span>♥</span><span>♡</span><span>♡</span><span>♥</span></div></article>
    </div>
    <nav class="story-controls" aria-label="Anniversary card pages" hidden>
      <button class="secondary story-back" type="button" hidden>Back</button>
      <span class="story-count" aria-live="polite"></span>
      <button class="story-next" type="button"></button>
    </nav>`;

  container.querySelector(".story-to").textContent = "For " + card.recipient;
  container.querySelector("blockquote").textContent = card.message;
  container.querySelector(".story-signature").textContent = card.sender;
  const arrival = container.querySelector(".gift-arrival");
  const open = container.querySelector(".gift-open");
  const sealed = container.querySelector(".envelope-sealed");
  const unfolded = container.querySelector(".envelope-open");
  const story = container.querySelector(".story-card");
  const navigation = container.querySelector(".story-controls");
  const pages = [...container.querySelectorAll(".story-page")];
  const next = container.querySelector(".story-next");
  const back = container.querySelector(".story-back");
  const count = container.querySelector(".story-count");
  const film = container.querySelector(".story-film");
  film.controls=false; film.playsInline=true; film.muted=true;film.disablePictureInPicture=true;
  const media=document.createElement("div");media.className="story-media-actions";media.hidden=true;const play=document.createElement("button"),sound=document.createElement("button");play.type=sound.type="button";media.append(play,sound);navigation.after(media);
  const label=()=>{play.textContent=film.ended?"Replay animation":film.paused?"Play animation":"Pause animation";sound.textContent=film.muted?"Sound off":"Sound on";sound.setAttribute("aria-pressed",String(!film.muted))};
  const playFilm=()=>film.play().catch(label);play.onclick=()=>{if(!film.paused&&!film.ended)film.pause();else{if(film.ended)film.currentTime=0;playFilm()}};sound.onclick=()=>{film.muted=!film.muted;label();if(film.paused)playFilm()};["play","pause","ended","volumechange"].forEach(event=>film.addEventListener(event,label));label();
  function showArtworkFallback() {
    film.hidden = true; media.hidden=true;
    container.querySelector(".story-film-error").hidden = false;
    container.querySelector(".story-bears").hidden = false;
  }
  film.addEventListener("error", showArtworkFallback);
  if (film.error) showArtworkFallback();
  const nextLabels = ["Turn the Page", "Turn the Page", "Replay HUG"];
  let current = 0;
  const paper=createHugsPaperTurn(story);
  const insidePlayback=()=>{if(current===1&&!story.hidden&&!media.hidden&&!matchMedia("(prefers-reduced-motion: reduce)").matches)playFilm()};

  function show(page, focusHeading, waitForFold=false) {
    if (current === 1 && page !== 1) film.pause();
    if (page === 0 && film.readyState > 0) film.currentTime = 0;
    current = page;
    pages.forEach((item, i) => { item.hidden = i !== current; });
    media.hidden=current!==1||film.hidden||Boolean(film.error);if(!media.hidden){film.muted=true;if(film.readyState>0)film.currentTime=0;label();if(!waitForFold)insidePlayback()}
    back.hidden = false; back.disabled = current === 0;
    count.textContent = (current + 1) + " / " + pages.length;
    next.textContent = nextLabels[current];
    if (focusHeading) pages[current].querySelector("h2").focus({preventScroll:true});
  }

  function go(page){if(paper.busy||story.hidden||page===current||page<0||page>=pages.length)return;paper.turn(pages[current],page<current,()=>show(page,true,true),insidePlayback)}

  function reveal() {
    arrival.hidden = true;
    story.hidden = false;
    navigation.hidden = false;
    show(0, true);
  }

  open.onclick = () => {
    if(open.disabled)return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !unfolded.complete || !unfolded.naturalWidth) {
      reveal();
      return;
    }
    open.disabled = true;
    arrival.classList.add("cinematic-opening");
    hugsSignatureMotion(open.querySelector(".envelope-art"));
    sealed.hidden = true;
    unfolded.hidden = false;
    window.setTimeout(() => {
      if (container.contains(arrival)) reveal();
    }, 1400);
  };
  next.onclick = () => {
    if(paper.busy)return;
    if (current < pages.length - 1) {
      go(current + 1);
      return;
    }
    show(0, false);
    story.hidden = navigation.hidden = true;
    arrival.classList.remove("cinematic-opening");
    sealed.hidden = false;
    unfolded.hidden = true;
    open.disabled = false;
    arrival.hidden = false;
    open.focus();
  };
  back.onclick = () => go(current - 1);
  let start=null,swipedAt=0;open.style.touchAction="none";story.style.touchAction="pan-y";
  for(const [target,isEnvelope] of [[open,true],[story,false]]){target.addEventListener("pointerdown",e=>{if(e.isPrimary&&e.button===0)start={id:e.pointerId,x:e.clientX,y:e.clientY}});target.addEventListener("pointercancel",()=>start=null);target.addEventListener("pointerup",e=>{if(!start||start.id!==e.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(isEnvelope){if(dy< -48&&-dy>Math.abs(dx)*1.3&&!open.disabled)open.click()}else if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.3){swipedAt=Date.now();if(dx<0)next.click();else if(current>0)back.click()}})}
  const cover = pages[0];
  cover.setAttribute("role", "button"); cover.tabIndex = 0; cover.style.cursor = "pointer";
  cover.setAttribute("aria-label", "Open the anniversary card");
  cover.addEventListener("click", () => { if (current === 0 && !story.hidden && Date.now()-swipedAt>400) next.click(); });
  cover.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (current === 0 && !story.hidden) next.click(); } });
}
