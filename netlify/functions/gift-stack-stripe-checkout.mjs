import { configuration, json, boundedBody, stripeClient, quote, sessionParams, LIVE_MODES_BLOCKED } from './_gift-stack-stripe.mjs';

export function makeCheckout({env=process.env, client=stripeClient}={}) {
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
    if (!body || Array.isArray(body) || typeof body.sku!=='string' ||
        Object.keys(body).some(k=>!['sku','attemptId'].includes(k)) ||
        (body.attemptId!==undefined && !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.attemptId)))
      return json(400,{error:'synthetic_sku_only'});
    const fixture = quote(body.sku);
    if (!fixture) return json(400,{error:'unknown_sku'});
    try {
      const stripe = await client(config.key);
      const key = body.attemptId ? 'gift-preview-' + body.sku + '-' + body.attemptId : undefined;
      const result = await stripe.checkout.sessions.create(sessionParams(body.sku,fixture,config.origin,body.attemptId),
        key ? {idempotencyKey:key} : undefined);
      const url = new URL(result.url);
      if (result.livemode !== false || url.origin !== 'https://checkout.stripe.com')
        return json(502,{error:'stripe_sandbox_session_not_verified'});
      return json(200,{...LIVE_MODES_BLOCKED,url:url.href,currency:'usd',shipping:'sample',tax:'sample'});
    } catch { return json(502,{error:'stripe_sandbox_checkout_error',...LIVE_MODES_BLOCKED}); }
  };
}
export default makeCheckout();
