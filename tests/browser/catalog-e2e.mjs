// Browser regression harness (Playwright). Not part of `node --test`. Run against `netlify dev --port 8889`:
//   npm i --prefix /tmp/pw playwright && npx --prefix /tmp/pw playwright install chromium
//   cp tests/browser/catalog-e2e.mjs /tmp/pw/ && node /tmp/pw/catalog-e2e.mjs   (evidence in /tmp/evidence)
// Serves local preview files under the production origin, mocks every card-app/Stripe/admin call,
// and aborts all other outbound requests, so nothing can be charged or sent.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
mkdirSync('/tmp/evidence', { recursive: true });
const LOCAL = 'http://localhost:8889';
const LIVE = 'https://hugslinks.com';
const results = []; const ok = (name, pass, detail='') => { results.push({ name, pass, detail }); console.log((pass?'PASS ':'FAIL ')+name+(detail?' — '+detail:'')); };
const outbound = []; const cardAppCalls = []; const ownerCalls = []; const freeCalls = [];
const b = await chromium.launch();
const ownerGrant = Buffer.from(JSON.stringify({ email: 'owner-test@example.test', exp: Date.now() + 3600e3 })).toString('base64url') + '.mocksig';
let vipUnavailable = false;

async function ctx(vp) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' });
  await c.route('**/*', async route => {
    const req = route.request(); const url = new URL(req.url());
    if (url.origin === LOCAL) {
      if (url.pathname.includes('/.netlify/functions/hugs-card-links')) return route.fulfill({ json: { ok: true, cards: [], nextOffset: null, vipMembershipUnavailable: vipUnavailable } });
      return route.continue();
    }
    if (url.origin === LIVE) {
      if (url.pathname === '/.netlify/functions/admin-send-birthday-hug' && req.method() === 'POST') { ownerCalls.push(req.postDataJSON()); return route.fulfill({ json: { ok: true, link: LIVE + '/app/birthday-hugs.html#open=mock', delivery: { recipient: 'accepted', sender: 'accepted' } } }); }
      if (url.pathname === '/.netlify/functions/admin-send-birthday-hug') return route.fulfill({ json: { ok: true, cards: [] } });
      if (url.pathname === '/.netlify/functions/free-winter-hug') { freeCalls.push(req.postDataJSON()); return route.fulfill({ json: { ok: true, link: LIVE + '/app/winter-hug.html#hug=mock' } }); }
      if (url.pathname.startsWith('/.netlify/functions/vip-')) return route.fulfill({ json: { ok: true, open: false, issued: 0, limit: 3333 } });
      if (url.pathname === '/.netlify/functions/hugs-card-links') return route.fulfill({ json: { ok: true, cards: [], nextOffset: null, vipMembershipUnavailable: vipUnavailable } });
      // Serve this branch's local preview files under the production origin so origin-gated checkout code runs.
      const r = await route.fetch({ url: LOCAL + url.pathname + url.search, headers: { ...req.headers(), host: 'localhost:8889' } }).catch(() => null);
      return r ? route.fulfill({ response: r }) : route.abort();
    }
    if (url.hostname === 'hugslinks-card-app.netlify.app' && url.pathname.startsWith('/.netlify/functions/')) {
      const body = req.postData() ? (() => { try { return JSON.parse(req.postData()); } catch { return req.postData(); } })() : null;
      cardAppCalls.push({ path: url.pathname, method: req.method(), body });
      if (body && body.card !== undefined) return route.fulfill({ json: { url: 'https://checkout.stripe.com/c/pay/cs_test_MOCK' } });
      return route.fulfill({ json: { ok: true, cards: [], nextOffset: null, open: false } });
    }
    if (url.hostname === 'checkout.stripe.com') return route.fulfill({ contentType: 'text/html', body: '<title>MOCK STRIPE</title><h1>Mock checkout — no charge</h1>' });
    // Read-only artwork from the card app / hugscard / CDN is allowed; nothing else leaves the machine.
    if (req.method() === 'GET' && ['image', 'media', 'font'].includes(req.resourceType())) return route.continue();
    outbound.push(req.method() + ' ' + url.origin + url.pathname);
    return route.abort();
  });
  return c;
}
const vis = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length); }, sel);

for (const [name, vp] of [['mobile', { width: 390, height: 844 }], ['desktop', { width: 1366, height: 900 }]]) {
  const c = await ctx(vp); const p = await c.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
  // Homepage -> /app/
  await p.goto(LOCAL + '/', { waitUntil: 'domcontentloaded' });
  const appLinks = await p.$$eval('a[href]', as => as.map(a => a.getAttribute('href')).filter(h => /^\/app\/?($|#|\?)|hugslinks\.com\/app\/?($|#)/.test(h)));
  ok(name + ': homepage links to /app/', appLinks.length > 0, appLinks.slice(0, 3).join(', '));
  // /app/ loading -> full catalog
  await p.goto(LOCAL + '/app/', { waitUntil: 'domcontentloaded' });
  const early = await p.evaluate(() => ({ empty: !document.getElementById('category-empty').hidden, vip: !document.getElementById('vipMembershipNotice').hidden }));
  ok(name + ': /app/ never shows "No cards match" or membership failure during load', !early.empty && !early.vip);
  await p.waitForFunction(() => document.getElementById('catalog-status').hidden, null, { timeout: 15000 });
  await p.screenshot({ path: `/tmp/evidence/app-${name}.png`, fullPage: false });
  const c1 = await p.evaluate(() => ({ grid: document.querySelectorAll('#card-grid > article').length, count: document.getElementById('catalog-count').textContent, more: !document.getElementById('catalog-more').hidden, empty: !document.getElementById('category-empty').hidden, vip: !document.getElementById('vipMembershipNotice').hidden }));
  ok(name + ': /app/ Ready to Send shows first page of full catalog', c1.grid === 24 && c1.more && !c1.empty && !c1.vip, JSON.stringify(c1));
  while (await vis(p, '#catalog-more')) await p.click('#catalog-more');
  const all = await p.evaluate(() => { const cards = [...document.querySelectorAll('#card-grid > article')]; return { n: cards.length, ids: new Set(cards.map(c => c.dataset.card)).size, framed: cards.filter(c => c.querySelector('.catalog-hug-frame img')).length,
    navy: cards.filter(c => getComputedStyle(c.querySelector('.card-cover')).backgroundColor === 'rgb(11, 28, 66)').length, titles: cards.filter(c => c.querySelector('h3')?.textContent.trim()).length,
    animated: cards.filter(c => c.classList.contains('animated-hug-identified')).length, links: cards.filter(c => c.querySelector('a[href]')).length, scrollX: document.documentElement.scrollWidth > innerWidth }; });
  ok(name + ': /app/ offers all 149 ready-to-send cards in uniform navy frames', all.n === 149 && all.ids === 149 && all.framed === 149 && all.navy === 149 && all.titles === 149 && all.links === 149 && !all.scrollX, JSON.stringify(all));
  await p.fill('#catalog-search', 'zzzz-no-such-card'); await p.waitForTimeout(100);
  ok(name + ': empty state appears only for a real no-match search', await vis(p, '#category-empty'));
  await p.click('#clear-card-search');
  await p.click('[data-filter="birthday"]'); const bday = await p.textContent('#catalog-count');
  ok(name + ': legacy Birthday filter covers master catalog', parseInt(bday) >= 19, bday);
  await p.click('[data-filter="animated"]'); const anim = await p.$$eval('#card-grid > article', a => a.length);
  ok(name + ': Exclusive Animated filter keeps the separate animated showcase', anim >= 5, anim + ' tiles');
  ok(name + ': no page errors on /app/', errors.length === 0, errors.join(' | '));
  // Error state: catalog API down
  const pe = await c.newPage(); await pe.route('**/api/card-catalog', r => r.fulfill({ status: 503, json: { ok: false } }));
  await pe.goto(LOCAL + '/app/', { waitUntil: 'networkidle' });
  const errState = await pe.evaluate(() => ({ status: document.getElementById('catalog-status').textContent, retry: !document.getElementById('catalog-retry').hidden, cards: document.querySelectorAll('#card-grid > article').length, empty: !document.getElementById('category-empty').hidden }));
  ok(name + ': catalog outage shows an error with retry and keeps featured cards', errState.retry && errState.cards > 0 && !errState.empty && /didn’t load/.test(errState.status), JSON.stringify(errState));
  await pe.close();
  // My Cards unauthenticated
  await p.goto(LOCAL + '/app/#saved', { waitUntil: 'networkidle' });
  ok(name + ': My Cards (signed out) hides membership failure', !(await vis(p, '#vipMembershipNotice')));
  // Shop
  await p.goto(LOCAL + '/app/shop.html', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => /cards?$/.test(document.getElementById('results-count').textContent), null, { timeout: 15000 });
  const shop = await p.evaluate(() => ({ cards: document.querySelectorAll('#shop-grid > article').length, navy: [...document.querySelectorAll('#shop-grid .card-cover')].filter(e => getComputedStyle(e).backgroundColor === 'rgb(11, 28, 66)').length,
    collections: document.querySelectorAll('.tree-collection').length, liveSubs: document.querySelectorAll('.tree-subs li:not(.tree-all):not(.planned)').length, planned: document.querySelectorAll('.tree-subs li.planned').length,
    plannedLinks: document.querySelectorAll('.tree-subs li.planned a').length, summary: document.getElementById('taxonomy-summary').textContent, scrollX: document.documentElement.scrollWidth > innerWidth }));
  ok(name + ': shop lists 149 cards, 30 collections, 293 subcategories', shop.cards === 149 && shop.navy === 149 && shop.collections === 30 && shop.liveSubs + shop.planned === 293 && shop.plannedLinks === 0 && !shop.scrollX, JSON.stringify(shop));
  await p.screenshot({ path: `/tmp/evidence/shop-${name}.png` });
  await p.locator('.tree-collection summary', { hasText: 'Caregiver' }).first().click();
  ok(name + ': collection expands (aria via <details>)', await p.locator('.tree-collection', { hasText: 'Caregiver' }).first().evaluate(d => d.open));
  await p.locator('.tree-collection[open] .tree-subs a').nth(1).click();
  const sub = await p.evaluate(() => ({ url: location.search, n: document.querySelectorAll('#shop-grid > article').length }));
  ok(name + ': subcategory link filters and updates deep link', /collection=caregiver&sub=/.test(sub.url) && sub.n > 0, JSON.stringify(sub));
  for (const [q, min] of [['?collection=truth-heals', 21], ['?emotion=apology', 1], ['?recipient=parent', 1], ['?character=penguins', 1], ['?format=animated&shop=animated', 6], ['?q=mom', 1], ['?q=subway', 1], ['?collection=invitations-announcements', 149], ['?sub=not-a-real-sub', 149]]) {
    await p.goto(LOCAL + '/app/shop.html' + q, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => /cards?$/.test(document.getElementById('results-count').textContent));
    const n = await p.$$eval('#shop-grid > article', a => a.length);
    ok(name + ': deep link ' + q, q.includes('format=animated') ? n === 6 : n >= min, n + ' cards');
  }
  await p.goto(LOCAL + '/app/shop.html', { waitUntil: 'networkidle' });
  await p.focus('#tab-occasion'); await p.keyboard.press('ArrowRight');
  ok(name + ': shop tabs keyboard-operable', await p.evaluate(() => document.activeElement.id === 'tab-emotion' && document.activeElement.getAttribute('aria-selected') === 'true'));
  await c.close();
}

// Representative preview links (one per page) + checkout routing under production origin with mocks
const c = await ctx({ width: 390, height: 844 }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(p.url() + ': ' + e.message));
const sample = ['/app/birthday-hugs.html?card=3&preview=1', '/app/anytime-hugs.html?card=4', '/app/thanksgiving-truth.html?card=10', '/app/all-infinity.html?card=16', '/app/gen-z-holiday-hugs.html?card=10', '/app/christmas-2026.html?card=4', '/app/thanksgiving-2026.html?card=11', '/app/thinking-of-you.html?card=5&preview=1', '/anniversary-motion.html', '/nyc-ride-hugs-card.html', '/free-911-hugs-card.html', '/app/winter-hug.html', '/motion-hug.html?card=heres-a-hug-original'];
for (const path of sample) { const r = await p.goto(LIVE + path, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600); ok('preview link ' + path, r.status() === 200 && (await p.title()).length > 0, r.status() + ' · ' + await p.title()); }
await p.goto(LIVE + '/app/birthday-hugs.html?card=3', { waitUntil: 'networkidle' });
const form = await p.$('#send-hug');
if (form && await form.isVisible()) {
  await p.evaluate(() => { const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; }; set('sender-email', 'buyer@example.test'); set('recipient-email', 'recipient@example.test'); set('sender', 'Tester'); set('recipient', 'Friend'); set('message', 'Mock test'); });
  await Promise.all([p.waitForURL(/checkout\.stripe\.com/, { timeout: 10000 }).catch(() => null), p.click('#send-hug button[type=submit]')]);
  const last = cardAppCalls.at(-1);
  ok('checkout routing: classic card posts to card-app checkout and redirects to (mock) Stripe', /checkout\.stripe\.com/.test(p.url()) && last?.path === '/.netlify/functions/birthday-hugs-live' && last.body.card === 3 && last.body.ownerTest === false, last?.path + ' card=' + last?.body?.card);
} else ok('checkout routing: send form visible on birthday page', false, 'form not visible');
// Free bypass: winter HUG never calls checkout
await p.goto(LIVE + '/app/', { waitUntil: 'domcontentloaded' });
await p.evaluate(() => sessionStorage.setItem('hugs-card-sender', JSON.stringify({ session: 'mock-session', email: 'buyer@example.test' })));
const before = cardAppCalls.filter(x => x.body?.card !== undefined).length;
await p.goto(LIVE + '/app/winter-hug.html', { waitUntil: 'networkidle' });
const winterForm = await p.$('#winter-form:not([hidden]) #winter-recipient');
if (winterForm) {
  await p.fill('#winter-recipient', 'Friend'); await p.fill('#winter-sender', 'Tester'); await p.fill('#winter-email', 'recipient@example.test'); await p.fill('#winter-message', 'Mock');
  await p.locator('#winter-recipient').evaluate(e => e.form.requestSubmit()); await p.waitForTimeout(800);
  const status = await p.evaluate(() => document.body.innerText.match(/No payment was taken/)?.[0] || '');
  ok('free bypass: Winter HUG sends through free path with no checkout', freeCalls.length === 1 && cardAppCalls.filter(x => x.body?.card !== undefined).length === before && !/stripe/.test(p.url()) && !!status, 'free calls ' + freeCalls.length);
} else ok('free bypass: Winter HUG form available when signed in', false);
// Authenticated owner no-charge verification path (mocked admin endpoint)
await p.goto(LIVE + '/app/birthday-hugs.html#owner-test=' + ownerGrant, { waitUntil: 'networkidle' });
const banner = await p.evaluate(() => document.body.innerText.includes('Owner test mode · No payment'));
const sendHidden = await p.evaluate(() => { const f = document.getElementById('send-hug'); return !f || getComputedStyle(f).display === 'none'; });
await p.click('#cards button.cover[data-card="3"]').catch(() => {});
await p.waitForTimeout(300);
const ownerBtn = p.locator('button', { hasText: 'Send test without payment' });
if (await ownerBtn.count()) {
  await p.evaluate(() => { for (const id of ['recipient', 'sender', 'message']) { const e = document.getElementById(id); if (e && !e.value) e.value = 'Owner mock'; } });
  const checkoutBefore = cardAppCalls.filter(x => x.body?.card !== undefined).length;
  await ownerBtn.first().evaluate(b => b.form.requestSubmit()); await p.waitForTimeout(800);
  const st = await p.evaluate(() => [...document.querySelectorAll('[role=status]')].map(e => e.textContent).join(' | '));
  ok('owner no-charge path: banner shown, checkout hidden, admin send called with owner grant, no checkout', banner && sendHidden && (ownerCalls.length === 1 && cardAppCalls.filter(x => x.body?.card !== undefined).length === checkoutBefore && /No payment was taken|Choose a card/.test(st)), `banner=${banner} hidden=${sendHidden} ownerCalls=${ownerCalls.length} status=${st.slice(0, 160)}`);
} else ok('owner no-charge path: owner test form mounted', false, 'banner=' + banner);
// Membership notice: signed-in, server reports unavailable -> notice shown only after the check
for (const flag of [false, true]) {
  vipUnavailable = flag;
  await p.goto(LIVE + '/app/#saved', { waitUntil: 'domcontentloaded' }); await p.reload({ waitUntil: 'domcontentloaded' });
  const beforeCheck = await vis(p, '#vipMembershipNotice');
  await p.waitForLoadState('networkidle'); await p.waitForTimeout(1200);
  ok('signed-in My Cards: notice not shown before the membership check returns', beforeCheck === false);
  ok('signed-in My Cards, membership ' + (flag ? 'unavailable' : 'available') + ': notice ' + (flag ? 'shown' : 'hidden'), (await vis(p, '#vipMembershipNotice')) === flag, await p.evaluate(() => document.getElementById('libraryStatus')?.textContent || ''));
}
ok('no page errors on preview/checkout pages', errs.length === 0, errs.slice(0, 5).join(' | '));
ok('no unmocked outbound non-asset requests', outbound.filter(x => !/^GET /.test(x)).length === 0, [...new Set(outbound)].slice(0, 12).join(' ; '));
await c.close(); await b.close();
const fs = await import('node:fs'); fs.mkdirSync('/tmp/evidence',{recursive:true});fs.writeFileSync('/tmp/evidence/results.json', JSON.stringify({ results, cardAppCalls: cardAppCalls.map(x => ({ path: x.path, method: x.method, card: x.body?.card, ownerTest: x.body?.ownerTest })), ownerCalls: ownerCalls.length, freeCalls: freeCalls.length, blockedOutbound: [...new Set(outbound)] }, null, 1));
console.log('TOTAL', results.filter(r => r.pass).length + '/' + results.length);
