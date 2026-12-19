// 앱 설치용 서비스 워커: 항상 최신 파일을 먼저 받고, 오프라인일 때만 저장본을 씀
const CACHE='planner-v2';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c));return res})
    .catch(()=>caches.match(r).then(m=>m||caches.match('./index.html'))));
});
