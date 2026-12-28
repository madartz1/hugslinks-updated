const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const js=fs.readFileSync(path.join(__dirname,'../app/homepage-card-carousel.js'),'utf8');
function fixture(initialReduced=false){
 let tick, motionListener, left=0;
 const make=()=>({listeners:{},dataset:{},hidden:false,addEventListener(event,cb){this.listeners[event]=cb},setAttribute(k,v){this[k]=v},contains(target){return target===this}});
 const track=make(),prev=make(),next=make(),toggle=make(),section=make(),window=make();
 const elements={'#homepage-card-carousel':track,'#homepage-carousel-prev':prev,'#homepage-carousel-next':next,'#homepage-carousel-pause':toggle};
 const reduced={matches:initialReduced,addEventListener(e,cb){motionListener=cb}};
 track.getBoundingClientRect=()=>({left:10,width:300,top:100,bottom:400});
 track.querySelectorAll=()=>[0,220,440,660].map(x=>({getBoundingClientRect:()=>({left:14+x-left})}));
 Object.defineProperty(track,'scrollLeft',{get:()=>left});track.clientWidth=300;track.scrollWidth=900;
 track.scrollTo=({left:newLeft,behavior})=>{left=newLeft;track.behavior=behavior};
 section.querySelector=x=>elements[x];
 const document={getElementById:()=>section,documentElement:{lang:'en'},hidden:false};
 vm.runInNewContext(js,{document,window,matchMedia:()=>reduced,setInterval(cb){tick=cb},innerHeight:800});
 return {track,prev,next,toggle,document,window,reduced,motionListener,tick:()=>tick(),left:()=>left};
}
test('auto scroll advances then wraps using existing cards',()=>{const t=fixture();t.tick();assert.equal(t.left(),220);t.tick();assert.equal(t.left(),440);t.tick();assert.equal(t.left(),600);t.tick();assert.equal(t.left(),0);});
test('manual previous, next, pause, and play',()=>{const t=fixture();t.next.listeners.click();assert.equal(t.left(),220);assert.equal(t.toggle.textContent,'Play');t.tick();assert.equal(t.left(),220);t.prev.listeners.click();assert.equal(t.left(),0);t.toggle.listeners.click();t.tick();assert.equal(t.left(),220);});
test('reduced motion suppresses auto movement but preserves manual navigation',()=>{const t=fixture(true);assert.equal(t.toggle.hidden,true);t.tick();assert.equal(t.left(),0);t.next.listeners.click();assert.equal(t.left(),220);assert.equal(t.track.behavior,'auto');});
test('hidden document, hover and keyboard focus avoid unexpected movement',()=>{const t=fixture();t.document.hidden=true;t.tick();assert.equal(t.left(),0);t.document.hidden=false;t.track.listeners.mouseenter();t.tick();assert.equal(t.left(),0);t.track.listeners.mouseleave();t.track.listeners.focusin();t.tick();assert.equal(t.left(),0);t.track.listeners.focusout({relatedTarget:null});t.tick();assert.equal(t.left(),220)});
test('touch interaction pauses without preventing native gestures',()=>{const t=fixture();t.track.listeners.pointerdown();t.tick();assert.equal(t.left(),0);assert.equal(t.toggle.textContent,'Play');t.window.listeners.pointerup();t.toggle.listeners.click();t.tick();assert.equal(t.left(),220)});
