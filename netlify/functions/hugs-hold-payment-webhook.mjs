import Stripe from 'stripe';
import {neon} from '@neondatabase/serverless';
import {makeComfortWebhook} from './_shared/hugs-hold-webhook-handler.mjs';
import {makeComfortPaymentHandoff,comfortPaymentRepository} from './_shared/hugs-hold-payment-handoff.mjs';

export default makeComfortWebhook({
  createStripe: key => new Stripe(key,{apiVersion:'2026-11-18.endive',timeout:6500,maxNetworkRetries:0}),
  handleVerifiedEvent: (event,stripe) => {
    const url = process.env.HUGS_HOLD_DATABASE_URL;
    if(!url) throw Error('payment ledger not configured');
    return makeComfortPaymentHandoff({...comfortPaymentRepository(neon(url)),requireBinding:true,
      bindingKey:process.env.HUGS_HOLD_CHECKOUT_SECRET})(event,stripe);
  },
});
