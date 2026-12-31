import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const assets = '<link rel="stylesheet" href="/community-notice.css"><script defer src="/community-notice.js"></script>';
const excluded = new Set(['node_modules', 'netlify', 'assets']);
const hosts = new Map();
function prepare(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || excluded.has(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) prepare(path);
    if (!entry.isFile() || !path.endsWith('.html')) continue;
    const html = readFileSync(path, 'utf8');
    for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["'](https?:\/\/[^"']+)["']/gi)) {
      try {
        const hostname = new URL(match[1]).hostname;
        if (['hugslinks.com', 'www.hugslinks.com'].includes(hostname)) continue;
        if (!hosts.has(hostname)) hosts.set(hostname, new Set());
        hosts.get(hostname).add(path);
      } catch {}
    }
    if (!html.includes(assets) && /<\/head>/i.test(html)) {
      writeFileSync(path, html.replace(/<\/head>/i, assets + '\n</head>'));
    }
  }
}
prepare('.');
for (const [host, paths] of hosts) console.log(host + ': ' + [...paths].join(', '));

// Copy the exact customer-approved image into the site's own published assets.
const backPath='assets/hugs-card-back-navy-watermark.png';
const expected='0c15f750137f15e9a8b2a4a8897090b19f83e5c4d6208f804707ae324f194407';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
let backBytes;try{backBytes=readFileSync(backPath)}catch{}
if(!backBytes || hash(backBytes)!==expected){
 const res=await fetch('https://cdn.pika.art/v2/creation/uploads/2da8db2d-39d6-4eef-af1b-4c96a7c32d88/82a1de1c879246c9a9051bc8c9f2dadc.png',{signal:AbortSignal.timeout(30000)});
 if(!res.ok)throw new Error('Approved card-back download failed: '+res.status);
 backBytes=Buffer.from(await res.arrayBuffer());
 if(hash(backBytes)!==expected)throw new Error('Approved card-back checksum mismatch');
 writeFileSync(backPath,backBytes);
}
console.log('Verified exact approved card-back PNG: '+hash(backBytes));

await import('./prepare-hugs-gifs.mjs');

await import('./prepare-music-visibility.mjs');
