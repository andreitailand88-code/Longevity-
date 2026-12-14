const cacheName='longevity-63-shell-eufylife-import-v1';
const shell=['./','./index.html','./app.mjs','./eufy.mjs','./import-view.mjs','./model.mjs','./db.mjs','./view.mjs','./icons.mjs','./style.css','./app.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable.png'];
const urls=new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('longevity-63-shell-')&&key!==cacheName).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const {request}=event;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin) return;
  const target=request.mode==='navigate'?new URL('./index.html',self.registration.scope).href:request.url;
  if(!urls.has(target)) return;
  event.respondWith(caches.open(cacheName).then(cache=>cache.match(target)).then(response=>response??fetch(request)));
});
