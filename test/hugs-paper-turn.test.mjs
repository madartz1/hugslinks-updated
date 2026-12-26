import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../app/hugs-paper-turn.js',import.meta.url),'utf8');
function fixture({reduced=false,support=true,measurable=true}={}){
 let callback,animation,frames,removed=0,appended=0,props=new Set();
 const css={dataset:{},textContent:''};
 const doc={querySelector:()=>null,createElement:()=>css,head:{append(){}}};
 const sheet={style:{setProperty(){}},attributes:[],querySelectorAll:()=>[],removeAttribute(){},setAttribute(){},remove(){removed++},animate(k){frames=k;animation={cancel(){}};return animation}};
 const rect={left:10,top:15,width:measurable?300:0,height:400};
 const panel={offsetWidth:300,offsetHeight:400,scrollTop:4,querySelectorAll:()=>[],cloneNode:()=>sheet,getBoundingClientRect:()=>rect};
 const stage={ownerDocument:doc,isConnected:true,clientLeft:0,clientTop:0,style:{},classList:{add:x=>props.add(x),remove:x=>props.delete(x)},append(){appended++},getBoundingClientRect:()=>rect};
 if(support)stage.animate=()=>{};
 const motion={matches:reduced,addEventListener(_,fn){callback=fn}};
 const globals={window:{matchMedia:()=>motion},getComputedStyle:()=>({position:'relative',getPropertyValue:()=>''}),setTimeout:()=>1,clearTimeout(){}};
 vm.runInNewContext(source+'\nthis.create=createHugsPaperTurn;',globals);
 return {paper:globals.create(stage),panel,sheet,get animation(){return animation},get frames(){return frames},get removed(){return removed},get appended(){return appended},props,reduce(){motion.matches=true;callback()}};
}
test('reduced motion is immediate and never creates a visual copy',()=>{
 const f=fixture({reduced:true});let events=[];assert(f.paper.turn(f.panel,false,()=>events.push('reveal'),()=>events.push('after')));
 assert.deepEqual(events,['reveal','after']);assert.equal(f.appended,0);assert.equal(f.paper.busy,false);
});
test('non-animating browser and unmeasurable sheet still navigate',()=>{
 for(const flags of [{support:false},{measurable:false}]){const f=fixture(flags);let count=0;f.paper.turn(f.panel,false,()=>count++,()=>count++);assert.equal(count,2);assert.equal(f.appended,0);}
});
test('forward turn reveals immediately, excludes another turn, and defers media callback',()=>{
 const f=fixture();let events=[];f.paper.turn(f.panel,false,()=>events.push('reveal'),()=>events.push('after'));
 assert.deepEqual(events,['reveal']);assert(f.paper.busy);assert.equal(f.sheet.inert,true);assert.equal(f.sheet.style.pointerEvents,'none');assert.equal(f.sheet.scrollTop,4);assert.equal(f.frames[0].transformOrigin,'left center');
 assert.equal(f.paper.turn(f.panel,false,()=>events.push('duplicate')),false);f.animation.onfinish();assert.deepEqual(events,['reveal','after']);assert.equal(f.removed,1);assert.equal(f.paper.busy,false);
});
test('backward hinge reverses; cancellation clears decoration without late playback',()=>{
 const f=fixture();let late=0;f.paper.turn(f.panel,true,()=>{},()=>late++);assert.equal(f.frames[0].transformOrigin,'right center');assert.equal(f.frames.at(-1).transform,'rotateY(-88deg)');
 const finish=f.animation.onfinish;f.paper.cancel();finish();assert.equal(late,0);assert.equal(f.removed,1);assert.equal(f.paper.busy,false);
});
test('changing reduced-motion preference clears active turn once',()=>{
 const f=fixture();let count=0;f.paper.turn(f.panel,false,()=>{},()=>count++);const finish=f.animation.onfinish;f.reduce();finish();assert.equal(count,1);assert.equal(f.removed,1);assert.equal(f.paper.busy,false);
});
