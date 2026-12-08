import Stripe from 'stripe';
import {getDeployStore} from '@netlify/blobs';
import {makeComfortSandboxQuote} from './_shared/hugs-hold-sandbox-quote.mjs';
import {makeComfortCheckout} from './_shared/hugs-hold-comfort-checkout.mjs';

export default makeComfortCheckout({
  stripeClient: key => new Stripe(key,{apiVersion:'2026-11-18.endive',timeout:7600,maxNetworkRetries:0}),
  quoteSupplier: makeComfortSandboxQuote({token:process.env.PRINTFUL_API_TOKEN}),
  getStore: () => getDeployStore('hugs-hold-comfort-checkout'),
});
