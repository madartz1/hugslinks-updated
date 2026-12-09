import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initNoPaymentWalkthrough,previewDelivery} from '../app/hugs-hold-no-payment.mjs';
 const sample={name:'Sample Recipient',address1:'100 Example St',address2:'2A',city:'New York',state:'NY',zip:'10001',email:'recipient@example.com'};
function page(){
 const ids=['walkthrough','walk-start','walk-status','walk-result','walk-steps','walk-receipt','walk-card-note','walk-shipping',
 'walk-address','walk-card-address',...Object.keys(sample).map(x=>'delivery-'+x)];
 const elements=Object.fromEntries(ids.map(id=>[id,{hidden:true,addEventListener(_,f){this.click=f;},replaceChildren(...c){this.children=c;},removeAttribute(){},setAttribute(){},focus(){this.focused=true;}}]));
 for(const [k,v] of Object.entries(sample))elements['delivery-'+k].value=v;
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
 assert.doesNotMatch(html,/<form\b|stripe\.com|\/.netlify\/functions/i);
 assert.match(html,/href="\/app\/winter-hug\.html"/);
 assert.doesNotMatch(script,/\bfetch\b|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|\.submit\(/);
});

test('the parcel destination and animated card email stay separate; invalid details block the walkthrough',()=>{
 const v=previewDelivery({...sample,state:'ny'});
 assert.match(v.address,/2A\nNew York, NY 10001/);assert.doesNotMatch(v.address,/@/);
 assert.equal(v.email,sample.email);
 assert.equal(previewDelivery({...sample,state:'AA'}).invalid,'state');
 assert.equal(previewDelivery({...sample,zip:'zip'}).invalid,'zip');
 const p=page();initNoPaymentWalkthrough(p.doc,preview);
 p.elements['delivery-email'].value='not-an-email';
 p.elements['walk-start'].click();
 assert.equal(p.elements['walk-result'].hidden,true);
 assert.equal(p.elements['delivery-email'].focused,true);
});
