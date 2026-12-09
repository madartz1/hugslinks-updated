/**
 * Inactive draft. Do not import this into live checkout or order history.
 * Every claim below must be derived from authenticated server-side records.
 */
export const FOUNDER_LIMIT = 333;
export const FOUNDER_CARD = "founding-member";
export const CLUB_CARD = "club-member";
const isKey = v => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const isCheckout = v => typeof v === "string" && /^cs_live_[A-Za-z0-9]{1,250}$/.test(v);
const positiveCents = v => Number.isSafeInteger(v) && v > 0 && v <= 2147483647;

export function isMemberPurchaseOrder(order) {
  return order?.liveMode === true && order.ownerTest === false &&
    order.channel === "hugslinks-website" && order.paymentEvidenceVerified === true &&
    isCheckout(order.checkoutSessionId);
}

/**
 * Products are intentionally NOT filtered. Membership is based on the buyer's
 * first qualifying paid website order, not the purchased product.
 * verifiedBuyerKey may be an account identity or a securely verified buyer
 * identity from checkout. For the latter only release the card to the same
 * buyer after verified My Cards sign-in/claim; never use a recipient email.
 */
export function firstPurchaseEligibility({ order, verifiedBuyerKey, consent } = {}) {
  if (!isMemberPurchaseOrder(order) || order.paymentStatus !== "paid" ||
      order.paymentRetained !== true || !positiveCents(order.paidCents)) {
    return { eligible: false, reason: "not_a_verified_paid_website_order" };
  }
  if (!isKey(verifiedBuyerKey) || order.buyerKey !== verifiedBuyerKey) {
    return { eligible: false, reason: "verified_buyer_required" };
  }
  if (consent?.accepted !== true || consent?.ageEligible !== true ||
      consent?.buyerKey !== verifiedBuyerKey || consent?.checkoutSessionId !== order.checkoutSessionId ||
      consent?.termsVersion !== "hugslinks-first-purchase-v1") {
    return { eligible: false, reason: "membership_consent_required" };
  }
  return { eligible: true, buyerKey: verifiedBuyerKey, checkoutSessionId: order.checkoutSessionId };
}

/** Use an authoritative issued number, never an order number or client input.
 *  Final number remains an explicit cutoff choice. Existing credentials are
 *  resolved by verified preserved records, never by restyling these ranges.
 */
export function describeNewMemberCard(number, { lastNumber } = {}) {
  if (!Number.isSafeInteger(lastNumber) || lastNumber <= FOUNDER_LIMIT ||
      !Number.isSafeInteger(number) || number < 1 || number > lastNumber) return null;
  return number <= FOUNDER_LIMIT
    ? { number, tier: FOUNDER_CARD, title: "Founding Member", art: "navy-gold" }
    : { number, tier: CLUB_CARD, title: "Club Member", art: "navy-blue" };
}

/** Draft artwork preview. Inputs are normalized by describeNewMemberCard. */
export function renderNewMemberCardSvg(number, limits) {
  const card = describeNewMemberCard(number, limits);
  if (!card) return null;
  const founding = card.tier === FOUNDER_CARD;
  const accent = founding ? "#f2ca75" : "#6ce2ff";
  const panel = founding ? "#182441" : "#102e53";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" role="img" aria-label="HUGSLinks ${card.title}, number ${card.number}">
  <rect x="3" y="3" width="634" height="394" rx="34" fill="${panel}" stroke="${accent}" stroke-width="5"/>
  <path d="M435 155l76-73 76 73v110H435z" fill="none" stroke="${accent}" stroke-width="7"/>
  <path d="M511 232c-10-15-36-24-36-45 0-22 25-29 36-10 11-19 36-12 36 10 0 21-26 30-36 45z" fill="${accent}"/>
  <text x="40" y="83" fill="${accent}" font-family="system-ui,sans-serif" font-size="43" font-weight="800">${card.number}</text>
  <text x="40" y="203" fill="#fff" font-family="system-ui,sans-serif" font-size="36" font-weight="750">HUGSLinks</text>
  <text x="40" y="259" fill="${accent}" font-family="system-ui,sans-serif" font-size="33" font-weight="700">${card.title}</text>
  <text x="40" y="347" fill="#fff" font-family="system-ui,sans-serif" font-size="20">Give a Hug. Get a Hug.</text></svg>`;
}
