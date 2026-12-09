/**
 * Inactive draft. Not imported by checkout, webhooks, My Cards, or email.
 * All arguments must come from server-side verification, never a browser body.
 * These rules do not issue membership or change order records.
 */
export const CLUB_CARD = Object.freeze({
  id: "club-card-3333",
  name: "HUGSLinks 3,333 Club Card",
  termsVersion: "club-card-3333-v1",
  capacity: 3333,
});

export const ORIGINAL_FOUNDERS = Object.freeze({
  id: "original-333-founders",
  name: "HUGSLinks Original 333 Founders",
  capacity: 333,
});

const accountKey = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const liveCheckout = value => typeof value === "string" && /^cs_live_[A-Za-z0-9]{1,250}$/.test(value);
const positiveCents = value => Number.isSafeInteger(value) && value > 0 && value <= 2147483647;

/**
 * Test artifacts may exist in a separate owner audit area but never in the
 * member's paid order records. Requires positively verified Stripe live
 * provenance and an explicit non-admin-test classification. Order retrieval
 * must separately authenticate the account or existing private order claim.
 * Refunds do not erase real purchases from order history.
 */
export function isMemberPurchaseOrder(order) {
  return order?.liveMode === true && order.ownerTest === false &&
    liveCheckout(order.checkoutSessionId);
}

/**
 * founderRecord must be resolved from verified original Founder records or a
 * provenance-preserving import, not the unified number, tier label, or purchase.
 * Resolve original private card tokens with the existing trusted lookup before
 * applying this check; retain token-only members even without a verified email.
 */
export function originalFounderStatus(founderRecord) {
  if (founderRecord?.source !== "verified-original-founder-roster" ||
      !Number.isInteger(founderRecord.number) ||
      founderRecord.number < 1 || founderRecord.number > ORIGINAL_FOUNDERS.capacity) {
    return { eligible: false };
  }
  return { eligible: true, program: ORIGINAL_FOUNDERS.id, number: founderRecord.number };
}

/**
 * verifiedPurchase: product-resolved server proof from the verified checkout
 * and retained payment, with a key from the authenticated My Cards account.
 * recordedConsent: affirmative opt-in stored server-side before payment, bound
 * to that checkout, that account and the exact Club terms. The prior VIP terms
 * are not Club consent. Receipt/contact/recipient emails are not account proof.
 */
export function clubCardEligibility({ verifiedPurchase: p, recordedConsent: c } = {}) {
  const ineligible = reason => ({ eligible: false, reason });
  if (!p || p.productClass !== "digital-hugs-card") {
    return ineligible("not_a_qualifying_digital_card");
  }
  if (!isMemberPurchaseOrder(p) ||
      p.paymentStatus !== "paid" || p.paymentRetained !== true ||
      p.currency !== "usd" || !positiveCents(p.paidCardCents)) {
    return ineligible("not_a_verified_live_paid_card");
  }
  if (p.accountVerified !== true || !accountKey(p.accountKey)) {
    return ineligible("verified_buyer_account_required");
  }
  if (c?.accepted !== true || c.termsVersion !== CLUB_CARD.termsVersion ||
      c.accountKey !== p.accountKey || c.checkoutSessionId !== p.checkoutSessionId) {
    return ineligible("separate_club_terms_required");
  }
  return {
    eligible: true,
    program: CLUB_CARD.id,
    accountKey: p.accountKey,
    checkoutSessionId: p.checkoutSessionId,
  };
}
