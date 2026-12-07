import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(path, import.meta.url),"utf8");
const js = read("../app/gift-stack.mjs");
const html = read("../gift-packages.html");
const css = read("../app/gift-stack.css");
const catalog = read("../app/gift-printful-catalog.mjs");
const asModule = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");

class Element {
  constructor(tag) {
    Object.assign(this,{tag,attributes:{},children:[],hidden:false,disabled:false,textContent:"",value:"",events:{}});
  }
  setAttribute(key,value) {
    this.attributes[key]=value;
    if(key==="value") this.value=value;
  }
  removeAttribute(key){delete this[key];delete this.attributes[key];}
  append(...nodes) {
    this.children.push(...nodes);
    if(this.tag==="select"&&!this.value) this.value=this.children[0].value;
  }
  replaceChildren(...nodes){this.children=nodes;}
  get options(){return this.children;}
  addEventListener(type,fn){this.events[type]=fn;}
  scrollIntoView(){this.scrolled=true;}
  focus(){this.focused=true;}
}

function setup() {
  const ids=new Map();
  function get(id,tag) {
    if(!ids.has(id)) ids.set(id,new Element(tag));
    return ids.get(id);
  }
  globalThis.document={getElementById:get,createElement:tag=>new Element(tag),createTextNode:value=>value};
  for(const id of ["packageId","cardId","size","phoneModel","scenario"]) get(id,"select");
  for(const value of ["winter-hug","thinking-of-you","encouragement"]) {
    const option=new Element("option");
    option.value=value;
    get("cardId").append(option);
  }
  get("size").value="M";
  get("phoneModel").value="iphone-16-pro";
  get("scenario").value="success";
  return get;
}

const text = node => typeof node==="string" ? node : [node.textContent,...node.children.map(text)].join(" ");

test("launch preview puts Warm HUG first and preserves existing preview gates",async () => {
  assert.match(html,/Test preview only/);
  assert.ok(html.indexOf('id="featured-gift-list"')<html.indexOf('id="supplier-gift-list"'));
  assert.ok(html.indexOf('id="supplier-gift-list"')<html.indexOf('id="concept-gift-list"'));
  assert.match(css,/@media\(min-width:720px\).*package-featured\{display:grid/);
  const previous={};
  for(const key of ["document","location","fetch"]) previous[key]=Object.getOwnPropertyDescriptor(globalThis,key);
  try {
    for(const [i,search] of ["?card=thinking-of-you","?package=wear-a-hug","?package=carry-a-hug"].entries()) {
      const get=setup();
      globalThis.location={search,origin:"https://preview.example"};
      globalThis.fetch=()=>{throw new Error("Package display and selection should not make network requests");};
      await import(asModule(js.replace('"./gift-printful-catalog.mjs"',JSON.stringify(asModule(catalog)))+"\n// case="+i));
      const featured=get("featured-gift-list").children;
      const supplier=get("supplier-gift-list").children;
      const concept=get("concept-gift-list").children;
      assert.equal(featured.length,1);
      const warm=featured[0];
      assert.deepEqual(warm.children[0].children.map(element=>element.attributes.src),
        ["/assets/gift-stack/tee-printful.webp","/assets/gift-stack/mug-printful.webp"]);
      assert.match(text(warm),/Warm HUG.*Stripe sandbox payment verified.*separate, deliberately sent preview test.*separate unpaid draft.*then archived.*Checkout did not.*trigger printing or shipping/);
      assert.equal(supplier.length,2);
      assert.match(text(supplier[0]),/VERIFIED PRINTFUL MOCKUP.*A Little HUG/);
      assert.match(text(supplier[1]),/VERIFIED PRINTFUL MOCKUP.*Wear a HUG/);
      assert.equal(concept.length,4);
      for(const card of concept) assert.match(text(card),/CONCEPT ONLY.*Simulate package/);
      assert.equal(get("packageId").options.length,7);
      if(i===0) {
        assert.equal(get("packageId").value,"little-hug");
        assert.equal(get("cardId").value,"thinking-of-you");
      }
      if(i===1) {
        assert.equal(get("packageId").value,"wear-a-hug");
        assert.equal(get("stripe-preview").disabled,false);
      }
      if(i===2) {
        assert.equal(get("packageId").value,"carry-a-hug");
        assert.equal(get("stripe-preview").disabled,true);
        assert.equal(get("run-preview").disabled,false);
      }
      warm.children[1].children.at(-1).events.click();
      assert.equal(get("packageId").value,"warm-hug");
      assert.equal(get("cardId").value,"winter-hug");
      assert.equal(get("stripe-preview").disabled,false);
      assert.equal(get("test-order").scrolled,true);
      assert.equal(get("builder-heading").focused,true);
      concept[0].children[1].children.at(-1).events.click();
      assert.equal(get("packageId").value,"carry-a-hug");
      assert.equal(get("stripe-preview").disabled,true);
      assert.equal(get("run-preview").disabled,false);
    }
  } finally {
    for(const [key,descriptor] of Object.entries(previous)) {
      if(descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});
