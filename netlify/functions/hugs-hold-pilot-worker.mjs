import Stripe from 'stripe';
import {neon} from '@neondatabase/serverless';
import {dependencies} from './_shared/hugs-card-links.mjs';
import {comfortSite} from './_shared/hugs-hold-owner-checkout.mjs';
import {makeComfortPilotData} from './_shared/hugs-hold-pilot-data.mjs';
import {makeComfortOperations} from './_shared/hugs-hold-comfort-operations.mjs';
import {createHoldPrintfulAdapter} from './_shared/hugs-hold-printful.mjs';
import {comfortQueue} from './_shared/hugs-hold-queue.mjs';
import {makeComfortTrackingWorker} from './_shared/hugs-hold-tracking-worker.mjs';

export const config={schedule:'*/5 * * * *'};
const stop=(status=404)=>new Response(null,{status});
export default async(_req,ctx)=>{
 const env=process.env, cardDb=env.HUGS_CARDS_DATABASE_URL||env.HL_STUDIO_DATABASE_URL;
 if(ctx?.site?.id!==comfortSite||ctx?.deploy?.context!=='production'||env.HUGS_HOLD_PILOT_DISPATCH_ENABLED!=='true')return stop();
 try{
  const c=JSON.parse(env.HUGS_HOLD_PILOT_CONFIG||'null'), key=env.HUGS_HOLD_STRIPE_LIVE_KEY;
  if(!/^[a-f0-9]{64}$/.test(c?.pilotKey??'')||!/^rk_live_[A-Za-z0-9]+$/.test(key??'')||
    !env.HUGS_HOLD_DATABASE_URL||!cardDb||!env.PRINTFUL_API_TOKEN||
    !Number.isSafeInteger(c.storeId)||c.storeId<1)return stop();
  const deps=dependencies();
  if(!deps.configured)return stop(503);
  const sql=neon(env.HUGS_HOLD_DATABASE_URL), stripe=new Stripe(key,{apiVersion:'2026-11-18.endive',timeout:6500,maxNetworkRetries:0});
  const data=makeComfortPilotData({sql,cardStoreSql:neon(cardDb),
    secret:env.HUGS_HOLD_CHECKOUT_SECRET,pilotKey:c.pilotKey});
  const printful={token:env.PRINTFUL_API_TOKEN,storeId:c.storeId};
  const run=makeComfortOperations({sql,stripe,printful,send:deps.send,pilotKey:c.pilotKey,
    enableRunner:true,enableSupplier:true,enableMail:true,
    loadPaidOrder:data.loadPaidOrder,loadNoticeOrder:data.loadNoticeOrder,
    authorizeSupplier:async input=>{
     // The composed worker independently re-checks the live charge before this.
     const o=await data.loadPaidOrder(input.orderId);
     if(!o)return null;
     return {verified:true,livemode:true,paid:true,refunded:false,disputed:false,orderId:o.id,
       currency:'USD',maxSupplierCostCents:o.maxSupplierCostCents,fulfillmentAllowed:true};
    }});
  const [order]=await sql`SELECT id::text FROM hugs_hold.orders WHERE pilot_key=${c.pilotKey} AND sku='comfort' AND mode='live'
    AND state IN ('in_fulfillment','shipped') AND supplier_order_id IS NOT NULL`;
  if(order){
   const queue=comfortQueue(sql,{mode:'live',pilotKey:c.pilotKey});
   await makeComfortTrackingWorker({loadOrder:data.loadTrackingOrder,adapter:createHoldPrintfulAdapter(printful),queue,enabled:true})(order.id);
  }
  // One job per invocation; if the service is unavailable, queue/claims hold it for reconciliation.
  await run();
  return stop(204);
 }catch{return stop(503);}
};
