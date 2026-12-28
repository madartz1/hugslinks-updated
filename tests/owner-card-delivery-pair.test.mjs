import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { makeBirthdayAdminHandler } from "../netlify/functions/admin-send-birthday-hug.mjs";
import { collections } from "../netlify/function-libs/ready-made-card-catalog.mjs";

const origin = "https://hugslinks.com";
const senderEmail = "sender@example.test", email = "recipient@example.test";
const endpoint = origin + "/.netlify/functions/admin-send-birthday-hug";
function fixture({ failConfirmation = false, musicAvailable = true } = {}) {
  const data = new Map(), messages = [];
  const store = {
    get: key => structuredClone(data.get(key)),
    setJSON(key, value, opts) {
      if (!opts?.onlyIfNew || !data.has(key)) data.set(key, structuredClone(value));
    }
  };
  const handler = makeBirthdayAdminHandler({
    getStore: () => store, authorize: request => request.headers.get("Authorization") === "Bearer admin-test",
    secret: () => "fixture-only", musicReady: async()=>musicAvailable,
    mail(to, content, key) {
      if (failConfirmation && key.endsWith("/confirmation")) {
        failConfirmation = false;
        throw Error("fixture sender transport failure");
      }
      messages.push({to, content, key});
      return "fixture-provider-" + messages.length;
    }
  });
  const call = (query, token, payload = {}, from = origin) => handler(new Request(endpoint + query, {
    method: "POST", headers: {"Origin": from, "Authorization": "Bearer " + token}, body: JSON.stringify(payload)
  }));
  const grant = async () => (await (await call("?grant=1", "admin-test", {email,senderEmail})).json()).token;
  return {data,messages,call,grant};
}
test("catalog requires owner auth and exposes only registered card choices", async () => {
  const {call,grant} = fixture();
  assert.equal((await call("?catalog=1", "invalid")).status, 401);
  assert.equal((await call("?catalog=1", await grant())).status, 401);
  const json = await (await call("?catalog=1", "admin-test")).json();
  assert.equal(json.ok,true); // Owner Workspace requires this flag before handling the response.
  assert.deepEqual(json.collections.map(x=>x.id),collections.map(x=>x.id));
  assert.ok(json.collections.some(x=>x.cards.some(c=>c.animated)));
  for (const entry of json.collections) for (const card of entry.cards)
    assert.deepEqual(Object.keys(card).sort(),["animated","index","title"]);
});
test("every registered card sends the correct design and separate sender confirmation without checkout", async () => {
  const {call,messages,grant,data} = fixture();
  const g = await grant();
  for (const { id: collection, cards } of collections) {
    for (const [card,design] of cards.entries()) {
      const id = randomUUID(), before = messages.length;
      const res = await call("",g,{id,card,collection,email,color:"navy",message:"Test note"});
      assert.equal(res.status,200,collection + ":" + card);
      const result=await res.json();
      assert.deepEqual(result.delivery,{recipient:"accepted",sender:"accepted"});
      assert.match(result.link,/^https:\/\/hugslinks\.com\/app\/(birthday-hugs|anytime-hugs|all-infinity|thinking-of-you|new-year-2027|pass-the-mic)\.html#complimentary=[a-f0-9-]+$/);
      if (collection === "thinking-of-you") {
        assert.equal(new URL(result.link).pathname, "/app/thinking-of-you.html");
      }
      const [recipient, sender] = messages.slice(before);
      assert.equal(messages.length,before+2);
      assert.equal(recipient.to,email);
      assert.equal(sender.to,senderEmail);
      assert.ok(recipient.content.html.includes(result.link) && sender.content.html.includes(result.link));
      assert.ok(recipient.content.subject.endsWith(design.title) && sender.content.subject.endsWith(design.title));
      assert.equal(data.get("card/"+result.link.split("=")[1]).collection,collection);
      assert.ok(!("providerId" in result));
    }
  }
});
test("retry after sender failure skips the accepted recipient and binds both inboxes", async () => {
  const {call,messages,grant} = fixture({failConfirmation:true});
  const g = await grant(), body={id:randomUUID(),card:1,collection:"birthday",email,color:"navy"};
  const partial = await call("",g,body);
  assert.equal(partial.status,502);
  assert.deepEqual((await partial.json()).delivery,{recipient:"accepted",sender:"unconfirmed"});
  assert.equal(messages.length,1);
  assert.equal((await call("",g,{...body,email:"other@example.test"})).status,403);
  assert.equal((await call("",g,body)).status,200);
  assert.equal((await call("",g,body)).status,200);
  assert.deepEqual(messages.map(m=>m.to),[email,senderEmail]);
});


test("music admin sends fail closed when the private master is unavailable",async()=>{
 const {call,grant,messages,data}=fixture({musicAvailable:false});
 const body={id:randomUUID(),card:0,collection:"pass-the-mic",email,color:"navy"};
 assert.equal((await call("", "invalid",body)).status,401);
 assert.equal((await call("",await grant(),body)).status,503);
 assert.equal(messages.length,0);assert.equal(data.size,0);
});
