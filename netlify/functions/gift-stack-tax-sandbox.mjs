import { boundedBody, configuration, json, quote, stripeClient } from './_gift-stack/stripe.mjs';

// Public civic/commercial locations, not customer addresses. No browser-supplied address is accepted.
const regions=Object.freeze({
  ny:{label:'New York, NY 10018',address:{line1:'476 5th Avenue',city:'New York',state:'NY',postal_code:'10018',country:'US'}},
  wa:{label:'Seattle, WA 98104',address:{line1:'920 5th Ave',city:'Seattle',state:'WA',postal_code:'98104',country:'US'}},
});
// Single physical products only: the bundled art/card's separate tax classification isn't established.
const merchandiseCodes=Object.freeze({'little-hug':'txcd_99999999','wear-a-hug':'txcd_30011000'});
const flags=Object.freeze({mode:'stripe_tax_sandbox',sampleOnly:true,checkoutChanged:false,chargeCreated:false,taxTransactionCreated:false});
const reply=(code,status,extra={})=>json(code,{...flags,status,...extra});
const integer=(value,max)=>Number.isSafeInteger(value) && value>=0 && value<=max;
function verifyQuote(calculation,subtotal,currency) {
  const tax=calculation?.tax_amount_exclusive;
  const breakdown=calculation?.tax_breakdown;
  if (calculation?.livemode!==false || calculation.currency!==currency ||
      calculation.tax_amount_inclusive!==0 || !integer(tax,subtotal) ||
      calculation.amount_total!==subtotal+tax || !Array.isArray(breakdown) || !breakdown.length ||
      breakdown.some(part=>part?.inclusive!==false || !integer(part.amount,tax) ||
        typeof part.taxability_reason!=='string' || !/^[a-z_]{1,80}$/.test(part.taxability_reason)) ||
      breakdown.reduce((sum,part)=>sum+part.amount,0)!==tax) return null;
  const reasons=[...new Set(breakdown.map(part=>part.taxability_reason))];
  if (reasons.some(reason=>['not_collecting','not_supported','product_type_not_supported','unknown'].includes(reason))) return null;
  return {tax,reasons};
}
export function makeTaxSandbox({env=process.env,client=stripeClient}={}) {
  return async (req,context)=>{
    if (req.method!=='POST') return reply(405,'method_not_allowed');
    const config=configuration(req,context,env);
    if (!config) return reply(503,'stripe_sandbox_unavailable');
    if (req.headers.get('origin')!==config.origin) return reply(403,'same_origin_required');
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??'')) return reply(415,'json_required');
    let body;
    try { body=JSON.parse((await boundedBody(req,256)).toString('utf8')); }
    catch { return reply(400,'invalid_sample'); }
    if (!body || Array.isArray(body) || Object.keys(body).length!==2 ||
        typeof body.sku!=='string' || typeof body.region!=='string' ||
        !Object.hasOwn(merchandiseCodes,body.sku) || !Object.hasOwn(regions,body.region)) return reply(422,'sample_unavailable');
    const sample=regions[body.region], fixture=quote(body.sku);
    const merchandiseCents=fixture.merchandise,shippingCents=fixture.shipping;
    try {
      const stripe=await client(config.key);
      const settings=await stripe.tax.settings.retrieve();
      if (settings?.livemode!==false) return reply(502,'tax_result_unverified');
      if (settings.status!=='active') return reply(409,'tax_settings_pending');
      const regs=await stripe.tax.registrations.list({status:'active',limit:100});
      if (!Array.isArray(regs?.data) || regs.data.some(r=>r?.livemode!==false)) return reply(502,'tax_result_unverified');
      const matching=regs.data.some(r=>r.status==='active' && r.country==='US' &&
        r.country_options?.us?.state===sample.address.state);
      if (!matching) return reply(409,regs.has_more?'sandbox_registration_unverified':'sandbox_registration_missing',{location:sample.label});
      const currency='usd';
      const calculation=await stripe.tax.calculations.create({
        currency,
        customer_details:{address_source:'shipping',address:sample.address},
        line_items:[{reference:body.sku,amount:merchandiseCents,quantity:1,
          tax_behavior:'exclusive',tax_code:merchandiseCodes[body.sku]}],
        shipping_cost:{amount:shippingCents,tax_behavior:'exclusive',tax_code:'txcd_92010001'}
      });
      const verified=verifyQuote(calculation,merchandiseCents+shippingCents,currency);
      if (!verified) return reply(409,'tax_result_unverified',{location:sample.label});
      return reply(200,'sandbox_calculated',{location:sample.label,currency,merchandiseCents,shippingCents,
        taxCents:verified.tax,totalCents:calculation.amount_total,taxabilityReasons:verified.reasons});
    } catch (error) {
      if (error?.statusCode===401 || error?.statusCode===403 || error?.type==='StripePermissionError')
        return reply(503,'tax_scope_unavailable');
      return reply(503,'tax_service_unavailable');
    }
  };
}
export default makeTaxSandbox();
