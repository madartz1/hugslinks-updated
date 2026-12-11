/* HUGSLinks Electric Connection. Homepage only; no network calls or audio assets. */
(() => {
 'use strict';
 const NS='http://www.w3.org/2000/svg';
 const DURATION=1460, HEART=975, HITS=[226,349,472,595,718,841];
 const query='a[data-hugs-connection]';
 const motions=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
 // Small, hand-drawn line icons reflecting the utilities in each original image.
 const shapes={
  person:'M-2 0a2 2 0 1 1 4 0a2 2 0 1 1-4 0M-3.6 4c0-3.4 7.2-3.4 7.2 0z',
  palette:'M3.8-.5C4.1-4-3.8-4.7-4-1c-.4 3 2 4.9 4 4 1.2-.5-.4-1.6.7-2.1 1-.4 2.7-.1 3.1-1.4ZM-2.1-1h.1m1.4-1.5h.1m2 .8h.1m-3 2.4h.1',
  pencil:'M-3.4 3.3l.6-2.7 5-5 2.1 2.2-5 5-2.7.5zm1.6-2.8 2 2m.2-5.9 2 2',
  screen:'M-4-2.9h8v5.8h-8zM-1.2-1.7l2.7 1.7-2.7 1.7zM-3.5 4h7',
  heart:'M0 3.2c-5.7-3.6-3.6-7.2 0-5 3.6-2.2 5.7 1.4 0 5Z',
  group:'M-1.1-.9a1.1 1.1 0 1 1 2.2 0 1.1 1.1 0 1 1-2.2 0zm-2-.5a.8.8 0 1 1 0-1.6.8.8 0 1 1 0 1.6m6 0a.8.8 0 1 1 0-1.6.8.8 0 1 1 0 1.6M-2 3c0-3 4-3 4 0zM-4 2c0-2.2 1.3-2.5 2-2.1m4 0c.7-.4 2-.1 2 2.1',
  basket:'M-4-1.2h8l-.7 4.4h-6.6zM-2.5-1.2 0-4l2.5 2.8M-1.4.1v1.8m2.8-1.8v1.8',
  apple:'M0-1.7c-5-2.4-4.6 5.7-1.5 5.1L0 3l1.5.4C4.6 4 5-4.1 0-1.7zm0-.2c0-1 1-1.8 2-2',
  pin:'M3.3-.6C3.3 1.3 0 4.1 0 4.1S-3.3 1.3-3.3-.6a3.3 3.3 0 0 1 6.6 0ZM0-1.9a1 1 0 1 0 0 2 1 1 0 1 0 0-2Z',
  truck:'M-4-2.6h4.7v4.8H-4zM.7-1.3h1.7L4 0v2.2H.7M-2 2.3v1M2.5 2.3v1',
  key:'M-4-1.5a2.6 2.6 0 1 1 3.9 2.3l-3.3 3.3-1.1-1.1 1.5-1.5 1 .1.1-1M-2.5-2.1h.1',
  list:'M-3-4h6v8h-6zM-1.8-1.8l.6.7 1.1-1.2m.7 1h1.2m-3.6 2 .6.7 1.1-1.2m.7 1h1.2',
  buildings:'M-4 4v-6h4v6m0 0v-8h4v8M-4 4h8M-2.7 0h.5m-.5 2h.5m3.5-4h.6m-.6 2h.6m-.6 2h.6',
  home:'M-4-.8 0-4l4 3.2M-3-1.5V4h6v-5.5M-1 4V1h2v3',
  case:'M-4-1.5h8v5h-8zm2-1.9h4v1.9m-6 2h8m-4-.6v1.1',
  chart:'M-4 3.8h8M-3.7 3.5V1h1.5v2.5m1.5 0V-1H.8v4.5m1.5 0v-7h1.5v7',
  document:'M-3.4-4h3.9l2.9 2.7V4h-6.8zM.5-4v2.7h2.9M-1.8 .1h3.7M-1.8 1.8h3.7',
  handshake:'M-4-1.3l1.7-1.7L0-1.8l2.3-1.2L4-1.3l-1.6 3.5-1.1.8-1.4.5-2.4-1.6zM0-1.8l-1.1 1.6 1 .8L1.1 0l1.8 1.7',
  laptop:'M-3.4-3.1h6.8v5.7h-6.8zM-4.3 3.9h8.6M-1.1-1.8-2.4-.3l1.3 1.4m2.2-2.9L2.4-.3 1.1 1.1',
  phone:'M-2.6-4h5.2v8h-5.2zM-1.5-2.5h3m-3 4.8h3M.1 3.3h.1',
  bell:'M-3.5 2.4c.8-.8 1-1.1 1-3.1a2.5 2.5 0 1 1 5 0c0 2 .2 2.3 1 3.1zM-1 3.5c0 1.1 2 1.1 2 0',
  chat:'M-4-3h8v5h-4.2L-3 4V2h-1zM-2-.5h.1M0-.5h.1m1.9 0h.1'
 };
 const cards={
  art:[40.6,'person','palette','pencil','screen','heart','group'],
  food:[42,'person','basket','apple','pin','truck','heart'],
  housing:[40.5,'person','key','pin','list','buildings','home'],
  business:[42,'person','case','chart','document','handshake','laptop'],
  help:[41.2,'person','phone','pin','bell','chat','heart']
 };
 let active=null, context=null, serial=0;
 const svg=(name,attrs={},parent)=>{
  const el=document.createElementNS(NS,name);
  Object.entries(attrs).forEach(([key,value])=>el.setAttribute(key,String(value)));
  if(parent)parent.appendChild(el);
  return el;
 };
 function position(run){
  const a=run.link.getBoundingClientRect(), i=run.image.getBoundingClientRect();
  const style=getComputedStyle(run.image),px=name=>parseFloat(style[name])||0;
  const top=px('paddingTop')+px('borderTopWidth'),left=px('paddingLeft')+px('borderLeftWidth');
  const width=i.width-left-px('paddingRight')-px('borderRightWidth');
  const height=i.height-top-px('paddingBottom')-px('borderBottomWidth');
  Object.assign(run.layer.style,{top:(i.top+top-a.top-run.link.clientTop)+'px',left:(i.left+left-a.left-run.link.clientLeft)+'px',width:width+'px',height:height+'px'});
 }
 function visual(kind){
  const [cy,...utilities]=cards[kind],id='hce-disc-'+(++serial);
  const layer=svg('svg',{class:'hce-layer',viewBox:'0 0 100 100','aria-hidden':'true',focusable:'false'});
  const defs=svg('defs',{},layer),grad=svg('radialGradient',{id},defs);
  [['0%','#0f4d80',.98],['74%','#071d38',.99],['93%','#081d37',.91],['100%','#1b5382',0]].forEach(([offset,color,opacity])=>svg('stop',{offset,'stop-color':color,'stop-opacity':opacity},grad));
  const stationary=svg('g',{transform:'translate(50 '+cy+')'},layer);
  // Annulus leaves the actual house in the underlying bitmap exposed; never rotate it.
  svg('path',{d:'M-37 0a37 37 0 1 0 74 0 37 37 0 1 0-74 0Zm24.25 0a12.75 12.75 0 1 0 25.5 0 12.75 12.75 0 1 0-25.5 0Z','fill-rule':'evenodd',fill:'url(#'+id+')'},stationary);
  svg('circle',{r:12.8,fill:'none',stroke:'#72daff','stroke-width':.5,opacity:.68},stationary);
  svg('circle',{r:33.3,class:'hce-ring'},stationary);
  svg('circle',{r:33.3,pathLength:100,class:'hce-shimmer'},stationary);
  const rotor=svg('g',{class:'hce-rotor'},stationary);
  utilities.forEach((shape,i)=>{
   const angle=i*Math.PI/3-Math.PI/2,x=Math.cos(angle),y=Math.sin(angle);
   const d='M'+(x*13.2).toFixed(2)+' '+(y*13.2).toFixed(2)+'L'+(x*27.4).toFixed(2)+' '+(y*27.4).toFixed(2);
   svg('path',{d,class:'hce-path','stroke-width':.44,opacity:.55},rotor);
   const beam=svg('path',{d,pathLength:100,class:'hce-beam'},rotor);
   beam.style.setProperty('--hce-ray',(HITS[i]-177)+'ms');
   const node=svg('g',{transform:'translate('+(x*27.4).toFixed(2)+' '+(y*27.4).toFixed(2)+')'},rotor);
   node.style.setProperty('--hce-hit',HITS[i]+'ms');
   svg('circle',{r:7.4,class:'hce-node-aura'},node);
   svg('circle',{r:5.45,class:'hce-node-plate'},node);
   const upright=svg('g',{class:'hce-upright'},node);
   svg('path',{d:shapes[shape],class:'hce-node-icon',fill:'none',stroke:'currentColor','stroke-width':.76,'stroke-linecap':'round','stroke-linejoin':'round'},upright);
  });
  svg('path',{d:'M0 6.4C-10.2 .4-5.9-6.6 0-2.7 5.9-6.6 10.2 .4 0 6.4Z',class:'hce-heart'},stationary);
  return layer;
 }
 const now=()=>performance.now();
 const soundOn=()=>document.querySelector('.hugs-sound-toggle')?.getAttribute('aria-pressed')==='true';
 function stopAudio(run){
  if(run.observer)run.observer.disconnect();
  if(run.channel){try{run.channel.disconnect()}catch{}run.channel=null}
 }
 function play(run){
  if(!soundOn())return;
  const Audio=window.AudioContext || window.webkitAudioContext;
  if(!Audio)return;
  try{
   if(!context)context=new Audio();
   const start=()=>{
    if(active!==run||!soundOn()||context.state!=='running')return;
    const elapsed=(now()-run.started)/1000;
    if(elapsed>.9)return;
    const zero=context.currentTime-elapsed;
    const channel=context.createGain();channel.gain.value=.64;channel.connect(context.destination);run.channel=channel;
    const tone=(at,length,type,from,to,volume)=>{
     if(at+length<elapsed)return;
     const time=Math.max(zero+at,context.currentTime+.008);
     const osc=context.createOscillator(),gain=context.createGain();
     osc.type=type;osc.frequency.setValueAtTime(from,time);osc.frequency.exponentialRampToValueAtTime(to,time+length*.7);
     gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(volume,time+Math.min(.032,length*.3));
     gain.gain.exponentialRampToValueAtTime(.0001,time+length);
     osc.connect(gain);gain.connect(channel);osc.start(time);osc.stop(time+length+.013);
     osc.onended=()=>{osc.disconnect();gain.disconnect()};
    };
    // Electrical lift, six quiet link tones, then the HUGS ascending completion motif.
    tone(.032,.19,'triangle',101,176,.019);
    tone(.059,.142,'sine',207,247,.014);
    const notes=[293.66,329.63,392,440,493.88,587.33];
    HITS.forEach((ms,i)=>{const n=notes[i];tone(ms/1000,.12,'sine',n*.94,n,.024);tone(ms/1000,.049,'triangle',n*2.01,n*2,.008)});
    tone(HEART/1000,.245,'sine',587.33,587.33,.043);
    tone((HEART+58)/1000,.28,'sine',739.99,739.99,.034);
    tone((HEART+123)/1000,.31,'sine',880,880,.029);
    const toggle=document.querySelector('.hugs-sound-toggle');
    if(toggle && window.MutationObserver){
     run.observer=new MutationObserver(()=>{if(!soundOn())stopAudio(run)});
     run.observer.observe(toggle,{attributes:true,attributeFilter:['aria-pressed']});
    }
   };
   if(context.state==='running')start();else context.resume().then(start).catch(()=>{});
  }catch{/* Navigation is independent of sound, including silent or restricted devices. */}
 }
 function clear(run){
  if(active!==run)return;
  clearTimeout(run.timer);stopAudio(run);run.layer.remove();run.link.classList.remove('hce-active');active=null;
 }
 function activate(event){
  const link=event.target.closest?.(query);
  if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||
     link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
  if(active){event.preventDefault();return}
  if(motions?.matches)return;
  const kind=link.dataset.hugsConnection,image=link.querySelector('img');
  if(!Object.prototype.hasOwnProperty.call(cards,kind)||!image||!image.complete||!image.naturalWidth)return;
  const href=new URL(link.href,window.location.href);
  if(href.origin!==window.location.origin)return;
  let run;
  try{
   const layer=visual(kind);
   run={link,image,layer,started:now(),href:href.href};
   link.classList.add('hce-active');position(run);link.appendChild(layer);
  }catch{link.classList.remove('hce-active');return}
  event.preventDefault();active=run;
  run.timer=setTimeout(()=>{clear(run);window.location.assign(run.href)},DURATION);
  play(run);
 }
 document.addEventListener('click',activate);
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&active)clear(active)});
 window.addEventListener('pagehide',()=>{if(active)clear(active)});
 window.addEventListener('resize',()=>{if(active)position(active)},{passive:true});
 const changeMotion=()=>{if(motions.matches && active){const run=active;clear(run);window.location.assign(run.href)}};
 if(motions?.addEventListener)motions.addEventListener('change',changeMotion);
 else if(motions?.addListener)motions.addListener(changeMotion);
})();
