// The public preview is a separate, short file. Full bytes are requested only
// after the existing server has verified an order against the signed-in email.
export const RECORD_ID = 'they-cant-break-us-up';
export const RECORD_ART = '/assets/music/pass-the-mic/they-cant-break-us-up-black-and-gold.webp';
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
    preview:ROOT+design.id+'.preview.mp3',listeningArt:design.listeningArt||metaFallback(design),listeningPortrait:design.listeningPortrait||'',listeningAlt:design.listeningAlt||design.title+' listening artwork',listeningAccent:design.listeningAccent||'#8bd8ff'};
}
// A seek to the end is not a completed listen. Use the media element's
// played ranges (including paused/resumed segments), allowing only rounding
// at range boundaries. This is a presentation gate, not proof of attention.
export function hasFinishedRecord(media) {
  const duration=media.duration;
  if(!media.ended||!Number.isFinite(duration)||duration<=0||!media.played?.length)return false;
  const tolerance=Math.min(.2,duration*.005);
  let cursor=0, missing=0;
  for(let i=0;i<media.played.length;i++){
    const start=media.played.start(i),end=media.played.end(i);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return false;
    missing+=Math.max(0,start-cursor);
    cursor=Math.max(cursor,end);
  }
  return missing+Math.max(0,duration-cursor)<=tolerance;
}
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
// Shared decorative signature mark for the completion experience.
function connectionHeart(){
  const mark=el('span','music-connection-heart');
  mark.setAttribute('aria-hidden','true');
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 80 80');
  const ring=document.createElementNS(ns,'circle');ring.setAttribute('cx','40');ring.setAttribute('cy','40');ring.setAttribute('r','34');ring.setAttribute('class','connection-heart-ring');
  const path=document.createElementNS(ns,'path');path.setAttribute('d','M40 58 C35 53 19 44 19 32 C19 19 34 16 40 28 C46 16 61 19 61 32 C61 44 45 53 40 58Z');path.setAttribute('class','connection-heart-shape');
  svg.append(ring,path);mark.append(svg);return mark;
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
  const salesPreview=!purchase&&!giftPreview;
  const purchaseLabel='Buy';
  let opened=!recipientGift;
  let opening=false;
  let giftTimer, actionTimer;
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
  const benefit=el('p','record-benefit',purchase?'Your digital record · Saved to My Cards → Music':giftPreview?'Design rehearsal · Short preview only.':'Unlock the full digital record, private listening and gifting with one purchase.');

  const buttons=el('div','record-actions');
  const play=el('button','record-play',purchase?'Play record':giftPreview?'Play record preview':'Play preview');
  play.type='button';
  buttons.append(play);
  const buy=el('button','record-buy hugs-signature-buy',purchaseLabel);buy.type='button';buy.setAttribute('data-hugs-action','buy');
  if(salesPreview){
    buy.addEventListener('click',()=>{
      if(buy.disabled||disposed)return;
      buy.disabled=true;
      const proceed=()=>{if(disposed)return;buy.disabled=false;onBuy(buy);};
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)proceed();
      else actionTimer=setTimeout(proceed,460);
    });
    buttons.append(buy);
  }
  const cinema=el('button','record-cinema','Full screen listening');
  cinema.type='button'; cinema.hidden=true;
  buttons.append(cinema);
  const watch=el('button','record-video','Watch music video');watch.type='button';watch.hidden=purchase?.videoAvailable!==true;
  if(giftPreview)watch.hidden=true; // Keep the active listening experience free of unready controls.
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
  const effectSound=el('div','record-effect-sound-host');effectSound.setAttribute('data-hugs-effect-sound-host','');
  recordContent.append(heading,title,subtitle,deck,buttons,seek,time,effectSound,status,benefit);
  if(purchase && purchase.note)recordContent.append(el('p','record-note',purchase.note));
  // For real gifts, the account entitlement is authoritative; installation is
  // a UX prompt, not a security proof. The final grant cannot pass forward.
  const demoFinal=giftPreview&&new URLSearchParams(location.search).get('forward')==='final';
  let forwardPanel=null, giftUnlocked=false, revealForward=()=>false, forwardAvailable=()=>false, expandForward=()=>{};
  // Retain the completion on this device when the same eligible recipient
  // returns to this order. A preview never creates a real unlock.
  const completionKey=purchase?.canPassForward&&purchase.id?'hugs-music-listened:'+purchase.id:null;
  if(completionKey){try{giftUnlocked=localStorage.getItem(completionKey)==='1';}catch{}}
  if(purchase?.canPassForward||purchase?.passForwardSent||purchase?.finalGift||giftPreview){
    const panel=el('section','record-forward-panel');
    forwardPanel=panel;
    const panelHead=el('div','record-forward-head');
    const panelTitle=el('h3','','Pass the music forward.');
    panelHead.append(connectionHeart(),el('p','record-forward-kicker','GIVE A HUG. SEND A HUG.'),panelTitle);
    panel.append(panelHead);
    const chooseGift=el('button','record-forward-choose','Send a Hug');chooseGift.type='button';chooseGift.setAttribute('aria-expanded','false');
    let expanded=false;
    let sent=Boolean(purchase?.passForwardSent);
    const finalGift=Boolean(purchase?.finalGift||demoFinal);
    const appMode=giftPreview||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
    const copy=el('p','record-forward-copy');
    const state=el('p','record-forward-status');state.setAttribute('role','status');
    const form=el('form','record-forward-form');
    const mail=el('input');mail.type='email';mail.required=true;mail.maxLength=254;mail.autocomplete='email';mail.id='record-forward-email';
    const note=el('textarea');note.maxLength=240;note.rows=2;note.id='record-forward-note';
    const label=el('label','','Friend’s email');label.htmlFor=mail.id;
    const noteLabel=el('label','','Personal dedication (optional)');noteLabel.htmlFor=note.id;
    const send=el('button','record-forward-send','Send a HUGS Music gift');send.type='submit';
    form.append(label,mail,noteLabel,note,send);
    const retry=el('button','record-forward-retry','Retry invitation email');retry.type='button';
    const privateLink=el('button','record-forward-retry','Copy private gift link');privateLink.type='button';
    const nextGift=el('a','record-forward-install','Explore more HUGS Music');nextGift.href='/app/pass-the-mic.html';
    const link=el('a','record-forward-install','Open My Cards · Music');link.href='/app/?music=1#saved';
    const install=el('p','record-forward-install-hint','Add HUGSLinks to your home screen from the app, then open My Cards · Music and sign in to send your gift.');
    let canRetry=Boolean(purchase?.canRetryForwardNotice),notice=purchase?.forwardNotice;
    function paintForward(){
      panel.hidden=!sent&&!finalGift&&!giftUnlocked;
      chooseGift.hidden=!giftUnlocked||sent||finalGift||expanded;
      chooseGift.setAttribute('aria-expanded',String(expanded));
      panelTitle.textContent=sent?'The love goes on.':finalGift?'Keep the love playing.':'Pass the music forward.';
      form.hidden=sent||finalGift||!appMode||!giftUnlocked||!expanded;
      retry.hidden=!sent||!canRetry||giftPreview;
      privateLink.hidden=!sent||giftPreview;nextGift.hidden=!finalGift||giftPreview;
      install.hidden=appMode||sent||finalGift||!expanded;
      link.hidden=appMode||sent||finalGift||!expanded;
      copy.textContent=finalGift?'You received the final gift from this purchase. Keep and enjoy your full record. To send another HUGS Music gift, make a new purchase.':sent?'You passed the love forward. Your one free gift has been used; you and your friend keep access.':'Someone shared this feeling with you. Now share it with someone you love.';
      terms.hidden=sent||finalGift||!expanded;
      if(sent)state.textContent=giftPreview?'Preview complete. No email sent.':notice==='accepted'?'Your friend’s secure invitation was accepted for email delivery.':'Your friend has access; email delivery is not confirmed.';
    }
    const terms=el('p','record-forward-terms','One full record, one friend. Your last complimentary gift from this purchase.');
    expandForward=()=>{
      if(!giftUnlocked||sent||finalGift||disposed)return;
      expanded=true;paintForward();
      if(appMode)mail.focus({preventScroll:true});else link.focus({preventScroll:true});
    };
    chooseGift.addEventListener('click',expandForward);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(!giftUnlocked||!expanded||sent||finalGift||!appMode||send.disabled||disposed)return;
      send.disabled=true;state.textContent='Preparing your gift…';
      try {
        if(giftPreview){sent=true;paintForward();form.reset();return;}
        const result=await request('pass-forward',{id:purchase.id,method:'POST',payload:{recipient:mail.value.trim(),note:note.value.trim()}});
        if(!result.passForwardSent)throw Error('Gift was not confirmed.');
        if(disposed)return;
        sent=true;notice=result.forwardNotice;canRetry=result.canRetryForwardNotice;form.reset();paintForward();
      }catch(e){if(!disposed){if(e.status===401)onUnauthorized();else state.textContent=e.message;}}finally{send.disabled=false;}
    });
    retry.addEventListener('click',async()=>{
      if(!canRetry||retry.disabled||disposed||giftPreview)return;
      retry.disabled=true;try{const result=await request('notify-forward',{id:purchase.id,method:'POST'});if(!disposed){notice=result.forwardNotice;canRetry=result.canRetryForwardNotice;paintForward();}}catch(e){if(!disposed){if(e.status===401)onUnauthorized();else state.textContent=e.message;}}finally{retry.disabled=false;}
    });
    privateLink.addEventListener('click',async()=>{
      if(!sent||giftPreview||disposed)return;
      try{const result=await request('share',{id:purchase.id,method:'POST'});await navigator.clipboard.writeText(result.url);state.textContent='Private link copied. Only the invited accounts can open it.';}catch(e){if(e.status===401)onUnauthorized();else state.textContent='Copy the private record URL from your browser and send it to your invited friend.';}
    });
    panel.append(copy,chooseGift,terms,install,link,form,state,retry,privateLink,nextGift);
    if(giftPreview)panel.append(el('p','record-forward-demo','Design rehearsal only. No email, order or payment.'));
    forwardAvailable=()=>giftUnlocked&&!sent&&!finalGift;
    revealForward=(media=audio)=>{
      // Full audio or the private full video can complete the recipient's
      // listening experience. Public excerpts never create eligibility.
      if(finalGift||sent||giftUnlocked||disposed||!hasFinishedRecord(media))return false;
      giftUnlocked=true;
      if(completionKey){try{localStorage.setItem(completionKey,'1');}catch{}}
      paintForward();
      return true;
    };
    paintForward();recordContent.append(panel);
  }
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
    const risingArt=el('img');risingArt.src=meta.front;risingArt.alt='';risingArt.width=1254;risingArt.height=1254;
    const recordPeek=el('span','music-custom-disc');
    recordPeek.append(el('span','music-custom-disc-label','HUGS MUSIC'));
    risingRecord.append(recordPeek,risingArt);
    const sleeveFace=el('span','music-custom-sleeve');
    const header=el('span','music-custom-header');
    header.append(el('span','','HUGS MUSIC'),el('span','','DIGITAL RECORD'));
    const printed=el('span','music-custom-print');
    const printedArt=el('img');printedArt.src=ROOT+'love-louder.webp';
    printedArt.alt='Love Louder — HUGS Music, music, art, a kinder world';
    printedArt.width=1200;printedArt.height=1000;printed.append(printedArt);
    const footer=el('span','music-custom-footer');
    footer.append(el('span','','PRIVATE EDITION'),el('span','music-custom-catalog',meta.catalog||'ORIGINAL SINGLE'));
    const ns='http://www.w3.org/2000/svg';
    const trace=document.createElementNS(ns,'svg');trace.setAttribute('viewBox','0 0 340 340');trace.setAttribute('preserveAspectRatio','none');trace.setAttribute('aria-hidden','true');trace.setAttribute('class','music-custom-trace');
    const edge=document.createElementNS(ns,'rect');edge.setAttribute('x','1.5');edge.setAttribute('y','1.5');edge.setAttribute('width','337');edge.setAttribute('height','337');edge.setAttribute('rx','5');edge.setAttribute('class','music-custom-edge');edge.setAttribute('pathLength','100');
    const pulse=edge.cloneNode(false);pulse.setAttribute('class','music-custom-pulse');
    trace.append(edge,pulse);
    sleeveFace.append(header,printed,footer,trace);
    // The original wrapper remains intact until activation. Two complementary
    // clipped copies make the artwork split at a single, jagged paper seam.
    const tearLeft=sleeveFace.cloneNode(true),tearRight=sleeveFace.cloneNode(true);
    tearLeft.classList.add('music-custom-tear','music-custom-tear-left');
    tearRight.classList.add('music-custom-tear','music-custom-tear-right');
    tearLeft.setAttribute('aria-hidden','true');tearRight.setAttribute('aria-hidden','true');
    shell.append(risingRecord,sleeveFace,tearLeft,tearRight);seal.append(shell);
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
  screen.hidden=true;if(design.id===RECORD_ID||design.id==='knowledge-of-self')screen.classList.add('music-listening-pure-scene');screen.setAttribute('role','group');screen.setAttribute('aria-label','Full screen listening');
  // Separate song-specific artwork, never the album sleeve. A soft, matching
  // backdrop fills wide screens while the full illustration stays uncropped.
  screen.style.setProperty('--listening-accent',meta.listeningAccent);
  const atmosphere=el('div','music-listening-atmosphere');atmosphere.setAttribute('aria-hidden','true');
  const ambience=el('img','music-listening-ambience');ambience.alt='';ambience.src=meta.listeningArt;
  const picture=el('picture','music-listening-picture');
  if(meta.listeningPortrait){const portrait=el('source');portrait.media='(orientation: portrait)';portrait.srcset=meta.listeningPortrait;picture.append(portrait);}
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
  const screenForward=el('button','music-listening-forward','Send a Hug');screenForward.type='button';screenForward.hidden=true;
  const screenControls=el('div','music-listening-controls');screenControls.append(screenTime,screenPlay);
  const finale=el('section','music-listening-finale');finale.hidden=true;finale.setAttribute('aria-label','Pass the music forward');
  finale.append(connectionHeart(),el('p','music-finale-kicker','GIVE A HUG. SEND A HUG.'),el('h3','music-finale-title','Pass the music forward.'),el('p','music-finale-copy','Someone shared this feeling with you. Now share it with someone you love.'),screenForward);
  screenMain.append(track,screenControls);
  const salesFinale=el('section','music-preview-finale');salesFinale.hidden=true;salesFinale.setAttribute('aria-label','Purchase full record');
  const screenBuy=el('button','music-preview-buy hugs-signature-buy',purchaseLabel);screenBuy.type='button';screenBuy.setAttribute('data-hugs-action','buy');
  salesFinale.append(screenBuy);
  screen.append(atmosphere,picture,top,screenMain,finale,salesFinale);
  const videoScreen=el('section','music-video-screen');videoScreen.hidden=true;videoScreen.setAttribute('aria-label','Private music video');
  const videoTitle=el('h3','music-video-title',meta.title+' · Music video');
  const video=el('video','music-video-player');video.controls=true;video.playsInline=true;video.preload='none';video.setAttribute('controlsList','nodownload');video.setAttribute('aria-label',meta.title+' music video');video.poster=meta.front;
  const videoStatus=el('p','music-video-status');videoStatus.setAttribute('role','status');
  const videoExit=el('button','music-video-exit','Back to record');videoExit.type='button';
  const videoFinale=el('section','music-listening-finale music-video-finale');videoFinale.hidden=true;
  const videoForward=el('button','music-listening-forward','Send a Hug');videoForward.type='button';
  videoFinale.append(connectionHeart(),el('p','music-finale-kicker','GIVE A HUG. SEND A HUG.'),el('h3','music-finale-title','Pass the music forward.'),el('p','music-finale-copy','Someone shared this feeling with you. Now share it with someone you love.'),videoForward);
  videoScreen.append(videoTitle,video,videoStatus,videoExit,videoFinale);
  wrap.append(screen,videoScreen);host.replaceChildren(wrap);
  // The video's temporary signed playback URL is issued only after the same
  // verified account/order check used for full audio. Unready videos are hidden.
  function stopVideo(){
    video.pause();video.removeAttribute('src');video.load();videoFinale.hidden=true;videoScreen.hidden=true;recordContent.inert=false;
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
  video.addEventListener('playing',()=>{audio.pause();videoStatus.textContent='';videoFinale.hidden=true;});
  video.addEventListener('ended',()=>{
    if(disposed||videoScreen.hidden||!purchase||purchase.complimentary||!hasFinishedRecord(video))return;
    revealForward(video);
    videoFinale.hidden=!forwardAvailable();
  });
  videoForward.addEventListener('click',()=>{
    if(!forwardAvailable()||videoFinale.hidden)return;
    stopVideo();expandForward();forwardPanel?.scrollIntoView({block:'center'});
  });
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
    const showFinale=audio.ended&&forwardAvailable();
    screenForward.hidden=!showFinale;finale.hidden=!showFinale;
    salesFinale.hidden=!(salesPreview&&audio.ended);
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
  screenBuy.addEventListener('click',()=>{
    if(!salesPreview||!audio.ended||disposed||screenBuy.disabled)return;
    screenBuy.disabled=true;
    const proceed=()=>{if(disposed)return;screenBuy.disabled=false;closeScreen();onBuy(buy);};
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)proceed();
    else actionTimer=setTimeout(proceed,450);
  });
  screenForward.addEventListener('click',()=>{
    closeScreen();expandForward();
    forwardPanel?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  screenPlay.addEventListener('click',()=>{if(!audio.paused)audio.pause();else{if(audio.ended)audio.currentTime=0;audio.play().catch(()=>{});}});
  screen.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeScreen();}
    if(event.key==='Tab'){
      const first=exit,last=!salesFinale.hidden?screenBuy:screenForward.hidden?screenPlay:screenForward;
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
  audio.addEventListener('playing',()=>{reveal();deck.classList.add('is-playing');play.textContent='Pause';status.textContent='';cinema.hidden=false;syncScreen();});
  audio.addEventListener('pause',stopped);
  audio.addEventListener('ended',()=>{
    const newlyUnlocked=salesPreview?false:revealForward(audio);
    stopped();
    status.textContent=newlyUnlocked?(giftPreview?'Preview complete. Your demo gift is unlocked.':'Record complete. Give a Hug. Send a Hug.'):purchase?'Record complete. Replay anytime.':giftPreview?'Preview complete. Replay anytime.':'Enjoy the full record after purchase.';
  });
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
    disposed=true;clearTimeout(giftTimer);clearTimeout(actionTimer);stopVideo();document.removeEventListener('fullscreenchange',handleFullscreenChange);closeScreen();controller.abort();audio.pause();audio.removeAttribute('src');audio.load();
    if(url)URL.revokeObjectURL(url);
  };
}
