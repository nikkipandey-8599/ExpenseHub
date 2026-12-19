import core from '../dist/server/index.js';
import {configured,createAuth} from './auth.js';
import {GUIDE_PATHS,INDEXABLE_PATHS} from '../shared/public-pages.js';
const guestPaths=new Set(['/guest/','/guest/app.js','/guest/smart.js','/guest/fonts/manrope-700.woff','/guest/device.js','/guest/backup-crypto.js','/guest/record-validation.js','/guest/style.css','/guest/fonts/dm-sans-400.woff','/guest/fonts/dm-sans-700.woff','/guest/icon.png','/guest/icon-512.png','/guest/icon-maskable-192.png','/guest/icon-maskable-512.png','/guest/manifest.json','/guest/sw.js']);
const publicPaths=new Set(['/login','/reset-password','/auth-client.js','/style.css','/fonts/dm-sans-400.woff','/fonts/dm-sans-700.woff','/fonts/manrope-700.woff','/icon.png','/icon-512.png','/icon-maskable-192.png','/icon-maskable-512.png','/manifest.json','/sw.js','/privacy','/terms','/welcome','/reviews','/review-client.js','/robots.txt','/public-tools.js',...GUIDE_PATHS,...guestPaths]);
const indexable=new Set(INDEXABLE_PATHS);
const STATIC_CACHE=new Set(['/style.css','/fonts/dm-sans-400.woff','/fonts/dm-sans-700.woff','/fonts/manrope-700.woff','/icon.png','/icon-512.png','/icon-maskable-192.png','/icon-maskable-512.png','/public-tools.js','/review-client.js']);
const ldJson=o=>'<script type="application/ld+json">'+JSON.stringify(o).replace(/</g,'\\u003c')+'</script>';
const protectedPaths=new Set(['/','/app.js','/smart.js','/device.js','/backup-crypto.js','/record-validation.js','/api/account','/api/workspace']);
const OLD_ORIGIN='https://expensehub-nikki.nikkipan848.workers.dev';
const NEW_ORIGIN='https://expensehub.noteshub.tech';
const security={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=31536000','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"};
const readerFiles=new Set(['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm','eng.traineddata.gz','pdf.min.mjs','pdf.worker.min.mjs','tesseract-license.txt','tesseract-core-license.txt','pdf-license.txt'].map(name=>'/reader/'+name));
const readerCSP="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const AUTH_MAX_BODY=32768;
// Endpoints that send email or create accounts must pass a server-verified Turnstile challenge.
const TURNSTILE_PATHS=new Set(['/api/auth/sign-up/email','/api/auth/request-password-reset','/api/auth/send-verification-email']);
const TURNSTILE_CSP="default-src 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; font-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";
const SITEKEY=/^[0-9A-Za-z_-]{1,64}$/;
const loopback=host=>['localhost','127.0.0.1','[::1]'].includes(host);
const dummyKey=key=>/^[123]x0+[A-Z]+$/.test(String(key||''));
const authMutationOrigin=(request,origin)=>request.headers.get('origin')===origin&&(!request.headers.has('sec-fetch-site')||['same-origin','none'].includes(request.headers.get('sec-fetch-site')));

// Returns {request} to forward, or {response} to return. Fails closed when unconfigured or unreachable.
async function requireTurnstile(request,env,origin){
  const deny=(status,msg)=>({response:fail(status,msg)});
  if(!authMutationOrigin(request,origin))return deny(403,'Request origin not allowed');
  const host=new URL(origin).hostname;
  if(!loopback(host)&&dummyKey(env.TURNSTILE_SECRET_KEY))return deny(503,'Human verification is not configured.');
  if(typeof env.TURNSTILE_SECRET_KEY!=='string'||env.TURNSTILE_SECRET_KEY.length<8)return deny(503,'Human verification is not configured.');
  let body;try{body=JSON.parse(await request.clone().text())}catch{return deny(400,'Invalid request body')}
  if(body===null||typeof body!=='object'||Array.isArray(body))return deny(400,'Invalid request body');
  const token=body.turnstileToken;delete body.turnstileToken;
  if(typeof token!=='string'||token.length<1||token.length>2048)return deny(403,'Complete the human verification and try again.');
  let result;
  try{
    const form=new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token});
    const ip=request.headers.get('cf-connecting-ip');if(ip)form.set('remoteip',ip);
    const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:form,signal:AbortSignal.timeout(5000)});
    if(!r.ok)return deny(503,'Human verification is temporarily unavailable. Try again shortly.');
    result=await r.json();
  }catch{return deny(503,'Human verification is temporarily unavailable. Try again shortly.')}
  const localDummy=loopback(host)&&dummyKey(env.TURNSTILE_SECRET_KEY);
  if(result?.success!==true||(!localDummy&&(result.hostname!==host||result.action!=='auth')))return deny(403,'Human verification failed. Refresh and try again.');
  const headers=new Headers(request.headers);headers.delete('content-length');headers.set('content-type','application/json');
  return {request:new Request(request.url,{method:'POST',headers,body:JSON.stringify(body)})};
}
// Enforce the limit even on chunked HTTP requests without Content-Length.
async function boundedAuthRequest(request){
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>AUTH_MAX_BODY))return null;
  if(!request.body)return request;
  // Fixed-size storage prevents a large array of tiny chunks.
  const reader=request.body.getReader(),buffer=new Uint8Array(AUTH_MAX_BODY);let size=0;
  try{
    while(true){
      const {value,done}=await reader.read();if(done)break;
      if(value.byteLength>AUTH_MAX_BODY-size){void reader.cancel().catch(()=>{});return null}
      buffer.set(value,size);size+=value.byteLength;
    }
  }finally{reader.releaseLock()}
  const headers=new Headers(request.headers);headers.delete('content-length');
  return new Request(request.url,{method:request.method,headers,body:buffer.subarray(0,size)});
}
const fail=(status,error)=>new Response(JSON.stringify({error}),{status,headers:{...security,'Content-Type':'application/json; charset=utf-8','X-Robots-Tag':'noindex'}});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function internal(request,id){const headers=new Headers(request.headers);headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');headers.set('oai-authenticated-user-id',id);return new Request(request,{headers})}
export default {async fetch(request,env,ctx){
  try{
    const url=new URL(request.url);
    let configuredOrigin;
    try{if(typeof env.PUBLIC_ORIGIN!=='string')throw Error();configuredOrigin=new URL(env.PUBLIC_ORIGIN);if(!['https:','http:'].includes(configuredOrigin.protocol)||configuredOrigin.username||configuredOrigin.password||configuredOrigin.pathname!=='/'||configuredOrigin.search||configuredOrigin.hash)throw Error()}catch{return fail(503,'ExpenseHub setup is incomplete.')}
    const origin=configuredOrigin.origin;
    if(url.origin!==origin){
      // Only the known former public host can redirect; never forward API calls, auth tokens or query strings.
      if(origin===NEW_ORIGIN&&url.origin===OLD_ORIGIN&&['GET','HEAD'].includes(request.method)&&(url.pathname==='/'||indexable.has(url.pathname)||['/robots.txt','/sitemap.xml'].includes(url.pathname)))return new Response(null,{status:308,headers:{...security,Location:origin+(url.pathname==='/'?'/welcome':url.pathname)}});
      return fail(403,'Invalid host');
    }
    if(['GET','HEAD'].includes(request.method)&&url.pathname==='/guest')return new Response(null,{status:308,headers:{...security,Location:origin+'/guest/'}});
    if(['GET','HEAD'].includes(request.method)&&url.pathname.endsWith('/')&&indexable.has(url.pathname.slice(0,-1)))return new Response(null,{status:308,headers:{...security,Location:origin+url.pathname.slice(0,-1)}});
    if(url.pathname==='/sitemap.xml'&&['GET','HEAD'].includes(request.method)){
      const xmlOrigin=esc(origin);
      return new Response(request.method==='HEAD'?null:'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+INDEXABLE_PATHS.map(path=>'<url><loc>'+xmlOrigin+path+'</loc></url>').join('')+'</urlset>',{headers:{...security,'Content-Type':'application/xml; charset=utf-8'}});
    }
    if(readerFiles.has(url.pathname)&&['GET','HEAD'].includes(request.method)){
      if(!env.READERS)return fail(503,'Local reader assets are unavailable.');
      const asset=await env.READERS.fetch(new Request(origin+url.pathname,{method:request.method}));
      const headers=new Headers(asset.headers);
      for(const [k,v] of Object.entries(security))headers.set(k,v);
      headers.set('Content-Security-Policy',readerCSP);
      headers.set('X-Robots-Tag','noindex');
      if(asset.ok)headers.set('Cache-Control','public, max-age=3600');
      return new Response(asset.body,{status:asset.status,headers});
    }
    if(publicPaths.has(url.pathname)&&['GET','HEAD'].includes(request.method)){
      const response=await core.fetch(internal(request,'internal-public-assets'),env);
      const headers=new Headers(response.headers);
      if(STATIC_CACHE.has(url.pathname)&&response.ok)headers.set('Cache-Control','public, max-age=3600');
      if(['/login','/reset-password','/guest/','/reviews'].includes(url.pathname))headers.set('X-Robots-Tag','noindex, nofollow');
      if(url.pathname==='/login'||url.pathname==='/reset-password')headers.set('Content-Security-Policy',TURNSTILE_CSP);
      if(request.method==='HEAD'||!response.ok)return new Response(response.body,{status:response.status,headers});
      if(url.pathname==='/login'||url.pathname==='/reset-password'){
        const key=SITEKEY.test(String(env.TURNSTILE_SITE_KEY||''))&&(loopback(configuredOrigin.hostname)||!dummyKey(env.TURNSTILE_SITE_KEY))?String(env.TURNSTILE_SITE_KEY):'';
        return new Response((await response.text()).replace('<!--TURNSTILE-->',()=>'<meta name="turnstile-sitekey" content="'+key+'">'),{status:200,headers});
      }
      if(url.pathname==='/reviews'){
        const contact=String(env.SUPPORT_EMAIL||'');
        const value=/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contact)?esc(contact):'';
        return new Response((await response.text()).replace('<!--REVIEW_EMAIL-->',()=>value),{status:200,headers});
      }
      if(indexable.has(url.pathname)){
        let html=await response.text();
        const canonical=esc(origin+url.pathname);
        html=html.replace('<!--CANONICAL-->','<link rel="canonical" href="'+canonical+'"><meta property="og:url" content="'+canonical+'"><meta property="og:image" content="'+esc(origin)+'/icon-512.png">');
        if(url.pathname==='/welcome')html=html.replace('</head>',()=>ldJson({'@context':'https://schema.org','@type':'WebApplication',name:'ExpenseHub',url:origin+'/welcome',applicationCategory:'FinanceApplication',operatingSystem:'Any',inLanguage:'en-IN',description:'Free expense tracker and monthly budget planner in Indian rupees with device-first storage.',offers:{'@type':'Offer',price:'0',priceCurrency:'INR'}})+'</head>');
        else if(GUIDE_PATHS.includes(url.pathname)){const t=(html.match(/<title>([^<]+)<\/title>/)?.[1]||'').replace(/&amp;/g,'&').replace(/\s*\|\s*ExpenseHub.*$/,'');html=html.replace('</head>',()=>ldJson({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'ExpenseHub',item:origin+'/welcome'},{'@type':'ListItem',position:2,name:t,item:origin+url.pathname}]})+'</head>')}
        if(url.pathname==='/privacy'||url.pathname==='/terms'){
          const contact=String(env.SUPPORT_EMAIL);
          const sanitized=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact)?'<a href="mailto:'+esc(contact)+'">'+esc(contact)+'</a>':'the configured support address';
          html=html.replace('<!--SUPPORT_CONTACT-->',sanitized);
        }
        return new Response(html,{status:200,headers});
      }
      if(url.pathname==='/robots.txt')return new Response((await response.text())+'\nSitemap: '+origin+'/sitemap.xml\n',{status:200,headers});
      return new Response(response.body,{status:response.status,headers});
    }
    const authPath=url.pathname.startsWith('/api/auth/')&&url.pathname.length<=256;
    if(!authPath&&!protectedPaths.has(url.pathname))return fail(404,'Not found');
    if(!configured(env)){
      if(url.pathname==='/'&&['GET','HEAD'].includes(request.method))return new Response(null,{status:303,headers:{...security,Location:'/welcome'}});
      return fail(503,'Account services are temporarily unavailable. Guest mode is still available.');
    }
    if(authPath){
      // Better Auth generates case-sensitive alphanumeric reset tokens. Permit that exact GET callback, not arbitrary mixed-case auth routes.
      const resetCallback=request.method==='GET'&&/^\/api\/auth\/reset-password\/[A-Za-z0-9]{24}$/.test(url.pathname);
      if((!resetCallback&&!/^\/api\/auth\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(url.pathname))||url.pathname==='/api/auth/delete-user/callback')return fail(404,'Not found');
      if(!['GET','POST'].includes(request.method))return fail(405,'Method not allowed');
      if(request.method==='POST'){try{request=await boundedAuthRequest(request)}catch{return fail(400,'Invalid request body')}if(!request)return fail(413,'Request too large')}
      if(request.method==='POST'&&TURNSTILE_PATHS.has(url.pathname)){const gate=await requireTurnstile(request,env,origin);if(gate.response)return gate.response;request=gate.request}
      if(request.method==='POST'&&url.pathname==='/api/auth/delete-user'){
        if(!authMutationOrigin(request,origin))return fail(403,'Request origin not allowed');
        // Credential accounts must re-enter their password; the library otherwise accepts a fresh session alone.
        const session=await createAuth(env,ctx).api.getSession({headers:request.headers});
        if(!session?.user?.id||session.user.emailVerified!==true)return fail(401,'Verified sign-in required');
        if(request.headers.get('X-ExpenseHub-Account')!==session.user.id)return fail(409,'Signed-in account changed. Reload the workspace.');
        let body;try{body=JSON.parse(await request.clone().text())}catch{return fail(400,'Invalid request body')}
        if(!body||typeof body!=='object'||Array.isArray(body)||'token' in body)return fail(400,'Invalid deletion request');
        const schema=await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN ('account_records_delete_with_user','account_records_require_user_insert','account_records_require_user_update')").bind().first();
        if(schema?.n!==3)return fail(503,'Account deletion is temporarily unavailable.');
        const credential=await env.DB.prepare("SELECT 1 AS found FROM account WHERE userId = ? AND providerId = 'credential'").bind(session.user.id).first();
        if(credential&&(typeof body?.password!=='string'||!body.password))return fail(400,'Enter your password to delete this account.');
      }
      // The library validates origin, OAuth state, session cookies and rate limits.
      const response=await createAuth(env,ctx).handler(request);
      const headers=new Headers(response.headers);for(const [k,v] of Object.entries(security))headers.set(k,v);headers.set('X-Robots-Tag','noindex, nofollow');
      return new Response(response.body,{status:response.status,headers});
    }
    const session=await createAuth(env,ctx).api.getSession({headers:request.headers});
    if(!session?.user?.id||session.user.emailVerified!==true){if(url.pathname.startsWith('/api/'))return fail(401,'Verified sign-in required');return new Response(null,{status:303,headers:{...security,Location:url.pathname==='/'?'/welcome':'/login'}})}
    if(url.pathname==='/api/workspace'){
      if(request.method!=='GET')return fail(405,'Method not allowed');
      return new Response(JSON.stringify({accountKey:session.user.id}),{headers:{...security,'Content-Type':'application/json; charset=utf-8','X-Robots-Tag':'noindex, nofollow'}});
    }
    if(url.pathname==='/api/account'&&request.headers.has('X-ExpenseHub-Account')&&request.headers.get('X-ExpenseHub-Account')!==session.user.id)return fail(409,'Signed-in account changed. Reload the workspace.');
    // Never accept identity headers or account ownership from the browser.
    const privateResponse=await core.fetch(internal(request,session.user.id),env);
    const headers=new Headers(privateResponse.headers);headers.set('X-Robots-Tag','noindex, nofollow');
    return new Response(privateResponse.body,{status:privateResponse.status,headers});
  }catch{return fail(500,'Unable to complete the request. Please try again.')}
}};
