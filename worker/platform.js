import core from '../dist/server/index.js';
import {configured,createAuth} from './auth.js';
import {GUIDE_PATHS,INDEXABLE_PATHS} from '../shared/public-pages.js';
const guestPaths=new Set(['/guest/','/guest/app.js','/guest/device.js','/guest/record-validation.js','/guest/style.css','/guest/fonts/dm-sans-400.woff','/guest/fonts/dm-sans-700.woff','/guest/icon.png','/guest/icon-512.png','/guest/manifest.json','/guest/sw.js']);
const publicPaths=new Set(['/login','/reset-password','/auth-client.js','/style.css','/fonts/dm-sans-400.woff','/fonts/dm-sans-700.woff','/icon.png','/icon-512.png','/manifest.json','/sw.js','/privacy','/terms','/welcome','/reviews','/review-client.js','/robots.txt','/public-tools.js',...GUIDE_PATHS,...guestPaths]);
const indexable=new Set(INDEXABLE_PATHS);
const protectedPaths=new Set(['/','/app.js','/device.js','/record-validation.js','/api/account','/api/workspace']);
const OLD_ORIGIN='https://expensehub-nikki.nikkipan848.workers.dev';
const NEW_ORIGIN='https://expensehub.noteshub.tech';
const security={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=31536000','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"};
const AUTH_MAX_BODY=32768;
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
    if(publicPaths.has(url.pathname)&&['GET','HEAD'].includes(request.method)){
      const response=await core.fetch(internal(request,'internal-public-assets'),env);
      const headers=new Headers(response.headers);
      if(['/login','/reset-password','/guest/','/reviews'].includes(url.pathname))headers.set('X-Robots-Tag','noindex, nofollow');
      if(request.method==='HEAD'||!response.ok)return new Response(response.body,{status:response.status,headers});
      if(url.pathname==='/reviews'){
        const contact=String(env.SUPPORT_EMAIL||'');
        const value=/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contact)?esc(contact):'';
        return new Response((await response.text()).replace('<!--REVIEW_EMAIL-->',()=>value),{status:200,headers});
      }
      if(indexable.has(url.pathname)){
        let html=await response.text();
        const canonical=esc(origin+url.pathname);
        html=html.replace('<!--CANONICAL-->','<link rel="canonical" href="'+canonical+'"><meta property="og:url" content="'+canonical+'"><meta property="og:image" content="'+esc(origin)+'/icon-512.png">');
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
      if(!['GET','POST'].includes(request.method))return fail(405,'Method not allowed');
      if(request.method==='POST'){try{request=await boundedAuthRequest(request)}catch{return fail(400,'Invalid request body')}if(!request)return fail(413,'Request too large')}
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
