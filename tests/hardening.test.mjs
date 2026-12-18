import {test,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import platform from '../worker/platform.js';
import core from '../dist/server/index.js';
const origin='https://expensehub.example';
const sql=f=>readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8');
// node:sqlite database that also answers D1-style prepare().bind().run()/first() so the real worker and Better Auth share one store.
class HybridDB extends DatabaseSync{
  constructor(){super(':memory:');this.exec(sql('0000_account_records.sql')+sql('0001_auth.sql')+sql('0002_write_throttle.sql')+sql('0003_account_deletion_integrity.sql'));this.failRecordDelete=false;this.prepared=0}
  prepare(text){const st=super.prepare(text),self=this;self.prepared++;
    st.bind=(...a)=>({
      async run(){const r=st.run(...a);return {meta:{changes:Number(r.changes)}}},
      async first(){if(self.failRecordDelete&&/sqlite_master/.test(text))throw Error('d1 unavailable');return st.get(...a)??null}});
    return st}
}
const makeEnv=(extra={})=>({DB:new HybridDB(),PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:randomBytes(32).toString('hex'),GOOGLE_CLIENT_ID:'t',GOOGLE_CLIENT_SECRET:'t',RESEND_API_KEY:'t',EMAIL_FROM:'a@b.co',SUPPORT_EMAIL:'s@b.co',TURNSTILE_SECRET_KEY:'mocked-production-secret',TURNSTILE_SITE_KEY:'0x4AAAAAAAtest',WRITE_MIN_INTERVAL_MS:'0',...extra});
let verify,mails,verifyCalls,realFetch,ipN=0;
beforeEach(()=>{mails=[];verifyCalls=[];verify=()=>({success:true,hostname:'expensehub.example',action:'auth'});realFetch=globalThis.fetch;
  globalThis.fetch=async(url,init)=>{if(String(url).includes('siteverify')){verifyCalls.push(Object.fromEntries(init.body));const v=verify();if(v instanceof Error)throw v;if(v instanceof Response)return v;return new Response(JSON.stringify(v))}
    if(String(url)==='https://api.resend.com/emails'){mails.push(JSON.parse(init.body));return new Response('{}')}throw new Error('unexpected fetch '+url)}});
afterEach(()=>{globalThis.fetch=realFetch});
const owners=new Map();
const ip=()=>'198.51.100.'+(++ipN%250+1);
const post=(env,path,body,headers={})=>platform.fetch(new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':ip(),...headers},body:JSON.stringify(body)}),env);
async function account(env,email,{google=false}={}){
  const password='correct-horse-battery-staple';
  const up=await post(env,'/api/auth/sign-up/email',{name:'T',email,password,turnstileToken:'ok'});assert.equal(up.status,200,await up.clone().text());
  env.DB.prepare('UPDATE user SET emailVerified = 1 WHERE email = ?').run(email);
  const inn=await post(env,'/api/auth/sign-in/email',{email,password});assert.equal(inn.status,200);
  const cookie=inn.headers.getSetCookie().find(c=>c.includes('session_token=')).split(';')[0];
  const userId=env.DB.prepare('SELECT id FROM user WHERE email = ?').get(email).id;
  if(google)env.DB.prepare("UPDATE account SET providerId = 'google', password = NULL WHERE userId = ?").run(userId);
  owners.set(cookie,userId);return {cookie,userId,password};
}
const authed=(env,cookie,path,method='GET',body)=>platform.fetch(new Request(origin+path,{method,headers:{origin,cookie,'X-ExpenseHub-Account':owners.get(cookie)||'','content-type':'application/json','cf-connecting-ip':ip()},body:body===undefined?undefined:JSON.stringify(body)}),env);
const sample=()=>({transactions:[{id:'t1',name:'Tea',amount:20,date:'2026-12-16',type:'expense',category:'Food & Drinks',method:'UPI'}],budgets:[]});
const save=(env,cookie,revision,data=sample())=>authed(env,cookie,'/api/account','PUT',{revision,data});
const age=(env,userId)=>{const old=Date.now()-2*86400000;const cur=env.DB.prepare('SELECT createdAt FROM session WHERE userId = ?').get(userId).createdAt;const v=typeof cur==='number'?old:new Date(old).toISOString();env.DB.prepare('UPDATE session SET createdAt = ?, updatedAt = ? WHERE userId = ?').run(v,v,userId)};

// ---------- Turnstile ----------
test('Turnstile: gated endpoints reject missing, invalid, wrong-host, wrong-action tokens and never send mail',async()=>{
  const env=makeEnv();
  for(const [path,body] of [['/api/auth/sign-up/email',{name:'A',email:'a@x.co',password:'correct-horse-battery-staple'}],['/api/auth/request-password-reset',{email:'a@x.co'}],['/api/auth/send-verification-email',{email:'a@x.co'}]]){
    assert.equal((await post(env,path,body)).status,403,path+' without token');
    for(const bad of [{success:false},{success:true},{success:true,hostname:'expensehub.example'},{success:true,action:'auth'},{success:true,hostname:'evil.example',action:'auth'},{success:true,hostname:'expensehub.example',action:'other'}]){verify=()=>bad;assert.equal((await post(env,path,{...body,turnstileToken:'t'})).status,403,path+JSON.stringify(bad))}
    verify=()=>({success:true,hostname:'expensehub.example',action:'auth'});
  }
  assert.equal(mails.length,0);assert.equal(env.DB.prepare('SELECT count(*) c FROM user').get().c,0);
});
test('Turnstile: valid token passes, secret and client IP go to Cloudflare, token is not forwarded to Better Auth',async()=>{
  const env=makeEnv();
  const r=await post(env,'/api/auth/send-verification-email',{email:'nobody@x.co',turnstileToken:'good'},{'cf-connecting-ip':'203.0.113.9'});
  assert.notEqual(r.status,403);assert.notEqual(r.status,503);
  assert.deepEqual(verifyCalls[0],{secret:env.TURNSTILE_SECRET_KEY,response:'good',remoteip:'203.0.113.9'});
});
test('Turnstile: fails closed when unconfigured, unreachable or erroring; sign-in is not gated',async()=>{
  let env=makeEnv({TURNSTILE_SECRET_KEY:undefined});
  assert.equal((await post(env,'/api/auth/sign-up/email',{name:'A',email:'a@x.co',password:'correct-horse-battery-staple',turnstileToken:'t'})).status,503);
  assert.notEqual((await post(env,'/api/auth/sign-in/email',{email:'a@x.co',password:'x'.repeat(12)})).status,503);
  env=makeEnv();
  verify=()=>new Error('network');assert.equal((await post(env,'/api/auth/request-password-reset',{email:'a@x.co',turnstileToken:'t'})).status,503);
  verify=()=>new Response('x',{status:500});assert.equal((await post(env,'/api/auth/request-password-reset',{email:'a@x.co',turnstileToken:'t'})).status,503);
  assert.equal(mails.length,0);
});
test('login page carries the site key, a Turnstile-only CSP extension, and rejects malformed keys',async()=>{
  let r=await platform.fetch(new Request(origin+'/login'),makeEnv());const html=await r.text();
  assert.match(html,/<meta name="turnstile-sitekey" content="0x4AAAAAAAtest">/);
  const csp=r.headers.get('content-security-policy');assert.match(csp,/script-src 'self' https:\/\/challenges\.cloudflare\.com/);assert.match(csp,/frame-src https:\/\/challenges\.cloudflare\.com/);assert.ok(!/unsafe-eval/.test(csp));
  assert.match(await (await platform.fetch(new Request(origin+'/login'),makeEnv({TURNSTILE_SITE_KEY:'"><script>'}))).text(),/sitekey" content="">/);
  assert.ok(!/challenges\.cloudflare\.com/.test((await platform.fetch(new Request(origin+'/welcome'),makeEnv())).headers.get('content-security-policy')));
});
test('verification email is no longer sent by sign-in attempts (only by the Turnstile-gated resend)',async()=>{
  const env=makeEnv();await post(env,'/api/auth/sign-up/email',{name:'T',email:'u@x.co',password:'correct-horse-battery-staple',turnstileToken:'ok'});const before=mails.length;
  assert.equal((await post(env,'/api/auth/sign-in/email',{email:'u@x.co',password:'correct-horse-battery-staple'})).status,403);
  assert.equal(mails.length,before);
});

// ---------- Write throttle ----------
const put=(env,user,revision,data=sample())=>{
  if(!env.seeded)env.seeded=new Set();if(!env.seeded.has(user)){env.DB.prepare('INSERT INTO "user" (id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,1,?,?)').run(user,user,user+'@example.test',Date.now(),Date.now());env.seeded.add(user)}
  return core.fetch(new Request(origin+'/api/account',{method:'PUT',headers:{origin,'content-type':'application/json','oai-authenticated-user-id':user},body:JSON.stringify({revision,data})}),env)};
test('write throttle: minimum gap returns 429 with Retry-After; stale revisions stay 409; recovers after the gap',async()=>{
  const env=makeEnv({WRITE_MIN_INTERVAL_MS:'60'});
  assert.equal((await put(env,'a',0)).status,200);
  const fast=await put(env,'a',1);assert.equal(fast.status,429);assert.ok(Number(fast.headers.get('retry-after'))>=1);
  assert.equal((await put(env,'a',0)).status,409);
  await new Promise(r=>setTimeout(r,80));assert.equal((await put(env,'a',1)).status,200);
});
test('write throttle: daily cap per user, other users unaffected, unchanged data not lost',async()=>{
  const env=makeEnv({DAILY_WRITE_LIMIT:'3'});
  for(let r=0;r<3;r++)assert.equal((await put(env,'a',r)).status,200);
  const capped=await put(env,'a',3,{transactions:[],budgets:[]});assert.equal(capped.status,429);assert.match((await capped.json()).error,/Daily/);
  assert.equal((await put(env,'b',0)).status,200);
  assert.equal(JSON.parse(env.DB.prepare("SELECT payload FROM account_records WHERE owner_id='a'").get().payload).transactions.length,1);
});
test('write throttle adds no extra D1 statement on the success path',async()=>{
  const env=makeEnv();await put(env,'a',0);const before=env.DB.prepared;assert.equal((await put(env,'a',1)).status,200);assert.equal(env.DB.prepared-before,1);
});

// ---------- Account deletion ----------
test('email account: password re-entry is mandatory; wrong password fails; correct password deletes everything and revokes sessions',async()=>{
  const env=makeEnv();const a=await account(env,'a@x.co'),b=await account(env,'b@x.co');
  assert.equal((await save(env,a.cookie,0)).status,200);assert.equal((await save(env,b.cookie,0)).status,200);
  assert.equal((await authed(env,a.cookie,'/api/auth/delete-user','POST',{})).status,400);
  const wrong=await authed(env,a.cookie,'/api/auth/delete-user','POST',{password:'not-the-password-1'});assert.ok(wrong.status>=400&&wrong.status<500);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM user WHERE id = ?').get(a.userId).c,1);
  assert.equal((await authed(env,a.cookie,'/api/account')).status,200);
  const ok=await authed(env,a.cookie,'/api/auth/delete-user','POST',{password:a.password});assert.equal(ok.status,200,await ok.clone().text());
  for(const t of ['user','session','account'])assert.equal(env.DB.prepare(`SELECT count(*) c FROM "${t}" WHERE ${t==='user'?'id':'userId'} = ?`).get(a.userId).c,0,t);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM account_records WHERE owner_id = ?').get(a.userId).c,0);
  assert.equal((await authed(env,a.cookie,'/api/account')).status,401);assert.equal((await authed(env,a.cookie,'/api/workspace')).status,401);assert.equal((await save(env,a.cookie,1)).status,401);
  assert.equal((await post(env,'/api/auth/sign-in/email',{email:'a@x.co',password:a.password})).status,401);
});
test('account isolation: deleting one account leaves another account, session and records untouched',async()=>{
  const env=makeEnv();const a=await account(env,'a@x.co'),b=await account(env,'b@x.co');
  await save(env,a.cookie,0);await save(env,b.cookie,0);
  await authed(env,a.cookie,'/api/auth/delete-user','POST',{password:a.password});
  const mine=await authed(env,b.cookie,'/api/account');assert.equal(mine.status,200);assert.equal((await mine.json()).data.transactions.length,1);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM session WHERE userId = ?').get(b.userId).c,1);
  // a forged account header cannot target another user's data
  assert.equal((await platform.fetch(new Request(origin+'/api/account',{headers:{cookie:b.cookie,'X-ExpenseHub-Account':a.userId}}),env)).status,409);
});
test('Google account: needs a fresh session (re-authentication), no password; stale session is refused and nothing is deleted',async()=>{
  const env=makeEnv();const g=await account(env,'g@x.co',{google:true});await save(env,g.cookie,0);
  age(env,g.userId);
  const stale=await authed(env,g.cookie,'/api/auth/delete-user','POST',{});assert.ok([400,401,403].includes(stale.status),String(stale.status));
  assert.equal(env.DB.prepare('SELECT count(*) c FROM user WHERE id = ?').get(g.userId).c,1);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM account_records WHERE owner_id = ?').get(g.userId).c,1);
  const fresh=new Date().toISOString();env.DB.prepare('UPDATE session SET createdAt = ?, updatedAt = ? WHERE userId = ?').run(typeof env.DB.prepare('SELECT createdAt FROM session').get().createdAt==='number'?Date.now():fresh,typeof env.DB.prepare('SELECT createdAt FROM session').get().createdAt==='number'?Date.now():fresh,g.userId);
  const ok=await authed(env,g.cookie,'/api/auth/delete-user','POST',{});assert.equal(ok.status,200,await ok.clone().text());
  assert.equal(env.DB.prepare('SELECT count(*) c FROM user WHERE id = ?').get(g.userId).c,0);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM account_records WHERE owner_id = ?').get(g.userId).c,0);
  assert.equal((await authed(env,g.cookie,'/api/account')).status,401);
});
test('unauthenticated and cross-origin deletion attempts are rejected',async()=>{
  const env=makeEnv();const a=await account(env,'a@x.co');
  assert.equal((await post(env,'/api/auth/delete-user',{password:a.password})).status,401);
  const cross=await platform.fetch(new Request(origin+'/api/auth/delete-user',{method:'POST',headers:{origin:'https://evil.example',cookie:a.cookie,'content-type':'application/json','cf-connecting-ip':ip()},body:JSON.stringify({password:a.password})}),env);
  assert.ok(cross.status>=400);assert.equal(env.DB.prepare('SELECT count(*) c FROM user WHERE id = ?').get(a.userId).c,1);
});
test('concurrent write during deletion cannot resurrect cloud records',async()=>{
  const env=makeEnv();const a=await account(env,'a@x.co');await save(env,a.cookie,0);
  assert.equal((await authed(env,a.cookie,'/api/auth/delete-user','POST',{password:a.password})).status,200);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM account_records WHERE owner_id = ?').get(a.userId).c,0);
  // A previously authorized write cannot recreate the deleted row.
  assert.throws(()=>env.DB.prepare("INSERT INTO account_records (owner_id,revision,payload,updated_at,write_day,write_count) VALUES (?,1,'{}','x','',0)").run(a.userId),/Account does not exist/);
  // and a truly parallel save/delete pair ends with no records either way
  const b=await account(env,'b@x.co');
  await Promise.all([authed(env,b.cookie,'/api/auth/delete-user','POST',{password:b.password}),save(env,b.cookie,0)]);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM account_records WHERE owner_id = ?').get(b.userId).c,0);
});
test('deletion failure handling: D1 outage aborts deletion with the account, session and records intact; retry succeeds',async()=>{
  const env=makeEnv();const a=await account(env,'a@x.co');await save(env,a.cookie,0);
  env.DB.failRecordDelete=true;
  const failed=await authed(env,a.cookie,'/api/auth/delete-user','POST',{password:a.password});assert.ok(failed.status>=400);
  assert.ok(!/d1 unavailable|stack/i.test(await failed.text()));
  assert.equal(env.DB.prepare('SELECT count(*) c FROM user WHERE id = ?').get(a.userId).c,1);
  assert.equal((await authed(env,a.cookie,'/api/account')).status,200);
  env.DB.failRecordDelete=false;
  assert.equal((await authed(env,a.cookie,'/api/auth/delete-user','POST',{password:a.password})).status,200);
  assert.equal(env.DB.prepare('SELECT count(*) c FROM account_records WHERE owner_id = ?').get(a.userId).c,0);
});

// ---------- Caching and service-worker safety ----------
import {mkdtempSync,cpSync,writeFileSync,symlinkSync,rmSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
test('public caching is limited to static assets without cookies; account pages, scripts and APIs are never cacheable',async()=>{
  const env=makeEnv();const a=await account(env,'cache@x.co');await save(env,a.cookie,0);
  const all=['/','/app.js','/device.js','/backup-crypto.js','/record-validation.js','/api/account','/api/workspace'];
  for(const p of all){const r=await authed(env,a.cookie,p);assert.equal(r.status,200,p);assert.match(r.headers.get('cache-control'),/no-store/,p);assert.ok(!/public|max-age=[1-9]/.test(r.headers.get('cache-control')),p)}
  const publicPaths=['/welcome','/login','/reset-password','/privacy','/terms','/reviews','/expense-tracker-india','/sw.js','/guest/','/guest/app.js','/guest/sw.js','/guest/manifest.json','/guest/backup-crypto.js','/robots.txt','/sitemap.xml','/auth-client.js','/manifest.json'];
  for(const p of publicPaths){const r=await platform.fetch(new Request(origin+p),env);assert.match(r.headers.get('cache-control'),/no-store/,p+' must stay no-store (HTML/SW/guest shell are versioned by the service worker, not the HTTP cache)')}
  const cacheable=['/style.css','/fonts/dm-sans-400.woff','/fonts/dm-sans-700.woff','/icon.png','/icon-512.png','/icon-maskable-192.png','/icon-maskable-512.png','/public-tools.js','/review-client.js'];
  for(const p of cacheable){const r=await platform.fetch(new Request(origin+p),env);assert.equal(r.status,200,p);assert.match(r.headers.get('cache-control'),/^public, max-age=3600/,p);assert.equal(r.headers.get('set-cookie'),null,p);assert.ok(!r.headers.get('vary')?.toLowerCase().includes('cookie'),p)}
  // cacheable responses contain no account data
  const body=await (await platform.fetch(new Request(origin+'/manifest.json'),env)).text();assert.ok(!body.includes(a.userId)&&!body.includes('cache@x.co'));
});
test('maskable icons are served as PNG and declared with purpose maskable in both manifests',async()=>{
  const env=makeEnv();
  for(const [m,prefix] of [['/manifest.json',''],['/guest/manifest.json','/guest']]){
    const json=await (await platform.fetch(new Request(origin+m),env)).json();
    const masks=json.icons.filter(i=>i.purpose==='maskable');assert.deepEqual(masks.map(i=>i.sizes).sort(),['192x192','512x512']);
    assert.ok(json.icons.some(i=>!i.purpose&&i.sizes==='512x512'),'keep a purpose "any" icon');
    for(const i of json.icons){const r=await platform.fetch(new Request(origin+i.src),env);assert.equal(r.status,200,i.src);assert.equal(r.headers.get('content-type'),'image/png');assert.ok(i.src.startsWith(prefix+'/'))}
  }
});
test('guest service worker precache list exactly matches served guest assets and its cache name changes with any guest asset',async()=>{
  const env=makeEnv();const sw=await (await platform.fetch(new Request(origin+'/guest/sw.js'),env)).text();
  const listed=[...sw.match(/const PATHS=\[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
  for(const p of listed){const r=await platform.fetch(new Request(origin+p),env);assert.equal(r.status,200,p)}
  for(const must of ['/guest/','/guest/app.js','/guest/device.js','/guest/backup-crypto.js','/guest/record-validation.js','/guest/style.css','/guest/manifest.json','/guest/icon-maskable-512.png'])assert.ok(listed.includes(must),must);
  assert.ok(!listed.some(p=>/api|login|account|sw\.js/.test(p)));
  const html=await (await platform.fetch(new Request(origin+'/guest/'),env)).text();
  for(const [,src] of html.matchAll(/<script src="([^"]+)"/g))assert.ok(listed.includes(src),'guest page script not precached: '+src);
  const version=text=>text.match(/eh-guest-shell-([0-9a-f]{20})/)?.[1];
  // rebuild a copy with one changed guest asset: the SW cache name (and therefore the update trigger) must change
  const tmp=mkdtempSync(tmpdir()+'/eh-build-');
  try{
    for(const d of ['scripts','shared','web','worker'])cpSync(root+d,tmp+'/'+d,{recursive:true});
    writeFileSync(tmp+'/package.json','{"type":"module"}');symlinkSync(root+'node_modules',tmp+'/node_modules');
    const read=()=>version(readFileSync(tmp+'/dist/server/index.js','utf8').match(/eh-guest-shell-[0-9a-f]{20}/)?.[0]||'');
    execFileSync('node',['scripts/build.mjs'],{cwd:tmp,stdio:'pipe'});const v1=read();
    execFileSync('node',['scripts/build.mjs'],{cwd:tmp,stdio:'pipe'});assert.equal(read(),v1,'deterministic for identical content');
    appendFileSync(tmp+'/web/style.css','\n.x{color:red}');execFileSync('node',['scripts/build.mjs'],{cwd:tmp,stdio:'pipe'});assert.notEqual(read(),v1,'a changed asset must produce a new service worker version');
  }finally{rmSync(tmp,{recursive:true,force:true})}
});

test('Turnstile rejects published dummy keys on public hosts, malformed auth routes and cross-origin before verification',async()=>{
 const env=makeEnv();
 const path='/api/auth/request-password-reset',body={email:'a@x.co',turnstileToken:'ok'};
 assert.equal((await post(makeEnv({TURNSTILE_SECRET_KEY:'1x0000000000000000000000000000000AA'}),path,body)).status,503);
 for(const p of [path+'/',path+'//','/api/auth/%72equest-password-reset','/api/auth//request-password-reset'])assert.equal((await post(env,p,body)).status,404,p);
 assert.equal((await post(env,path,body,{origin:'https://elsewhere.example'})).status,403);
 assert.equal(verifyCalls.length,0);
 assert.match(await (await platform.fetch(new Request(origin+'/login'),makeEnv({TURNSTILE_SITE_KEY:'1x00000000000000000000AA'}))).text(),/sitekey" content="">/);
});
test('deletion cannot target a different signed-in account or run before integrity migration',async()=>{
 const env=makeEnv(),a=await account(env,'a@x.co'),b=await account(env,'b@x.co');await save(env,a.cookie,0);
 assert.equal((await post(env,'/api/auth/delete-user',{password:a.password},{cookie:a.cookie,'X-ExpenseHub-Account':b.userId})).status,409);
 env.DB.exec('DROP TRIGGER account_records_delete_with_user');
 assert.equal((await authed(env,a.cookie,'/api/auth/delete-user','POST',{password:a.password})).status,503);
 assert.equal((await authed(env,a.cookie,'/api/account')).status,200);
});
