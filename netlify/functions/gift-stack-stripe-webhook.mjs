import { configuration, json, boundedBody, stripeClient, classifyEvent, LIVE_MODES_BLOCKED } from './_gift-stack-stripe.mjs';

export function makeWebhook({env=process.env, client=stripeClient}={}) {
  return async (req,context) => {
    if (req.method !== 'POST') return json(405,{error:'method_not_allowed'});
    const config = configuration(req,context,env);
    if (!config || !/^whsec_[A-Za-z0-9]+$/.test(config.webhookSecret ?? ''))
      return json(503,{error:'stripe_sandbox_webhook_unavailable',...LIVE_MODES_BLOCKED});
    const sig = req.headers.get('stripe-signature');
    if (!sig) return json(400,{error:'signature_required'});
    let event;
    try {
      const raw = await boundedBody(req,128*1024);
      const stripe = await client(config.key);
      event = stripe.webhooks.constructEvent(raw,sig,config.webhookSecret,300);
    } catch { return json(400,{error:'unverified_event'}); }
    const outcome = classifyEvent(event,config.origin);
    if (outcome.rejected) return json(400,{error:'not_a_verified_gift_stack_sandbox_event',...LIVE_MODES_BLOCKED});
    return json(200,{...LIVE_MODES_BLOCKED,...outcome});
  };
}
export default makeWebhook();
