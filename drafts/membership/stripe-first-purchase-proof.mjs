/**
 * Inactive provider boundary for the first-purchase sequence.
 * No imports from live routes. No Stripe requests or email sending.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { firstPurchaseEligibility } from "./club-card-eligibility.mjs";

const TERMS = "hugslinks-first-purchase-v1";
const domain = "hugslinks:website:first-purchase:v1";
const key64 = /^[0-9a-f]{64}$/;
const orderRef = /^[a-zA-Z0-9:_-]{8,120}$/;
const validPositive = n => Number.isSafeInteger(n) && n > 0 && n <= 2147483647;
const id = (v, prefix) => typeof v === "string" && v.startsWith(prefix) && /^[a-zA-Z0-9_]{8,255}$/.test(v);
const buyerMatches = (a, b) => key64.test(a ?? "") && a === b;
const sign = (secret, proof) => createHmac("sha256", secret)
  .update(JSON.stringify([domain, TERMS, proof.checkoutSessionId, proof.orderRef, proof.buyerKey,
    proof.paidCents, proof.currency, proof.consentAt, proof.ageEligible, proof.accepted]))
  .digest("hex");

function bindingIsValid(binding) {
  return binding && id(binding.checkoutSessionId, "cs_live_") &&
    typeof binding.orderRef === "string" && orderRef.test(binding.orderRef) &&
    key64.test(binding.buyerKey ?? "") && validPositive(binding.paidCents) && binding.currency === "usd" &&
    Number.isSafeInteger(binding.consentAt) && binding.consentAt > 0 &&
    binding.ageEligible === true && binding.accepted === true;
}

/** At checkout creation, persist this from a trusted site order and My Cards consent.
 *  Persist only after Stripe assigned the specific session ID; do not put buyer data in URLs.
 */
export function signWebsiteOrderBinding(secret, binding) {
  if (typeof secret !== "string" || secret.length < 32 || !bindingIsValid(binding)) return null;
  return sign(secret, binding);
}

/**
 * event must come from the verified webhook signature and intent/charge from
 * the authenticated provider account. signedBinding must come from the
 * durable website order store, never front-end fields or raw receipt email.
 * site environments and keys are to be checked by the eventual live adapter.
 */
export function fromVerifiedStripePayment({ secret, signedBinding, event, intent, charge } = {}) {
  const binding = signedBinding?.value;
  const supplied = signedBinding?.signature;
  const signature = signWebsiteOrderBinding(secret, binding);
  if (!signature || typeof supplied !== "string" || !key64.test(supplied) ||
      !timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(signature, "hex"))) return null;
  if (event?.livemode !== true || !id(event.id, "evt_") ||
      !["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type) ||
      !Number.isSafeInteger(event.created)) return null;

  const s = event.data?.object;
  if (s?.id !== binding.checkoutSessionId || s?.object !== "checkout.session" || s.livemode !== true ||
      s.mode !== "payment" || s.status !== "complete" || s.payment_status !== "paid" ||
      s.client_reference_id !== binding.orderRef ||
      s.amount_total !== binding.paidCents || s.currency !== binding.currency ||
      !id(s.payment_intent, "pi_") || !Number.isSafeInteger(s.created) ||
      binding.consentAt > s.created || event.created < s.created ||
      (s.metadata?.owner_test && s.metadata.owner_test !== "0") ||
      (s.metadata?.test_mode && s.metadata.test_mode !== "0")) return null;

  if (intent?.id !== s.payment_intent || intent.livemode !== true || intent.status !== "succeeded" ||
      intent.currency !== binding.currency || intent.amount_received !== binding.paidCents ||
      !id(intent.latest_charge, "ch_") || charge?.id !== intent.latest_charge ||
      charge.livemode !== true || charge.payment_intent !== intent.id ||
      charge.currency !== binding.currency || charge.amount_captured !== binding.paidCents ||
      charge.captured !== true || charge.paid !== true || charge.refunded !== false ||
      !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 ||
      charge.amount_refunded >= binding.paidCents || charge.disputed !== false) return null;

  const decision = firstPurchaseEligibility({
    verifiedBuyerKey: binding.buyerKey,
    order: {
      buyerKey: binding.buyerKey, liveMode: true, ownerTest: false, channel: "hugslinks-website",
      paymentEvidenceVerified: true, checkoutSessionId: binding.checkoutSessionId,
      paymentStatus: "paid", paymentRetained: true, paidCents: binding.paidCents,
    },
    consent: {
      accepted: true, ageEligible: true, termsVersion: TERMS, buyerKey: binding.buyerKey,
      checkoutSessionId: binding.checkoutSessionId,
    },
  });
  return decision.eligible ? { buyerKey: binding.buyerKey, checkoutSessionId: binding.checkoutSessionId } : null;
}

/** Never release a paid award via an unverified email or another account. */
export function canClaimAward(verifiedMyCardsBuyerKey, storedAward) {
  return buyerMatches(verifiedMyCardsBuyerKey, storedAward?.buyerKey);
}
