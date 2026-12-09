import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeComfortPilotData} from '../netlify/functions/_shared/hugs-hold-pilot-data.mjs';
import {comfortQueue} from '../netlify/functions/_shared/hugs-hold-queue.mjs';
import {readFile} from 'node:fs/promises';
import {comfortSite,comfortOwnerCheckoutRepository,makeComfortOwnerCheckout,openComfortCheckout} from '../netlify/functions/_shared/hugs-hold-owner-checkout.mjs';
import {makeComfortPaymentHandoff,comfortPaymentRepository} from '../netlify/functions/_shared/hugs-hold-payment-handoff.mjs';

const address={name:'Fixture name',address1:'100 Example St',city:'New York',state_code:'NY',zip:'10001',country_code:'US'};
const ctx={site:{id:comfortSite},deploy:{context:'production'}};
const cfg={enable:true,secret:'1'.repeat(64),owner:'owner@example.test',recipient:'recipient@example.test',
 merchandisePrice:'price_example',pilotKey:'2'.repeat(64),marginApproved:true,maxShipping:1400,minimumContribution:100,
 feeReserve:200,extraReserve:100,accountReady:true,taxReady:true};
const orderData={shipping:address,acceptedQuoteAndTerms:true,approvedShippingCents:1358,cardRecipientEmail:cfg.recipient};
const request=(body=orderData,origin='https://hugslinks.com')=>new Request('https://hugslinks.com/.netlify/functions/hugs-hold-owner-checkout',
 {method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
const fail=async()=>assert.fail('unauthorized provider or ledger effect');
const quote={verified:true,currency:'USD',mappingVerified:true,total:4618,production:3260,shipping:1358,tax:0,
 expiresAt:Date.now()+33*60*1000,lines:[{item:'bear'},{item:'mug'}]};
const sid='cs_live_fixture';
const fixture=({quoteOverride=quote,config=cfg,repo,who=cfg.owner}={})=>{
 let params=null,n=0,dirty=false;
 const stripe={prices:{retrieve:async()=>({id:cfg.merchandisePrice,livemode:true,active:true,type:'one_time',
   currency:'usd',unit_amount:3999,tax_behavior:'exclusive'})},checkout:{sessions:{
    create:async(p,opts)=>{params=p;n++;assert.equal(opts.idempotencyKey,'hugs-hold-pilot-'+cfg.pilotKey);
      return {id:sid,livemode:true,mode:'payment',status:'open',payment_status:'unpaid',client_reference_id:p.client_reference_id,
        metadata:p.metadata,expires_at:p.expires_at,url:'https://checkout.stripe.com/c/pay/'+sid+'#fixture'};},
    retrieve:async()=>({...params,id:sid,livemode:true,status:'complete',payment_status:'paid',currency:'usd',amount_subtotal:3999,
       amount_total:5832,total_details:{amount_shipping:1358,amount_tax:475,amount_discount:0},
       automatic_tax:{enabled:true,status:'complete'},customer_details:{email:cfg.owner},
       collected_information:{shipping_details:{name:address.name,address:{line1:address.address1,city:address.city,
         state:address.state_code,postal_code:dirty?'10002':address.zip,country:'US'}}}}),
    listLineItems:async()=>({has_more:false,data:[{currency:'usd',price:{id:cfg.merchandisePrice,type:'one_time'},
      quantity:1,amount_subtotal:3999}]})
 }}};
 return {stripe,getParams:()=>params,calls:()=>n,badAddress:()=>{dirty=true;},fixAddress:()=>{dirty=false;},
 run:makeComfortOwnerCheckout({config,identify:async()=>who,verifyCard:async()=>({id:'a'.repeat(32),token:'b'.repeat(64)}),readQuote:async()=>quoteOverride,stripe,repo})};
};

test('owner pilot never starts in preview, from another origin, or for any non-owner',async()=>{
 const guards={identify:fail,readQuote:fail,repo:{reserve:fail}};
 const run=makeComfortOwnerCheckout({config:cfg,...guards});
 assert.equal((await run(request(),{...ctx,deploy:{context:'deploy-preview'}})).status,404);
 assert.equal((await run(request(orderData,'https://wrong.example'),ctx)).status,403);
 assert.equal((await makeComfortOwnerCheckout({config:{...cfg,enable:false},...guards})(request(),ctx)).status,404);
 assert.equal((await fixture({who:'different@example.test',repo:{reserve:fail}}).run(request(),ctx)).status,403);
});

test('a stale or unprofitable quote and an unapproved shipping difference never open checkout',async()=>{
 for(const q of [{...quote,expiresAt:Date.now()-1},{...quote,production:4000,total:5358},
    {...quote,shipping:1359,total:4619}]){
  const f=fixture({quoteOverride:q,repo:{reserve:fail}});
  assert.equal((await f.run(request(),ctx)).status,409);
  assert.equal(f.calls(),0);
 }
});

test('owner session URL stays hidden unless the server first saves the exact order and session binding',async()=>{
 const f=fixture({repo:{reserve:async()=>true,bind:async()=>false}});
 const r=await f.run(request(),ctx);
 assert.equal(r.status,502);
 assert.equal((await r.json()).checkoutUrl,undefined);
});

const pgModule=process.env.HUGS_HOLD_PGLITE_MODULE;
test('isolated database connects one reserved checkout to one verified paid order and three queue jobs',{
 skip:!pgModule?'Set HUGS_HOLD_PGLITE_MODULE to run isolated PostgreSQL integration.':false,
},async()=>{
 const {PGlite}=await import(pgModule),pg=new PGlite();
 try{
  for(const file of ['hugs-hold-orders.sql','hugs-hold-payment-handoff.sql','hugs-hold-queue.sql',
    'hugs-hold-effects.sql','hugs-hold-owner-checkout.sql','hugs-hold-owner-checkout.sql'])
   await pg.exec(await readFile(new URL('../database/'+file,import.meta.url),'utf8'));
  const sql=async(strings,...params)=>(await pg.query(strings.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),params)).rows;
  const f=fixture({repo:comfortOwnerCheckoutRepository(sql)});
  const [a,b]=await Promise.all([f.run(request(),ctx),f.run(request(),ctx)]);
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
  assert.equal(f.calls(),1);
  const p=f.getParams();
  assert.equal(p.line_items[0].price,cfg.merchandisePrice);
  assert.equal(p.shipping_options[0].shipping_rate_data.fixed_amount.amount,1358);
  assert.equal(p.automatic_tax.enabled,true);
  assert.ok(!JSON.stringify(p).includes(address.address1));
  const id=p.client_reference_id;
  const [encrypted]=await sql`SELECT private_checkout,checkout_binding FROM hugs_hold.orders WHERE id=${id}`;
  assert.ok(!JSON.stringify(encrypted).includes(cfg.recipient));
  assert.deepEqual(openComfortCheckout(Buffer.from(cfg.secret,'hex'),id,encrypted.private_checkout).recipient,
    {...address,address2:''});
  assert.throws(()=>openComfortCheckout(Buffer.from(cfg.secret,'hex'),'different-order',encrypted.private_checkout));
  const event={id:'evt_fixture',type:'checkout.session.completed',livemode:true,data:{object:{id:sid,metadata:p.metadata}}};
  const onPaid=makeComfortPaymentHandoff({...comfortPaymentRepository(sql),bindingKey:cfg.secret,requireBinding:true});
  f.badAddress();
  assert.equal(await onPaid(event,f.stripe),'review');
  assert.equal((await sql`SELECT * FROM hugs_hold.outbox`).length,0);
  f.fixAddress();
  assert.equal(await onPaid(event,f.stripe),'recorded');
  assert.equal(await onPaid(event,f.stripe),'already_recorded');
  assert.deepEqual((await sql`SELECT kind FROM hugs_hold.outbox ORDER BY kind`).map(x=>x.kind),
    ['deliver_card','fulfill','payment_confirmation']);
  const cardStoreSql=async(_strings,card,hash,buyer,recipient)=>{
   assert.equal(card,'a'.repeat(32));
   assert.equal(hash,createHash('sha256').update('b'.repeat(64)).digest('hex'));
   assert.equal(buyer,cfg.owner);assert.equal(recipient,cfg.recipient);
   return [{id:card}];
  };
  const resolver=makeComfortPilotData({sql,cardStoreSql,secret:cfg.secret,pilotKey:cfg.pilotKey});
  assert.equal(await comfortQueue(sql,{mode:'live',pilotKey:'3'.repeat(64)}).claim(),null);
  const paid=await resolver.loadPaidOrder(id);
  assert.equal(paid.recipient.zip,address.zip);
  assert.equal(paid.maxSupplierCostCents,4618);
  const cardJob=await resolver.loadNoticeOrder({orderId:id,kind:'deliver_card',dedupeKey:'paid-v1'});
  assert.equal(cardJob.recipientEmail,cfg.recipient);
  assert.equal(cardJob.privateCardUrl,'https://hugslinks.com/app/view-card.html#'+'a'.repeat(32)+'.'+'b'.repeat(64));
 }finally{await pg.close();}
});

test('an owner cannot substitute an unapproved card recipient at checkout',async()=>{
 const f=fixture({repo:{reserve:fail}});
 assert.equal((await f.run(request({...orderData,cardRecipientEmail:'other@example.com'}),ctx)).status,400);
 assert.equal(f.calls(),0);
});
