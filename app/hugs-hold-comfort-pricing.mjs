// Illustrative NYC address only. Never import this preview fixture into live checkout.
export const COMFORT_PRICE=3999;
export const SAMPLE_SHIPPING=1358;
export const SAMPLE_TAX_RATE=8875;
export const SAMPLE_SUBTOTAL=COMFORT_PRICE+SAMPLE_SHIPPING;
export const SAMPLE_TAX=Math.round(SAMPLE_SUBTOTAL*SAMPLE_TAX_RATE/100000);
export const SAMPLE_TOTAL=SAMPLE_SUBTOTAL+SAMPLE_TAX;
export const dollars=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
