// This harness is callable only through the short-lived, operator-only PR #82
// audit function. It never uses a live Stripe key, a real payer, or real email.
import {randomBytes,randomUUID} from 'node:crypto';
import Stripe from 'stripe';
import {neon} from '@neondatabase/serverless';
import {issueVipProof,VIP_CHECKOUT_TERMS} from './vip-checkout-proof.mjs';
import {makeVipPurchaseHook} from './vip-purchase-hook.mjs';
import {makeVipWebhook} from '../stripe-hugs-333-webhook.mjs';
import {getVipByEmail} from './vip-membership.mjs';
import {drainVipMail} from './vip-membership-mail.mjs';

export async function proveVipPreview(database){
 if(!database)throw Error('Missing isolated preview database');
 const sql=neon(database);
 const identity='vip-proof-'+randomBytes(9).toString('hex')+'@example.invalid';
 const auth=randomBytes(24).toString('hex');
 const signatureSecret=['whsec',randomBytes(24).toString('hex')].join('_');
 const fakeKey=['sk','live','localpreviewnotastripecustomerkey'].join('_');
 const env={HUGS_VIP_3333_ENABLED:'true',CONTEXT:'production',STRIPE_SECRET_KEY:fakeKey,
  HUGS_333_STRIPE_WEBHOOK_SECRET:signatureSecret,HUGS_CARDS_AUTH_SECRET:auth,HUGS_VIP_DATABASE_URL:database};
 const sdk=new Stripe(fakeKey);
 const now=Math.floor(Date.now()/1000),order=randomUUID(),suffix=randomBytes(12).toString('hex');
 const amount=222,paymentIntent='pi_'+suffix, session='cs_live_'+suffix;
 const proof=issueVipProof(auth,{flow:'birthday_hugs_live_v1',orderId:order,amountCents:amount,email:identity,termsAccepted:true,termsVersion:VIP_CHECKOUT_TERMS},now*1000);
 const event={id:'evt_'+suffix,type:'checkout.session.completed',livemode:true,created:now,data:{object:{
  object:'checkout.session',mode:'payment',livemode:true,id:session,created:now,amount_total:amount,amount_subtotal:amount,currency:'usd',
  payment_status:'paid',status:'complete',payment_intent:paymentIntent,customer_email:identity,customer_details:{email:identity},
  metadata:{hugs_flow:'birthday_hugs_live_v1',order,hugs_vip_v1:proof}
 }}};
 const fakeStripe={webhooks:sdk.webhooks,paymentIntents:{retrieve:async id=>id===paymentIntent?{
  livemode:true,status:'succeeded',id,currency:'usd',amount_received:amount,latest_charge:{livemode:true,currency:'usd',payment_intent:id,
   amount_captured:amount,amount_refunded:0,paid:true,captured:true,disputed:false,refunded:false}
 }:null}};
 const hook=makeVipPurchaseHook({env,makeSql:()=>sql});
 const handler=makeVipWebhook({env,client:()=>fakeStripe,award:hook});
 const run=async (e,valid=true)=>{
  const payload=JSON.stringify(e);
  const header=sdk.webhooks.generateTestHeaderString({payload,secret:valid?signatureSecret:'invalid-preview-test-secret'});
  return handler(new Request('https://hugslinks.com/.netlify/functions/stripe-hugs-333-webhook',{
   method:'POST',headers:{'stripe-signature':header},body:payload}),{deploy:{context:'production'}});
 };
 const invalid=await run(event,false);
 const sandbox=await run({...event,livemode:false,data:{object:{...event.data.object,livemode:false,id:'cs_test_'+suffix}}});
 const remainedUnissued=!(await getVipByEmail(sql,identity));
 const paid=await run(event),member=await getVipByEmail(sql,identity);
 const replay=await run(event),same=await getVipByEmail(sql,identity);
 const rows=member?await sql`SELECT member_number,email,attempts FROM hugs_vip_membership_email_outbox WHERE member_number=${member.number}`:[];
 let delivery=null;
 if(rows.length===1){
  const outcome=await drainVipMail({claim:async()=>rows,accept:async(row,reference)=>{delivery={row,reference};},retry:async()=>{}},
    async (email,content,key)=>{
     if(email!==identity||!content.text.includes('https://hugslinks.com/app/#account')||!key.endsWith('-v1'))throw Error('Wrong mail destination');
     return 'preview-capture';
    });
  if(outcome.accepted!==1)delivery=null;
 }
 return {invalidSignatureDenied:invalid.status===400,testsExcluded:sandbox.status===200&&remainedUnissued,
  paidFixtureAllocated:paid.status===200&&Boolean(member?.number),replayRetainedNumber:replay.status===200&&member?.number===same?.number,
  oneConfirmationCaptured:delivery?.reference==='preview-capture'};
}
