import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {renderReviews,validateReviews} from '../shared/reviews.js';
import {makeReviewDraft,reviewMailto} from '../web/review-client.js';
import {guideDirectory,GUIDE_PATHS} from '../shared/public-pages.js';
import platform from '../worker/platform.js';
const origin='https://expensehub.noteshub.tech';
const DB=new DatabaseSync(':memory:');
DB.exec(readFileSync(new URL('../migrations/0001_auth.sql',import.meta.url),'utf8'));
const env={DB,PUBLIC_ORIGIN:origin,BETTER_AUTH_SECRET:'a-test-secret-not-for-production-000000000',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',RESEND_API_KEY:'test',EMAIL_FROM:'test@example.com',SUPPORT_EMAIL:'support@example.com'};
const request=path=>platform.fetch(new Request(origin+path),env);
test('public review page does not require authentication, presents no invented reviews and exposes no review API',async()=>{
 const r=await request('/reviews');assert.equal(r.status,200);assert.match(r.headers.get('X-Robots-Tag'),/noindex/);assert.match(r.headers.get('Cache-Control'),/no-store/);
 const body=await r.text();assert.match(body,/data-review-email="support@example.com"/);const published=JSON.parse(readFileSync(new URL('../shared/reviews.json',import.meta.url),'utf8'));if(!published.length)assert.match(body,/No published user reviews yet/);else assert.match(body,/Published with permission/);assert.match(body,/Nothing has been sent yet/);assert.ok(!body.includes('AggregateRating'));
 assert.equal((await request('/review-client.js')).status,200);
 const sitemap=await (await request('/sitemap.xml')).text();assert.ok(!sitemap.includes('/reviews'));
 assert.doesNotThrow(()=>validateReviews(published));
 const api=await request('/api/reviews');assert.equal(api.status,404);
});
test('draft requires a real rating and meaningful text; publishing consent is explicit and opt-in',()=>{
 const draft=makeReviewDraft({rating:'3',text:'Useful but could be faster.'});
 assert.match(draft,/Rating: 3\/5/);assert.match(draft,/Anonymous/);assert.match(draft,/Permission to publish: No/);
 assert.match(makeReviewDraft({rating:5,name:'N',text:'Test fixture for consent.',consent:true}),/Permission to publish: Yes/);
 for(const args of [{rating:'',text:'Long enough'},{rating:6,text:'Long enough'},{rating:3,text:'short'},{rating:3,text:'x'.repeat(701)},{rating:3,name:'private@example.com',text:'Long enough'}])assert.throws(()=>makeReviewDraft(args));
});
test('review mailto encodes draft and refuses untrusted support address',()=>{
 const draft='Test & bcc=bad@example.com\nHello?';
 const url=reviewMailto('support+review@example.com',draft);
 assert.ok(url.startsWith('mailto:support%2Breview@example.com?subject='));
 assert.equal(decodeURIComponent(url.split('&body=')[1]),draft);
 assert.equal(reviewMailto('support@example.com?bcc=bad@example.com',draft),null);
 assert.equal(reviewMailto('javascript:alert(1)',draft),null);
});
test('published reviews require explicit consent, validated fields and HTML escaping',()=>{
 const fixture={name:'Test only',text:'Fixture <script>alert(1)</script>',rating:3,date:'2026-12-17',consent:true};
 const html=renderReviews([fixture]);assert.match(html,/3 out of 5 stars/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>'));
 for(const f of [{...fixture,consent:false},{...fixture,rating:0},{...fixture,email:'hidden@example.com'},{...fixture,date:'2026-02-31'}])assert.throws(()=>validateReviews([f]));
});
test('landing resource directory separates three usable calculators from four guides and retains all crawlable links',()=>{
 const html=guideDirectory();assert.equal((html.match(/class="tool-card /g)||[]).length,3);
 assert.match(html,/Learn about expense tracking/);for(const path of GUIDE_PATHS)assert.ok(html.includes('href="'+path+'"'));
});
