import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import platform from '../worker/platform.js';
const origin='https://expensehub.example';
const makeEnv=()=>{const DB=new DatabaseSync(':memory:');DB.exec(readFileSync(new URL('../migrations/0001_auth.sql',import.meta.url),'utf8'));return {DB,PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:randomBytes(32).toString('hex'),GOOGLE_CLIENT_ID:'test-only',GOOGLE_CLIENT_SECRET:'test-only',RESEND_API_KEY:'test-only',EMAIL_FROM:'test@example.com',SUPPORT_EMAIL:'support@example.com',TURNSTILE_SECRET_KEY:'mocked-production-secret'}};
function req(path,body,other={}){return new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.10',...other},body:body?JSON.stringify(body):undefined})}
test('standalone deployment fails closed without configuration',async()=>assert.equal((await platform.fetch(req('/'),{})).status,503));
test('anonymous account calls and forged platform identity are denied; legal page is public',async()=>{const env=makeEnv();assert.equal((await platform.fetch(req('/api/account',null,{'oai-authenticated-user-id':'victim'}),env)).status,401);assert.equal((await platform.fetch(req('/api/workspace',null,{'oai-authenticated-user-id':'victim'}),env)).status,401);const root=await platform.fetch(req('/'),env);assert.equal(root.status,303);assert.equal(root.headers.get('location'),'/welcome');const landing=await platform.fetch(req('/welcome'),env);assert.equal(landing.status,200);assert.match(await landing.text(),/canonical.*expensehub.example\/welcome/);const sitemap=await platform.fetch(req('/sitemap.xml'),env);assert.equal(sitemap.status,200);assert.match(await sitemap.text(),/expensehub.example\/welcome/);const legal=await platform.fetch(req('/privacy'),env);assert.equal(legal.status,200);assert.match(await legal.text(),/support@example.com/);});
test('email registration hashes passwords, requires verification, enforces origin, creates secure session and logs out',async()=>{const env=makeEnv(),pending=[],ctx={waitUntil(p){pending.push(p)}};const calls=[];const oldFetch=globalThis.fetch;globalThis.fetch=async(url,init)=>{if(String(url).includes('siteverify'))return new Response(JSON.stringify({success:true,hostname:'expensehub.example',action:'auth'}));assert.equal(url,'https://api.resend.com/emails');calls.push(JSON.parse(init.body));return new Response('{}',{status:200})};try{
const email='test@example.com',password='a-strong-password-for-test-only';
const input={name:'Test User',email,password,callbackURL:'/',turnstileToken:'valid-token'};
const cross=await platform.fetch(req('/api/auth/sign-up/email',input,{Origin:'https://evil.example'}),env,ctx);assert.equal(cross.status,403);
const signUp=await platform.fetch(req('/api/auth/sign-up/email',input),env,ctx);const signUpBody=await signUp.json();assert.equal(signUp.status,200,JSON.stringify(signUpBody));await Promise.all(pending);
assert.equal(signUpBody.token,null);const account=env.DB.prepare('SELECT password FROM account').get();assert.ok(account.password);assert.notEqual(account.password,password);assert.equal(env.DB.prepare('SELECT emailVerified FROM user').get().emailVerified,0);assert.ok(calls.length);
const unverified=await platform.fetch(req('/api/auth/sign-in/email',{email,password}),env,ctx);assert.equal(unverified.status,403);
const link=calls[0].text.match(/https:\/\/[^\s]+/)[0];const verify=await platform.fetch(new Request(link,{headers:{'cf-connecting-ip':'192.0.2.10'}}),env,ctx);assert.ok([200,302,303].includes(verify.status));assert.equal(env.DB.prepare('SELECT emailVerified FROM user').get().emailVerified,1);
const signIn=await platform.fetch(req('/api/auth/sign-in/email',{email,password}),env,ctx);assert.equal(signIn.status,200,await signIn.clone().text());const cookies=signIn.headers.getSetCookie();const sessionCookie=cookies.find(c=>c.includes('session_token='));assert.ok(sessionCookie);assert.match(sessionCookie,/HttpOnly/i);assert.match(sessionCookie,/Secure/i);const cookie=sessionCookie.split(';')[0];const session=await platform.fetch(req('/api/auth/get-session',null,{Cookie:cookie}),env,ctx);const sessionInfo=await session.json();assert.equal(sessionInfo.user.email,email);const workspace=await platform.fetch(req('/api/workspace',null,{Cookie:cookie}),env,ctx);assert.equal((await workspace.json()).accountKey,sessionInfo.user.id);assert.equal((await platform.fetch(req('/api/account',null,{Cookie:cookie,'X-ExpenseHub-Account':'someone-else'}),env,ctx)).status,409);const authPage=await platform.fetch(req('/',null,{Cookie:cookie}),env,ctx);assert.equal(authPage.status,200);assert.match(authPage.headers.get('X-Robots-Tag'),/noindex/);assert.match(workspace.headers.get('X-Robots-Tag'),/noindex/);
assert.equal((await platform.fetch(req('/api/auth/sign-out',{}, {Cookie:cookie}),env,ctx)).status,200);
const ended=await platform.fetch(req('/api/auth/get-session',null,{Cookie:cookie}),env,ctx);assert.equal(await ended.json(),null);
}finally{await Promise.all(pending);globalThis.fetch=oldFetch;}});

test('auth POST rejects oversized streamed bodies without Content-Length and allows exact bounded requests',async()=>{
 const env=makeEnv();
 for(const body of ['x'.repeat(32769),'€'.repeat(11000)]){
  const stream=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode(body));controller.close()}});
  const r=new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:stream,duplex:'half'});
  assert.equal(r.headers.get('content-length'),null);
  assert.equal((await platform.fetch(r,env)).status,413);
 }
 assert.equal((await platform.fetch(req('/api/auth/sign-in/email',{email:'invalid',password:'invalid'},{'Content-Length':'32769'}),env)).status,413);
 // A false small declaration must not bypass the byte cap.
 const lying=new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Content-Length':'10'},body:'x'.repeat(32769)});
 assert.equal((await platform.fetch(lying,env)).status,413);
 // Exactly 32 KiB split across chunks must reach the actual auth handler.
 const json=JSON.stringify({email:'missing@example.com',password:'not-an-account-password'});
 const bytes=new TextEncoder().encode(json.padEnd(32768,' '));
 const exactStream=new ReadableStream({start(c){c.enqueue(bytes.subarray(0,8192));c.enqueue(bytes.subarray(8192));c.close()}});
 const exact=new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','cf-connecting-ip':'192.0.2.11'},body:exactStream,duplex:'half'});
 assert.equal((await platform.fetch(exact,env)).status,401);
 // An interrupted byte stream is a client request error, not a server exception.
 const failedStream=new ReadableStream({start(c){c.error(Error('interrupted'))}});
 const failed=new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:failedStream,duplex:'half'});
 assert.equal((await platform.fetch(failed,env)).status,400);
});

test('guest shell and public guides stay available if auth or database configuration is unavailable',async()=>{
 const env={PUBLIC_ORIGIN:origin};
 for(const path of ['/welcome','/guest/','/guest/app.js','/sitemap.xml','/privacy']){
  assert.equal((await platform.fetch(req(path),env)).status,200,path);
 }
 assert.equal((await platform.fetch(req('/'),env)).headers.get('Location'),'/welcome');
 assert.equal((await platform.fetch(req('/api/account'),env)).status,503);
 assert.equal((await platform.fetch(req('/api/auth/get-session'),env)).status,503);
});


test('public-only fallback preserves origins and exact route allowlists, and rejects malformed origins',async()=>{
 const env={PUBLIC_ORIGIN:origin};
 const wrongHost=new Request('https://other.example/guest/');
 assert.equal((await platform.fetch(wrongHost,env)).status,403);
 for(const path of ['/app.js','/device.js','/record-validation.js','/api/account','/api/workspace'])assert.equal((await platform.fetch(req(path,null,{'oai-authenticated-user-id':'forged'}),env)).status,503,path);
 assert.equal((await platform.fetch(req('/guest/unlisted.js'),env)).status,404);
 assert.equal((await platform.fetch(req('/unknown'),env)).status,404);
 for(const invalid of ['not-an-origin','ftp://expensehub.example','https://expensehub.example/path','https://someone@expensehub.example'])assert.equal((await platform.fetch(req('/welcome'),{PUBLIC_ORIGIN:invalid})).status,503,invalid);
});
