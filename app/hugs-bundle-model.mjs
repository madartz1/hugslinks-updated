export const STORAGE_KEY = 'hugslinks-bundle-preview-v2';
export const MAX_LINES = 12;
export const MAX_QUANTITY = 5;
const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = cents => USD.format(cents / 100);
const sizes = { tee: ['XS','S','M','L','XL','2XL','3XL'] };
const stable = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '');
const product = (id, title, family, description, image, colors, fitSizes, status, imageByColor = {}) => ({
  id, title, family, description, image: '/app/bundle-assets/' + image + '.jpg',
  status, imageByColor, variants: colors.flatMap(color => fitSizes
    .map(size => ({ id: id + ':' + stable(color) + ':' + stable(size), color, size })))
});
// This is a candidate assortment for a private rehearsal, never fulfillment authority.
export const PRODUCTS = [
  product('noodle-tee', 'Noodle Night Two-Bear Tee', 'Tees', 'Moma and Poppa on a soft unisex tee: cream ink on Black, charcoal ink on Soft Cream.', 'noodle-tee', ['Black','Soft Cream'], sizes.tee,
    'Featured tee · sample pending', { 'Soft Cream': '/app/bundle-assets/noodle-tee-cream.jpg' }),
  product('hugs-mug', 'HUGSLinks Cozy Bear Mug', 'Mugs', 'The blue-hat HUGSLinks bear on a white glossy mug.', 'mug', ['White'], ['11 oz'],
    '11 oz · White glossy'),
  product('fluff-mug', 'HUGSLinks Born to Be Fluff Mug', 'Mugs', 'The vintage biker bear on a white glossy mug.', 'born-to-be-fluff-mug', ['White'], ['11 oz'],
    '11 oz · White glossy')
];
// Approved retail in this private draft only; supplier quotes and live pricing are separate.
export const STREETWEAR_PRODUCTS = [
  product('golden-new-york-hoodie','Golden Old New York Hoodie','Hoodies','Vintage gilded typography. Soft fleece, 100% cotton face, 65% ring-spun cotton / 35% polyester.', 'streetwear-gold-ny', ['Black'], ['XS','S','M','L','XL','2XL','3XL','4XL'], 'Cotton Heritage M2580 · DTG'),
  product('my-own-bread-hoodie','My Own Bread Hoodie','Hoodies','Original bread and growth artwork on cozy black fleece.', 'streetwear-my-bread', ['Black'], ['XS','S','M','L','XL','2XL','3XL','4XL'], 'Cotton Heritage M2580 · DTG'),
  product('hugs-heart-snapback','HUGSLinks House Heart Snapback','Caps','Electric-blue house-heart and gold ring embroidery.', 'streetwear-house-cap', ['Black'], ['One size'], 'Yupoong 6089M · flat embroidery'),
  product('golden-ny-snapback','Golden NY Signature Snapback','Caps','Custom vintage gold NY monogram embroidered on a structured straight-brim cap.', 'streetwear-ny-cap', ['Black'], ['One size'], 'Otto 125-978 · flat embroidery')
];
export const RETAIL_CENTS = Object.freeze({ 'noodle-tee': 2499, 'hugs-mug': 1899, 'fluff-mug': 1899, 'golden-new-york-hoodie':4999, 'my-own-bread-hoodie':4999, 'hugs-heart-snapback':3299, 'golden-ny-snapback':3299 });
export function bundleSubtotal(cart, cards) {
  const products = (cart?.lines || []).reduce((sum, row) => {
    const detail = lineDetail(row);
    return sum + (detail ? RETAIL_CENTS[detail.product.id] * row.quantity : 0);
  }, 0);
  const card = cart?.cardId === null ? 0 : cards.get(cart?.cardId)?.price ?? null;
  return { products, beforeShipping: card === null ? null : card + products };
}
export const NEXT_DROP = Object.freeze({
  title:'Noodle Night Short Pajama Set',
  details:'Vanilla Cream with cherry-red artwork and white trim · short-sleeve top + matching shorts · XS–2XL',
  label:'In development. Not available in this draft cart.'
});
const lookup = new Map([...PRODUCTS,...STREETWEAR_PRODUCTS].flatMap(p => p.variants.map(v => [v.id, { product: p, variant: v }])));
const safePreviewPath = value => typeof value === 'string' && /^\/(?:app\/|hugs-cards\.html(?:[?#]|$)|[a-z0-9-]+\.html(?:[?#]|$))/.test(value) && !/[\\\r\n]/.test(value) && !value.startsWith('//');
const isPublicCardId = value => typeof value === 'string' && /^[a-z0-9-]+:[a-z0-9-]+$/.test(value) && value.length < 80;
export function makeCards(raw) {
  const out = new Map();
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!r || !isPublicCardId(r.id) || !safePreviewPath(r.previewUrl) || typeof r.title !== 'string') continue;
    const price = r.price === 'Free' ? 0 : /^\$\d{1,3}\.\d{2}$/.test(String(r.price)) ? Math.round(Number(r.price.slice(1)) * 100) : null;
    out.set(r.id, { id: r.id, title: r.title.slice(0,150), previewUrl: r.previewUrl, cover: typeof r.cover === 'string' ? r.cover : '', price });
  }
  return out;
}
export function safeCart(input, cards) {
  if (!input || (input.cardId !== null && !cards.has(input.cardId)) || !Array.isArray(input.lines)) return null;
  const lines = new Map();
  for (const row of input.lines.slice(0,MAX_LINES * 2)) {
    if (!row || !lookup.has(row.variantId) || !Number.isInteger(row.quantity) || row.quantity < 1) continue;
    if (!lines.has(row.variantId) && lines.size >= MAX_LINES) continue;
    lines.set(row.variantId, Math.min(MAX_QUANTITY, (lines.get(row.variantId) || 0) + row.quantity));
  }
  return { cardId: input.cardId, lines: Array.from(lines, ([variantId,quantity]) => ({ variantId,quantity })) };
}
export function readBundles(store, cards) {
  try {
    const data = JSON.parse(store.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(data) ? data.slice(0,24).map(x => safeCart(x,cards)).filter(Boolean) : [];
  } catch { return []; }
}
export function writeBundle(store, incoming, cards) {
  const cart = safeCart(incoming, cards);
  if (!cart) return false;
  try {
    const bundles = readBundles(store,cards).filter(c => c.cardId !== cart.cardId);
    store.setItem(STORAGE_KEY, JSON.stringify([cart,...bundles].slice(0,24)));
    return true;
  } catch { return false; }
}
export function updateLine(cart, variantId, change) {
  if (!lookup.has(variantId) || !Number.isInteger(change) || ![-1,1].includes(change)) return cart;
  const target = cart.lines.find(l => l.variantId === variantId);
  if (!target && (change < 0 || cart.lines.length >= MAX_LINES)) return cart;
  if (target && target.quantity === MAX_QUANTITY && change > 0) return cart;
  let lines = cart.lines.filter(l=>l.variantId!==variantId);
  const quantity = (target?.quantity || 0) + change;
  if (quantity) lines = target ? cart.lines.map(l => l.variantId===variantId ? { variantId,quantity } : l) : [...lines,{variantId,quantity}];
  return { ...cart, lines };
}
export const removeLine = (cart,variantId) => ({ ...cart, lines:cart.lines.filter(l=>l.variantId!==variantId) });
export const countItems = cart => cart?.lines.reduce((n,l)=>n+l.quantity,0) || 0;
export const lineDetail = row => lookup.get(row.variantId);
export function searchProducts(query, group) {
  const words = String(query || '').slice(0,100).toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').trim().split(/\s+/).filter(Boolean);
  return PRODUCTS.filter(p => (!group || group===p.family) && words.every(w=>[p.title,p.description,p.family,p.variants.map(v=>v.color).join(' ')].join(' ').toLowerCase().includes(w)));
}
// Published Printful standard category rates, verified 2026-12-15.
const FLAT_RATES = Object.freeze({'noodle-tee': [495,220], 'hugs-mug': [669,350], 'fluff-mug': [669,350]});
export function shippingReview(cart, {market='contiguous-us',now=Date.now()}={}) {
  const invalid = reason => ({valid:false,canCheckout:false,reason});
  if (!cart?.lines.length) return invalid('Add a product before estimating shipping.');
  if (market !== 'contiguous-us') return invalid('No estimate is available outside the contiguous U.S.');
  const groups = new Map(), variants = new Set();
  for (const row of cart.lines) {
    const productId = lineDetail(row)?.product.id;
    if (!productId || !Object.hasOwn(FLAT_RATES,productId) ||
        !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > MAX_QUANTITY ||
        variants.has(row.variantId)) return invalid('Shipping could not be estimated for these items.');
    variants.add(row.variantId);
    const category = productId === 'fluff-mug' ? 'hugs-mug' : productId;
    groups.set(category,(groups.get(category)||0)+row.quantity);
  }
  // The mug may be shipped separately. Apply one first-item rate per category.
  let baseCents=0;
  for (const [id,quantity] of groups) {
    const [first,additional] = FLAT_RATES[id];
    baseCents += first + (quantity-1)*additional;
  }
  // Use the calendar date in New York and add the holiday surcharge just once.
  const orderDay = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
    .formatToParts(now).reduce((parts,p)=>({...parts,[p.type]:p.value}),{});
  const date = orderDay.year+orderDay.month+orderDay.day;
  const surchargeCents = date >= '20261015' && date <= '20270117' ? 40 : 0;
  return {valid:true, mode:'preview', canCheckout:false, currency:'USD', itemCount:countItems(cart),
    shipmentsMaySplit:groups.size>1, surchargeCents, shippingCents:baseCents+surchargeCents};
}
export function previewEnabled(loc) {
  return loc?.protocol==='file:' || ['localhost','127.0.0.1','[::1]'].includes(loc?.hostname);
}
