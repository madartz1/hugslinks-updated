
import { createHash, timingSafeEqual } from "node:crypto";
import { configuration, rehearsalPrefix, rehearsalStore, webhookSecretPattern, boundedBody } from "./_gift-stack/stripe.mjs";
import { issueRecipientPreview } from "./_gift-stack/recipient-preview.mjs";
import { readConfirmationSink } from "./_gift-stack/confirmation-preview.mjs";

const ORIGIN="https://deploy-preview-80--hugslinks-web-build.netlify.app";
const MAX_AUTH_MS=15*60*1000;
const MAX_CANDIDATES=96;
const HEX=/^[a-f0-9]{64}$/;
const REFERENCE=/^DEMO-[A-F0-9]{12}$/;
const MAILBOX=/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const hash=value=>createHash("sha256").update(value).digest("hex");
const STATES=new Set(["not_attempted","acceptance_unknown","provider_accepted","provider_rejected"]);

function reply(status,body,extra={}) {
  return Response.json(body,{status,headers:{
    "Cache-Control":"private, no-store","Referrer-Policy":"no-referrer",
    "X-Content-Type-Options":"nosniff","Vary":"Authorization",...extra
  }});
}
function approval(value,now) {
  try {
    if (typeof value!=="string" || value.length>1024) return null;
    const x=JSON.parse(value);
    if (!x || Array.isArray(x) || Object.keys(x).sort().join()!=="expiresAt,mailbox,operatorTokenSha256,reference" ||
        typeof x.reference!=="string" || !REFERENCE.test(x.reference) ||
        typeof x.mailbox!=="string" || x.mailbox.length>254 || !MAILBOX.test(x.mailbox) ||
        typeof x.operatorTokenSha256!=="string" || !HEX.test(x.operatorTokenSha256) ||
        typeof x.expiresAt!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x.expiresAt)) return null;
    const expiry=Date.parse(x.expiresAt);
    if (!Number.isFinite(expiry) || new Date(expiry).toISOString()!==x.expiresAt || expiry<=now || expiry-now>MAX_AUTH_MS) return null;
    return {...x,expiry};
  } catch { return null; }
}
function operatorAuthorized(req, digest) {
  const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get("authorization")??"");
  return !!match && timingSafeEqual(Buffer.from(hash(match[1]),"hex"),Buffer.from(digest,"hex"));
}
function providerConfig(env) {
  // Match the existing HUGS Cards sender route: require its specific From identity,
  // and use the same credential fallbacks without initializing real delivery services.
  const key=(env.HUGS_CARDS_RESEND_API_KEY || env.HL_STUDIO_RESEND_API_KEY || env.RESEND_API_KEY || "").trim();
  const from=(env.HUGS_CARDS_EMAIL_FROM || "").trim();
  return key && from && !/[\r\n]/.test(key+from) ? {key,from} : null;
}
function provider(fetcher) {
  return async ({from,key,mailbox,subject,text,idempotencyKey})=>{
    try {
      const response=await fetcher("https://api.resend.com/emails",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(5000),
        headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":idempotencyKey},
        body:JSON.stringify({from,to:[mailbox],subject,text})
      });
      if (response.ok) {
        const accepted=await response.json();
        return typeof accepted?.id==="string" && accepted.id.length>0 ? "provider_accepted" : "acceptance_unknown";
      }
      return response.status>=400 && response.status<500 && ![408,409].includes(response.status) ?
        "provider_rejected" : "acceptance_unknown";
    } catch { return "acceptance_unknown"; }
  };
}
async function emailLedger() {
  const {getStore}=await import("@netlify/blobs");
  return getStore({name:"gift-stack-preview-email-tests",consistency:"strong"});
}
async function findRecord(store,origin,reference) {
  const prefix=rehearsalPrefix(origin),keys=new Set();
  for await (const page of store.list({prefix,paginate:true})) {
    for (const entry of page.blobs ?? []) {
      if (typeof entry?.key!=="string" || !entry.key.startsWith(prefix) || !HEX.test(entry.key.slice(prefix.length))) continue;
      keys.add(entry.key);
      if (keys.size>MAX_CANDIDATES) return null;
    }
  }
  const pending=[...keys];
  let result=null;
  for(let i=0;i<pending.length;i+=8) {
    const batch=pending.slice(i,i+8);
    const records=await Promise.all(batch.map(key=>store.get(key,{type:"json",consistency:"strong"})));
    for(const [j,record] of records.entries()) {
      if(record?.reference!==reference) continue;
      if(result) return null;
      result={key:batch[j],record};
    }
  }
  return result;
}
function publicStatus(item={}) {
  return {
    sender:STATES.has(item.sender) ? item.sender : "acceptance_unknown",
    recipient:STATES.has(item.recipient) ? item.recipient : "acceptance_unknown",
    inboxDeliveryVerified:false
  };
}
function acceptedLabelResult(state) {
  return STATES.has(state) && state!=="not_attempted" ? state : "acceptance_unknown";
}
const senderMessage={
  subject:"[TEST] Your Warm HUG confirmation",
  text:"Your Warm HUG test checkout went through. You weren’t charged, and no gift was ordered or shipped."
};
function recipientMessage(link) {
  return {
    subject:"[TEST] A Winter HUG for You",
    text:"Open your private Winter HUG card: "+link+". No sign-in is needed. The link expires after 24 hours. This is a test; no package is on the way."
  };
}
export function makeGiftEmailTest({env=process.env,now=Date.now,openRehearsal=rehearsalStore,openLedger=emailLedger,fetcher=globalThis.fetch}={}) {
  return async (req,context)=>{
    const reqURL=new URL(req.url);
    if (reqURL.origin!==ORIGIN || context?.deploy?.context!=="deploy-preview") return reply(404,{error:"not_available"});
    if (req.method!=="POST") return reply(405,{error:"method_not_allowed"},{Allow:"POST"});
    if (req.headers.has("origin") && req.headers.get("origin")!==ORIGIN) return reply(403,{error:"same_origin_required"});
    const grant=approval(env.GIFT_STACK_EMAIL_TEST_APPROVAL,now());
    if(!grant) return reply(404,{error:"not_available"});
    if(!operatorAuthorized(req,grant.operatorTokenSha256)) return reply(401,{error:"operator_unauthorized"});
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")??"")) return reply(415,{error:"json_required"});
    try {
      const body=JSON.parse((await boundedBody(req,256)).toString("utf8"));
      if (!body || Array.isArray(body) || Object.keys(body).length!==1 || body.action!=="send-approved-test") throw Error();
    } catch { return reply(400,{error:"fixed_action_required"}); }
    const cfg=configuration(req,context,env);
    const mail=providerConfig(env);
    if(!cfg || !webhookSecretPattern.test(cfg.webhookSecret??"") || !mail) return reply(503,{error:"preview_mail_not_configured"});
    let ledger;
    let id;
    let current={schema:1,sender:"not_attempted",recipient:"not_attempted"};
    try {
      // Keyed only to this preview and approved record. Replacing the grant/token never opens another send.
      id=hash(ORIGIN+"\n"+grant.reference);
      ledger=await openLedger();
      const prior=await ledger.get(id,{type:"json",consistency:"strong"});
      if(prior) return reply(409,{error:"one_shot_already_claimed",...publicStatus(prior)});
      const selected=await findRecord(await openRehearsal(),ORIGIN,grant.reference);
      if(!selected || !readConfirmationSink(selected.record)) return reply(409,{error:"approved_rehearsal_not_ready"});
      const capability=issueRecipientPreview(cfg,selected.key,selected.record,now());
      if(!capability || Date.parse(capability.expiresAt)-now()<30000) return reply(409,{error:"private_card_link_not_ready"});
      if(now()>=grant.expiry) return reply(409,{error:"approval_expired"});
      const link=ORIGIN+"/app/gift-stack-recipient.html#gift="+capability.fragment;
      const claim=await ledger.setJSON(id,{...current,sender:"acceptance_unknown"},{onlyIfNew:true});
      if(claim?.modified!==true) {
        const status=await ledger.get(id,{type:"json",consistency:"strong"});
        return reply(409,{error:"one_shot_already_claimed",...publicStatus(status??undefined)});
      }

      const send=provider(fetcher);
      const post=(audience,message)=>send({...mail,mailbox:grant.mailbox,...message,
        idempotencyKey:"gift-sandbox-mail-v1/"+id+"/"+audience});
      current.sender="acceptance_unknown";
      if(now()<grant.expiry) current.sender=acceptedLabelResult(await post("sender",senderMessage));
      else current.sender="not_attempted";
      await ledger.setJSON(id,current);
      if(current.sender==="provider_accepted" && now()<grant.expiry && now()<Date.parse(capability.expiresAt)) {
        current.recipient="acceptance_unknown";
        await ledger.setJSON(id,current);
        current.recipient=acceptedLabelResult(await post("recipient",recipientMessage(link)));
        await ledger.setJSON(id,current);
      }
      return reply(200,{...publicStatus(current)});
    } catch {
      // Do not undo a claim or auto-retry after an unknown provider/persistence outcome.
      return reply(503,{error:"one_shot_state_uncertain",...publicStatus(current)});
    }
  };
}
export default makeGiftEmailTest();
