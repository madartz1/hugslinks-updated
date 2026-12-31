import { readFileSync, writeFileSync } from 'node:fs';

// Temporary storefront-only hold. Keep preview builds and the authenticated
// recipient/owner reader intact. The backend payment gate stays independent.
export function applyMusicHold(root = '.', context = process.env.CONTEXT) {
  if (context !== 'production') return false;
  const edit = (path, replacements) => {
    const full = root + '/' + path;
    let source = readFileSync(full, 'utf8');
    for (const [needle, value] of replacements) {
      const next = source.replace(needle, value);
      if (next === source) throw new Error('Music hold marker missing in ' + path + ': ' + String(needle));
      source = next;
    }
    writeFileSync(full, source);
  };
  edit('app/index.html', [
    [/<section\s+id="hugs-music-feature"[^>]*>[\s\S]*?<\/section>\s*/i, ''],
    [/<a\s+href="\/app\/pass-the-mic\.html"[^>]*>[\s\S]*?<\/a>\s*/i, ''],
    [/<style id="hugs-music-feature-css">[\s\S]*?<\/style>/i, ''],
  ]);
  // An existing private order/complimentary URL still opens through normal
  // auth; owner test mode still uses the existing server-checked grant.
  // The visitor sees no public catalog, even before JavaScript initializes.
  edit('app/pass-the-mic.html', [
    ['<html lang="en">', '<html lang="en" data-music-hold>'],
    ['<title>Pass the Mic · HUGSLinks Music Cards</title>', '<title>HUGS Cards · HUGSLinks</title>'],
    [/<section class="music-hero"[^>]*>[\s\S]*?<\/section>/i, ''],
    ['<ul class="collection" id="music-cards"', '<ul hidden style="display:none" class="collection" id="music-cards"'],
    ['<noscript>Turn on JavaScript to open a HUGS Music Card.</noscript>', '<noscript><a href="/app/">Return to HUGS Cards</a></noscript>'],
    ['src="/app/pass-the-mic.js?v=6"', 'src="/app/pass-the-mic.js?v=6-music-hold"'],
  ]);
  edit('app/pass-the-mic.js', [
    ["const get = id => document.getElementById(id);", `const get = id => document.getElementById(id);
const musicHold = document.documentElement.hasAttribute('data-music-hold');
if (musicHold) {
  const hash = new URLSearchParams(location.hash.slice(1));
  const privateLink = uuid.test(hash.get('music') || '') || uuid.test(hash.get('complimentary') || '');
  if (!privateLink && !window.HugsCardOwnerTest) {
    location.replace('/app/');
    throw new Error('Public music catalog is temporarily unavailable.');
  }
  if (window.HugsCardOwnerTest) {
    get('music-cards').hidden = false;
    get('music-cards').style.removeProperty('display');
  }
}`],
    ["for (const [index, design] of cards.filter(item => !item.retired).entries()) {", "for (const [index, design] of cards.filter(item => !item.retired && (!musicHold || Boolean(window.HugsCardOwnerTest))).entries()) {"],
  ]);
  console.log('Production music storefront hidden; authenticated/owner reader retained.');
  return true;
}
applyMusicHold();
