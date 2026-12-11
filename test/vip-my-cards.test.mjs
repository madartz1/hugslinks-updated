
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source=readFileSync(new URL("../app/card-account.js",import.meta.url),"utf8");
const tiers=readFileSync(new URL("../app/membership-tier.js",import.meta.url),"utf8");
const markup=readFileSync(new URL("../app/index.html",import.meta.url),"utf8");
const css=readFileSync(new URL("../app/app.css",import.meta.url),"utf8");
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const member={memberNumber:139,issuedAt:"2026-12-07T00:00:00.000Z",cardUrl:"/member-card.html#account"};

function makePage({signed=true,loadMembership=async()=>member}={}) {
  const storage = new Map(signed ? [["hugs-card-sender",JSON.stringify({session:"signed-in-test",email:"member@example.invalid"})]] : []);
  const makeStorage=m=>({getItem:k=>m.get(k)??null,removeItem:k=>m.delete(k),setItem:(k,v)=>m.set(k,v)});
  const nodes=new Map();
  const node=id=>({id,children:[],style:{},dataset:{},hidden:id==="vipMembershipCard",value:id==="libraryFilter"?"all":"",
    textContent:"",addEventListener(){},getAttribute(attr){return this[attr]??null},setAttribute(attr,val){this[attr]=val},removeAttribute(attr){delete this[attr];},after(){},
    append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;}});
  const get=id=>{if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id);};
  const requests=[];
  const loc={hash:"#saved",search:"",pathname:"/app/",replace(){throw Error("Unexpected navigation");}};
  const doc={getElementById:get,createElement:tag=>node(tag),documentElement:{lang:"en"},addEventListener(){}};
  vm.runInNewContext(tiers+"\n"+source,{window:{},location:loc,history:{replaceState(){}},document:doc,
    sessionStorage:makeStorage(storage),localStorage:makeStorage(new Map()),
    URLSearchParams,URL,Promise,JSON,Date,Number,String,Map,Array,Error,
    fetch:async (target,opts)=>{
      const url=new URL(target,"https://hugslinks.com");
      requests.push({url,opts});
      if(url.pathname==="/.netlify/functions/hugs-card-links"&&url.searchParams.get("action")==="list"){
        const membership=await loadMembership();
        return membership instanceof Response?membership : Response.json({cards:[],nextOffset:null,vipMembership:membership});
      }
      return Response.json({cards:[],nextOffset:null});
    }
  });
  return {get,requests,storage};
}

test("membership panel is hidden in markup and lives in the authenticated card library",()=>{
  const pos=markup.indexOf('id="vipMembershipCard"');
  assert(pos>markup.indexOf('id="cardLibrary"') && pos<markup.indexOf('id="libraryFilter"'));
  assert.match(markup,/<section id="vipMembershipCard"[^>]* hidden>/);
  assert.match(css,/\.vip-membership-card\[hidden\][^{]*\{display:none!important\}/);
  const page=makePage({signed:false});
  assert.equal(page.get("vipMembershipCard").hidden,true);
  assert.equal(page.requests.length,0);
});

test("verified membership is pinned from the existing authenticated card API, and disappears on sign-out", async()=>{
  const page=makePage();
  assert.equal(page.get("vipMembershipCard").hidden,true);
  await wait();
  assert.equal(page.get("vipMembershipCard").hidden,false);
  assert.equal(page.get("vipMembershipNumber").textContent,"0139");
  assert.equal(page.get("vipMembershipOpen").href,member.cardUrl);
  assert.equal(page.get("vipMembershipArt").src,"/assets/membership-gold-333.webp");
  assert.equal(page.get("vipMembershipIssued").dateTime,member.issuedAt);
  assert.equal(page.get("onlineCardGrid").children.length,0);
  const read=page.requests.find(({url})=>url.pathname==="/.netlify/functions/hugs-card-links");
  assert.equal(read.opts.headers.Authorization,"Bearer signed-in-test");
  assert.equal(read.opts.cache,"no-store");
  assert(![...page.storage.values()].some(v=>v.includes("memberNumber")));
  page.get("cardSignOut").onclick();
  assert.equal(page.get("vipMembershipCard").hidden,true);
  assert.equal(page.get("vipMembershipNumber").textContent,"");
  assert.equal(page.get("vipMembershipOpen").href,undefined);
  assert.equal(page.get("vipMembershipArt").src,undefined);
});

test("reject invalid membership data or links without affecting saved cards",async()=>{
  const page=makePage({loadMembership:async()=>({...member,cardUrl:"javascript:alert(1)",issuedAt:"untrusted"})});
  await wait();
  assert.equal(page.get("vipMembershipCard").hidden,false);
  assert.equal(page.get("vipMembershipOpen").hidden,true);
  assert.equal(page.get("vipMembershipOpen").href,undefined);
  assert.equal(page.get("vipMembershipSince").hidden,true);
  const missing=makePage({loadMembership:async()=>({...member,memberNumber:3334})});
  await wait();
  assert.equal(missing.get("vipMembershipCard").hidden,true);
});

test("a stale response cannot restore VIP proof after sign-out, and 401 removes proof",async()=>{
  let unlock;
  const data=new Promise(r=>{unlock=r;});
  const stale=makePage({loadMembership:()=>data});
  await wait();
  stale.get("cardSignOut").onclick();
  unlock(member);
  await wait();
  assert.equal(stale.get("vipMembershipCard").hidden,true);
  let fail=false;
  const expired=makePage({loadMembership:async()=>fail?Response.json({error:"Sign in again"},{status:401}):member});
  await wait();
  assert.equal(expired.get("vipMembershipCard").hidden,false);
  fail=true;
  await expired.get("refreshLibrary").onclick();
  assert.equal(expired.get("vipMembershipCard").hidden,true);
  assert.equal(expired.get("vipMembershipOpen").href,undefined);
});

test("membership unavailability is separate from saved cards and no proof is shown",async()=>{
  const page=makePage({loadMembership:async()=>Response.json({cards:[],nextOffset:null,vipMembership:member,vipMembershipUnavailable:true})});
  await wait();
  assert.equal(page.get("vipMembershipCard").hidden,true);
  assert.equal(page.get("vipMembershipNotice").hidden,false);
  assert.equal(page.get("cardLibrary").hidden,false);
  page.get("cardSignOut").onclick();
  assert.equal(page.get("vipMembershipNotice").hidden,true);
});

test("numbered Gold and Silver cards use the same authenticated membership across the boundary and cap",async()=>{
 for(const [number,tier,art] of [[3,"gold","gold-333"],[47,"gold","gold-333"],[333,"gold","gold-333"],[334,"silver","silver-club-3333"],[3333,"silver","silver-club-3333"]]){
  const page=makePage({loadMembership:async()=>({...member,memberNumber:number,art:"https://example.invalid/wrong"})});
  await wait();
  assert.equal(page.get("vipMembershipCard").dataset.tier,tier);
  assert.equal(page.get("vipMembershipNumber").textContent,String(number).padStart(4,"0"));
  assert.equal(page.get("vipMembershipArt").src,"/assets/membership-"+art+".webp");
  assert.match(page.get("vipMembershipTitle").textContent,tier==="gold"?/Gold Original Founding/:/Silver Club/);
 }
});
