// The public preview is a separate, short file. Full bytes are requested only
// after the existing server has verified an order against the signed-in email.
export const RECORD_ID = 'they-cant-break-us-up';
export const RECORD_ART = '/assets/music/pass-the-mic/they-cant-break-us-up-record.webp';
export const RECORD_TITLE = 'Love & Light (They Can’t Break Us Up)';
export const RECORD_CATALOG = 'HMR-001';
export const RECORD_BACK_ART = '/assets/music/pass-the-mic/they-cant-break-us-up-record-back.webp';
const PREVIEW = '/assets/music/pass-the-mic/' + RECORD_ID + '.preview.mp3';
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
export function recordCover() {
  const sleeve = el('div', 'record-sleeve');
  const img = el('img');
  img.src = RECORD_ART;
  img.alt = 'Love & Light album sleeve front, Moma and Poppa Bear';
  img.width = img.height = 1254;
  sleeve.append(img);
  return sleeve;
}
export function mountRecord(host, {purchase, request, onUnauthorized, onBuy}) {
  let url, disposed = false, loading = false;
  const controller = new AbortController();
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
  const sleeve=recordCover();
  deck.append(player,sleeve);
  const flip=el('button','record-flip','View back cover');
  flip.type='button';flip.setAttribute('aria-pressed','false');
  const art=sleeve.querySelector('img');
  const back=new Image();back.src=RECORD_BACK_ART;
  flip.addEventListener('click',()=>{
    const showingBack=flip.getAttribute('aria-pressed')!=='true';
    flip.setAttribute('aria-pressed',String(showingBack));
    flip.textContent=showingBack?'View front cover':'View back cover';
    art.src=showingBack?RECORD_BACK_ART:RECORD_ART;
    art.alt=showingBack?'Love & Light back cover, written by John Rivera':'Love & Light album sleeve front, Moma and Poppa Bear';
    sleeve.classList.toggle('showing-back',showingBack);
    deck.classList.toggle('is-back',showingBack);
  });
  const liner=el('p','record-liner','Written by John Rivera · A HUGS Music Production');
  const benefit=el('p','record-benefit',purchase?'Your digital record · Saved to My Cards → Music':'Collect the complete 4:02 song, interactive vinyl player and album artwork. Listen in your private My Cards music collection. Send a personal dedication when gifting.');

  const buttons=el('div','record-actions');
  const play=el('button','record-play',purchase?'Play record':'Play preview');
  play.type='button';
  buttons.append(play);
  if(!purchase){
    const buy=el('button','record-buy','Buy for myself · $4.44');
    const gift=el('button','record-buy record-gift','Send as a gift · $4.44');
    buy.type=gift.type='button';
    buy.addEventListener('click',()=>onBuy('self'));
    gift.addEventListener('click',()=>onBuy('gift'));
    buttons.append(buy,gift);
  }
  const status=el('p','record-status');
  status.setAttribute('role','status');
  const time=el('p','record-time');
  const seek=el('input','record-seek');
  seek.type='range';seek.min='0';seek.max='0';seek.step='0.1';seek.value='0';seek.disabled=true;
  seek.setAttribute('aria-label','Playback position');
  const audio=el('audio');
  audio.preload=purchase?'none':'auto';
  if(!purchase)audio.src=PREVIEW;
  if(purchase && purchase.note)wrap.append(el('p','record-note',purchase.note));
  wrap.prepend(heading,title,subtitle,deck,flip,liner,buttons,seek,time,status,benefit);
  wrap.append(audio);
  host.replaceChildren(wrap);
  const format=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'0:00';
  const paint=()=>{
    time.textContent=format(audio.currentTime)+' / '+format(audio.duration);
    if(Number.isFinite(audio.duration)){seek.max=String(audio.duration);seek.value=String(audio.currentTime);seek.disabled=false;}
  };
  function reveal(){if(deck.classList.contains('is-back'))flip.click();deck.classList.add('is-open');}
  function stopped(){deck.classList.remove('is-playing');play.textContent=audio.ended?'Replay record':audio.currentTime>0?'Resume':purchase?'Play record':'Play preview';}
  audio.addEventListener('loadedmetadata',paint);
  audio.addEventListener('timeupdate',paint);
  audio.addEventListener('playing',()=>{reveal();deck.classList.add('is-playing');play.textContent='Pause';status.textContent='';});
  audio.addEventListener('pause',stopped);
  audio.addEventListener('ended',()=>{stopped();status.textContent=purchase?'Record complete. Replay anytime.':'Enjoy the full record after purchase.';});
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
    disposed=true;controller.abort();audio.pause();audio.removeAttribute('src');audio.load();
    if(url)URL.revokeObjectURL(url);
  };
}
