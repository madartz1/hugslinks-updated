import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { getDesign } from "../netlify/function-libs/ready-made-card-catalog.mjs";

const token = "481fe042-d596-4980-9227-020558853b53";
const account = await readFile(new URL("../app/card-account.js", import.meta.url), "utf8");
const link = "/app/birthday-hugs.html#complimentary=" + token;
const pendingKey = "hugs-pending-complimentary";
const claim = account.slice(account.indexOf("   if(pendingGift){"), account.indexOf("   if(!more){try{const gifts="));
assert.ok(claim.startsWith("   if(pendingGift){"));
const featured = { card: { collection:"christmas", card:18 }, design:getDesign("christmas",18) };
assert.equal(featured.design.title,"Everyone Needs a Hug This Holiday");

async function run(scenario = {}) {
  const outcomes = { requested:[], cleared:[], destinations:[], continued:false };
  const state = {
    pendingGift:{ token }, session:{session:"fixture"}, stamp:1, version:1,
    complimentaryError:undefined, outcomes,
    read(key) { assert.equal(key,pendingKey); return {token:scenario.currentToken ?? token}; },
    sessionStorage:{removeItem(key){outcomes.cleared.push(key);}},
    location:{replace(value){outcomes.destinations.push(value);}},
    async giftRequest(query) {
      outcomes.requested.push(query);
      if(scenario.error)throw Error(scenario.error);
      if(scenario.signOut){state.session=null;state.version++;}
      return scenario.gift ?? featured;
    }
  };
  await runInNewContext("(async()=>{"+claim+";outcomes.continued=true})()",state);
  return { ...outcomes, error:state.complimentaryError };
}
test("after a verified claim the featured invitation reopens the original email link", async () => {
  const r=await run();
  assert.deepEqual(r.requested,["hug="+token]);
  assert.deepEqual(r.cleared,[pendingKey]);
  assert.deepEqual(r.destinations,[link]);
  assert.equal(r.continued,false);
});
test("wrong inbox or denied claim never opens the card or discards the invitation", async () => {
  const r=await run({error:"Sign in using the delivery email."});
  assert.deepEqual(r.cleared,[]);
  assert.deepEqual(r.destinations,[]);
  assert.match(r.error,/delivery email/);
});
test("legacy complimentary cards still resume into My Cards", async () => {
  const r=await run({gift:{card:{collection:"birthday",card:18},design:{ownerTestOnly:true}}});
  assert.deepEqual(r.cleared,[pendingKey]);
  assert.deepEqual(r.destinations,[]);
  assert.equal(r.continued,true);
});
test("signing out or replacing the pending invitation prevents a stale redirect", async () => {
  for(const options of [{signOut:true},{currentToken:"new-invitation"}]){
    const r=await run(options);
    assert.deepEqual(r.cleared,[]);
    assert.deepEqual(r.destinations,[]);
  }
});
