'use strict';
const CACHE='hugs-cards-shell-v33';const SHELL=['/app/card-language-guide.html','/app/card-text.js','/app/card-account.js','/app/card-renderer.js','/app/card-viewer.js','/app/view-card.html','/app/card-delivery.js','/assets/hugs-card-closed-cover.webp','/assets/hugs-card-back.webp','/assets/hugs-cards-logo.webp','/hugs-cards-brand.css','/app/','/app/index.html','/app/create-card.html','/app/creator.css','/app/creator-extra.css','/app/creator.js','/app/app.css','/app/app.js','/app/icon.svg','/app/icon-192.png','/app/icon-512.png','/app/manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hugs-cards-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!SHELL.includes(url.pathname))return;event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(event.request,copy)))}return response}).catch(async()=>{const cached=await caches.match(event.request);if(cached)return cached;if(event.request.mode==='navigate')return caches.match('/app/index.html');return Response.error()}))});



