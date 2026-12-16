import { randomBytes } from 'node:crypto';
import { getBundlePaymentDraft } from './hugs-bundle-payment-readiness.mjs';
import { printfulShippingInput } from './hugs-bundle-shipping.mjs';

const refPattern = /^hgb_[a-f0-9]{32}$/;
const fail = code => { throw Object.assign(new Error(code), {code}); };
const safeInt = n => Number.isSafeInteger(n) && n > 0;
const normal = x => String(x ?? '').trim().replace(/\s+/g,' ').toUpperCase();
const sessionPattern = (live, id) => typeof id === 'string' &&
  new RegExp('^cs_' + (live ? 'live' : 'test') + '_[A-Za-z0-9]{6,150}$').test(id);
const shipKeys = ['country_code','state_code','zip','city','address1','address2'];

function stripeShipping(shipping, order) {
  if (!shipping || typeof shipping.name !== 'string' ||
      shipping.name.trim().length < 1 || shipping.name.trim().length > 120 ||
      /[\x00-\x1f\x7f]/.test(shipping.name)) fail('INVALID_SHIPPING_NAME');
  const {address}=shipping;
  const {recipient}=printfulShippingInput({lines:order.lines,destination:{
    country_code:address?.country,state_code:address?.state,zip:address?.postal_code,city:address?.city,
    address1:address?.line1,address2:address?.line2}});
  if (!shipKeys.every(key=>normal(recipient[key])===normal(order.destination[key]))) fail('NEW_SHIPPING_QUOTE_REQUIRED');
  return {name:shipping.name.trim(),address:{country:recipient.country_code,state:recipient.state_code,
    postal_code:recipient.zip,city:recipient.city,line1:recipient.address1,line2:recipient.address2??''}};
}

// Create session parameters compatible with the live draft-handoff schema.
// All purchase data is pinned in the server-side order before handing the
// client a secret. No payment methods, amounts or tax selections from the UI.
export async function prepareBundleStripeSession({cart,destination,quote,checkCard,estimateSupplier,
  now=Date.now(),ref='hgb_'+randomBytes(16).toString('hex')}={}) {
  if (!refPattern.test(ref) || typeof estimateSupplier !== 'function') fail('CHECKOUT_NOT_CONFIGURED');
  const priced = await getBundlePaymentDraft({cart,destination,quote,checkCard,now});
  const lines = priced.lines.filter(l=>l.variantId).map(({variantId,quantity})=>({variantId,quantity}));
  const supplier = await estimateSupplier({lines,destination:priced.destination,method:'STANDARD'});
  // Printful's displayed rate and its store-specific order estimate can differ.
  // Quote availability first, then charge the exact estimated supplier shipping
  // for this same Standard service, address, quantities and verified variants.
  if (supplier?.currency !== 'USD' || !safeInt(supplier.shippingCents) ||
      !safeInt(supplier.totalCents) || supplier.shippingCents >= supplier.totalCents)
    fail('SUPPLIER_ESTIMATE_INVALID');
  const shippingCents = supplier.shippingCents;
  const grossBeforeTax = priced.subtotalCents + shippingCents;
  // Set aside the digital-card revenue and use a conservative payment-fee reserve.
  const cardAmount = priced.lines.find(l=>!l.variantId)?.unitAmount??0;
  const feeReserve = Math.ceil((grossBeforeTax + Math.ceil(grossBeforeTax * .15)) * .04)+50;
  const cushion = Math.max(100,Math.ceil(grossBeforeTax*.05));
  if (supplier.totalCents > grossBeforeTax-cardAmount-feeReserve-cushion) fail('SUPPLIER_MARGIN_TOO_LOW');
  const expiresAt=Math.floor(now/1000)+31*60;
  const order={id:ref,lines,destination:priced.destination,shippingCents,
    maxSupplierCents:grossBeforeTax-cardAmount-feeReserve-cushion,
    card:priced.cardId === null ? null : {sku:'card:'+priced.cardId,unit:cardAmount},quoteValidUntil:priced.expiresAt,expiresAt};
  const params={
    mode:'payment',ui_mode:'elements',client_reference_id:ref,
    integration_identifier:'hugslinks-merch-kjcmrpng',
    return_url:priced.cardId === null
      ? 'https://hugslinks.com/app/shop-mugs.html?result=return'
      : 'https://hugslinks.com/app/hugs-bundles.html?result=checkout',
    automatic_tax:{enabled:true},
    permissions:{update_shipping_details:'server_only'},
    shipping_address_collection:{allowed_countries:['US']},
    expires_at:expiresAt,allow_promotion_codes:false,
    metadata:{hugslinks_source:'bundle_checkout'},
    line_items:priced.lines.map(l=>({quantity:l.quantity,price_data:{currency:'usd',
      unit_amount:l.unitAmount,tax_behavior:'exclusive',
      product_data:{name:l.title,tax_code:l.taxCode,metadata:{hugslinks_sku:l.variantId??order.card.sku}}}})),
    shipping_options:[{shipping_rate_data:{display_name:'Standard U.S. shipping',type:'fixed_amount',
      fixed_amount:{currency:'usd',amount:shippingCents},tax_behavior:'exclusive',tax_code:priced.shippingTaxCode}}]
  };
  return {params,order};
}

// Dependencies accept only server-authenticated callers. Injected operations
// let rehearsals use in-memory storage and a fake Stripe client.
export async function startBundleStripeSession({prepared,stripe,saveOrder,finalize,live=false}) {
  if (!stripe?.checkout?.sessions || typeof saveOrder!=='function') fail('CHECKOUT_NOT_CONFIGURED');
  const {order,params}=prepared;
  const session=await stripe.checkout.sessions.create(params,{idempotencyKey:'hugs-bundle-start-'+order.id});
  if (session?.livemode!==live || !sessionPattern(live,session.id)) fail('CHECKOUT_SESSION_UNVERIFIED');
  try {
    if (session.client_reference_id!==order.id || session.payment_status!=='unpaid' ||
        session.status!=='open' || session.mode!=='payment' || session.currency!=='usd' ||
        session.metadata?.hugslinks_source!=='bundle_checkout' || session.automatic_tax?.enabled!==true ||
        typeof session.client_secret!=='string' || !session.client_secret.startsWith(session.id+'_secret_'))
      fail('CHECKOUT_SESSION_UNVERIFIED');
    await saveOrder({...order,sessionId:session.id});
    if (finalize) await finalize(session,{...order,sessionId:session.id});
  } catch {
    // The client never receives the secret on a failed/ambiguous write.
    await stripe.checkout.sessions.expire(session.id).catch(()=>{});
    fail('CHECKOUT_ORDER_NOT_SAVED');
  }
  return {clientSecret:session.client_secret,sessionId:session.id};
}

export function prepareBundleShippingUpdate({order,session,shipping,now=Date.now(),live=false}) {
  if (!order || !refPattern.test(order.id) || !sessionPattern(live,session?.id) ||
      session.livemode!==live || session.status!=='open' || session.payment_status!=='unpaid' ||
      session.client_reference_id!==order.id || session.id!==order.sessionId ||
      session.metadata?.hugslinks_source!=='bundle_checkout' ||
      !safeInt(order.quoteValidUntil) || now>=order.quoteValidUntil) fail('NEW_SHIPPING_QUOTE_REQUIRED');
  return {collected_information:{shipping_details:stripeShipping(shipping,order)}};
}
