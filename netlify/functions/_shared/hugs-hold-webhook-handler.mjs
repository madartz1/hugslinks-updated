const site = '87e6d732-ba69-413e-a912-35550c6e5106';
const origin = 'https://hugslinks.com';
const limit = 256 * 1024;
const reply = (status, body) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function raw(req) {
  if(!req.body || Number(req.headers.get('content-length')) > limit) throw Error('invalid body');
  const reader = req.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for(;;){
      const {done,value} = await reader.read();
      if(done) return Buffer.concat(chunks,size);
      size += value.byteLength;
      if(size > limit){await reader.cancel();throw Error('invalid body');}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
}

export function makeComfortWebhook({env=process.env, createStripe, handleVerifiedEvent}){
  return async (req, context) => {
    const key = env.HUGS_HOLD_STRIPE_LIVE_KEY;
    const secret = env.HUGS_HOLD_STRIPE_WEBHOOK_SECRET;
    if(env.HUGS_HOLD_PAYMENT_HANDOFF_ENABLED !== 'true' || context?.site?.id !== site
      || context?.deploy?.context !== 'production' || new URL(req.url).origin !== origin
      || !/^rk_live_[A-Za-z0-9]+$/.test(key ?? '') || !/^whsec_[A-Za-z0-9]+$/.test(secret ?? ''))
      return reply(404,{error:'unavailable'});
    if(req.method !== 'POST') return reply(405,{error:'post_required'});
    const signature = req.headers.get('stripe-signature');
    if(!signature) return reply(400,{error:'signature_required'});
    let event,stripe;
    try {
      stripe = createStripe(key);
      event = stripe.webhooks.constructEvent(await raw(req),signature,secret);
    } catch {return reply(400,{error:'invalid_event'});}
    try {
      const outcome = await handleVerifiedEvent(event,stripe);
      if(outcome === 'retry' || outcome === 'review') return reply(503,{error:'payment_reconciliation_required'});
      return reply(200,{received:true});
    } catch {return reply(503,{error:'payment_processing_unavailable'});}
  };
}
