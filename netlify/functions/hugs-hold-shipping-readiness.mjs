import {getDeployStore} from '@netlify/blobs';
import {makeComfortSandboxQuote} from './_shared/hugs-hold-sandbox-quote.mjs';
import {makeComfortShippingReadiness} from './_shared/hugs-hold-shipping-readiness.mjs';

export default makeComfortShippingReadiness({
 getStore:()=>getDeployStore('hugs-hold-shipping-readiness'),
 quote:makeComfortSandboxQuote({token:process.env.PRINTFUL_API_TOKEN,includeShipping:true})
});
