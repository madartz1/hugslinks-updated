import { createHash, timingSafeEqual } from "node:crypto";
import { confirmationDrafts, readConfirmationSink } from "./_gift-stack/confirmation-preview.mjs";
import { configuration } from "./_gift-stack/stripe.mjs";
import { issueRecipientPreview } from "./_gift-stack/recipient-preview.mjs";

const SITE_ID = "87e6d732-ba69-413e-a912-35550c6e5106";
const PREVIEW_HOST = /^deploy-preview-[1-9][0-9]*--hugslinks-web-build\.netlify\.app$/;
const PACKAGES = new Set(["little-hug","wear-a-hug","carry-a-hug","warm-hug","comfort-hug","ultimate-hug","tumbler-hug"]);
const CARDS = new Set(["winter-hug","thinking-of-you","encouragement"]);
const TRACKING_SCENARIOS = ["normal","duplicate","out-of-order","malformed"];
const TRACKING_STATES = new Set(["demo_waiting","demo_shipped","demo_delivered"]);
const TRACKING_TYPES = new Set(["shipment_sent","shipment_delivered","invalid_event"]);
const TRACKING_OUTCOMES = new Set(["applied","duplicate_ignored","out_of_order_ignored","malformed_rejected","signature_rejected"]);
async function previewTracking() {
  const { shipmentFixture } = await import("./_gift-stack/tracking.mjs");
  return shipmentFixture;
}
function projectTracking(run) {
  const scenarios = TRACKING_SCENARIOS.flatMap(scenario=>{
    const sample = run(scenario);
    if (sample?.mode!=="simulation" || sample.realShipment!==false || sample.liveEventAccepted!==false ||
        !TRACKING_STATES.has(sample.status) || !Array.isArray(sample.events)) return [];
    const events = sample.events.slice(0,12).flatMap(event=>{
      if (!TRACKING_TYPES.has(event?.type) || !TRACKING_OUTCOMES.has(event.outcome) || !TRACKING_STATES.has(event.status)) return [];
      return [{ type:event.type, outcome:event.outcome, status:event.status }];
    });
    return [{ scenario, finalStatus:sample.status, events }];
  });
  return { mode:"simulation", realShipment:false, scenarios };
}

const MAX_SCANNED = 100;
const MAX_RETURNED = 25;
const hash = value => createHash("sha256").update(value).digest();

function json(status, body, headers = {}) {
  return Response.json(body, { status, headers: {
    "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
    "Vary":"Authorization", ...headers
  }});
}
function ownerAuthorized(req, expected) {
  const token = req.headers.get("authorization") ?? "";
  if (!expected || !token.startsWith("Bearer ")) return false;
  const supplied = token.slice(7).trim();
  return !!supplied && timingSafeEqual(hash(supplied),hash(expected));
}
function verifiedPreview(req, context) {
  if (context?.site?.id !== SITE_ID || context?.deploy?.context !== "deploy-preview") return null;
  const url = new URL(req.url);
  return url.protocol === "https:" && !url.port && PREVIEW_HOST.test(url.hostname) ? url.origin : null;
}
function projectRecord(record, origin, key, config, now) {
  if (record?.schema !== 1 || record.previewOrigin !== origin ||
      typeof record.reference !== "string" || !/^DEMO-[A-F0-9]{12}$/.test(record.reference) ||
      record.status !== "draft_rehearsed_not_submitted" || record.supplier !== "printful" ||
      record.supplierOrderCreated !== false || record.physicalShipment !== false ||
      record.cardDelivered !== false || record.trackingCreated !== false ||
      !PACKAGES.has(record.selection?.sku) || !CARDS.has(record.selection?.cardId) ||
      typeof record.createdAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(record.createdAt)) return null;
  const timestamp = Date.parse(record.createdAt);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== record.createdAt) return null;

  // Do not send blob keys, session hashes, receipts, Stripe data or order details to the browser.
  const safe = {
    reference:record.reference, packageId:record.selection.sku, cardId:record.selection.cardId,
    createdAt:record.createdAt, status:"not_submitted", supplier:"printful"
  };
  const captured = readConfirmationSink(record);
  if (!captured) return {...safe, confirmations:confirmationDrafts(safe)};
  const { recipient, sender } = captured.messages;
  const capability = issueRecipientPreview(config,key,record,now);
  const recipientMessage = {
    state:recipient.state, subject:recipient.subject,
    body:[
      "A Winter HUG for You is ready to preview.",
      capability ? "The owner-only button opens the private test card. The link expires 24 hours after the test order." :
        "The private test-card link is expired or unavailable. Run a new sandbox checkout to test it again.",
      "This test message was not sent. No physical gift is on its way."
    ],
    ...(capability ? {link:{
      path:"/app/gift-stack-recipient.html#gift="+capability.fragment,
      kind:"private-card",label:"Open the private test Winter HUG"
    }} : {})
  };
  return {...safe, confirmationMode:captured.mode, confirmations:{ sender, recipient:recipientMessage }};
}
async function listRecords(store, prefix, origin, config, now) {
  const keys = new Set();
  let scanLimited = false;
  pages: for await (const page of store.list({ prefix, paginate:true })) {
    for (const blob of page.blobs ?? []) {
      if (typeof blob?.key !== "string" || !blob.key.startsWith(prefix) ||
          !/^[a-f0-9]{64}$/.test(blob.key.slice(prefix.length)) || keys.has(blob.key)) continue;
      if (keys.size >= MAX_SCANNED) {
        scanLimited = true;
        break pages;
      }
      keys.add(blob.key);
    }
  }

  const candidates = [...keys];
  const records = [];
  for (let i=0;i<candidates.length;i+=10) {
    const batch=candidates.slice(i,i+10);
    const rows=await Promise.all(batch.map(key=>store.get(key,{type:"json",consistency:"strong"})));
    for (const [index,row] of rows.entries()) {
      const projected=projectRecord(row,origin,batch[index],config,now);
      if (projected) records.push(projected);
    }
  }
  records.sort((a,b) => b.createdAt.localeCompare(a.createdAt) || a.reference.localeCompare(b.reference));
  return { records:records.slice(0,MAX_RETURNED), limited:scanLimited || records.length > MAX_RETURNED };
}
async function openPreviewStore(origin) {
  const { rehearsalPrefix, rehearsalStore } = await import("./_gift-stack/stripe.mjs");
  return { prefix:rehearsalPrefix(origin), store:await rehearsalStore() };
}

export function makeAdminGiftRehearsals({ open = openPreviewStore, token = () => process.env.HUGS_ADMIN_TOKEN, loadTracking = previewTracking, env = process.env, now = Date.now } = {}) {
  return async (req, context) => {
    const origin = verifiedPreview(req, context);
    if (!origin) return json(404,{ok:false,error:"Gift rehearsals are available only in a deploy preview."});
    if (!ownerAuthorized(req,token())) return json(401,{ok:false,error:"Unauthorized."});
    if (req.method !== "GET") return json(405,{ok:false,error:"Method not allowed."},{"Allow":"GET"});
    try {
      const { store, prefix } = await open(origin);
      const result = await listRecords(store,prefix,origin,configuration(req,context,env),now());
      const tracking = result.records.length ? projectTracking(await loadTracking()) : null;
      return json(200,{ok:true,mode:"stripe_sandbox_rehearsal",...result,tracking});
    } catch {
      return json(503,{ok:false,error:"Could not read the sandbox rehearsal log. Try again."});
    }
  };
}
export default makeAdminGiftRehearsals();
