# HUGS Music release checklist

Two active tracks ($4.44 USD each): Love & Light (They Can't Break Us Up) and Knowledge of Self. BJed is temporarily retired from new purchases and admin sends; its permanent ID, master and prior authorized access are retained. Both active records use the record-only player, individual cover pair, listening scene, one Buy action, and recipient-only sealed package. Retired commercial-only track must stay off sale.

## Fail closed
- Website production build: `HUGS_MUSIC_PUBLIC` absent/false hides storefront and redirects public music catalog; existing authenticated and admin invitation links remain intact.
- Companion API production functions: keep `HUGS_MUSIC_LIVE=false` until owner authorizes publication and live checkout readiness is verified. `HUGS_MUSIC_ADMIN_ENABLED=true` retains no-payment owner delivery. No secret keys in browser, build artifacts or GitHub.
- Private video is optional per record: leave `HUGS_MUSIC_VIDEO_ENABLED` off until an approved complete MP4 and signed private playback are verified. Never substitute a preview excerpt for the paid full recording.

## Release order
1. Review companion PR #47 and website PR #145 against latest main. Verify full audio completeness and permissions in the dedicated Music database. Apply additive committed migration for pass-forward and optional video manifest only; no real paid or test orders.
2. Check both active records via the companion API using verified accounts: correct product, checkout amount, private full playback for authorized buyer/first recipient/final recipient; nonrecipients rejected. Check no-payment admin sends, recipient-only package, receipt and actual email delivery with approved owner test addresses.
3. Verify single forward entitlement and no further free share; paid purchase and gift receipts remain distinct. Browser completion gate reveals Send a Hug only at actual completion; server enforces one share and verified identity (browser listening is not cryptographic proof).
4. When explicitly approved, publish companion release under hold, verify existing paid-card functions, then authorize live Music payment switch and website production visibility flag. Keep public site locked until preview and production deployment checks pass. Verify checkout page without completing charge; owner makes first real paid order. No paid test, unapproved email, or fulfillment.
5. Verify owner first paid purchase end-to-end and provider webhook, receipt, recipient and library. If a failure occurs, disable Music only, preserve existing card sales, and fix forward.
