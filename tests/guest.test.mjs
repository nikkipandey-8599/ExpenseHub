import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import platform from '../worker/platform.js';
const origin='https://expensehub.noteshub.tech';
const DB=new DatabaseSync(':memory:');
DB.exec(readFileSync(new URL('../migrations/0001_auth.sql',import.meta.url),'utf8'));
const env={DB,PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:'a-test-secret-not-for-production-000000000',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',RESEND_API_KEY:'test',EMAIL_FROM:'test@example.com',SUPPORT_EMAIL:'support@example.com'};
const req=(path,init={})=>platform.fetch(new Request(origin+path,init),env);
const assets=['/guest/','/guest/style.css','/guest/fonts/dm-sans-400.woff','/guest/fonts/dm-sans-700.woff','/guest/app.js','/guest/smart.js','/guest/fonts/manrope-700.woff','/guest/device.js','/guest/backup-crypto.js','/guest/record-validation.js','/guest/icon.png','/guest/icon-512.png','/guest/icon-maskable-192.png','/guest/icon-maskable-512.png','/guest/manifest.json'];
test('guest shell and exact offline assets are public, but private root, scripts and APIs retain authentication',async()=>{
 const redirect=await req('/guest');assert.equal(redirect.status,308);assert.equal(redirect.headers.get('Location'),origin+'/guest/');
 const r=await req('/guest/');assert.equal(r.status,200);assert.match(r.headers.get('X-Robots-Tag'),/noindex/);
 const html=await r.text();assert.match(html,/data-mode="guest"/);assert.match(html,/src="\/guest\/app.js"/);assert.match(html,/href="\/guest\/manifest.json"/);
 for(const path of assets){const result=await req(path);assert.equal(result.status,200,path);assert.match(result.headers.get('Cache-Control'),/no-store/)}
 const manifest=await (await req('/guest/manifest.json')).json();assert.equal(manifest.start_url,'/guest/');assert.equal(manifest.scope,'/guest/');
 assert.equal((await req('/guest/sw.js')).status,200);
 assert.equal((await req('/guest/api/account')).status,404);
 assert.equal((await req('/api/account')).status,401);assert.equal((await req('/api/workspace')).status,401);
 assert.equal((await req('/app.js')).status,303);
 assert.equal((await req('/')).headers.get('Location'),'/welcome');
 const sitemap=await (await req('/sitemap.xml')).text();assert.ok(!sitemap.includes('/guest/'));
});
function simulateSW(source,{rejectPath=null}={}){
 const handlers={},store=new Map(),network=[],deleted=[],claims=[];let offline=false;
 const caches={
   async open(name){if(!store.has(name))store.set(name,new Map());const cache=store.get(name);return {async put(key,value){cache.set(key,value)},async match(key){return cache.get(key)}}},
   async keys(){return [...store.keys()]},
   async delete(name){deleted.push(name);return store.delete(name)}
 };
 const fakeFetch=async request=>{network.push(request);if(offline)throw Error('offline');const path=new URL(request.url).pathname;return {ok:rejectPath!==path,redirected:false,url:request.url,body:path}};
 const self={location:{origin},clients:{claim:async()=>claims.push(true)},addEventListener:(k,fn)=>handlers[k]=fn};
 const context={self,caches,fetch:fakeFetch,URL,Request,Set,Error,Promise};vm.createContext(context);vm.runInContext(source,context);
 function event(name){let promise;handlers[name]({waitUntil:v=>promise=v});return promise}
 function hit(path,{method='GET',mode='navigate',host=origin}={}){let promise;handlers.fetch({request:{url:host+path,method,mode},respondWith:v=>promise=v});return promise}
 return {store,network,deleted,claims,event,hit,offline:()=>offline=true};
}
test('guest service worker caches only credentials-omitted static paths and serves offline shell',async()=>{
 const source=await (await req('/guest/sw.js')).text();
 assert.match(source,/eh-guest-shell-[a-f0-9]{20}/);assert.ok(!source.includes('__VERSION__'));
 const sw=simulateSW(source);
 await sw.event('install');
 assert.deepEqual(sw.network.map(r=>new URL(r.url).pathname).sort(),assets.slice().sort());
 assert.ok(sw.network.every(r=>r.credentials==='omit'&&r.redirect==='error'));
 sw.store.set('eh-guest-shell-old',new Map());sw.store.set('unrelated-cache',new Map());
 await sw.event('activate');assert.deepEqual(sw.deleted,['eh-guest-shell-old']);assert.ok(sw.store.has('unrelated-cache'));
 sw.offline();
 for(const path of assets)assert.equal((await sw.hit(path)).body,path);
 assert.equal((await sw.hit('/guest/?source=home')).body,'/guest/');
 for(const path of ['/','/login','/api/account','/api/workspace','/api/auth/get-session','/guest/api/account','/app.js','/guest/unlisted','/guest/app.js?query=1'])assert.equal(sw.hit(path,{mode:'cors'}),undefined,path);
 assert.equal(sw.hit('/guest/',{method:'POST'}),undefined);assert.equal(sw.hit('/guest/',{host:'https://other.example'}),undefined);
});
test('guest service worker rejects partial installation and deletes incomplete cache',async()=>{
 const source=readFileSync(new URL('../web/guest-sw.js',import.meta.url),'utf8');
 const sw=simulateSW(source,{rejectPath:'/guest/app.js'});
 await assert.rejects(sw.event('install'));
 assert.equal(sw.store.size,0);
});
