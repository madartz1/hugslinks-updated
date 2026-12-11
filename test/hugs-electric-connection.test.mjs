import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../hugs-electric-connection.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../hugs-electric-connection.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const destinations={art:'art-community',food:'food-support',housing:'housing-help',business:'business-services',help:'help-app'};
function fixture({on=false,reduced=false,resume=false}={}){
 const events={},timers=new Map(),nav=[],tones=[], observers=[];let elapsed=0,ct=0,disconnects=0,uid=0;
 const el=(name)=>{
  const attrs={},classes=new Set(),children=[];
  const e={name,attrs,children,style:{setProperty:(k,v)=>{e.style[k]=v}},attributes:attrs,
   classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c)},
   setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],hasAttribute:k=>k in attrs,
   appendChild(c){c.parent=e;children.push(c)},remove(){this.parent.children.splice(this.parent.children.indexOf(this),1)}};
  return e;
 };
 const range={matches:reduced,addEventListener:(name,fn)=>events['motion:'+name]=fn};
 const toggle=el('button');toggle.setAttribute('aria-pressed',String(on));
 const location={origin:'https://hugslinks.com',href:'https://hugslinks.com/',assign:u=>nav.push(u)};
 class Audio {
  constructor(){ct++;this.state=resume?'suspended':'running';this.destination={}}
  get currentTime(){return 2+elapsed/1000}
  resume(){this.state='running';return Promise.resolve()}
  createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(time){tones.push([time,this.type])},stop(){}}}
  createGain(){return {gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){disconnects++}}}
 }
 const document={querySelector:()=>toggle,createElementNS:(_,name)=>el(name),addEventListener:(name,fn)=>events[name]=fn};
 const window={location,matchMedia:()=>range,webkitAudioContext:Audio,MutationObserver:true,addEventListener:(name,fn)=>events[name]=fn};
 vm.runInNewContext(src,{document,window,URL,performance:{now:()=>elapsed},getComputedStyle:()=>({paddingTop:'24px',paddingLeft:'24px',paddingBottom:'24px',paddingRight:'24px'}),MutationObserver:class{constructor(f){observers.push(f)}observe(){}disconnect(){}},setTimeout:(f,delay)=>{timers.set(++uid,[f,delay]);return uid},clearTimeout:i=>timers.delete(i)});
 function link(key){
  const a=el('a'),img={complete:true,naturalWidth:1254,getBoundingClientRect:()=>({left:10,top:10,width:360,height:360})};a.getBoundingClientRect=()=>({left:9,top:9});a.clientTop=a.clientLeft=1;
  a.dataset={hugsConnection:key};a.querySelector=()=>img;a.href='https://hugslinks.com/'+destinations[key]+'.html';return a;
 }
 function tap(a,mods={}){const e={button:0,target:{closest:()=>a},preventDefault(){this.defaultPrevented=true},...mods};events.click(e);return Boolean(e.defaultPrevented)}
 const fire=()=>{for(const [fn,time] of [...timers.values()]){elapsed+=time;fn()}};
 return {link,tap,timers,fire,nav,tones,toggle,events,range,observers,contexts:()=>ct,disconnects:()=>disconnects};
}
test('only the original five service graphics plus the existing Help App hero have the hook',()=>{
 const found=[...html.matchAll(/data-hugs-connection="([^"]+)" href="([^"]+)"[^>]*>\s*<img[^>]+src="([^"]+)"/g)];
 assert.equal(found.length,6);
 assert.equal(found.filter(m=>m[1]==='art').length,1);
 assert.equal(found.filter(m=>m[1]==='help').length,2);
 for(const [,key,href,img] of found){assert.match(href,new RegExp(destinations[key]+'\\.html$'));assert.match(img,new RegExp(destinations[key]+'\\.jpeg$'))}
});
for(const [kind,destination] of Object.entries(destinations))test(kind+' mounts six SVG utilities, aligns to the artwork, and follows the original link once at 1460ms',()=>{
 const f=fixture(),a=f.link(kind);assert.equal(f.tap(a),true);assert.equal(f.tap(a),true);assert.equal(f.timers.size,1);
 const layer=a.children[0],flat=e=>[e,...e.children.flatMap(flat)],nodes=flat(layer),classes=k=>nodes.filter(n=>n.attrs.class===k);
 assert.equal(layer.attrs['aria-hidden'],'true');assert.equal(classes('hce-node-icon').length,6);assert.equal(classes('hce-beam').length,6);
 assert.equal(classes('hce-heart')[0].parent,classes('hce-rotor')[0].parent);assert.notEqual(classes('hce-heart')[0].parent,classes('hce-rotor')[0]);
 assert.equal(layer.style.width,'312px');assert.equal(layer.style.left,'24px');
 assert.equal(f.contexts(),0);assert.equal([...f.timers.values()][0][1],1460);
 f.fire();assert.deepEqual(f.nav,['https://hugslinks.com/'+destination+'.html']);assert.equal(a.children.length,0);
});
test('the iOS AudioContext fallback is opt-in, and the link tones and first chime land on the visual beats',async()=>{
 const f=fixture({on:true,resume:true}),a=f.link('help');assert.equal(f.tap(a),true);await Promise.resolve();
 assert.equal(f.contexts(),1);
 const times=f.tones.map(([t])=>Math.round((t-2)*1000));
 assert.deepEqual(times,[32,59,226,226,349,349,472,472,595,595,718,718,841,841,975,1033,1098]);
 const beats=a.children[0].children[1].children.find(x=>x.attrs.class==='hce-rotor').children.filter(x=>x.style['--hce-hit']).map(x=>Number.parseInt(x.style['--hce-hit']));
 assert.deepEqual( [...new Set(times.slice(2,14))],beats);
 assert.match(css,/hce-heart 420ms 975ms/);
 f.toggle.setAttribute('aria-pressed','false');f.observers[0]();assert.equal(f.disconnects(),1);
});
test('reduced motion, modifier clicks, missing artwork, and external URLs retain native navigation',()=>{
 const f=fixture({reduced:true,on:true}),a=f.link('home');assert.equal(f.tap(a),false);assert.equal(f.contexts(),0);assert.equal(f.timers.size,0);
 const g=fixture(),b=g.link('food');assert.equal(g.tap(b,{metaKey:true}),false);assert.equal(g.tap(b,{button:1}),false);
 b.href='https://example.invalid/';assert.equal(g.tap(b),false);
 b.querySelector=()=>({complete:false,naturalWidth:0});assert.equal(g.tap(b),false);
});
test('a second artwork cannot queue navigation; Escape and pagehide reset the pending effect',()=>{
 const f=fixture({on:true}),a=f.link('art'),b=f.link('food');assert(f.tap(a));assert(f.tap(b));assert.equal(b.children.length,0);
 f.events.keydown({key:'Escape'});f.fire();assert.equal(f.nav.length,0);assert.equal(a.children.length,0);
 assert(f.tap(b));f.events.pagehide();f.fire();assert.equal(f.nav.length,0);assert.equal(b.children.length,0);
});
