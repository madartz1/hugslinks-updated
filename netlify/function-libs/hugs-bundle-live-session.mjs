import { bundleOrderRepository } from './hugs-bundle-order-repository.mjs';
import { prepareBundleStripeSession, startBundleStripeSession } from './hugs-bundle-checkout-session.mjs';

// No public route calls this adapter. A release entry point must first authenticate
// and authorize the caller, persist the card's delivery instructions separately,
// and provide the actual server-side delivery readiness decision.
export async function prepareLiveBundleCheckout({
  cart, destination, quote, checkCard, estimateSupplier, stripe, sql,
  checkReleaseReady
}) {
  if (typeof checkReleaseReady !== 'function' || typeof sql !== 'function' ||
      !await checkReleaseReady()) throw new Error('BUNDLE_CHECKOUT_INACTIVE');
  const orders = bundleOrderRepository(sql);
  const prepared = await prepareBundleStripeSession({
    cart, destination, quote, checkCard, estimateSupplier
  });
  return startBundleStripeSession({
    prepared, stripe, live: true,
    saveOrder: order => orders.saveQuotedOrder(order)
  });
}
