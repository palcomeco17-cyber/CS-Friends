const V='csf-v57';
const SHELL=['./','index.html','style.css','script.js','manifest.json','loading.jpg','icon-192.png','open-voice.mp3','icon-512.png','icon-maskable-512.png'];
const CDN=['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','https://cdn.jsdelivr.net/npm/peerjs@1.5.2/dist/peerjs.min.js'];
// install: save the whole game (files + three.js + peerjs) so it opens with no internet
self.addEventListener('install',e=>{e.waitUntil((async()=>{
 const c=await caches.open(V);
 await Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})));
 await Promise.all(CDN.map(u=>fetch(u,{mode:'cors'}).then(r=>{if(r.ok)return c.put(u,r)}).catch(()=>{})));
 await self.skipWaiting()})())});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET')return;
 if(CDN.includes(r.url)){ // libraries: saved copy first
  e.respondWith(caches.match(r.url).then(m=>m||fetch(r.url,{mode:'cors'}).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r.url,cp))}return res})));return}
 if(u.origin!==location.origin)return;
 // game files: newest from network, saved copy when offline
 e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})
  .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
