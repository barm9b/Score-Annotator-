const V='sa-v51';
const SHELL=['./','index.html','pdf.min.js','pdf.worker.min.js','vexflow.js','notation.js','finder.js','reader.js','follow.js','notes.js','piano.js','pdf-lib.min.js','manifest.webmanifest','icon-192.png','icon-512.png'];
// the reader of printed names is large and seldom changes: it has its own cache, and the app installs without it if it has to
const OCR='sa-ocr-1',OCRF=['ocr/tesseract.min.js','ocr/worker.min.js','ocr/tesseract-core-simd-lstm.wasm.js','ocr/eng.traineddata.gz'];
// the note reader is larger still: the app fetches it when someone first asks for it (NT in index.html)
const NOTES='sa-notes-1';
const getOcr=()=>caches.open(OCR).then(c=>Promise.all(OCRF.map(f=>c.match(f).then(m=>m||c.add(f)).catch(()=>{}))));
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(getOcr).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!==OCR&&k!==NOTES).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin===location.origin&&/\/ocr\//.test(u.pathname)){
    e.respondWith(caches.open(OCR).then(c=>c.match(r,{ignoreSearch:true}).then(m=>m||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}))));
  }else if(u.origin===location.origin&&/\/notes\//.test(u.pathname)){
    e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>m||fetch(r)));
  }else if(u.origin===location.origin){
    // app files: network first so updates arrive, cache when offline
    e.respondWith(fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))));
  }else if(/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res})));
  }
});
