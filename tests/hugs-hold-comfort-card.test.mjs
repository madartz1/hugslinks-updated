import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {COMFORT_ORIGIN,COMFORT_SITE,comfortSessionParams,makeComfortCheckout} from '../netlify/functions/_shared/hugs-hold-comfort-checkout.mjs';
import {comfortCardLink,comfortCardProof,comfortSandboxCardExpiry} from '../netlify/functions/_shared/hugs-hold-comfort-card.mjs';

const now=Date.parse('2026-12-08T05:45:00Z'), secret='sk_test_sandboxfixture';
const id='cs_test_cardproof', token='k'.repeat(43);
const order=createHash('sha256').update(token).digest('hex');
const good={id,livemode:false,mode:'payment',status:'complete',payment_status:'paid',currency:'usd',
  client_reference_id:order,metadata:comfortSessionParams(order).metadata,amount_total:5832,amount_subtotal:3999,
  automatic_tax:{enabled:true,status:'complete'},
  collected_information:{shipping_details:{address:{state:'NY',country:'US',postal_code:'10001',line1:'421 8th Avenue'}}},
  total_details:{amount_discount:0,amount_tax:475,amount_shipping:1358}};
const lines={has_more:false,data:comfortSessionParams(order).line_items.map(i=>{
 const amount=i.price_data.unit_amount;
 return {description:i.price_data.product_data.name,currency:'usd',quantity:1,price:{type:'one_time',unit_amount:amount},amount_subtotal:amount,amount_total:amount+355,amount_tax:355};
})};
const exec=(testSession=good)=>{
 const db=new Map();
 const request=makeComfortCheckout({
   env:{HUGS_COMFORT_STRIPE_SANDBOX_KEY:secret},now:()=>now,
   getStore:()=>({async get(k){return db.get(k)},async setJSON(k,v){if(db.has(k))return {modified:false};db.set(k,v);return {modified:true}}}),
   stripeClient:()=>({accounts:{retrieve:async()=>({id:'acct_1Sstt2ATl7IHHqeX',object:'account'})},checkout:{sessions:{retrieve:async()=>testSession,listLineItems:async()=>lines}}}),
 });
 return async (payload,host=COMFORT_ORIGIN) => request(new Request(host+'/test',{method:'POST',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify(payload)}),{site:{id:COMFORT_SITE},deploy:{context:'deploy-preview'}});
};
test('an exact verified sandbox payment issues a read-only, expiring recipient link',async()=>{
 const request=exec();
 assert.equal((await request({action:'status',token})).status,404);
 const verify={action:'verify',token,sessionId:id};
 const paid=await request(verify);
 assert.equal(paid.status,200);
 const {cardUrl,state}=await paid.json();
 assert.equal(state,'sandbox_paid');
 assert.match(cardUrl,/^\/app\/comfort-hug-card-preview\.html#/);
 assert.equal((await (await request(verify)).json()).cardUrl,cardUrl);
 const proof=cardUrl.split('#')[1];
 assert.deepEqual(await (await request({action:'recipient',proof})).json(),{mode:'sandbox',design:'winter-hug'});
 assert.equal((await request({action:'recipient',proof:proof.slice(0,-1)+(proof.endsWith('Z')?'Y':'Z')})).status,404);
 assert.equal((await request({action:'status',token:proof})).status,400);
 assert.equal((await request({action:'recipient',proof},'https://hugslinks.com')).status,404);
 assert.equal(comfortCardProof(proof,secret,comfortSandboxCardExpiry(now)),null);
});
test('no link is issued for unpaid checkout, absent record or live evidence',async()=>{
 const pending=exec({...good,payment_status:'unpaid'});
 const r=await pending({action:'verify',token,sessionId:id});
 assert.equal(r.status,202);
 assert.equal((await r.json()).cardUrl,undefined);
 assert.equal((await exec({...good,livemode:true})({action:'verify',token,sessionId:id})).status,404);
 const record={card:'included_no_vip',sessionDigest:'fake',cardExpiresAt:comfortSandboxCardExpiry(now)};
 const proof=comfortCardLink(order,record,secret,now).split('#')[1];
 assert.equal((await exec()({action:'recipient',proof})).status,404);
});
