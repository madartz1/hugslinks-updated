// The public preview is a separate, short file. Full bytes are requested only
// after the existing server has verified an order against the signed-in email.
export const RECORD_ID = 'they-cant-break-us-up';
export const RECORD_ART = '/assets/music/pass-the-mic/love-and-light-nyc-labeled.svg';
export const RECORD_TITLE = 'Love & Light (They Can’t Break Us Up)';
export const RECORD_CATALOG = 'HMR-001';
export const RECORD_BACK_ART = '/assets/music/pass-the-mic/love-and-light-graffiti-back.webp';
const ROOT='/assets/music/pass-the-mic/';
function metaFallback(design){return ROOT+design.id+'.inside.webp';}
export function musicRecordMeta(design){
  const first=design.id===RECORD_ID;
  return {title:first?'Love & Light':design.title,subtitle:first?'They Can’t Break Us Up':design.theme||'Original HUGS Music',
    front:design.recordFront|| (first?RECORD_ART:ROOT+design.id+'.webp'),
    back:design.recordBack|| (first?RECORD_BACK_ART:'/assets/hugs-signature-back.webp'),
    catalog:design.catalogId||(first?RECORD_CATALOG:''),duration:design.duration||(first?'4:02':''),
    credit:design.credit||(first?'Written by John Rivera':''),
    preview:ROOT+design.id+'.preview.mp3',listeningArt:design.listeningArt||metaFallback(design),listeningAlt:design.listeningAlt||design.title+' listening artwork',listeningAccent:design.listeningAccent||'#8bd8ff'};
}
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
export function recordCover(design, interactive = false) {
  const meta=musicRecordMeta(design);
  const sleeve = el(interactive?'button':'div', interactive?'record-sleeve record-flip':'record-sleeve');
  const img = el('img');
  img.src = meta.front;
  img.alt = meta.title+' album sleeve front';
  img.width = img.height = 1254;
  sleeve.append(img);
  return sleeve;
}
export function mountRecord(host, {design,purchase, request, onUnauthorized, onBuy, giftPreview = false}) {
  const meta=musicRecordMeta(design);
  let url, disposed = false, loading = false;
  let videoLoading=false;
  const controller = new AbortController();
  const recipientGift=Boolean(purchase?.recipientGift || giftPreview);
  let opened=!recipientGift;
  let opening=false;
  let giftTimer;
  let nativeFull=false, listeningDialog=null, listeningControlsTimer;
  const wrap = el('section', 'vinyl-experience');
  wrap.setAttribute('aria-label', 'Digital vinyl record player');
  const heading = el('p','record-eyebrow','HUGS MUSIC PRODUCTIONS · DIGITAL RECORD');
  const title=el('h3','record-title',meta.title);
  const subtitle=el('p','record-subtitle',[meta.subtitle,meta.catalog,meta.duration].filter(Boolean).join(' · '));
  const deck=el('div','vinyl-deck');
  const player=el('div','vinyl-turntable');
  const platter=el('div','vinyl-platter');
  const vinyl=el('div','vinyl-disc');
  const label=el('div','vinyl-label');
  const logo=el('img'); logo.src='/assets/HUGS_Header_Logo_Transparent.png';logo.alt='';
  label.append(logo,el('span','','HUGS MUSIC'));
  vinyl.append(label,el('span','vinyl-spindle'));
  platter.append(vinyl);
  player.append(platter,el('div','vinyl-tonearm'),el('span','vinyl-speed','33⅓ RPM'),el('span','vinyl-led'));
  const sleeve=recordCover(design,true);
  deck.append(player,sleeve);
  const flip=sleeve;
  flip.type='button';
  flip.setAttribute('aria-pressed','false');
  flip.setAttribute('aria-label','View back cover');
  flip.title='Tap album cover to flip';
  const art=sleeve.querySelector('img');
  const back=new Image();back.src=meta.back;
  flip.addEventListener('click',()=>{
    const showingBack=flip.getAttribute('aria-pressed')!=='true';
    flip.setAttribute('aria-pressed',String(showingBack));
    flip.setAttribute('aria-label',showingBack?'View front cover':'View back cover');
    art.src=showingBack?meta.back:meta.front;
    art.alt=meta.title+(showingBack?' album back cover':' album sleeve front');
    sleeve.classList.toggle('showing-back',showingBack);
    deck.classList.toggle('is-back',showingBack);
  });
  const benefit=el('p','record-benefit',purchase?'Your digital record · Saved to My Cards → Music':giftPreview?'Design rehearsal · Short preview only.':'One purchase unlocks the complete song, private gifting, and interactive vinyl experience in My Cards → Music.');

  const buttons=el('div','record-actions');
  const play=el('button','record-play',purchase?'Play record':giftPreview?'Play record preview':'Play preview');
  play.type='button';
  buttons.append(play);
  if(!purchase&&!giftPreview){
    const buy=el('button','record-buy','Purchase · '+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(design.priceCents/100));
    buy.type='button';
    buy.addEventListener('click',()=>onBuy(buy));
    buttons.append(buy);
  }
  const cinema=el('button','record-cinema','Full screen listening');
  cinema.type='button'; cinema.hidden=true;
  if(purchase||giftPreview) buttons.append(cinema);
  const watch=el('button','record-video','Watch music video');watch.type='button';watch.hidden=purchase?.videoAvailable!==true;
  if(giftPreview){watch.hidden=false;watch.disabled=true;watch.textContent='Music video · Coming soon';}
  if(purchase||giftPreview)buttons.append(watch);
  const status=el('p','record-status');
  status.setAttribute('role','status');
  const time=el('p','record-time');
  const seek=el('input','record-seek');
  seek.type='range';seek.min='0';seek.max='0';seek.step='0.1';seek.value='0';seek.disabled=true;
  seek.setAttribute('aria-label','Playback position');
  const audio=el('audio');
  audio.preload=purchase?'none':'auto';
  if(!purchase)audio.src=meta.preview;
  const recordContent=el('div','record-content');
  recordContent.append(heading,title,subtitle,deck,buttons,seek,time,status,benefit);
  if(purchase && purchase.note)recordContent.append(el('p','record-note',purchase.note));
  wrap.append(recordContent,audio);
  // The package is only for a server-authorized recipient. The rehearsal never
  // supplies a purchase, requests private chunks, or offers checkout.
  if(recipientGift){
    recordContent.hidden=true;
    const gift=el('div','music-gift-opening');
    const kicker=el('p','music-gift-kicker',giftPreview?'HUGS MUSIC · DESIGN REHEARSAL':'HUGS MUSIC · PRIVATE GIFT');
    const giftTitle=el('h3','music-gift-title','Someone sent you music.');
    // One custom printed record slipcase, not a mail envelope.
    const seal=el('button','music-custom-package');seal.type='button';
    seal.setAttribute('aria-label','Open your HUGS Music package');
    const shell=el('span','music-custom-shell');
    const risingRecord=el('span','music-custom-record');risingRecord.setAttribute('aria-hidden','true');
    const risingArt=el('img');risingArt.src=meta.front;risingArt.alt='';risingArt.width=1254;risingArt.height=1254;risingRecord.append(risingArt);
    const sleeveFace=el('span','music-custom-sleeve');
    const header=el('span','music-custom-header');
    header.append(el('span','','HUGS MUSIC'),el('span','','DIGITAL RECORD'));
    const printed=el('span','music-custom-print');
    const printedArt=el('img');printedArt.src=ROOT+'love-louder-custom-package.webp';
    printedArt.alt='Love Louder — HUGS Lofi, music, art, a kinder world';
    printedArt.width=1374;printedArt.height=1145;printed.append(printedArt);
    const footer=el('span','music-custom-footer');
    footer.append(el('span','','PRIVATE EDITION'),el('span','music-custom-catalog',meta.catalog||'ORIGINAL SINGLE'));
    const ns='http://www.w3.org/2000/svg';
    const trace=document.createElementNS(ns,'svg');trace.setAttribute('viewBox','0 0 340 340');trace.setAttribute('preserveAspectRatio','none');trace.setAttribute('aria-hidden','true');trace.setAttribute('class','music-custom-trace');
    const edge=document.createElementNS(ns,'rect');edge.setAttribute('x','1.5');edge.setAttribute('y','1.5');edge.setAttribute('width','337');edge.setAttribute('height','337');edge.setAttribute('rx','5');edge.setAttribute('class','music-custom-edge');edge.setAttribute('pathLength','100');
    const pulse=edge.cloneNode(false);pulse.setAttribute('class','music-custom-pulse');
    trace.append(edge,pulse);
    sleeveFace.append(header,printed,footer,trace);
    shell.append(risingRecord,sleeveFace);seal.append(shell);
    const hint=el('p','music-gift-hint','A moment of love, wrapped in sound.');
    gift.append(kicker,giftTitle,seal,hint);
    if(purchase?.note)gift.append(el('p','music-gift-dedication',purchase.note));
    wrap.prepend(gift);
    function unwrap(){
      if(opening||opened||disposed)return;
      opening=true;seal.disabled=true;gift.classList.add('is-unwrapping');
      const complete=()=>{
        if(disposed)return;
        opened=true;opening=false;gift.remove();recordContent.hidden=false;
        recordContent.classList.add('music-gift-revealed');play.focus({preventScroll:true});
      };
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)complete();
      else giftTimer=setTimeout(complete,2000);
    }
    seal.addEventListener('click',unwrap);
  }
  // One continuous audio element; entering/exiting listening mode never
  // changes its source, playhead, or entitlement.
  const screen=el('section','music-listening-screen');
  screen.hidden=true;if(design.id===RECORD_ID)screen.classList.add('music-listening-pure-scene');screen.setAttribute('role','group');screen.setAttribute('aria-label','Full screen listening');
  // Separate song-specific artwork, never the album sleeve. A soft, matching
  // backdrop fills wide screens while the full illustration stays uncropped.
  screen.style.setProperty('--listening-accent',meta.listeningAccent);
  const atmosphere=el('div','music-listening-atmosphere');atmosphere.setAttribute('aria-hidden','true');
  const ambience=el('img','music-listening-ambience');ambience.alt='';ambience.src=meta.listeningArt;
  const picture=el('picture','music-listening-picture');
  if(design.id===RECORD_ID){const portrait=el('source');portrait.media='(orientation: portrait)';portrait.srcset=ROOT+'love-light-nyc-portrait.webp';picture.append(portrait);}
  const scene=el('img','music-listening-scene');scene.src=meta.listeningArt;scene.alt=meta.listeningAlt;scene.decoding='async';picture.append(scene);
  const stars=el('div','music-listening-stars');atmosphere.append(ambience,stars);
  const top=el('div','music-listening-top');
  const brand=el('span','music-listening-brand');
  const mark=el('img');mark.src='/assets/music/pass-the-mic/hugs-music-package-emblem.webp';mark.alt='';
  brand.append(mark,el('span','','HUGS MUSIC'));
  const exit=el('button','music-listening-exit','×');exit.type='button';exit.setAttribute('aria-label','Back to record');
  top.append(brand,exit);
  const screenMain=el('div','music-listening-main');
  const track=el('div','music-listening-track');
  track.append(el('h3','music-listening-title',meta.title),el('p','music-listening-subtitle',meta.subtitle));
  const screenTime=el('p','music-listening-time');
  const screenPlay=el('button','music-listening-play','Pause');screenPlay.type='button';
  const screenControls=el('div','music-listening-controls');screenControls.append(screenTime,screenPlay);
  screenMain.append(track,screenControls);
  screen.append(atmosphere,picture,top,screenMain);
  const videoScreen=el('section','music-video-screen');videoScreen.hidden=true;videoScreen.setAttribute('aria-label','Private music video');
  const videoTitle=el('h3','music-video-title',meta.title+' · Music video');
  const video=el('video','music-video-player');video.controls=true;video.playsInline=true;video.preload='none';video.setAttribute('controlsList','nodownload');video.setAttribute('aria-label',meta.title+' music video');video.poster=meta.front;
  const videoStatus=el('p','music-video-status');videoStatus.setAttribute('role','status');
  const videoExit=el('button','music-video-exit','Back to record');videoExit.type='button';
  videoScreen.append(videoTitle,video,videoStatus,videoExit);
  wrap.append(screen,videoScreen);host.replaceChildren(wrap);
  // The video's temporary signed playback URL is issued only after the same
  // verified account/order check used for full audio. Unready videos are hidden.
  function stopVideo(){
    video.pause();video.removeAttribute('src');video.load();videoScreen.hidden=true;recordContent.inert=false;
    if(!disposed)watch.focus({preventScroll:true});
  }
  watch.addEventListener('click',async()=>{
    if(disposed||!opened||videoLoading||purchase?.videoAvailable!==true)return;
    videoLoading=true;watch.disabled=true;audio.pause();closeScreen();recordContent.inert=true;videoScreen.hidden=false;videoStatus.textContent='Preparing your private video…';videoExit.focus({preventScroll:true});
    try{
      const result=await request('video',{id:purchase.id,complimentary:purchase.complimentary,signal:controller.signal});
      if(disposed||videoScreen.hidden)return;
      const playback=new URL(result.url);
      if(playback.protocol!=='https:'||playback.username||playback.password)throw Error('Invalid playback URL.');
      video.src=playback.href;videoStatus.textContent='Tap play to watch.';
      video.play().then(()=>{if(!disposed)videoStatus.textContent='';}).catch(()=>{});
    }catch(e){if(!disposed&&!videoScreen.hidden){if(e.status===401)onUnauthorized();else videoStatus.textContent='The video is not available right now. Return to the record and try again.';}}
    finally{videoLoading=false;if(!disposed)watch.disabled=false;}
  });
  videoExit.addEventListener('click',stopVideo);
  videoScreen.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();stopVideo();}});
  video.addEventListener('playing',()=>{audio.pause();videoStatus.textContent='';});
  video.addEventListener('error',()=>{if(!videoScreen.hidden)videoStatus.textContent='The video could not load. Return to the record and try again.';});

  const handleFullscreenChange=()=>{
    if(nativeFull&&document.fullscreenElement!==screen){nativeFull=false;closeScreen();}
  };
  document.addEventListener('fullscreenchange',handleFullscreenChange);
  function showListeningControls(){
    clearTimeout(listeningControlsTimer);screen.classList.remove('listening-controls-hidden');
    if(!screen.hidden&&!audio.paused&&!audio.ended)listeningControlsTimer=setTimeout(()=>screen.classList.add('listening-controls-hidden'),4000);
  }
  function syncScreen(){
    screen.classList.toggle('is-playing',!audio.paused&&!audio.ended);
    screenPlay.textContent=audio.ended?'Replay':audio.paused?'Play':'Pause';
    showListeningControls();
  }
  function openScreen(){
    if(!opened||disposed||!screen.hidden)return;
    listeningDialog=wrap.closest('dialog');
    const target=listeningDialog||document.body;
    listeningDialog?.classList.add('music-listening-active');target.append(screen);
    screen.hidden=false;recordContent.inert=true;syncScreen();
    exit.focus({preventScroll:true});
    if(typeof screen.requestFullscreen==='function'){
      try{const task=screen.requestFullscreen();Promise.resolve(task).then(()=>{if(!screen.hidden&&document.fullscreenElement===screen)nativeFull=true;else if(document.fullscreenElement===screen)void document.exitFullscreen?.().catch(()=>{});}).catch(()=>{});}catch{}
    }
  }
  function closeScreen(){
    if(screen.hidden)return;
    screen.hidden=true;nativeFull=false;recordContent.inert=false;clearTimeout(listeningControlsTimer);listeningDialog?.classList.remove('music-listening-active');listeningDialog=null;wrap.insertBefore(screen,videoScreen);
    if(document.fullscreenElement===screen)void document.exitFullscreen?.().catch(()=>{});
    if(!disposed)cinema.focus({preventScroll:true});
  }
  screen.addEventListener('pointerdown',showListeningControls);
  screen.addEventListener('pointermove',event=>{if(event.pointerType==='mouse')showListeningControls();});
  screen.addEventListener('keydown',showListeningControls);
  cinema.addEventListener('click',openScreen);
  exit.addEventListener('click',closeScreen);
  screenPlay.addEventListener('click',()=>{if(!audio.paused)audio.pause();else{if(audio.ended)audio.currentTime=0;audio.play().catch(()=>{});}});
  screen.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeScreen();}
    if(event.key==='Tab'){
      const first=exit,last=screenPlay;
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });

  const format=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'0:00';
  const paint=()=>{
    time.textContent=format(audio.currentTime)+' / '+format(audio.duration);
    screenTime.textContent=time.textContent;
    if(Number.isFinite(audio.duration)){seek.max=String(audio.duration);seek.value=String(audio.currentTime);seek.disabled=false;}
  };
  function reveal(){if(deck.classList.contains('is-back'))flip.click();deck.classList.add('is-open');}
  function stopped(){deck.classList.remove('is-playing');play.textContent=audio.ended?'Replay record':audio.currentTime>0?'Resume':purchase?'Play record':giftPreview?'Play record preview':'Play preview';syncScreen();}
  audio.addEventListener('loadedmetadata',paint);
  audio.addEventListener('timeupdate',paint);
  audio.addEventListener('playing',()=>{reveal();deck.classList.add('is-playing');play.textContent='Pause';status.textContent='';if(purchase||giftPreview)cinema.hidden=false;syncScreen();});
  audio.addEventListener('pause',stopped);
  audio.addEventListener('ended',()=>{stopped();status.textContent=purchase?'Record complete. Replay anytime.':giftPreview?'Preview complete. Replay anytime.':'Enjoy the full record after purchase.';});
  audio.addEventListener('error',()=>{if(!disposed){stopped();status.textContent='Audio could not load. Try again.';play.disabled=false;}});
  seek.addEventListener('input',()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(seek.value);});
  async function loadFull(){
    if(!purchase||loading||audio.src||disposed)return;
    loading=true;play.disabled=true;status.textContent='Preparing your private record…';
    try{
      if(!Number.isInteger(purchase.chunks)||purchase.chunks<1||purchase.chunks>1000)throw Error('Invalid record.');
      const parts=[];
      for(let start=0;start<purchase.chunks;start+=4){
        const batch=await Promise.all(Array.from({length:Math.min(4,purchase.chunks-start)},(_,index)=>request('audio',{id:purchase.id,chunk:start+index,complimentary:purchase.complimentary,signal:controller.signal})));
        parts.push(...batch);
      }
      if(disposed)return;
      url=URL.createObjectURL(new Blob(parts,{type:'audio/mpeg'}));audio.src=url;audio.load();
      status.textContent='Your record is ready. Tap Play record.';
    }catch(e){
      if(disposed||e.name==='AbortError')return;
      if(e.status===401){onUnauthorized();return;}
      status.textContent='Could not prepare the private record. Tap Play record to retry.';
    }finally{loading=false;if(!disposed)play.disabled=false;}
  }
  play.addEventListener('click',()=>{
    reveal();
    if(!audio.paused){audio.pause();return;}
    if(purchase&&!audio.src){void loadFull();return;}
    if(audio.ended)audio.currentTime=0;
    // Direct play in the click handler, including iPhone user activation.
    audio.play().catch(()=>{if(!disposed){status.textContent='Tap Play to listen.';stopped();}});
  });
  if(purchase)void loadFull();
  paint();
  return ()=>{
    disposed=true;clearTimeout(giftTimer);stopVideo();document.removeEventListener('fullscreenchange',handleFullscreenChange);closeScreen();controller.abort();audio.pause();audio.removeAttribute('src');audio.load();
    if(url)URL.revokeObjectURL(url);
  };
}
