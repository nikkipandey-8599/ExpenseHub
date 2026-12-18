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

test('password reset email link supports mixed-case tokens, resets password once, revokes sessions and rejects cross-origin redirects',async()=>{
 const env=makeEnv(),pending=[],calls=[],ctx={waitUntil(p){pending.push(p)}};
 const oldFetch=globalThis.fetch;
 globalThis.fetch=async(url,init)=>{
  if(String(url).includes('siteverify'))return Response.json({success:true,hostname:'expensehub.example',action:'auth'});
  assert.equal(url,'https://api.resend.com/emails');calls.push(JSON.parse(init.body));return Response.json({id:'mock-mail'});
 };
 try{
  const email='reset@example.com',password='old-password-long-enough',newPassword='new-password-long-enough';
  const up=await platform.fetch(req('/api/auth/sign-up/email',{name:'Reset test',email,password,turnstileToken:'valid-token'}),env,ctx);assert.equal(up.status,200);await Promise.all(pending);
  env.DB.prepare('UPDATE user SET emailVerified=1 WHERE email=?').run(email);
  const signed=await platform.fetch(req('/api/auth/sign-in/email',{email,password}),env,ctx);assert.equal(signed.status,200);
  const cookie=signed.headers.getSetCookie().find(x=>x.includes('session_token=')).split(';')[0];
  const body={email,redirectTo:origin+'/reset-password',turnstileToken:'valid-token'};
  assert.equal((await platform.fetch(req('/api/auth/request-password-reset',{...body,redirectTo:'https://evil.example/reset-password'}),env,ctx)).status,403);
  const response=await platform.fetch(req('/api/auth/request-password-reset',body),env,ctx);assert.equal(response.status,200);await Promise.all(pending);
  assert.equal(calls.length,2);assert.equal(calls[1].to[0],email);assert.equal(calls[1].subject,'Reset your ExpenseHub password');
  const link=new URL(calls[1].text.match(/https:\/\/[^\s]+/)[0]);assert.equal(link.origin,origin);
  const original=link.pathname.split('/').at(-1);assert.match(original,/^[A-Za-z0-9]{24}$/);
  // Seed a deterministic mixed-case token to exercise the Worker route even in the unlikely event the random token is all lowercase.
  const token='AaBbCcDdEeFf001122334455';
  env.DB.prepare('UPDATE verification SET identifier=? WHERE identifier=?').run('reset-password:'+token,'reset-password:'+original);
  link.pathname='/api/auth/reset-password/'+token;
  const crossLink=new URL(link);crossLink.searchParams.set('callbackURL','https://evil.example');assert.equal((await platform.fetch(new Request(crossLink),env,ctx)).status,403);
  const callback=await platform.fetch(new Request(link),env,ctx);assert.ok([302,303].includes(callback.status),await callback.clone().text());const location=new URL(callback.headers.get('Location'));assert.equal(location.origin,origin);assert.equal(location.pathname,'/reset-password');assert.equal(location.searchParams.get('token'),token);
  assert.equal((await platform.fetch(req('/api/auth/Reset-password/'+token),env,ctx)).status,404);
  assert.equal((await platform.fetch(req('/api/auth/reset-password/'+token,{}),env,ctx)).status,404);
  const reset=await platform.fetch(req('/api/auth/reset-password',{newPassword,token}),env,ctx);assert.equal(reset.status,200,await reset.clone().text());
  assert.equal(await (await platform.fetch(req('/api/auth/get-session',null,{Cookie:cookie}),env,ctx)).json(),null);
  assert.equal((await platform.fetch(req('/api/auth/reset-password',{newPassword:'another-strong-password',token}),env,ctx)).status,400);
  assert.equal((await platform.fetch(req('/api/auth/sign-in/email',{email,password}),env,ctx)).status,401);
  assert.equal((await platform.fetch(req('/api/auth/sign-in/email',{email,password:newPassword}),env,ctx)).status,200);
 }finally{await Promise.all(pending);globalThis.fetch=oldFetch}
});

test('reset requests enforce 3 per minute, provide retry delay, and respond generically for unknown accounts',async()=>{
 const env=makeEnv(),pending=[],calls=[],ctx={waitUntil(p){pending.push(p)}};
 const oldFetch=globalThis.fetch;globalThis.fetch=async(url,init)=>{
  if(String(url).includes('siteverify'))return Response.json({success:true,hostname:'expensehub.example',action:'auth'});
  calls.push(JSON.parse(init.body));return Response.json({id:'mock-mail'});
 };
 try{
  const email='existing@example.com';
  assert.equal((await platform.fetch(req('/api/auth/sign-up/email',{name:'T',email,password:'long-test-password',turnstileToken:'valid'}),env,ctx)).status,200);await Promise.all(pending);calls.length=0;
  const send=e=>platform.fetch(req('/api/auth/request-password-reset',{email:e,turnstileToken:'valid',redirectTo:origin+'/reset-password'}),env,ctx);
  const one=await send(email),unknown=await send('missing@example.com');assert.equal(one.status,200);assert.equal(unknown.status,200);assert.deepEqual(await one.json(),await unknown.json());
  assert.equal((await send(email)).status,200);const blocked=await send(email);assert.equal(blocked.status,429);assert.ok(Number(blocked.headers.get('X-Retry-After'))>0);await Promise.all(pending);assert.equal(calls.length,2);
  env.DB.prepare('UPDATE rateLimit SET lastRequest=?').run(Date.now()-61000);
  assert.equal((await send(email)).status,200);await Promise.all(pending);assert.equal(calls.length,3);
 }finally{await Promise.all(pending);globalThis.fetch=oldFetch}
});

test('mail provider rejection is logged without recipient, secret or reset token and does not disclose account existence',async()=>{
 const env=makeEnv(),pending=[],ctx={waitUntil(p){pending.push(p)}},errors=[];
 const oldFetch=globalThis.fetch,oldError=console.error;
 globalThis.fetch=async(url,init)=>String(url).includes('siteverify')?Response.json({success:true,hostname:'expensehub.example',action:'auth'}):Response.json({message:'PRIVATE_PROVIDER_RESPONSE'},{status:403});
 console.error=(...args)=>errors.push(args);
 try{
  const email='private@example.com';
  assert.equal((await platform.fetch(req('/api/auth/sign-up/email',{name:'T',email,password:'long-test-password',turnstileToken:'ok'}),env,ctx)).status,200);await Promise.all(pending);
  const reset=await platform.fetch(req('/api/auth/request-password-reset',{email,turnstileToken:'ok',redirectTo:origin+'/reset-password'}),env,ctx);assert.equal(reset.status,200);await Promise.all(pending);
  const publicBody=await reset.text();assert.doesNotMatch(publicBody,/PRIVATE_PROVIDER_RESPONSE|private@example.com/);
  const logs=JSON.stringify(errors);assert.match(logs,/"status":403/);assert.doesNotMatch(logs,/private@example.com|PRIVATE_PROVIDER_RESPONSE|test-only|reset-password:/);
 }finally{await Promise.all(pending);globalThis.fetch=oldFetch;console.error=oldError}
});
