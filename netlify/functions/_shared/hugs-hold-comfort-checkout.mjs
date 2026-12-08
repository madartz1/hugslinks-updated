import { createHash, createHmac } from 'node:crypto';
import {runComfortSandboxMail} from './hugs-hold-sandbox-mail.mjs';
import {comfortCardLink,comfortCardProof,comfortSandboxCardExpiry} from './hugs-hold-comfort-card.mjs';
import {COMFORT_PRICE,SAMPLE_SHIPPING,SAMPLE_TAX,SAMPLE_TOTAL} from '../../../app/hugs-hold-comfort-pricing.mjs';
export {COMFORT_PRICE,SAMPLE_SHIPPING};

export const COMFORT_ORIGIN = 'https://deploy-preview-91--hugslinks-web-build.netlify.app';
export const COMFORT_SITE = '87e6d732-ba69-413e-a912-35550c6e5106';
const total = SAMPLE_TOTAL;
const tag = 'hugs-hold-comfort-stripe-tax-v1';
const sandboxAccount = 'acct_1Sstt2ATl7IHHqeX';
const sandboxKey=/^(?:[sr]k_test_[A-Za-z0-9]+|rkcs_test_[A-Za-z0-9_-]+)$/;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const attemptPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const sessionPattern = /^cs_test_[A-Za-z0-9]+$/;
const digest = value => createHash('sha256').update(value).digest('hex');
const reply = (status, data) => Response.json(data, {status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
const productName='Comfort HUG Package (test only)';
const item = () => ({quantity:1,price_data:{currency:'usd',unit_amount:COMFORT_PRICE,tax_behavior:'exclusive',product_data:{name:productName,tax_code:'txcd_99999999'}}});
export function isComfortSandboxAccount(a){return a?.id===sandboxAccount&&a?.object==='account';}
export const comfortStages = Object.freeze({
  sandbox_paid:['draft','supplier_simulated'],
  supplier_simulated:['shipment','shipment_simulated'],
  shipment_simulated:['delivery','delivery_simulated'],
});

export function comfortSessionParams(orderRef){
  return {
    mode:'payment',
    allowed_payment_method_types:['card'],
    integration_identifier:'hugs-hold-comfort-preview-ymszekqp',
    client_reference_id:orderRef,
    customer_email:'comfort-hug-test@example.com',
    automatic_tax:{enabled:true},
    shipping_address_collection:{allowed_countries:['US']},
    shipping_options:[{shipping_rate_data:{display_name:'Sample NYC shipping (no shipment)',type:'fixed_amount',
      fixed_amount:{amount:SAMPLE_SHIPPING,currency:'usd'},tax_behavior:'exclusive',tax_code:'txcd_92010001'}}],
    line_items:[item()],
    success_url:COMFORT_ORIGIN+'/hugs-you-can-hold?comfort=return&session_id={CHECKOUT_SESSION_ID}#comfort-checkout',
    cancel_url:COMFORT_ORIGIN+'/hugs-you-can-hold?comfort=cancel#comfort-checkout',
    metadata:{integration:tag}
  };
}

export function verifyComfortSandboxPayment(session, lines, sessionId, orderRef){
  const dest=session?.collected_information?.shipping_details?.address ?? session?.shipping_details?.address;
  if(!sessionPattern.test(sessionId)||session?.id!==sessionId||session.livemode!==false||
     session.status!=='complete'||session.payment_status!=='paid'||session.mode!=='payment'||
     session.currency!=='usd'||session.client_reference_id!==orderRef||session.metadata?.integration!==tag||
     session.automatic_tax?.enabled!==true||session.automatic_tax?.status!=='complete'||
     dest?.country!=='US'||dest.state!=='NY'||dest.postal_code!=='10001'||
     !/^421 8th ave(?:nue)?\.?$/i.test(String(dest.line1??'').trim())||
     session.amount_total!==total||session.amount_subtotal!==COMFORT_PRICE||
     session.total_details?.amount_discount!==0||session.total_details?.amount_tax!==SAMPLE_TAX||
     session.total_details?.amount_shipping!==SAMPLE_SHIPPING||lines?.has_more!==false||lines?.data?.length!==1) return false;
  const line=lines.data[0];
  return line?.description===productName&&line.currency==='usd'&&line.quantity===1&&
    line.price?.type==='one_time'&&line.price?.unit_amount===COMFORT_PRICE&&line.amount_subtotal===COMFORT_PRICE&&
    Number.isSafeInteger(line.amount_tax)&&line.amount_tax>0&&line.amount_tax<SAMPLE_TAX&&
    line.amount_total===COMFORT_PRICE+line.amount_tax;
}

export function makeComfortCheckout({env=process.env, stripeClient, getStore, quoteSupplier, mailProvider, now=Date.now}){
  return async (req,ctx) => {
    const address = new URL(req.url);
    if(address.origin!==COMFORT_ORIGIN||ctx?.site?.id!==COMFORT_SITE||ctx?.deploy?.context!=='deploy-preview')
      return reply(404,{error:'unavailable'});
    if(req.method!=='POST')return reply(405,{error:'post_required'});
    if(req.headers.get('Origin')!==COMFORT_ORIGIN)return reply(403,{error:'same_origin_required'});
    const secret=env.HUGS_COMFORT_STRIPE_SANDBOX_KEY || env.STRIPE_TEST_SECRET_KEY;
    if(!sandboxKey.test(secret??''))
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
      async function verifiedClient(){
        const stripe=await stripeClient(secret);
        if(!isComfortSandboxAccount(await stripe.accounts.retrieve()))return null;
        return stripe;
      }
      const read=key=>store.get(key,{type:'json',consistency:'strong'});
      const view=(key,record)=>({
        state:record.stage,card:record.card,supplierQuoteVerified:record.supplierQuoteVerified===true,cardUrl:comfortCardLink(key,record,secret,now())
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
        phase='stripe';
        const stripe=await verifiedClient();
        if(!stripe)return reply(503,{error:'sandbox_account_mismatch'});
        phase='storage';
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
        const session=await stripe.checkout.sessions.create(comfortSessionParams(orderRef),{idempotencyKey:tag+'-'+orderRef});
        if(session?.livemode!==false||session.automatic_tax?.enabled!==true||!sessionPattern.test(session.id)||new URL(session.url).origin!=='https://checkout.stripe.com')
          return reply(502,{error:'sandbox_checkout_unverified'});
        return reply(200,{token,url:session.url});
      }
      if(typeof body.token!=='string'||!tokenPattern.test(body.token))return reply(400,{error:'tracking_token_required'});
      const orderRef=digest(body.token), recordKey='order/'+orderRef;
      if(body.action==='verify'&&fields==='action,sessionId,token'&&typeof body.sessionId==='string'&&sessionPattern.test(body.sessionId)){
        phase="stripe";
        const stripe=await verifiedClient();
        if(!stripe)return reply(503,{error:'sandbox_account_mismatch'});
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
      if(body.action==='test_email'&&fields==='action,token'&&mailProvider){
        const order=await read(recordKey);
        phase='mail';
        const result=await runComfortSandboxMail({provider:mailProvider,store,orderRef,order,
          cardPath:comfortCardLink(orderRef,order,secret,now()),now:now()});
        return result.error?reply(result.status,{error:result.error}):reply(200,result);
      }
      if(body.action==='advance'&&fields==='action,step,token'){
        const entry=await store.getWithMetadata(recordKey,{type:'json',consistency:'strong'});
        const next=Object.hasOwn(comfortStages,entry?.data?.stage)?comfortStages[entry.data.stage]:null;
        if(!entry?.etag||!next||next[0]!==body.step)return reply(409,{error:'stage_not_ready'});
        const updated={...entry.data,stage:next[1]};
        if(entry.data.stage==='sandbox_paid'){
          const locked=await store.setJSON('quote-attempt/'+orderRef,{attempted:true},{onlyIfNew:true});
          if(!locked.modified)return reply(409,{error:'supplier_quote_already_attempted'});
          phase='supplier';
          try{
            if(typeof quoteSupplier!=='function'||await quoteSupplier()!==true)return reply(502,{error:'supplier_quote_unverified'});
          }catch{return reply(502,{error:'supplier_quote_unverified'});}
          updated.supplierQuoteVerified=true;
        }
        const result=await store.setJSON(recordKey,updated,{onlyIfMatch:entry.etag});
        return result.modified?reply(200,view(orderRef,updated)):reply(409,{error:'stage_changed'});
      }
      return reply(400,{error:'invalid_action'});
    } catch (error) {
      const categories={StripeAuthenticationError:'sandbox_authentication_failed',StripePermissionError:'sandbox_permission_denied',StripeInvalidRequestError:'sandbox_request_rejected',StripeConnectionError:'sandbox_network_failed'};
      return reply(502,{error:Object.hasOwn(categories,error?.type)?categories[error.type]:'sandbox_'+phase+'_unavailable'});
    }
  };
}
