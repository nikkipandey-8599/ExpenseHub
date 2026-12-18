import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import platform from '../worker/platform.js';
import {authOptions} from '../worker/auth.js';
import core,{validatePayload} from '../dist/server/index.js';
const origin='https://expensehub.example';
const makeEnv=()=>{const DB=new DatabaseSync(':memory:');DB.exec(readFileSync(new URL('../migrations/0001_auth.sql',import.meta.url),'utf8'));DB.exec(readFileSync(new URL('../migrations/0000_account_records.sql',import.meta.url),'utf8'));
 const wrap={prepare(sql){const st=DB.prepare(sql);return {bind(...a){return {async run(){const r=st.run(...a);return {meta:{changes:r.changes}}}}}}}};
 return {DB:wrap,raw:DB,PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:randomBytes(32).toString('hex'),GOOGLE_CLIENT_ID:'t',GOOGLE_CLIENT_SECRET:'t',RESEND_API_KEY:'t',EMAIL_FROM:'a@b.co',SUPPORT_EMAIL:'s@b.co'}};
test('deleting a user atomically removes only their cloud data; failed user deletion preserves records',async()=>{
 const env=makeEnv();assert.equal(authOptions(env).user.deleteUser.enabled,true);
 env.raw.exec(readFileSync(new URL('../migrations/0002_write_throttle.sql',import.meta.url),'utf8'));
 env.raw.exec(readFileSync(new URL('../migrations/0003_account_deletion_integrity.sql',import.meta.url),'utf8'));
 env.raw.exec("INSERT INTO user (id,name,email,emailVerified,createdAt,updatedAt) VALUES ('u1','one','a@example.test',1,0,0),('u2','two','b@example.test',1,0,0); INSERT INTO account_records (owner_id,revision,payload,updated_at) VALUES ('u1',1,'{}','x'),('u2',1,'{}','x')");
 env.raw.exec("CREATE TRIGGER simulate_outage BEFORE DELETE ON account_records BEGIN SELECT RAISE(ABORT,'failure'); END;");
 assert.throws(()=>env.raw.prepare("DELETE FROM user WHERE id='u1'").run(),/failure/);
 assert.equal(env.raw.prepare("SELECT count(*) n FROM user WHERE id='u1'").get().n,1);
 assert.equal(env.raw.prepare("SELECT count(*) n FROM account_records WHERE owner_id='u1'").get().n,1);
 env.raw.exec('DROP TRIGGER simulate_outage');
 env.raw.prepare("DELETE FROM user WHERE id='u1'").run();
 assert.deepEqual(env.raw.prepare('SELECT owner_id FROM account_records').all().map(r=>r.owner_id),['u2']);
});
test('static assets are cacheable; HTML, app code and API stay no-store',async()=>{
 const env=makeEnv();const get=p=>platform.fetch(new Request(origin+p),env);
 assert.match((await get('/style.css')).headers.get('cache-control'),/max-age=3600/);
 assert.match((await get('/fonts/dm-sans-400.woff')).headers.get('cache-control'),/max-age=3600/);
 for(const p of ['/welcome','/sw.js','/guest/app.js'])assert.match((await get(p)).headers.get('cache-control'),/no-store/,p);
});
test('structured data is valid JSON and cannot break out of the script tag',async()=>{
 const env=makeEnv();
 const ld=async p=>[...(await (await platform.fetch(new Request(origin+p),env)).text()).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
 assert.equal((await ld('/welcome'))[0]['@type'],'WebApplication');
 const g=(await ld('/expense-tracker-india'))[0];assert.equal(g['@type'],'BreadcrumbList');assert.equal(g.itemListElement[1].item,origin+'/expense-tracker-india');
});
test('4,000 typical transactions fit within the sync size limit',async()=>{
 const tx=Array.from({length:4000},(_,i)=>({id:'0b6a1c3e-1111-4222-8333-'+String(i).padStart(12,'0'),name:'Lunch & coffee',amount:360.5,date:'2026-12-16',type:'expense',category:'Food & Drinks',method:'UPI'}));
 const p=validatePayload({transactions:tx,budgets:[]});assert.ok(p);assert.ok(JSON.stringify(p).length<1800000);
});
