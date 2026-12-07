import { configuration, json, boundedBody, stripeClient, quote, sessionParams, selectedGift, issueReceipt, receiptKey, receiptPattern, webhookSecretPattern, rehearsalStore, publicRehearsal, LIVE_MODES_BLOCKED } from './_gift-stack/stripe.mjs';
import { issueRecipientPreview } from './_gift-stack/recipient-preview.mjs';

export function makeCheckout({env=process.env, client=stripeClient,store=rehearsalStore,now=Date.now}={}) {
  return async (req, context) => {
    if (req.method !== 'POST') return json(405, {error:'method_not_allowed'});
    const config = configuration(req,context,env);
    if (!config) return json(503,{error:'stripe_sandbox_unavailable',...LIVE_MODES_BLOCKED});
    if (req.headers.get('origin') !== config.origin) return json(403,{error:'same_origin_required'});
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') ?? ''))
      return json(415,{error:'json_required'});
    let body;
    try { body = JSON.parse((await boundedBody(req,1024)).toString('utf8')); }
    catch { return json(400,{error:'invalid_payload'}); }
    if (!body || Array.isArray(body) || typeof body!=='object')
      return json(400,{error:'invalid_payload'});
    if (Object.hasOwn(body,'receipt')) {
      if (Object.keys(body).length!==1 || typeof body.receipt!=='string' || !receiptPattern.test(body.receipt))
        return json(400,{error:'invalid_receipt'});
      try {
        const blobKey=receiptKey(config.origin,body.receipt);
        const saved=await (await store()).get(blobKey,{type:'json'});
        if (!saved) return json(202,{...LIVE_MODES_BLOCKED,state:'awaiting_verified_payment'});
        if (saved.schema!==1 || saved.status!=='draft_rehearsed_not_submitted') throw new Error('invalid_record');
        const recipientPreview=issueRecipientPreview(config,blobKey,saved,now());
        return json(200,{...LIVE_MODES_BLOCKED,...publicRehearsal(saved),...(recipientPreview?{recipientPreview}:{})});
      } catch { return json(503,{error:'rehearsal_status_unavailable',...LIVE_MODES_BLOCKED}); }
    }
    if (typeof body.sku!=='string' ||
        Object.keys(body).some(k=>!['sku','attemptId','size','phoneModel','cardId'].includes(k)) ||
        (body.attemptId!==undefined && (typeof body.attemptId!=='string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.attemptId))))
      return json(400,{error:'synthetic_sku_only'});
    const fixture = quote(body.sku);
    if (!fixture) return json(400,{error:'unknown_sku'});
    if (!webhookSecretPattern.test(config.webhookSecret ?? '')) return json(503,{error:'stripe_sandbox_webhook_unavailable',...LIVE_MODES_BLOCKED});
    const selection=selectedGift(body.sku,body);
    if (!selection) return json(422,{error:'supplier_variant_unavailable',...LIVE_MODES_BLOCKED});
    const receipt=issueReceipt(config,selection,body.attemptId);
    try {
      const stripe = await client(config.key);
      const key=body.attemptId ? 'gift-rehearsal-v1-'+receipt : undefined;
      const result = await stripe.checkout.sessions.create(sessionParams(body.sku,fixture,config.origin,body.attemptId,{receipt,selection}),
        key ? {idempotencyKey:key} : undefined);
      const url = new URL(result.url);
      if (result.livemode !== false || url.origin !== 'https://checkout.stripe.com')
        return json(502,{error:'stripe_sandbox_session_not_verified'});
      return json(200,{...LIVE_MODES_BLOCKED,url:url.href,receipt,currency:'usd',shipping:'sample',tax:'sample'});
    } catch { return json(502,{error:'stripe_sandbox_checkout_error',...LIVE_MODES_BLOCKED}); }
  };
}
export default makeCheckout();
