import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initNoPaymentWalkthrough} from '../app/hugs-hold-no-payment.mjs';
function page(){
 const ids=['walkthrough','walk-start','walk-status','walk-result','walk-steps','walk-receipt','walk-card-note','walk-shipping'];
 const elements=Object.fromEntries(ids.map(id=>[id,{hidden:true,addEventListener(_,f){this.click=f;},replaceChildren(...c){this.children=c;}}]));
 return {elements,doc:{getElementById(id){return elements[id];},createElement(){return {};}}};
}
const preview={protocol:'https:',hostname:'deploy-preview-91--hugslinks-web-build.netlify.app'};
test('the no-payment walkthrough cannot start on the live website or an unrelated preview',()=>{
 for(const loc of [{...preview,hostname:'hugslinks.com'},{...preview,hostname:'deploy-preview-92--hugslinks-web-build.netlify.app'}]){
  const p=page();assert.equal(initNoPaymentWalkthrough(p.doc,loc),false);assert.equal(p.elements.walkthrough.hidden,true);
 }
});
test('one tap shows the whole no-payment flow and replay does not duplicate the timeline',()=>{
 const p=page();assert.equal(initNoPaymentWalkthrough(p.doc,preview),true);const e=p.elements;
 assert.equal(e['walk-result'].hidden,true);e['walk-start'].click();
 assert.equal(e['walk-result'].hidden,false);assert.match(e['walk-status'].textContent,/\$0\.00 charged/);
 assert.match(e['walk-receipt'].textContent,/SAMPLE/);assert.match(e['walk-card-note'].textContent,/SAMPLE/);
 assert.match(e['walk-shipping'].textContent,/Package 2/);e['walk-start'].click();
 assert.equal(e['walk-steps'].children.length,4);
});
test('the standalone walkthrough contains no form or payment link and its module cannot contact an API',async()=>{
 const [html,script]=await Promise.all(['../app/comfort-hug-no-payment.html','../app/hugs-hold-no-payment.mjs']
  .map(path=>readFile(new URL(path,import.meta.url),'utf8')));
 assert.doesNotMatch(html,/<form\b|stripe\.com|<input\b|\/.netlify\/functions/i);
 assert.match(html,/href="\/app\/winter-hug\.html"/);
 assert.doesNotMatch(script,/\bfetch\b|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|\.submit\(/);
});
