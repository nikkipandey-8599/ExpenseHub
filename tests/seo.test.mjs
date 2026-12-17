import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import platform from '../worker/platform.js';
import {GUIDE_PATHS,INDEXABLE_PATHS} from '../shared/public-pages.js';
import {calculate,parseMoney} from '../web/public-tools.js';
const origin='https://expensehub.noteshub.tech',old='https://expensehub-nikki.nikkipan848.workers.dev';
const DB=new DatabaseSync(':memory:');
DB.exec(readFileSync(new URL('../migrations/0001_auth.sql',import.meta.url),'utf8'));
const env={DB,PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:'a-test-secret-not-for-production-000000000',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',RESEND_API_KEY:'test',EMAIL_FROM:'test@example.com',SUPPORT_EMAIL:'support@example.com'};
const fetchPath=(path,init={},host=origin)=>platform.fetch(new Request(host+path,init),env);
test('all 7 guides have distinctive indexable HTML, metadata, working public links and validated canonical URLs without sign-in',async()=>{
 assert.equal(GUIDE_PATHS.length,7);
 const titles=new Set(),descriptions=new Set();
 for(const path of INDEXABLE_PATHS){
   const r=await fetchPath(path);
   assert.equal(r.status,200,path);
   assert.equal(r.headers.get('X-Robots-Tag'),null);
   assert.match(r.headers.get('Content-Security-Policy'),/script-src 'self'/);
   const html=await r.text();
   assert.ok(html.includes('rel="canonical" href="'+origin+path+'"'),path);
   assert.ok(html.includes('property="og:url" content="'+origin+path+'"'),path);
   assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,path);
   const title=html.match(/<title>([^<]+)<\/title>/)?.[1],desc=html.match(/<meta name="description" content="([^"]+)"/)?.[1];
   assert.ok(title&&desc,path);assert.ok(!titles.has(title));assert.ok(!descriptions.has(desc));
   titles.add(title);descriptions.add(desc);assert.ok(!html.includes('<!--CANONICAL-->'));
   for(const [,link] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)){
     if(link.startsWith('/icon')||link.endsWith('.css'))continue;
     assert.ok(['/','/login','/guest/','/reviews',...INDEXABLE_PATHS].includes(link),link);
   }
 }
 const home=await (await fetchPath('/welcome')).text();
 for(const path of GUIDE_PATHS)assert.ok(home.includes('href="'+path+'"'),path);
});
test('sitemap includes exactly public canonical pages; robots provides sitemap and excludes account API',async()=>{
 const r=await fetchPath('/sitemap.xml');assert.equal(r.status,200);
 const locations=[...(await r.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
 assert.deepEqual(locations,INDEXABLE_PATHS.map(p=>origin+p));
 for(const p of ['/api/account','/api/workspace','/login','/reset-password', '/'])assert.ok(!locations.includes(origin+p));
 const robots=await (await fetchPath('/robots.txt')).text();
 assert.match(robots,/Disallow: \/api\//);assert.ok(robots.includes('Sitemap: '+origin+'/sitemap.xml'));
});
test('guide HEAD, trailing slash normalization, unknown paths and login noindex',async()=>{
 const head=await fetchPath('/monthly-budget-planner',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
 const slash=await fetchPath('/monthly-budget-planner/?untrusted=1');assert.equal(slash.status,308);assert.equal(slash.headers.get('Location'),origin+'/monthly-budget-planner');
 const missing=await fetchPath('/some-random-page');assert.equal(missing.status,404);
 assert.match((await fetchPath('/login')).headers.get('X-Robots-Tag'),/noindex/);
 assert.equal((await fetchPath('/api/account')).status,401);
 assert.equal((await fetchPath('/api/workspace')).status,401);
 assert.equal((await fetchPath('/public-tools.js')).status,200);
});
test('legacy host redirects safe public URLs only, without old query strings; arbitrary hosts and private routes are blocked',async()=>{
 for(const p of ['/',...GUIDE_PATHS,'/welcome','/privacy','/terms','/sitemap.xml','/robots.txt']){
  const r=await fetchPath(p+'?token=private',{},old);
  assert.equal(r.status,308,p);assert.equal(r.headers.get('Location'),origin+(p==='/'?'/welcome':p));
 }
 for(const p of ['/api/account','/api/auth/callback/google','/api/workspace','/login','/reset-password','/app.js'])assert.equal((await fetchPath(p,{},old)).status,403,p);
 assert.equal((await fetchPath('/welcome',{method:'POST'},old)).status,403);
 assert.equal((await fetchPath('/welcome',{},'https://evil.example')).status,403);
});
test('budget calculator gives remaining funds and over-budget amount using integer paise',()=>{
 assert.deepEqual(calculate('budget',{income:'25000',essentials:'12000',other:'5000',savings:'3000'}).map(x=>x.paise),[2000000,500000]);
 assert.deepEqual(calculate('budget',{income:'100',essentials:'99.99',other:'0.02',savings:'0'}).map(x=>x.paise),[10001,1]);
 assert.equal(calculate('budget',{income:'100',essentials:'200',other:'0',savings:'0'})[1].label,'Amount over budget');
});
test('savings calculator handles completed goals and rounds monthly amount up',()=>{
 assert.deepEqual(calculate('savings',{target:'36000',saved:'6000',months:'10'}).map(x=>x.paise),[3000000,300000]);
 assert.deepEqual(calculate('savings',{target:'1',saved:'0',months:'3'}).map(x=>x.paise),[100,34]);
 assert.equal(calculate('savings',{target:'5',saved:'6',months:'1'})[1].paise,0);
 for(const months of ['0','1.5','1201','NaN','1e2',''])assert.throws(()=>calculate('savings',{target:'1',saved:'0',months}));
});
test('subscription calculator converts annual fees and rejects invalid monetary input',()=>{
 assert.deepEqual(calculate('subscriptions',{monthly:'500',annual:'1200'}).map(x=>x.paise),[720000,60000]);
 assert.equal(parseMoney('0.01'),1);
 for(const val of ['', '-1','NaN','Infinity','1e2','0.001','100000001','<script>'])assert.throws(()=>parseMoney(val));
});
