import { isDeepStrictEqual } from "node:util";

const bundles = Object.freeze({
  "little-hug":"A Little HUG","wear-a-hug":"Wear a HUG","carry-a-hug":"Carry a HUG",
  "warm-hug":"Warm HUG","comfort-hug":"Comfort HUG","ultimate-hug":"Ultimate HUG","tumbler-hug":"Tumbler HUG"
});
const cards = Object.freeze({
  "winter-hug":{ title:"A Winter HUG for You", path:"/app/winter-hug.html", kind:"card", label:"Open the sample Winter HUG" },
  "thinking-of-you":{ title:"Thinking of You", path:"/app/thinking-of-you.html", kind:"collection", label:"Browse the sample Thinking of You collection" },
  encouragement:{ title:"Encouragement", path:"/app/anytime-hugs.html", kind:"collection", label:"Browse the sample Anytime HUGs collection" }
});

export function confirmationDrafts(record) {
  if (record?.status !== "not_submitted" || !/^DEMO-[A-F0-9]{12}$/.test(record.reference) ||
      !Object.hasOwn(bundles,record.packageId) || !Object.hasOwn(cards,record.cardId)) return null;
  const bundle = bundles[record.packageId];
  const card = cards[record.cardId];
  const isCollection = card.kind === "collection";
  return {
    sender:{
      state:"not_sent", subject:"[Test draft] Your HUGSLinks gift confirmation",
      body:[
        "Your Stripe test payment was verified for " + bundle + ".",
        "Rehearsal reference: " + record.reference + ".",
        "No payment was collected in live mode. No physical gift was ordered or shipped, and no message was sent to a recipient."
      ]
    },
    recipient:{
      state:"not_sent", subject:"[Test draft] A HUG from HUGSLinks",
      body:[
        isCollection ? "Here is a sample from our " + card.title + " gift-card pairing." :
          "A Winter HUG for You is ready to preview.",
        isCollection ? "The link opens a public sample collection, not a delivered or personalized card." :
          "The link opens the public sample card, not a personalized delivery link.",
        "This draft was not sent. No physical gift is on its way."
      ],
      link:{ path:card.path, kind:card.kind, label:card.label }
    }
  };
}

export function buildConfirmationSink(record) {
  if (record?.schema!==1 || record.status!=="draft_rehearsed_not_submitted" ||
      record.selection?.sku!=="warm-hug" || record.selection.cardId!=="winter-hug") return null;
  const drafts=confirmationDrafts({status:"not_submitted",reference:record.reference,
    packageId:record.selection.sku,cardId:record.selection.cardId});
  if (!drafts) return null;
  return {
    schema:1, mode:"sandbox_no_network", messagesSent:false,
    messages:{
      sender:{...drafts.sender,subject:"[Sandbox] Your HUGSLinks gift confirmation"},
      recipient:{...drafts.recipient,subject:"[Sandbox] A Winter HUG from HUGSLinks",
        body:[
          "A Winter HUG for You is ready to preview.",
          "The link opens the public sample card, not a personalized delivery.",
          "This test message was not sent. No physical gift is on its way."
        ]}
    }
  };
}

export function readConfirmationSink(record) {
  // Never return untrusted blob fields; reconstruct the canonical copy.
  const expected=buildConfirmationSink(record);
  return expected && isDeepStrictEqual(record.confirmationSink,expected) ? expected : null;
}
