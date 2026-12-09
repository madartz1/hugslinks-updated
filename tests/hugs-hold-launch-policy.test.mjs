import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessHoldLaunch,verifyHoldPayment} from '../netlify/functions/_shared/hugs-hold-launch-policy.mjs';
const cfg={liveEnabled:true,accountReady:true,taxReady:true,artworkApproved:true,supplierVariantsReviewed:true,sku:'signature',
 merchandise:2499,shippingCharged:689,fees:122,reserve:0,minimumContribution:500,
 quote:{source:'printful-api',currency:'USD',expiresAt:1500,production:2653,shipping:689,supplierTax:0}};
test('never opens a negative, stale, estimated or unapproved gift',()=>{
 assert.deepEqual(assessHoldLaunch(cfg,1000),{allowed:false,blockers:['margin_below_floor'],contribution:-276});
 assert.equal(assessHoldLaunch({...cfg,merchandise:3499},1000).allowed,true);
 for(const variant of [{...cfg,liveEnabled:false,merchandise:3499},{...cfg,merchandise:3499,artworkApproved:false},{...cfg,merchandise:3499,quote:{...cfg.quote,expiresAt:999}},{...cfg,merchandise:3499,quote:{...cfg.quote,source:'public-rate'}}]){
   assert.equal(assessHoldLaunch(variant,1000).allowed,false);
 }
 assert.equal(assessHoldLaunch(null,1000).allowed,false);
});
test('requires the mode, signed event reference, exact totals and verified server-priced lines',()=>{
 const order={id:'fixture',stripeSessionId:'cs_test_a',mode:'test',subtotal:2721,lines:[{priceId:'price_merch',unit:2499,quantity:1},{priceId:'price_card',unit:222,quantity:1}]};
 const event={type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_a'}}};
 const session={id:'cs_test_a',livemode:false,payment_status:'paid',status:'complete',mode:'payment',currency:'usd',client_reference_id:'fixture',amount_subtotal:2721,amount_total:2721,total_details:{amount_discount:0,amount_shipping:0,amount_tax:0}};
 const line=(id,amount)=>({price:{id,type:'one_time'},currency:'usd',quantity:1,amount_subtotal:amount});
 const lines=[line('price_merch',2499),line('price_card',222)];
 assert.equal(verifyHoldPayment(event,session,lines,order),true);
 assert.equal(verifyHoldPayment(event,{...session,payment_status:'unpaid'},lines,order),false);
 assert.equal(verifyHoldPayment(event,session,[line('price_forged',2499),lines[1]],order),false);
 assert.equal(verifyHoldPayment(event,session,lines,{...order,mode:'live'}),false);
 assert.equal(verifyHoldPayment(event,{...session,amount_total:2722},lines,order),false);
 assert.equal(verifyHoldPayment({...event,type:'checkout.session.expired'},session,lines,order),false);
});
