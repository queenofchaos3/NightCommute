const CACHE='nightcommute-shell-v1';
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  const response=await fetch('/');
  if(!response.ok) throw new Error('App shell unavailable');
  const html=await response.clone().text();
  await cache.put('/',response);
  const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match=>match[1]);
  await cache.addAll(['/manifest.webmanifest','/icon.svg','/icon-192.png','/icon-512.png',...assets]);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('nightcommute-shell-')&&key!==CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin||/^(\/api|\/socket\.io)/.test(url.pathname)) return;
  if(event.request.mode==='navigate') event.respondWith(fetch(event.request).catch(()=>caches.match('/')));
  else if(url.pathname.startsWith('/assets/')||url.pathname.startsWith('/icon')||url.pathname==='/manifest.webmanifest')
    event.respondWith(caches.match(event.request).then(response=>response||fetch(event.request)));
});
