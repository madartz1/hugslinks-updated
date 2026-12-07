
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { makeGiftEmailTest } from "../netlify/functions/gift-stack-email-test.mjs";
import { rehearsalPrefix, SITE_ID } from "../netlify/functions/_gift-stack/stripe.mjs";
import { openRecipientCapability } from "../netlify/functions/_gift-stack/recipient-preview.mjs";
import { buildConfirmationSink } from "../netlify/functions/_gift-stack/confirmation-preview.mjs";

const origin="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const context={site:{id:SITE_ID},deploy:{context:"deploy-preview"}};
const fixtureTime=Date.parse("2026-12-07T01:00:00.000Z");
const reference="DEMO-AABBCCDDEEFF";
const mailbox="approved-test@example.invalid";
const operator="x".repeat(43);
const providerID="do-not-return-provider-id";
const digest=value=>createHash("sha256").update(value).digest("hex");

function testKit({duplicate=false,old=false,dropCapture=false,providerOutcomes=[],grantFields={},envFields={}}={}) {
  const grant={reference,mailbox,operatorTokenSha256:digest(operator),expiresAt:new Date(fixtureTime+600000).toISOString(),...grantFields};
  const env={CONTEXT:"deploy-preview",GIFT_STRIPE_SANDBOX_ORIGIN:origin,
    GIFT_STRIPE_SANDBOX_KEY:["rk","test","stub"].join("_"),GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET:["whsec","stub"].join("_"),
    HUGS_CARDS_RESEND_API_KEY:"fake-resend-key",HUGS_CARDS_EMAIL_FROM:"HUGSLinks <gift-test@example.invalid>",
    GIFT_STACK_EMAIL_TEST_APPROVAL:JSON.stringify(grant),...envFields};
  const createdAt=new Date(fixtureTime-(old?25*3600000:60000)).toISOString();
  const record={schema:1,reference,sessionHash:digest("fixture session"),status:"draft_rehearsed_not_submitted",previewOrigin:origin,
    selection:{sku:"warm-hug",cardId:"winter-hug"},supplierOrderCreated:false,
    physicalShipment:false,cardDelivered:false,trackingCreated:false,createdAt};
  if (!dropCapture) record.confirmationSink=buildConfirmationSink(record);
  const ledger=new Map();
  const prefix=rehearsalPrefix(origin), key=prefix+digest("fixture record");
  const calls=[];
  const handler=makeGiftEmailTest({env,now:()=>fixtureTime,openRehearsal:async()=>({
    async *list(options){assert.deepEqual(options,{prefix,paginate:true});yield {blobs:[{key},...(duplicate?[{key:prefix+digest("other")}]:[])]};},
    get:async()=>record
  }),openLedger:async()=>({
    get:async k=>ledger.get(k)??null,
    setJSON:async(k,v,opts)=>{
      if(opts?.onlyIfNew&&ledger.has(k))return {modified:false};
      ledger.set(k,structuredClone(v));return {modified:true};
    }
  }),fetcher:async(url,options)=>{
    calls.push({url,options});
    const result=providerOutcomes[calls.length-1];
    if(result==="throw")throw new Error("private provider failure");
    return new Response(JSON.stringify({id:providerID}),{status:result??200});
  }});
  return {handler,calls,ledger,key,env};
}
function req({host=origin,method="POST",auth=operator,body={action:"send-approved-test"},headers={}}={}) {
  return new Request(host+"/.netlify/functions/gift-stack-email-test",{method,
    headers:{Authorization:"Bearer "+auth,"Content-Type":"application/json",...headers},
    ...(method==="GET"?{}:{body:JSON.stringify(body)})});
}

test("unapproved, expired, wrong context/host, or arbitrary mail fields never reach Resend",async()=>{
  for (const [kitOptions,request,where,status] of [
    [{envFields:{GIFT_STACK_EMAIL_TEST_APPROVAL:""}},req(),context,404],
    [{grantFields:{expiresAt:new Date(fixtureTime).toISOString()}},req(),context,404],
    [{grantFields:{expiresAt:new Date(fixtureTime+16*60000).toISOString()}},req(),context,404],
    [{grantFields:{mailbox:"one@example.invalid,two@example.invalid"}},req(),context,404],
    [{},req({host:"https://hugslinks.com"}),context,404],
    [{},req(),{...context,deploy:{context:"production"}},404],
    [{},req({method:"GET"}),context,405],
    [{},req({auth:"bad"}),context,401],
    [{},req({headers:{Origin:"https://example.invalid"}}),context,403],
    [{},req({body:{action:"send-approved-test",mailbox:"bad@example.invalid"}}),context,400],
    [{},req({body:{action:"send-approved-test",text:"alternate message"}}),context,400],
    [{envFields:{HUGS_CARDS_EMAIL_FROM:""}},req(),context,503],
    [{duplicate:true},req(),context,409],
    [{dropCapture:true},req(),context,409],
    [{old:true},req(),context,409]
  ]) {
    const {handler,calls,ledger}=testKit(kitOptions);
    assert.equal((await handler(request,where)).status,status);
    assert.equal(calls.length,0);
    assert.equal(ledger.size,0);
  }
});
test("exact approved drafts, fixed mailbox, actual private card, and one-shot claim under concurrent requests",async()=>{
  const {handler,calls,ledger,key,env}=testKit();
  const results=await Promise.all([handler(req(),context),handler(req(),context)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal(calls.length,2);
  assert.equal(ledger.size,1);
  const [sender,recipient]=calls.map(call=>{
    assert.equal(call.url,"https://api.resend.com/emails");
    assert.equal(call.options.method,"POST");
    const data=JSON.parse(call.options.body);
    assert.deepEqual(data.to,[mailbox]);
    assert.equal(data.from,env.HUGS_CARDS_EMAIL_FROM);
    assert.deepEqual(Object.keys(data),["from","to","subject","text"]);
    return data;
  });
  assert.equal(sender.subject,"[TEST] Your Warm HUG confirmation");
  assert.equal(sender.text,"Your Warm HUG test checkout went through. You weren’t charged, and no gift was ordered or shipped.");
  assert.equal(recipient.subject,"[TEST] A Winter HUG for You");
  const match=/^Open your private Winter HUG card: (https:\/\/[^ ]+#gift=[A-Za-z0-9_-]{92})\. No sign-in is needed\. The link expires after 24 hours\. This is a test; no package is on the way\.$/.exec(recipient.text);
  assert(match);
  const link=new URL(match[1]);
  assert.equal(link.origin,origin);
  assert.equal(link.pathname,"/app/gift-stack-recipient.html");
  assert.equal(link.search,"");
  const fragment=new URLSearchParams(link.hash.slice(1)).get("gift");
  const capability=openRecipientCapability({origin,webhookSecret:env.GIFT_STRIPE_SANDBOX_WEBHOOK_SECRET},fragment,fixtureTime);
  assert.equal(capability.blobKey,key);
  assert.deepEqual(calls.map(c=>c.options.headers["Idempotency-Key"]),[
    "gift-sandbox-mail-v1/"+digest(origin+"\n"+reference)+"/sender",
    "gift-sandbox-mail-v1/"+digest(origin+"\n"+reference)+"/recipient"
  ]);
  const correct=results.find(r=>r.ok);
  assert.deepEqual(await correct.json(),{sender:"provider_accepted",recipient:"provider_accepted",inboxDeliveryVerified:false});
  const status=await (await handler(req(),context)).json();
  assert.equal(status.error,"one_shot_already_claimed");
  assert.equal(status.recipient,"provider_accepted");
  assert.equal(calls.length,2);
  const output=JSON.stringify([status,...ledger.values()]);
  for(const secret of [mailbox,providerID,env.HUGS_CARDS_RESEND_API_KEY,fragment]) assert(!output.includes(secret));
});

test("partial and indeterminate acceptance is recorded, and cannot be retried",async()=>{
  const partial=testKit({providerOutcomes:[200,422]});
  let r=await partial.handler(req(),context);
  assert.deepEqual(await r.json(),{sender:"provider_accepted",recipient:"provider_rejected",inboxDeliveryVerified:false});
  assert.equal((await partial.handler(req(),context)).status,409);
  assert.equal(partial.calls.length,2);

  const unknown=testKit({providerOutcomes:["throw"]});
  r=await unknown.handler(req(),context);
  assert.deepEqual(await r.json(),{sender:"acceptance_unknown",recipient:"not_attempted",inboxDeliveryVerified:false});
  assert.equal((await unknown.handler(req(),context)).status,409);
  assert.equal(unknown.calls.length,1);
});
