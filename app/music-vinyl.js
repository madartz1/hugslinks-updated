// The public preview is a separate, short file. Full bytes are requested only
// after the existing server has verified an order against the signed-in email.
export const RECORD_ID = 'they-cant-break-us-up';
export const RECORD_ART = '/assets/music/pass-the-mic/they-cant-break-us-up-record.webp';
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
  img.alt = 'Moma and Poppa Bear performing They Can’t Break Us Up';
  img.width = 864; img.height = 1536;
  const stamp = el('span', 'record-stamp');
  stamp.append(el('b', '', 'CONSCIOUS'), el('b', '', 'CONTENT'));
  sleeve.append(img, stamp);
  return sleeve;
}
export function mountRecord(host, {purchase, request, onUnauthorized, onBuy}) {
  let url, disposed = false, loading = false;
  const controller = new AbortController();
  const wrap = el('section', 'vinyl-experience');
  wrap.setAttribute('aria-label', 'Digital vinyl record player');
  const heading = el('p','record-eyebrow','HUGS MUSIC PRODUCTIONS · FIRST SINGLE');
  const title=el('h3','record-title','They Can’t Break Us Up');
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
  const buttons=el('div','record-actions');
  const play=el('button','record-play',purchase?'Play record':'Play preview');
  play.type='button';
  buttons.append(play);
  if(!purchase){
    const buy=el('button','record-buy','Buy digital record · $4.44');
    buy.type='button';buy.addEventListener('click',onBuy);buttons.append(buy);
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
  wrap.prepend(heading,title,deck,buttons,seek,time,status);
  wrap.append(audio);
  host.replaceChildren(wrap);
  const format=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'0:00';
  const paint=()=>{
    time.textContent=format(audio.currentTime)+' / '+format(audio.duration);
    if(Number.isFinite(audio.duration)){seek.max=String(audio.duration);seek.value=String(audio.currentTime);seek.disabled=false;}
  };
  function reveal(){deck.classList.add('is-open');}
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
