import { createHash } from 'node:crypto';
import { lineDetail, makeCards, safeCart, RETAIL_CENTS } from '../../app/hugs-bundle-model.mjs';
import { catalogPayload } from './master-card-catalog.mjs';
import { printfulShippingInput, quoteMappedPrintfulBundle } from './hugs-bundle-shipping.mjs';

const MAX_QUOTE_MS = 15 * 60 * 1000;
// Owner-approved treatment for a separately priced, digitally delivered card.
// This is a line-level choice; it must not be applied to the entire order.
export const BUNDLE_DIGITAL_CARD_TAX_CODE = 'txcd_00000000';
const isCents = n => Number.isSafeInteger(n) && n >= 0;
const fail = code => { throw Object.assign(new Error(code), { code }); };
const taxCode = code => typeof code === 'string' && /^txcd_[0-9]{8}$/.test(code);
const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
function destinationKey(destination) {
  return JSON.stringify(['country_code','state_code','zip','city','address1','address2'].map(key => normalize(destination[key])));
}
function quoteKey({ lines, recipient }) {
  const rows = lines.map(({variantId, quantity}) => [variantId, quantity])
    .sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256').update(JSON.stringify([rows,destinationKey(recipient)])).digest('hex');
}

// Called only with server-owned outputs. The map/rate adapter must attach its
// request fingerprint, not accept a rate or fingerprint from the buyer.
export function bundleQuoteRequest(cart, destination, now = Date.now()) {
  const cards = makeCards(catalogPayload(now).cards);
  const clean = safeCart(cart, cards);
  const card = clean?.cardId === null ? null : cards.get(clean?.cardId);
  if (!clean || (clean.cardId !== null && (!card || !isCents(card.price))) || !clean.lines.length || clean.lines.length !== cart.lines.length ||
      clean.lines.some((line, index) => line.variantId !== cart.lines[index]?.variantId ||
                                       line.quantity !== cart.lines[index]?.quantity)) fail('INVALID_CART');
  const {recipient} = printfulShippingInput({lines:clean.lines,destination});
  return {
    requestKey:quoteKey({lines:clean.lines,recipient}), recipient, card,
    lines:clean.lines.map(row => {
      const {product, variant} = lineDetail(row);
      return {...row, unitAmount:RETAIL_CENTS[product.id], productId:product.id,
        title:[product.title,variant.color,variant.size].join(' / ')};
    })
  };
}

export async function getBundlePaymentDraft({cart,destination,quote,checkCard,cardTaxCode=BUNDLE_DIGITAL_CARD_TAX_CODE,now=Date.now()} = {}) {
  const draft = bundleQuoteRequest(cart,destination,now);
  if (typeof quote !== 'function' || (draft.card && typeof checkCard !== 'function')) fail('PAYMENT_NOT_CONFIGURED');
  // A priced catalog entry alone does not guarantee paid delivery exists for it.
  if (draft.card && !(await checkCard(draft.card.id))) fail('CARD_DELIVERY_UNAVAILABLE');
  if (draft.card?.price > 0 && !taxCode(cardTaxCode)) fail('CARD_TAX_CLASSIFICATION_REQUIRED');
  const rate = await quote({lines:draft.lines.map(({variantId,quantity}) => ({variantId,quantity})),
    destination:draft.recipient,requestKey:draft.requestKey});
  if (!rate || rate.requestKey !== draft.requestKey || rate.source !== 'printful-rates' ||
      rate.method !== 'STANDARD' || rate.currency !== 'USD' || !isCents(rate.shippingCents) || !rate.shippingCents ||
      !Number.isSafeInteger(rate.quotedAt) || rate.quotedAt < now - MAX_QUOTE_MS || rate.quotedAt > now + 60_000)
    fail('UNVERIFIED_SHIPPING');
  const lines = draft.lines.map(({productId, ...row}) => ({
    ...row, taxCode:['noodle-tee','golden-new-york-hoodie','my-own-bread-hoodie'].includes(productId) ? 'txcd_30011000' : ['hugs-heart-snapback','golden-ny-snapback'].includes(productId) ? 'txcd_30060006' : 'txcd_99999999'
  }));
  if (draft.card?.price > 0) lines.push({title:draft.card.title + ' (digital card)',
    quantity:1,unitAmount:draft.card.price,taxCode:cardTaxCode});
  return {cardId:draft.card?.id ?? null,lines,currency:'usd',destination:draft.recipient,
    subtotalCents:lines.reduce((cents,{unitAmount,quantity}) => cents + unitAmount*quantity,0),
    shippingCents:rate.shippingCents,shippingTaxCode:'txcd_92010001',
    expiresAt:rate.quotedAt+MAX_QUOTE_MS};
}

// The live supplier adapter is still quote-only. No order or payment API
// is reachable here. Bind the checked result to the exact server request.
export function bindBundlePrintfulQuote(config, clock = Date.now) {
  return async ({ lines, destination, requestKey }) => {
    const {recipient} = printfulShippingInput({lines,destination});
    if (requestKey !== quoteKey({lines,recipient})) fail('UNVERIFIED_SHIPPING');
    const rate = await quoteMappedPrintfulBundle({lines,destination:recipient},config);
    return {...rate,requestKey,quotedAt:clock()};
  };
}
