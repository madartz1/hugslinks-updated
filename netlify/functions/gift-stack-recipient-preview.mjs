import { boundedBody, configuration, rehearsalStore } from './_gift-stack/stripe.mjs';
import { openRecipientCapability, recipientCardDetails, RECIPIENT_PREVIEW_ORIGIN } from './_gift-stack/recipient-preview.mjs';

const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
const respond=(status,body)=>Response.json(body,{status,headers});
const missing=()=>respond(404,{error:'recipient_preview_unavailable'});

export function makeRecipientPreview({env=process.env,store=rehearsalStore,now=Date.now}={}) {
  return async (req,context)=>{
    if (req.method!=='POST') return missing();
    const config=configuration(req,context,env);
    if (config?.origin!==RECIPIENT_PREVIEW_ORIGIN || req.headers.get('origin')!==config.origin ||
        !/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??'')) return missing();
    let body;
    try { body=JSON.parse((await boundedBody(req,256)).toString('utf8')); } catch { return missing(); }
    if (!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).length!==1 ||
        !Object.hasOwn(body,'capability')) return missing();
    const start=now();
    const capability=openRecipientCapability(config,body.capability,start);
    if (!capability) return missing();
    try {
      const record=await (await store()).get(capability.blobKey,{type:'json'});
      const card=recipientCardDetails(config,capability,record,now());
      return card ? respond(200,card) : missing();
    } catch { return missing(); }
  };
}
export default makeRecipientPreview();
