/* Shared HUGSLinks action feedback. Visual-only effects never alter payment,
 * form validation, or authenticated delivery. All sound is opt-in. */
(()=>{'use strict';
if(window.HugsPurchaseEffects)return;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const style=document.createElement('style');style.textContent=`
.hugs-purchase-spark{position:fixed;inset:0;z-index:2147483646;pointer-events:none;overflow:hidden}
.hugs-purchase-spark i{position:absolute;left:var(--x);top:var(--y);font-style:normal;color:var(--color);font-size:var(--size);text-shadow:0 0 9px #32b8ff,0 0 18px #abdfff;animation:hugs-purchase-rise .86s cubic-bezier(.2,.65,.25,1) forwards}
@keyframes hugs-purchase-rise{0%{opacity:0;transform:translate(-50%,0) scale(.45)}18%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),var(--dy)) rotate(var(--rot)) scale(1.08)}}
.hugs-purchase-shimmer{transition:box-shadow .18s ease,filter .18s ease}
.hugs-action-pressed{box-shadow:0 0 0 2px #83dfffaa,0 0 21px #37c5ff99!important;filter:brightness(1.1)}
.hugs-signature-buy{position:relative;isolation:isolate;overflow:hidden;color:#effaff!important;background:radial-gradient(ellipse at 50% -30%,#3a79bd 0%,#153d76 46%,#081d36 90%)!important;border:1px solid #83dbff!important;border-radius:999px!important;box-shadow:inset 0 1px 1px #cbf6ff55,0 4px 17px #0005,0 0 15px #35baff55!important;font-weight:800!important;letter-spacing:.035em;min-height:48px}
.record-actions .hugs-signature-buy{min-width:min(175px,100%);padding-inline:1.3rem!important}.hugs-signature-buy::before{content:"";position:absolute;inset:1px;border:1px solid #9ddaff42;border-radius:inherit;pointer-events:none}
.hugs-signature-buy::after{content:"";position:absolute;inset:-45% auto -45% -70%;width:32%;transform:skewX(-21deg);background:linear-gradient(90deg,transparent,#e6f8ff55,transparent);pointer-events:none}
.hugs-signature-buy:hover::after,.hugs-signature-buy.hugs-action-pressed::after{animation:hugs-action-sheen .65s ease-out}
@keyframes hugs-action-sheen{to{left:150%}}
.hugs-signature-buy:focus-visible,.hugs-effects-toggle:focus-visible{outline:3px solid #98e4ff;outline-offset:3px}
.hugs-signature-buy[disabled]{opacity:.65;cursor:wait}
.hugs-effects-toggle{display:inline-flex;align-items:center;gap:.3rem;padding:.38rem .65rem;min-height:36px;border-radius:999px;background:#102a43;color:#d9efff;border:1px solid #5f9dc7;font:600 .75rem/1.2 Arial,sans-serif;cursor:pointer;white-space:nowrap}
.hugs-effects-toggle[aria-pressed="true"]{color:#eaffff;border-color:#96e5ff}
.record-effect-sound-host{text-align:center;margin:.2rem 0 .6rem}.hugs-effect-host{display:block;margin:.3rem 0 .65rem}
@media(prefers-reduced-motion:reduce){.hugs-purchase-spark{display:none}.hugs-signature-buy::after{animation:none!important;display:none}.hugs-purchase-shimmer{transition:none}}
`;document.head.append(style);
let lastAt=0,activeAudio=null;
const storageKey='hugsSoundEnabled';
function soundOn(){
  const toggle=document.querySelector('.hugs-sound-toggle');
  if(toggle)return toggle.getAttribute('aria-pressed')==='true';
  try{return sessionStorage.getItem(storageKey)==='true'}catch{return false}
}
function setSound(value){
  try{sessionStorage.setItem(storageKey,String(value))}catch{}
  document.querySelectorAll('.hugs-effects-toggle').forEach(toggle=>{toggle.setAttribute('aria-pressed',String(value));toggle.textContent=value?'♫ Sound on':'♪ Sound off';toggle.setAttribute('aria-label',value?'Turn interaction sounds off':'Turn interaction sounds on')});
}
function ensureToggle(){
  document.querySelectorAll('[data-hugs-effect-sound-host]').forEach(host=>{
    if(host.querySelector('.hugs-effects-toggle'))return;
    const toggle=document.createElement('button');toggle.type='button';toggle.className='hugs-effects-toggle';
    toggle.setAttribute('aria-pressed',String(soundOn()));toggle.textContent=soundOn()?'♫ Sound on':'♪ Sound off';
    toggle.setAttribute('aria-label',soundOn()?'Turn interaction sounds off':'Turn interaction sounds on');
    toggle.addEventListener('click',()=>{const enabled=!soundOn();setSound(enabled);if(enabled){chime()}else if(activeAudio){try{void activeAudio.close().catch(()=>{})}catch{}}});
    host.append(toggle);
  });
}
function eligible(el){
  if(!el||el.disabled||el.getAttribute('aria-disabled')==='true'||el.matches('.hugs-effects-toggle,.hugs-sound-toggle')||el.closest('header,nav,footer,[role="navigation"]'))return false;
  if(el.hasAttribute('data-hugs-action'))return true;
  const label=(el.textContent||'').trim().toLowerCase();
  const href=(el.getAttribute('href')||'').toLowerCase();
  if(el.matches('button'))return /^(?:[♥♡]\s*)?(?:send(?:\s+(?:this|a|free|hugs))?\s+hug(?:s)?(?:\b|$)|send music package|send a hugs music gift|continue to (?:secure )?checkout|buy(?:\b|$)|purchase(?:\b|$))/i.test(label);
  if(!el.matches('a[href]')||/^(mailto:|tel:|javascript:)/.test(href))return false;
  return /send a hug|send this hug|send free hug|create your hugs card|create your own|ready to send|choose a hug|explore app-style hugs|create an app-style hug|send nyc ride|preview anniversary motion card|browse ready-made cards|continue to send your card/i.test(label)||(/buy\.stripe\.com/.test(href)&&/hug|card|send/i.test(label));
}
function burst(el){
  if(reduced.matches)return;
  const r=el.getBoundingClientRect();if(!r.width||!r.height)return;
  const layer=document.createElement('div');layer.className='hugs-purchase-spark';layer.setAttribute('aria-hidden','true');
  for(let i=0;i<14;i++){const h=document.createElement('i');h.textContent=i%3?'♡':'♥';h.style.setProperty('--color',i%4===0?'#ffe0a0':'#92e5ff');h.style.setProperty('--x',r.left+r.width*(.2+(i%5)*.15)+'px');h.style.setProperty('--y',r.top+r.height/2+'px');h.style.setProperty('--size',14+i%4*4+'px');h.style.setProperty('--dx',(i-6.5)*18+'px');h.style.setProperty('--dy',(-82-(i%5)*23)+'px');h.style.setProperty('--rot',(i-6.5)*8+'deg');layer.append(h)}
  (document.fullscreenElement||el.closest('dialog[open]')||document.body).append(layer);
  setTimeout(()=>layer.remove(),960);
}
function chime(){
  if(!soundOn())return;
  try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const ctx=new A();activeAudio=ctx;if(ctx.state==='suspended')void ctx.resume().catch(()=>{});
    const t=ctx.currentTime;[392,587.33].forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),s=t+i*.065;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(.0001,s);g.gain.exponentialRampToValueAtTime(.026,s+.018);g.gain.exponentialRampToValueAtTime(.0001,s+.22);o.connect(g).connect(ctx.destination);o.start(s);o.stop(s+.23)});setTimeout(()=>{if(activeAudio===ctx)activeAudio=null;void ctx.close().catch(()=>{})},650)
  }catch{}
}
function play(el){
  if(!el||el.disabled||el.getAttribute('aria-disabled')==='true')return false;
  const now=Date.now();if(now-lastAt<250)return false;lastAt=now;
  el.classList.add('hugs-action-pressed');setTimeout(()=>el.classList.remove('hugs-action-pressed'),430);
  burst(el);
  // The homepage's existing electric-interaction handler already owns the
  // same sound on those controls. Never double-play it.
  if(!(document.querySelector('.hugs-sound-toggle')&&el.classList.contains('electric-interactive')))chime();
  return true;
}
window.HugsPurchaseEffects=Object.freeze({play});
function decorate(){
  document.querySelectorAll('a[href],button').forEach(el=>{if(eligible(el))el.classList.add('hugs-purchase-shimmer')});
  ensureToggle();
}
// Capture before a button handler transitions a dialog. A valid form submit
// gets its own effect instead, so an invalid form never celebrates sending.
document.addEventListener('click',e=>{
  const el=e.target.closest?.('a[href],button');if(!eligible(el)||el.hasAttribute('data-hugs-effect-manual'))return;
  if(el.matches('button[type="submit"]')&&el.form)return;
  play(el);
},true);
document.addEventListener('submit',e=>{
  const el=e.submitter;if(eligible(el)&&!el.hasAttribute('data-hugs-effect-manual'))play(el);
},true);
// Briefly preserve the flourish for existing same-origin navigation only.
// Never intercept checkout/payment, downloads, modified clicks or existing
// event handlers (including the electric homepage navigation).
document.addEventListener('click',e=>{
  const el=e.target.closest?.('a[href]');if(!eligible(el)||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0||el.hasAttribute('download')||el.target&&el.target!=='_self'||reduced.matches)return;
  if(el.origin!==location.origin||el.pathname===location.pathname&&el.hash)return;
  if(el.dataset.hugsNavigating){e.preventDefault();return;}
  e.preventDefault();el.dataset.hugsNavigating='1';setTimeout(()=>{delete el.dataset.hugsNavigating;location.assign(el.href)},420);
},false);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',decorate);else decorate();
let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;decorate()})}).observe(document.documentElement,{childList:true,subtree:true});
})();

