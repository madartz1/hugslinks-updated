import {AUTOMATIC_ORIGIN} from './_gift-stack/automatic-handoff.mjs';
import { configuration, json, boundedBody, stripeClient, classifyEvent, recordRehearsal, rehearsalStore, webhookSecretPattern, LIVE_MODES_BLOCKED } from './_gift-stack/stripe.mjs';

export function makeWebhook({env=process.env, client=stripeClient, store=rehearsalStore, now=Date.now}={}) {
  return async (req,context) => {
    if (req.method !== 'POST') return json(405,{error:'method_not_allowed'});
    const config = configuration(req,context,env);
    if (!config || !webhookSecretPattern.test(config.webhookSecret ?? ''))
      return json(503,{error:'stripe_sandbox_webhook_unavailable',...LIVE_MODES_BLOCKED});
    const sig = req.headers.get('stripe-signature');
    if (!sig) return json(400,{error:'signature_required'});
    let event;
    try {
      const raw = await boundedBody(req,128*1024);
      const stripe = await client(config.key);
      event = stripe.webhooks.constructEvent(raw,sig,config.webhookSecret,300);
    } catch { return json(400,{error:'unverified_event'}); }
    const {rehearsal,...outcome} = classifyEvent(event,config.origin);
    if (outcome.rejected) return json(400,{error:'not_a_verified_gift_stack_sandbox_event',...LIVE_MODES_BLOCKED});
    if (rehearsal) {
      try {
        const allowAutomatic=context?.deploy?.context==="deploy-preview"&&config.origin===AUTOMATIC_ORIGIN;
        const recorded = await recordRehearsal(await store(),config.origin,rehearsal,now,{allowAutomatic});
        return json(200,{...LIVE_MODES_BLOCKED,...outcome,fulfillment:recorded});
      } catch {
        // Retry the verified event on a transient persistence failure.
        return json(503,{error:'rehearsal_persistence_failed',...LIVE_MODES_BLOCKED});
      }
    }
    return json(200,{...LIVE_MODES_BLOCKED,...outcome});
  };
}
export default makeWebhook();
