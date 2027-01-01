// The public preview is a separate, short file. Full bytes are requested only
// after the existing server has verified an order against the signed-in email.
export const RECORD_ID = 'they-cant-break-us-up';
export const RECORD_ART = '/assets/music/pass-the-mic/they-cant-break-us-up-record.jpg';
export const RECORD_TITLE = 'Love & Light (They Can’t Break Us Up)';
export const RECORD_CATALOG = 'HMR-001';
export const RECORD_BACK_ART = '/assets/music/pass-the-mic/they-cant-break-us-up-record-back.jpg';
const PREVIEW = '/assets/music/pass-the-mic/' + RECORD_ID + '.preview.mp3';
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
export function recordCover(interactive = false) {
  const sleeve = el(interactive?'button':'div', interactive?'record-sleeve record-flip':'record-sleeve');
  const img = el('img');
  img.src = RECORD_ART;
  img.alt = 'Love & Light album sleeve front, Moma and Poppa Bear';
  img.width = img.height = 1254;
  sleeve.append(img);
  return sleeve;
}
export function mountRecord(host, {purchase, request, onUnauthorized, onBuy, giftPreview = false}) {
  let url, disposed = false, loading = false;
  const controller = new AbortController();
  const recipientGift=Boolean(purchase?.recipientGift || giftPreview);
  let opened=!recipientGift;
  let opening=false;
  let giftTimer;
  let nativeFull=false;
  const wrap = el('section', 'vinyl-experience');
  wrap.setAttribute('aria-label', 'Digital vinyl record player');
  const heading = el('p','record-eyebrow','HUGS MUSIC PRODUCTIONS · FIRST SINGLE');
  const title=el('h3','record-title','Love & Light');
  const subtitle=el('p','record-subtitle','They Can’t Break Us Up · '+RECORD_CATALOG+' · 4:02');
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
  const sleeve=recordCover(true);
  deck.append(player,sleeve);
  const flip=sleeve;
  flip.type='button';
  flip.setAttribute('aria-pressed','false');
  flip.setAttribute('aria-label','View back cover');
  flip.title='Tap album cover to flip';
  const art=sleeve.querySelector('img');
  const back=new Image();back.src=RECORD_BACK_ART;
  flip.addEventListener('click',()=>{
    const showingBack=flip.getAttribute('aria-pressed')!=='true';
    flip.setAttribute('aria-pressed',String(showingBack));
    flip.setAttribute('aria-label',showingBack?'View front cover':'View back cover');
    art.src=showingBack?RECORD_BACK_ART:RECORD_ART;
    art.alt=showingBack?'Love & Light back cover, written by John Rivera':'Love & Light album sleeve front, Moma and Poppa Bear';
    sleeve.classList.toggle('showing-back',showingBack);
    deck.classList.toggle('is-back',showingBack);
  });
  const benefit=el('p','record-benefit',purchase?'Your digital record · Saved to My Cards → Music':giftPreview?'Design rehearsal · Short preview only.':'One purchase unlocks the complete 4:02 song and interactive vinyl experience in My Cards → Music.');

  const buttons=el('div','record-actions');
  const play=el('button','record-play',purchase?'Play record':giftPreview?'Play record preview':'Play preview');
  play.type='button';
  buttons.append(play);
  if(!purchase&&!giftPreview){
    const buy=el('button','record-buy','Purchase · $4.44');
    buy.type='button';
    buy.addEventListener('click',()=>onBuy(buy));
    buttons.append(buy);
  }
  const cinema=el('button','record-cinema','Full screen listening');
  cinema.type='button'; cinema.hidden=true;
  if(purchase||giftPreview) buttons.append(cinema);
  const status=el('p','record-status');
  status.setAttribute('role','status');
  const time=el('p','record-time');
  const seek=el('input','record-seek');
  seek.type='range';seek.min='0';seek.max='0';seek.step='0.1';seek.value='0';seek.disabled=true;
  seek.setAttribute('aria-label','Playback position');
  const audio=el('audio');
  audio.preload=purchase?'none':'auto';
  if(!purchase)audio.src=PREVIEW;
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
    const seal=el('button','music-gift-box');seal.type='button';
    seal.setAttribute('aria-label','Open your HUGS Music package');
    const box=el('span','music-box-body');
    const lid=el('span','music-box-lid');
    const ribbon=el('span','music-box-ribbon');
    const badge=el('span','music-box-seal');
    const labelArt=el('img','music-box-label-art');
    const option=giftPreview?new URLSearchParams(location.search).get('label'):'';
    const labels={
      seal:{file:'hugs-music-package-emblem.webp',alt:'HUGS Music signature gold and electric-blue embossed seal',kind:'seal',height:560},
      logo:{file:'hugs-music-package-emblem.webp',alt:'HUGS Music headphone and house-heart emblem',kind:'logo',height:560},
      studio:{file:'hugs-music-package-studio.jpg',alt:'HUGS Music graffiti studio bear artwork',kind:'studio',height:560}
    };
    const labelChoice=Object.hasOwn(labels,option)?labels[option]:{file:'hugs-package-love-louder-label.jpg',alt:'Love Louder · HUGS Lofi · Music, Art, A Kinder World',kind:'original',height:467};
    badge.classList.add('music-box-seal--'+labelChoice.kind);
    labelArt.src='/assets/music/pass-the-mic/'+labelChoice.file;labelArt.alt=labelChoice.alt;labelArt.width=560;labelArt.height=labelChoice.height;
    badge.append(labelArt);
    const rim=el('span','music-box-opening-rim');rim.setAttribute('aria-hidden','true');
    const risingRecord=el('span','music-box-rising-record');risingRecord.setAttribute('aria-hidden','true');
    const risingArt=el('img');risingArt.src=RECORD_ART;risingArt.alt='';risingArt.width=1254;risingArt.height=1254;
    risingRecord.append(risingArt);
    box.append(ribbon,badge);seal.append(rim,risingRecord,box,lid);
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
      else giftTimer=setTimeout(complete,1680);
    }
    seal.addEventListener('click',unwrap);
  }
  // One continuous audio element; entering/exiting listening mode never
  // changes its source, playhead, or entitlement.
  const screen=el('section','music-listening-screen');
  screen.hidden=true;screen.setAttribute('role','group');screen.setAttribute('aria-label','Full screen listening');
  const atmosphere=el('div','music-listening-atmosphere');atmosphere.setAttribute('aria-hidden','true');
  for(let i=0;i<4;i++)atmosphere.append(el('span','music-listening-ring'));
  const stars=el('div','music-listening-stars');atmosphere.append(stars);
  const screenMain=el('div','music-listening-main');
  const mark=el('img','music-listening-logo');mark.src='/assets/HUGS_Header_Logo_Transparent.png';mark.alt='HUGSLinks';
  screenMain.append(el('p','music-listening-kicker','HUGS MUSIC · LOVE & LIGHT'),mark,el('h3','music-listening-title','Love & Light'),el('p','music-listening-subtitle','They Can’t Break Us Up'),el('p','music-listening-credit','Written by John Rivera'));
  const screenTime=el('p','music-listening-time');
  const screenPlay=el('button','music-listening-play','Pause');screenPlay.type='button';
  const exit=el('button','music-listening-exit','Back to record');exit.type='button';
  const screenControls=el('div','music-listening-controls');screenControls.append(screenPlay,exit);
  screenMain.append(screenTime,screenControls);screen.append(atmosphere,screenMain);
  wrap.append(screen);host.replaceChildren(wrap);
  const handleFullscreenChange=()=>{
    if(nativeFull&&document.fullscreenElement!==screen){nativeFull=false;closeScreen();}
  };
  document.addEventListener('fullscreenchange',handleFullscreenChange);
  function syncScreen(){
    screen.classList.toggle('is-playing',!audio.paused&&!audio.ended);
    screenPlay.textContent=audio.ended?'Replay':audio.paused?'Play':'Pause';
  }
  function openScreen(){
    if(!opened||disposed||!screen.hidden)return;
    screen.hidden=false;syncScreen();
    exit.focus({preventScroll:true});
    if(typeof screen.requestFullscreen==='function'){
      try{const task=screen.requestFullscreen();Promise.resolve(task).then(()=>{if(!screen.hidden&&document.fullscreenElement===screen)nativeFull=true;else if(document.fullscreenElement===screen)void document.exitFullscreen?.().catch(()=>{});}).catch(()=>{});}catch{}
    }
  }
  function closeScreen(){
    if(screen.hidden)return;
    screen.hidden=true;nativeFull=false;
    if(document.fullscreenElement===screen)void document.exitFullscreen?.().catch(()=>{});
    if(!disposed)cinema.focus({preventScroll:true});
  }
  cinema.addEventListener('click',openScreen);
  exit.addEventListener('click',closeScreen);
  screenPlay.addEventListener('click',()=>{if(!audio.paused)audio.pause();else{if(audio.ended)audio.currentTime=0;audio.play().catch(()=>{});}});
  screen.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeScreen();}});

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
    disposed=true;clearTimeout(giftTimer);document.removeEventListener('fullscreenchange',handleFullscreenChange);closeScreen();controller.abort();audio.pause();audio.removeAttribute('src');audio.load();
    if(url)URL.revokeObjectURL(url);
  };
}
