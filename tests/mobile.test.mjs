import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import platform from '../worker/platform.js';

const origin='https://expensehub.noteshub.tech';
const DB=new DatabaseSync(':memory:');
DB.exec(readFileSync(new URL('../migrations/0001_auth.sql',import.meta.url),'utf8'));
const env={DB,PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:'a-test-secret-not-for-production-000000000',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',RESEND_API_KEY:'test',EMAIL_FROM:'test@example.com',SUPPORT_EMAIL:'support@example.com'};
const get=path=>platform.fetch(new Request(origin+path),env);

test('landing has a native compact menu, guest CTA and explicitly illustrative balances',async()=>{
 const html=await (await get('/welcome')).text();
 const menu=html.match(/<details class="mobile-public-menu">([\s\S]*?)<\/details>/)?.[1];
 assert.ok(menu);assert.match(menu,/<summary>Menu/);
 for(const path of ['#tools','/reviews','/login','/guest/'])assert.ok(menu.includes('href="'+path+'"'));
 assert.match(html,/Start tracking free/);
 assert.match(html,/Example monthly balance/);
 assert.match(html,/Sample income minus expenses/);
 const mini=html.match(/<div class="landing-mini">([\s\S]*?)<\/article><\/div>/)?.[1];
 assert.ok(mini);assert.match(mini,/stat mint/);assert.match(mini,/stat pink/);
});

test('mobile summary grid spans only its first summary card, not landing mini cards',async()=>{
 const css=await (await get('/style.css')).text();
 assert.match(css,/\.stats>\.stat:first-child\{grid-column:1\/-1\}/);
 assert.doesNotMatch(css,/(^|[{}])\.stat:first-child\{/);
 assert.match(css,/\.landing-mini\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/\.landing-mini>\.stat\{grid-column:auto/);
 assert.match(css,/@media screen and \(max-width:600px\)/);
 assert.match(css,/\.landing-header \.landing-desktop-nav\{display:none\}/);
 assert.match(css,/\.mobile-public-menu\{display:block/);
});

test('DM Sans font assets are same-origin binary font responses, available for guest offline cache',async()=>{
 const css=await (await get('/style.css')).text();
 const guestCss=await (await get('/guest/style.css')).text();
 assert.equal(guestCss,css);
 assert.match(css,/font-family:"DM Sans"/);
 assert.doesNotMatch(css,/fonts\.googleapis\.com|fonts\.gstatic\.com|@import\s+url/);
 for(const weight of [400,700]){
  const rel='fonts/dm-sans-'+weight+'.woff';
  assert.ok(css.includes('url("'+rel+'")'));
  const source=readFileSync(new URL('../web/'+rel,import.meta.url));
  for(const prefix of ['/','/guest/']){
   const response=await get(prefix+rel);
   assert.equal(response.status,200);assert.match(response.headers.get('Content-Type'),/^font\/woff/);
   const bytes=Buffer.from(await response.arrayBuffer());
   assert.equal(bytes.subarray(0,4).toString(),'wOFF');assert.deepEqual(bytes,source);
  }
  assert.ok((await (await get('/guest/sw.js')).text()).includes('/guest/'+rel));
 }
 assert.equal((await get('/guest/fonts/unlisted.woff')).status,404);
});


test('accessible app dialog, keyboard skip target, reduced-motion and honest structured metadata',async()=>{
 const guest=await (await get('/guest/')).text();
 const css=await (await get('/guest/style.css')).text();
 const landing=await (await get('/welcome')).text();
 assert.match(guest,/class="skip-link" href="#app"/);
 assert.match(guest,/id="app" tabindex="-1"/);
 assert.match(guest,/aria-labelledby="modal-title"/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(landing,/itemtype="https:\/\/schema.org\/WebApplication"/);
 assert.match(landing,/itemprop="price" content="0"/);
 assert.doesNotMatch(landing,/aggregateRating/);
});
