/* deja abrir la app sin internet. Solo guarda esta página y el ícono; la app vive cifrada-firmada en el teléfono */
const C='ttc-transforma-1',F=['./','icono-180.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('ttc-transforma-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),s=new URL('./',self.registration.scope).pathname;if(e.request.method!=='GET'||u.origin!==location.origin||!(u.pathname===s||u.pathname===s+'index.html'||u.pathname===s+'icono-180.png'))return;const k=u.pathname.endsWith('.png')?'icono-180.png':'./';e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(k,c))}return r}).catch(()=>caches.match(k)))});
