import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(path,import.meta.url),"utf8");
const source=read("../app/gift-stack.mjs");
const html=read("../gift-packages.html");
const catalog=read("../app/gift-printful-catalog.mjs");
const asModule=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
class El {
  constructor(tag){Object.assign(this,{tag,attributes:{},children:[],hidden:false,disabled:false,textContent:"",value:"",events:{}});}
  setAttribute(key,value){this.attributes[key]=value;if(key==="value") this.value=value;}
  removeAttribute(key){delete this[key];delete this.attributes[key];}
  append(...nodes){this.children.push(...nodes);if(this.tag==="select"&&!this.value) this.value=this.children[0].value;}
  replaceChildren(...nodes){this.children=nodes;}
  get options(){return this.children;}
  addEventListener(key,fn){this.events[key]=fn;}
}
function setup(){
  const elements=new Map();
  function get(id,tag){if(!elements.has(id))elements.set(id,new El(tag));return elements.get(id);}
  globalThis.document={getElementById:get,createElement:tag=>new El(tag),createTextNode:value=>value};
  for(const id of ["packageId","cardId","size","phoneModel","scenario","warm-shipping-state"])get(id,"select");
  for(const value of ["winter-hug","thinking-of-you","encouragement"]){
    const option=new El("option");option.value=value;get("cardId").append(option);
  }
  get("size").value="M";get("phoneModel").value="iphone-16-pro";get("scenario").value="success";
  get("warm-shipping-city").value="New York";get("warm-shipping-zip").value="10001";
  return get;
}
const proof={
  ok:true,mode:"supplier_shipping_preview",supplier:"Printful",currency:"USD",shippingCents:1164,
  minDeliveryDays:4,maxDeliveryDays:6,method:"lowest_available",estimateOnly:true,finalCheckoutShipping:false,
  supplierTaxIncluded:false,orderCreated:false,liveCharge:false,
};
const moduleSource=source.replace('"./gift-printful-catalog.mjs"',JSON.stringify(asModule(catalog)));

test("Warm HUG sample estimate stays isolated from Stripe and other previews",async () => {
  assert.match(html,/<section [^>]*id="warm-shipping-preview"[^>]*hidden>/);
  const giftForm=html.match(/<form id="gift-form">[\s\S]*?<\/form>/)?.[0];
  const quoteForm=html.match(/<form id="warm-shipping-form"[^>]*>[\s\S]*?<\/form>/)?.[0];
  assert.doesNotMatch(giftForm,/id="warm-shipping-(?:city|state|zip)"/);
  assert.doesNotMatch(quoteForm,/\bname=|(?:stripe|tax)-(?:sample|preview)/);
  const store={};
  for(const key of ["document","location","fetch"]) store[key]=Object.getOwnPropertyDescriptor(globalThis,key);
  try {
    const requests=[];
    const get=setup();
    globalThis.location={origin:"https://deploy-preview-80--hugslinks-web-build.netlify.app",search:"?package=warm-hug"};
    globalThis.fetch=(url,options)=>new Promise(resolve=>requests.push({url,options,resolve}));
    await import(asModule(moduleSource+"\n// valid Warm HUG view"));
    const panel=get("warm-shipping-preview"),button=get("warm-shipping-quote"),status=get("warm-shipping-result");
    const submit=()=>get("warm-shipping-form").events.submit({preventDefault(){}});
    assert.equal(panel.hidden,false);
    assert.equal(get("warm-shipping-state").options.length,49);
    assert.ok(get("warm-shipping-state").options.some(o=>o.value==="DC"));
    assert.ok(!get("warm-shipping-state").options.some(o=>["AK","HI","PR"].includes(o.value)));
    assert.equal(get("shipping-quote").disabled,false);
    assert.equal(get("stripe-preview").disabled,false);
    let pending=submit();
    assert.equal(button.disabled,true);
    assert.equal(requests[0].url,"/.netlify/functions/gift-stack-shipping-quote");
    assert.equal(requests[0].options.method,"POST");
    assert.equal(requests[0].options.credentials,"omit");
    assert.deepEqual(JSON.parse(requests[0].options.body),{size:"M",destination:{countryCode:"US",stateCode:"NY",postalCode:"10001",city:"New York"}});
    requests[0].resolve(Response.json(proof));await pending;
    assert.match(status.textContent,/New York, NY 10001: \$11\.64.*4–6 days.*Not a checkout charge/);
    assert.equal(button.disabled,false);
    get("warm-shipping-city").value="Chicago";get("warm-shipping-city").events.input();
    get("warm-shipping-state").value="IL";get("warm-shipping-state").events.change();
    get("warm-shipping-zip").value="60601";get("warm-shipping-zip").events.input();
    pending=submit();
    assert.deepEqual(JSON.parse(requests[1].options.body),{size:"M",destination:{countryCode:"US",stateCode:"IL",postalCode:"60601",city:"Chicago"}});
    get("size").value="L";get("size").events.change();
    assert.equal(requests[1].options.signal.aborted,true);
    assert.equal(status.textContent,"");
    const fresh=submit();
    assert.equal(JSON.parse(requests[2].options.body).size,"L");
    requests[1].resolve(Response.json(proof));await pending;
    assert.match(status.textContent,/Checking Printful/);
    requests[2].resolve(Response.json({...proof,minDeliveryDays:null,maxDeliveryDays:null}));await fresh;
    assert.match(status.textContent,/Chicago, IL 60601/);
    assert.doesNotMatch(status.textContent,/Estimated delivery/);
    const wrong=submit();requests[3].resolve(Response.json({...proof,liveCharge:true}));await wrong;
    assert.match(status.textContent,/No Printful estimate/);
    assert.doesNotMatch(status.textContent,/\$/);
    get("warm-shipping-city").value="21 Main Street";get("warm-shipping-city").events.input();await submit();
    assert.equal(requests.length,4);
    assert.match(status.textContent,/Do not use a street address/);
    get("packageId").value="wear-a-hug";get("packageId").events.change();await submit();
    assert.equal(panel.hidden,true);
    assert.equal(button.disabled,true);
    assert.equal(get("stripe-preview").disabled,false);
    assert.equal(requests.length,4);
    for(const [i,origin] of ["https://hugslinks.com","https://deploy-preview-81--hugslinks-web-build.netlify.app"].entries()){
      const other=setup();globalThis.location={origin,search:"?package=warm-hug"};
      await import(asModule(moduleSource+"\n// non-80 view "+i));
      assert.equal(other("warm-shipping-preview").hidden,true);
      await other("warm-shipping-form").events.submit({preventDefault(){}});
      assert.equal(requests.length,4);
    }
  } finally {
    for(const [key,descriptor] of Object.entries(store)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});
