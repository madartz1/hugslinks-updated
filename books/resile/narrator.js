'use strict';
/* Browser/device narration assistant. No paid TTS API, manuscript upload, or server-generated audio. */
(()=>{
 const $=id=>document.getElementById(id), synth=window.speechSynthesis, supported=!!synth&&typeof window.SpeechSynthesisUtterance==='function';
 const STORE='resile-narrator-v1', LOAD=()=>{try{return JSON.parse(localStorage.getItem(STORE)||'{}')}catch{return {}}}, SAVE=x=>{try{localStorage.setItem(STORE,JSON.stringify({...LOAD(),...x}))}catch{}};
 const SKIP='.footnotes, [role="doc-endnotes"], [role="doc-footnote"], .footnote-ref, .footnote-back, script, style, noscript, [aria-hidden="true"]';
 let voices=[], chunks=[], pos=0, generation=0, mode='idle', currentUtterance=null, section='', pendingAuto=false, highlighted=null, previewOpen=false, hasBookmark=false;
 const controls=['narrator-voice','narrator-rate','narrator-play','narrator-back','narrator-forward','narrator-stop','narrator-from','narrator-sample','narrator-auto'];
 const status=(message)=>{$('narrator-status').textContent=message};
 function prefs(){return LOAD()}
 function selectedVoice(){return voices.find(v=>v.voiceURI===$('narrator-voice').value)||null}
 function voiceNotice(){
  const selected=selectedVoice();
  $('narrator-disclosure').textContent=(selected&&!selected.localService||!selected&&voices.length>0&&!voices.some(v=>v.localService))?'Online voice: your browser may send the spoken text to its voice provider. Choose a device voice to avoid that.':'Uses the voices available on your device or browser. The book is not sent to a HUGSLinks narration server.';
 }
 function refreshVoices(){
  if(!supported)return;
  const all=synth.getVoices();voices=all.filter(v=>/^en(?:-|_|$)/i.test(v.lang)).sort((a,b)=>Number(b.localService)-Number(a.localService)||Number(b.default)-Number(a.default)||a.name.localeCompare(b.name));
  if(!voices.length)voices=all.sort((a,b)=>Number(b.localService)-Number(a.localService)||a.name.localeCompare(b.name));
  const saved=prefs().voice, old=$('narrator-voice').value;
  $('narrator-voice').replaceChildren();
  const def=document.createElement('option');def.value='';def.textContent='System default';$('narrator-voice').append(def);
  for(const v of voices){const o=document.createElement('option');o.value=v.voiceURI;o.textContent=v.name+' · '+v.lang+' · '+(v.localService?'Device':'Online');$('narrator-voice').append(o)}
  const chosen=voices.find(v=>v.voiceURI===old||v.voiceURI===saved)||voices.find(v=>v.localService&&v.default)||voices.find(v=>v.localService);
  if(chosen)$('narrator-voice').value=chosen.voiceURI;
  voiceNotice();
 }
 function textNodes(el){
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode(n){const parent=n.parentElement;if(!parent||parent.closest(SKIP))return NodeFilter.FILTER_REJECT;const a=parent.closest('a');if(a&&/^(source record|source reference|\[?\d+\]?)$/i.test(a.textContent.trim()))return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT}});
  let n,text='',map=[];while(n=walker.nextNode()){if(!n.nodeValue)continue;map.push({n,start:text.length,end:text.length+n.nodeValue.length});text+=n.nodeValue}
  return {text,map}
 }
 function sentenceSpans(text){
  if(typeof Intl.Segmenter==='function')return [...new Intl.Segmenter('en',{granularity:'sentence'}).segment(text)].map(x=>({start:x.index,end:x.index+x.segment.length}));
  const spans=[];let start=0;for(const m of text.matchAll(/[.!?]["')\]]*\s+|\n+/g)){const end=m.index+m[0].length;spans.push({start,end});start=end}if(start<text.length)spans.push({start,end:text.length});return spans
 }
 function trimRange(text,start,end){while(start<end&&/\s/.test(text[start]))start++;while(end>start&&/\s/.test(text[end-1]))end--;return {start,end}}
 function rangeFor(map,start,end){const first=map.find(x=>start>=x.start&&start<x.end),last=[...map].reverse().find(x=>end>x.start&&end<=x.end);if(!first||!last)return null;try{const r=document.createRange();r.setStart(first.n,start-first.start);r.setEnd(last.n,end-last.start);return r}catch{return null}}
 function compile(){
  const chapter=$('chapter');const blocks=[...chapter.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,figcaption,td,th,blockquote')].filter(el=>!el.closest(SKIP)&&!el.querySelector('h1,h2,h3,h4,h5,h6,p,li,figcaption,td,th,blockquote'));
  const result=[];for(const el of blocks){const {text,map}=textNodes(el);for(const span of sentenceSpans(text)){
    const whole=trimRange(text,span.start,span.end);let start=whole.start;
    while(start<whole.end){let end=Math.min(whole.end,start+240);if(end<whole.end){const cut=text.lastIndexOf(' ',end);if(cut>start+50)end=cut}
      const bounds=trimRange(text,start,end);const phrase=text.slice(bounds.start,bounds.end).replace(/\s+/g,' ').trim();if(phrase&&/[\p{L}\p{N}]/u.test(phrase)){result.push({phrase,el,range:rangeFor(map,bounds.start,bounds.end)})}
      start=Math.max(start+1,end);while(start<whole.end&&/\s/.test(text[start]))start++;
    }
  }}
  return result;
 }
 function chapterName(){return window.ResileReader?.state?.chapter||''}
 function cursorSave(){if(section&&hasBookmark)SAVE({chapter:section,position:pos})}
 function clearHighlight(){if(highlighted)highlighted.classList.remove('resile-narrating');highlighted=null;try{CSS.highlights?.delete('resile-narration')}catch{}}
 function highlight(item,follow=true){
  clearHighlight();if(!item)return;
  if(item.range){try{if(window.Highlight&&CSS.highlights){CSS.highlights.set('resile-narration',new Highlight(item.range))}else{highlighted=item.el;highlighted.classList.add('resile-narrating')}}catch{highlighted=item.el;highlighted.classList.add('resile-narrating')}
    if(follow)window.ResileReader?.revealRange(item.range);
  }
 }
 function update(){
  const playing=mode==='playing';$('narrator-play').textContent=playing?'Ⅱ Pause':'▶ Listen';$('narrator-play').setAttribute('aria-label',playing?'Pause narration':'Listen or resume narration');
  $('narrator-location').textContent=chunks.length?(window.ResileReader?.state?.label||'Book')+' · '+Math.min(pos+1,chunks.length)+'/'+chunks.length+' segments':'Choose a voice and listen to your book.';
  $('listen-toggle').textContent=playing?'🔊 Listening':'🔊 Listen';
  $('narrator-back').disabled=!supported||!chunks.length||pos<=0;$('narrator-forward').disabled=!supported||!chunks.length||pos>=chunks.length-1;$('narrator-play').disabled=!supported||!chunks.length;
 }
 function cancel(nextMode='idle'){
  generation++;mode=nextMode;currentUtterance=null;
  if(supported)synth.cancel();
  cursorSave();clearHighlight();update();
 }
 function visiblePosition(){
  const w=$('page-window').getBoundingClientRect();
  const p=chunks.findIndex(c=>c.range&&[...c.range.getClientRects()].some(r=>r.right>w.left+1&&r.left<w.right-1&&r.bottom>w.top+1&&r.top<w.bottom-1));
  return p>=0?p:0
 }
 function prepare(detail={}){
  section=chapterName()||detail.name||'';chunks=compile();
  const previous=prefs();hasBookmark=previous.chapter===section;pos=hasBookmark?Math.min(Math.max(Number(previous.position)||0,0),Math.max(0,chunks.length-1)):visiblePosition();
  if(detail.fromNarrator){pos=0;hasBookmark=true}
  update();
 }
 function speakItem(){
  if(!supported||mode!=='playing'||pendingAuto)return;
  if(!chunks.length||pos>=chunks.length){
   const state=window.ResileReader?.state;
   if($('narrator-auto').checked&&state&&state.index+1<state.chapterCount){pendingAuto=true;status('Opening next section…');window.ResileReader.nextChapter();return}
   cancel('idle');status('Section complete.');return
  }
  const item=chunks[pos],thisGen=++generation,u=new SpeechSynthesisUtterance(item.phrase),voice=selectedVoice();
  currentUtterance=u;if(voice){u.voice=voice;u.lang=voice.lang}else u.lang='en-US';
  u.rate=Number($('narrator-rate').value)||1;u.pitch=1;u.volume=1;
  highlight(item);cursorSave();update();status('Starting narration…');
  u.onstart=()=>{if(thisGen===generation&&mode==='playing')status('Reading aloud')};
  u.onend=()=>{if(thisGen!==generation||mode!=='playing')return;currentUtterance=null;pos++;cursorSave();speakItem()};
  u.onerror=e=>{if(thisGen!==generation)return;cancel('paused');status(e.error==='not-allowed'?'Tap Listen to enable speech on this device.':'Voice unavailable. Choose another available voice and tap Listen.')};
  try{synth.speak(u)}catch{cancel('paused');status('Speech is unavailable on this browser. Try another device voice.')}
 }
 function startPlay(fromHere=false){
  if(!supported)return;
  if(section!==chapterName()||!chunks.length)prepare();
  if(!chunks.length){status('There is no narratable text in this section.');return}
  if(fromHere||!hasBookmark||pos>=chunks.length)pos=visiblePosition();
  hasBookmark=true;pendingAuto=false;cancel('playing');speakItem();
 }
 function pause(){pendingAuto=false;cancel('paused');status('Paused. Tap Listen to resume this segment.')}
 function toggle(){if(mode==='playing')pause();else startPlay()}
 function skip(delta){if(!chunks.length)return;const was=mode==='playing';pendingAuto=false;hasBookmark=true;cancel(was?'playing':'paused');pos=Math.max(0,Math.min(chunks.length-1,pos+delta));cursorSave();highlight(chunks[pos]);update();if(was)speakItem();else status('Ready at selected segment.')}
 function sample(){
  if(!supported)return;pendingAuto=false;cancel('sample');const thisGen=++generation;const u=new SpeechSynthesisUtterance('Welcome to your reading assistant. Choose the voice and pace that feel right for you.');const v=selectedVoice();if(v){u.voice=v;u.lang=v.lang}else u.lang='en-US';u.rate=Number($('narrator-rate').value)||1;currentUtterance=u;status('Previewing voice…');
  u.onend=()=>{if(thisGen!==generation)return;mode='paused';currentUtterance=null;status('Voice preview complete. Tap Listen to read.');update()};
  u.onerror=()=>{if(thisGen===generation){cancel('paused');status('That voice is unavailable. Choose a different voice.')}};
  try{synth.speak(u)}catch{cancel('paused');status('Voice preview unavailable.')}
 }
 function panel(open){
  previewOpen=open;$('narrator-panel').hidden=!open;$('listen-toggle').setAttribute('aria-expanded',String(open));if(open){refreshVoices();if(section!==chapterName())prepare()}requestAnimationFrame(()=>window.ResileReader?.reflow())
 }
 $('listen-toggle').onclick=()=>panel(!previewOpen);$('narrator-hide').onclick=()=>panel(false);$('narrator-play').onclick=toggle;$('narrator-from').onclick=()=>startPlay(true);$('narrator-back').onclick=()=>skip(-1);$('narrator-forward').onclick=()=>skip(1);$('narrator-stop').onclick=()=>{pendingAuto=false;cancel('idle');status('Stopped. Your place has been saved.')};$('narrator-sample').onclick=sample;
 $('narrator-voice').onchange=()=>{SAVE({voice:$('narrator-voice').value});voiceNotice();if(mode==='playing'){cancel('playing');speakItem()}else if(mode==='sample'){cancel('paused');status('Voice changed. Tap Preview voice.')}};
 $('narrator-rate').onchange=()=>{SAVE({rate:$('narrator-rate').value});if(mode==='playing'){cancel('playing');speakItem()}};
 $('narrator-auto').onchange=()=>SAVE({auto:$('narrator-auto').checked});
 document.addEventListener('resile:chapter-loading',e=>{if(!e.detail?.fromNarrator){pendingAuto=false;cancel('idle');status('Ready for the new section.')}else clearHighlight()});
 document.addEventListener('resile:chapter-ready',e=>{prepare(e.detail);if(pendingAuto&&e.detail?.fromNarrator){pendingAuto=false;mode='playing';speakItem()}});
 document.addEventListener('resile:chapter-error',()=>{pendingAuto=false;cancel('paused');status('Could not load the next section. Select a chapter and try again.')});
 document.addEventListener('resile:reader-close',()=>{pendingAuto=false;cancel('idle');panel(false)});
 window.addEventListener('pagehide',()=>{if(supported)synth.cancel();cursorSave()});
 if(supported){refreshVoices();synth.addEventListener?.('voiceschanged',refreshVoices);const p=prefs();if([...$('narrator-rate').options].some(x=>x.value===p.rate))$('narrator-rate').value=p.rate;$('narrator-auto').checked=p.auto!==false}
 else{for(const id of controls)$(id).disabled=true;status('Read aloud is not supported in this browser. Try a browser with device speech voices.')}
 update();
})();
