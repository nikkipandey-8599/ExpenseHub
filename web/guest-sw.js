// Only the guest static shell is cached. Authentication, APIs and account HTML
// are never intercepted. Cache name is content-versioned by the build.
const CACHE='eh-guest-shell-__VERSION__';
const PREFIX='eh-guest-shell-';
const PATHS=['/guest/','/guest/style.css','/guest/fonts/dm-sans-400.woff','/guest/fonts/dm-sans-700.woff','/guest/app.js','/guest/smart.js','/guest/fonts/manrope-700.woff','/guest/device.js','/guest/backup-crypto.js','/guest/record-validation.js','/guest/icon.png','/guest/icon-512.png','/guest/icon-maskable-192.png','/guest/icon-maskable-512.png','/guest/manifest.json'];
const ALLOWED=new Set(PATHS);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
   await Promise.all(PATHS.map(async path=>{
     const response=await fetch(new Request(new URL(path,self.location.origin),{credentials:'omit',cache:'reload',redirect:'error'}));
     if(!response.ok||response.redirected||new URL(response.url).origin!==self.location.origin)throw Error('Unable to cache guest shell');
     await cache.put(path,response);
   }));
 }catch(e){await caches.delete(CACHE);throw e}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||!ALLOWED.has(url.pathname))return;
 if(url.search&&!(request.mode==='navigate'&&url.pathname==='/guest/'))return;
 event.respondWith((async()=>{
   const cache=await caches.open(CACHE),saved=await cache.match(url.pathname);
   return saved||fetch(request);
 })());
});
