import { createHash, createHmac } from 'node:crypto';
import {comfortCardLink,comfortCardProof,comfortSandboxCardExpiry} from './hugs-hold-comfort-card.mjs';
import {COMFORT_PRICE,SAMPLE_SHIPPING,SAMPLE_TAX,SAMPLE_TOTAL} from '../../../app/hugs-hold-comfort-pricing.mjs';
export {COMFORT_PRICE,SAMPLE_SHIPPING};

export const COMFORT_ORIGIN = 'https://deploy-preview-91--hugslinks-web-build.netlify.app';
export const COMFORT_SITE = '87e6d732-ba69-413e-a912-35550c6e5106';
const total = SAMPLE_TOTAL;
const tag = 'hugs-hold-comfort-rehearsal-v2-nyc';
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const attemptPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const sessionPattern = /^cs_test_[A-Za-z0-9]+$/;
const digest = value => createHash('sha256').update(value).digest('hex');
const reply = (status, data) => Response.json(data, {status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
const item = (name, amount) => ({ quantity:1, price_data:{currency:'usd',unit_amount:amount,product_data:{name}} });
const labels = ['Comfort HUG Package (test only)', 'Sample NYC shipping (no shipment)', 'Illustrative NYC sales tax (test only)'];
const amounts = [COMFORT_PRICE,SAMPLE_SHIPPING,SAMPLE_TAX];
export const comfortStages = Object.freeze({
  sandbox_paid:['draft','supplier_simulated'],
  supplier_simulated:['shipment','shipment_simulated'],
  shipment_simulated:['delivery','delivery_simulated'],
});

export function comfortSessionParams(orderRef){
  return {
    mode:'payment',
    integration_identifier:'hugslinks-gift-preview-'+Array.from(Buffer.from(orderRef.slice(0,16),'hex'),n=>String.fromCharCode(97+n%26)).join(''),
    client_reference_id:orderRef,
    customer_email:'comfort-hug-test@example.com',
    line_items:amounts.map((cents,index)=>item(labels[index],cents)),
    success_url:COMFORT_ORIGIN+'/hugs-you-can-hold?comfort=return&session_id={CHECKOUT_SESSION_ID}#comfort-checkout',
    cancel_url:COMFORT_ORIGIN+'/hugs-you-can-hold?comfort=cancel#comfort-checkout',
    metadata:{integration:tag}
  };
}

export function verifyComfortSandboxPayment(session, lines, sessionId, orderRef){
  if(!sessionPattern.test(sessionId) || session?.id!==sessionId || session.livemode!==false ||
    session.status!=='complete' || session.payment_status!=='paid' || session.mode!=='payment' ||
    session.currency!=='usd' || session.client_reference_id!==orderRef ||
    session.metadata?.integration!==tag||session.amount_total!==total||session.amount_subtotal!==total ||
    session.total_details?.amount_discount!==0||session.total_details?.amount_tax!==0||
    session.total_details?.amount_shipping!==0||lines?.has_more!==false||lines?.data?.length!==amounts.length) return false;
  return amounts.every((amount,index) => lines.data.filter(line =>
    line?.description===labels[index]&&line.currency==='usd'&&line.quantity===1&&
    line.price?.type==='one_time'&&line.price?.unit_amount===amount&&line.amount_subtotal===amount&&
    line.amount_total===amount).length===1);
}

export function makeComfortCheckout({env=process.env, stripeClient, getStore, now=Date.now}){
  return async (req,ctx) => {
    const address = new URL(req.url);
    if(address.origin!==COMFORT_ORIGIN||ctx?.site?.id!==COMFORT_SITE||ctx?.deploy?.context!=='deploy-preview')
      return reply(404,{error:'unavailable'});
    if(req.method!=='POST')return reply(405,{error:'post_required'});
    if(req.headers.get('Origin')!==COMFORT_ORIGIN)return reply(403,{error:'same_origin_required'});
    const secret=env.GIFT_STRIPE_SANDBOX_KEY;
    if(!/^(?:[sr]k_test_[A-Za-z0-9]+|rkcs_test_[A-Za-z0-9_-]+)$/.test(secret??''))
      return reply(503,{error:'sandbox_key_missing'});
    if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')??''))return reply(415,{error:'json_required'});
    let body;
    try {
      const reader=req.body.getReader(); let length=0, buffer=[];
      while(true){const {done,value}=await reader.read();if(done)break;
        length+=value.byteLength;if(length>600){await reader.cancel();return reply(413,{error:'payload_too_large'});}
        buffer.push(value);
      }
      body=JSON.parse(Buffer.concat(buffer).toString('utf8'));
    }catch{return reply(400,{error:'invalid_payload'});}
    if(!body||typeof body!=='object'||Array.isArray(body))return reply(400,{error:'invalid_payload'});
    const fields=Object.keys(body).sort().join(',');
    let phase="storage";
    try {
      const store=await getStore();
      const read=key=>store.get(key,{type:'json',consistency:'strong'});
      const view=(key,record)=>({
        state:record.stage,card:record.card,cardUrl:comfortCardLink(key,record,secret,now())
      });
      if(body.action==='recipient'&&fields==='action,proof'){
        const parsed=comfortCardProof(body.proof,secret,now());
        if(!parsed)return reply(404,{error:'card_unavailable'});
        const order=await read('order/'+parsed.order);
        if(order?.cardExpiresAt!==parsed.expires||!comfortCardLink(parsed.order,order,secret,now()))
          return reply(404,{error:'card_unavailable'});
        return reply(200,{mode:'sandbox',design:'winter-hug'});
      }
      if(body.action==='start'&&fields==='action,attempt'&&typeof body.attempt==='string'&&attemptPattern.test(body.attempt)){
        const date=new Date(now()).toISOString().slice(0,10);
        const token=createHmac('sha256',secret).update(tag+':'+date+':'+body.attempt).digest('base64url');
        const orderRef=digest(token);
        let slot=false;
        const start=parseInt(orderRef.slice(0,4),16)%24;
        for(let index=0;index<24;index++){
          const result=await store.setJSON('quota/'+date+'/'+((start+index)%24),{orderRef},{onlyIfNew:true});
          if(result.modified||((await store.get('quota/'+date+'/'+((start+index)%24),{type:'json',consistency:'strong'}))?.orderRef===orderRef)){slot=true;break;}
        }
        if(!slot)return reply(429,{error:'sandbox_daily_cap'});
        phase="stripe";
        const stripe=await stripeClient(secret);
        const session=await stripe.checkout.sessions.create(comfortSessionParams(orderRef),{idempotencyKey:tag+'-'+orderRef});
        if(session?.livemode!==false||!sessionPattern.test(session.id)||new URL(session.url).origin!=='https://checkout.stripe.com')
          return reply(502,{error:'sandbox_checkout_unverified'});
        return reply(200,{token,url:session.url});
      }
      if(typeof body.token!=='string'||!tokenPattern.test(body.token))return reply(400,{error:'tracking_token_required'});
      const orderRef=digest(body.token), recordKey='order/'+orderRef;
      if(body.action==='verify'&&fields==='action,sessionId,token'&&typeof body.sessionId==='string'&&sessionPattern.test(body.sessionId)){
        phase="stripe";
        const stripe=await stripeClient(secret);
        const session=await stripe.checkout.sessions.retrieve(body.sessionId);
        if(session?.livemode!==false||session.client_reference_id!==orderRef||session.metadata?.integration!==tag)
          return reply(404,{error:'order_not_found'});
        if(session.payment_status!=='paid')return reply(202,{state:'awaiting_payment'});
        const lines=await stripe.checkout.sessions.listLineItems(body.sessionId,{limit:4});
        if(!verifyComfortSandboxPayment(session,lines,body.sessionId,orderRef))return reply(409,{error:'order_amount_not_verified'});
        await store.setJSON(recordKey,{sessionDigest:digest(session.id),stage:'sandbox_paid',card:'included_no_vip',cardExpiresAt:comfortSandboxCardExpiry(now())},{onlyIfNew:true});
        const found=await store.get(recordKey,{type:'json',consistency:'strong'});
        if(found?.sessionDigest!==digest(session.id))return reply(409,{error:'order_not_verified'});
        return reply(200,view(orderRef,found));
      }
      if(body.action==='status'&&fields==='action,token'){
        const found=await store.get(recordKey,{type:'json',consistency:'strong'});
        return found?reply(200,view(orderRef,found)):reply(404,{error:'order_not_found'});
      }
      if(body.action==='advance'&&fields==='action,step,token'){
        const entry=await store.getWithMetadata(recordKey,{type:'json',consistency:'strong'});
        const next=Object.hasOwn(comfortStages,entry?.data?.stage)?comfortStages[entry.data.stage]:null;
        if(!entry?.etag||!next||next[0]!==body.step)return reply(409,{error:'stage_not_ready'});
        const result=await store.setJSON(recordKey,{...entry.data,stage:next[1]},{onlyIfMatch:entry.etag});
        return result.modified?reply(200,view(orderRef,{...entry.data,stage:next[1]})):reply(409,{error:'stage_changed'});
      }
      return reply(400,{error:'invalid_action'});
    } catch (error) {
      const categories={StripeAuthenticationError:'sandbox_authentication_failed',StripePermissionError:'sandbox_permission_denied',StripeInvalidRequestError:'sandbox_request_rejected',StripeConnectionError:'sandbox_network_failed'};
      return reply(502,{error:Object.hasOwn(categories,error?.type)?categories[error.type]:'sandbox_'+phase+'_unavailable'});
    }
  };
}
