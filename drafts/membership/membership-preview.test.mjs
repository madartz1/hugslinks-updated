import test from "node:test";
import assert from "node:assert/strict";
import { describeNewMemberCard, renderNewMemberCardSvg, firstPurchaseEligibility, isMemberPurchaseOrder } from "./club-card-eligibility.mjs";
import { signWebsiteOrderBinding, fromVerifiedStripePayment, canClaimAward } from "./stripe-first-purchase-proof.mjs";

const secret = "fixture-only-secret-no-provider-connection";
const buyerKey = "a".repeat(64);
const binding = { checkoutSessionId: "cs_live_SyntheticPreview123", orderRef: "site:preview:order1", buyerKey, paidCents: 2999,
  currency: "usd", consentAt: 1700000000, ageEligible: true, accepted: true };
const signedBinding = { value: binding, signature: signWebsiteOrderBinding(secret, binding) };
const event = { id: "evt_Fixture123", livemode: true, type: "checkout.session.completed", created: 1700000020,
  data: { object: { object: "checkout.session", id: binding.checkoutSessionId, livemode: true, mode: "payment",
    status: "complete", payment_status: "paid", client_reference_id: binding.orderRef, amount_total: binding.paidCents,
    currency: "usd", payment_intent: "pi_Fixture123", created: 1700000005 } } };
const intent = { id: "pi_Fixture123", livemode: true, status: "succeeded", currency: "usd",
  amount_received: binding.paidCents, latest_charge: "ch_Fixture123" };
const charge = { id: "ch_Fixture123", livemode: true, payment_intent: intent.id, currency: "usd",
  amount_captured: binding.paidCents, captured: true, paid: true, refunded: false, amount_refunded: 0, disputed: false };
const valid = { secret, signedBinding, event, intent, charge };

test("buyer 3 sees a numeric 3 in upper-left of the Founder design", () => {
  assert.equal(describeNewMemberCard(3).title, "Founding Member");
  assert.match(renderNewMemberCardSvg(3), /<text x="40" y="83"[^>]*>3<\/text>/);
});
test("333 and 334 use distinct designs", () => {
  assert.equal(describeNewMemberCard(333).title, "Founding Member");
  assert.equal(describeNewMemberCard(334).title, "Club Member");
  assert.notEqual(describeNewMemberCard(333).art, describeNewMemberCard(334).art);
  assert.match(renderNewMemberCardSvg(334), /<text x="40" y="83"[^>]*>334<\/text>/);
});
test("3333 is the last Club card", () => {
  assert.equal(describeNewMemberCard(3333).title, "Club Member");
  assert.equal(describeNewMemberCard(3334), null);
  assert.equal(describeNewMemberCard(0), null);
  assert.equal(describeNewMemberCard("3"), null);
});
test("verified website purchase need not be a greeting card", () => {
  assert.deepEqual(fromVerifiedStripePayment(valid), {buyerKey, checkoutSessionId: binding.checkoutSessionId});
});
test("a refunded, disputed, or amount-mismatched payment does not qualify", () => {
  for (const change of [{refunded:true}, {disputed:true}, {amount_captured:2998}])
    assert.equal(fromVerifiedStripePayment({...valid,charge:{...charge,...change}}),null);
});
test("Stripe sandbox and admin test events do not qualify", () => {
  assert.equal(fromVerifiedStripePayment({...valid,event:{...event,livemode:false}}),null);
  assert.equal(fromVerifiedStripePayment({...valid,event:{...event,data:{object:{...event.data.object,metadata:{owner_test:"1"}}}}}),null);
  assert.equal(isMemberPurchaseOrder({liveMode:false,ownerTest:true,checkoutSessionId:"cs_test_Synthetic123"}),false);
});
test("amount or buyer tampering cannot reuse stored consent", () => {
  assert.equal(fromVerifiedStripePayment({...valid,signedBinding:{...signedBinding,value:{...binding,paidCents:1}}}),null);
  assert.equal(fromVerifiedStripePayment({...valid,signedBinding:{...signedBinding,value:{...binding,buyerKey:"b".repeat(64)}}}),null);
  assert.equal(signWebsiteOrderBinding(secret,{...binding,ageEligible:false}),null);
});
test("a paid award belongs only to the same verified account", () => {
  assert.equal(canClaimAward(buyerKey,{buyerKey}),true);
  assert.equal(canClaimAward("b".repeat(64),{buyerKey}),false);
  assert.equal(firstPurchaseEligibility().eligible,false);
});
