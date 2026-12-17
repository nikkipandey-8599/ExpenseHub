import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import platform from '../worker/platform.js';
const origin='https://expensehub.example';
const makeEnv=()=>{const DB=new DatabaseSync(':memory:');DB.exec(readFileSync(new URL('../migrations/0001_auth.sql',import.meta.url),'utf8'));return {DB,PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:randomBytes(32).toString('hex'),GOOGLE_CLIENT_ID:'test-only',GOOGLE_CLIENT_SECRET:'test-only',RESEND_API_KEY:'test-only',EMAIL_FROM:'test@example.com',SUPPORT_EMAIL:'support@example.com'}};
function req(path,body,other={}){return new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.10',...other},body:body?JSON.stringify(body):undefined})}
test('standalone deployment fails closed without configuration',async()=>assert.equal((await platform.fetch(req('/'),{})).status,503));
test('anonymous account calls and forged platform identity are denied; legal page is public',async()=>{const env=makeEnv();assert.equal((await platform.fetch(req('/api/account',null,{'oai-authenticated-user-id':'victim'}),env)).status,401);assert.equal((await platform.fetch(req('/'),env)).status,303);const legal=await platform.fetch(req('/privacy'),env);assert.equal(legal.status,200);assert.match(await legal.text(),/support@example.com/);});
test('email registration hashes passwords, requires verification, enforces origin, creates secure session and logs out',async()=>{const env=makeEnv(),pending=[],ctx={waitUntil(p){pending.push(p)}};const calls=[];const oldFetch=globalThis.fetch;globalThis.fetch=async(url,init)=>{assert.equal(url,'https://api.resend.com/emails');calls.push(JSON.parse(init.body));return new Response('{}',{status:200})};try{
const email='test@example.com',password='a-strong-password-for-test-only';
const input={name:'Test User',email,password,callbackURL:'/'};
const cross=await platform.fetch(req('/api/auth/sign-up/email',input,{Origin:'https://evil.example'}),env,ctx);assert.equal(cross.status,403);
const signUp=await platform.fetch(req('/api/auth/sign-up/email',input),env,ctx);const signUpBody=await signUp.json();assert.equal(signUp.status,200,JSON.stringify(signUpBody));await Promise.all(pending);
assert.equal(signUpBody.token,null);const account=env.DB.prepare('SELECT password FROM account').get();assert.ok(account.password);assert.notEqual(account.password,password);assert.equal(env.DB.prepare('SELECT emailVerified FROM user').get().emailVerified,0);assert.ok(calls.length);
const unverified=await platform.fetch(req('/api/auth/sign-in/email',{email,password}),env,ctx);assert.equal(unverified.status,403);
const link=calls[0].text.match(/https:\/\/[^\s]+/)[0];const verify=await platform.fetch(new Request(link,{headers:{'cf-connecting-ip':'192.0.2.10'}}),env,ctx);assert.ok([200,302,303].includes(verify.status));assert.equal(env.DB.prepare('SELECT emailVerified FROM user').get().emailVerified,1);
const signIn=await platform.fetch(req('/api/auth/sign-in/email',{email,password}),env,ctx);assert.equal(signIn.status,200,await signIn.clone().text());const cookies=signIn.headers.getSetCookie();const sessionCookie=cookies.find(c=>c.includes('session_token='));assert.ok(sessionCookie);assert.match(sessionCookie,/HttpOnly/i);assert.match(sessionCookie,/Secure/i);const cookie=sessionCookie.split(';')[0];const session=await platform.fetch(req('/api/auth/get-session',null,{Cookie:cookie}),env,ctx);assert.equal((await session.json()).user.email,email);const authPage=await platform.fetch(req('/',null,{Cookie:cookie}),env,ctx);assert.equal(authPage.status,200);
assert.equal((await platform.fetch(req('/api/auth/sign-out',{}, {Cookie:cookie}),env,ctx)).status,200);
const ended=await platform.fetch(req('/api/auth/get-session',null,{Cookie:cookie}),env,ctx);assert.equal(await ended.json(),null);
}finally{await Promise.all(pending);globalThis.fetch=oldFetch;}});
