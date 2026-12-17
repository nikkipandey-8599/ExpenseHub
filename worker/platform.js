import core from '../dist/server/index.js';
import {configured,createAuth} from './auth.js';
const publicPaths=new Set(['/login','/reset-password','/auth-client.js','/style.css','/icon.png','/icon-512.png','/manifest.json','/sw.js','/privacy','/terms']);
const security={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=31536000','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"};
const fail=(status,error)=>new Response(JSON.stringify({error}),{status,headers:{...security,'Content-Type':'application/json; charset=utf-8'}});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function internal(request,id){const headers=new Headers(request.headers);headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');headers.set('oai-authenticated-user-id',id);return new Request(request,{headers})}
export default {async fetch(request,env,ctx){
  try{
    const url=new URL(request.url);
    if(!configured(env))return fail(503,'ExpenseHub setup is incomplete. Configure the authentication and database environment first.');
    if(url.origin!==new URL(env.PUBLIC_ORIGIN).origin)return fail(403,'Invalid host');
    if(publicPaths.has(url.pathname)&&['GET','HEAD'].includes(request.method)){
      const response=await core.fetch(internal(request,'internal-public-assets'),env);
      if((url.pathname==='/privacy'||url.pathname==='/terms')&&request.method==='GET'&&response.ok){const contact=String(env.SUPPORT_EMAIL);const sanitized=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact)?'<a href="mailto:'+esc(contact)+'">'+esc(contact)+'</a>':'the configured support address';return new Response((await response.text()).replace('<!--SUPPORT_CONTACT-->',sanitized),{status:200,headers:response.headers})}
      return response;
    }
    const auth=createAuth(env,ctx);
    if(url.pathname.startsWith('/api/auth/')&&url.pathname.length<=256){
      if(!['GET','POST'].includes(request.method))return fail(405,'Method not allowed');
      if(request.method==='POST'&&Number(request.headers.get('content-length')||0)>32768)return fail(413,'Request too large');
      // The library validates origin, OAuth state, session cookies and rate limits.
      const response=await auth.handler(request);
      const headers=new Headers(response.headers);for(const [k,v] of Object.entries(security))headers.set(k,v);
      return new Response(response.body,{status:response.status,headers});
    }
    const session=await auth.api.getSession({headers:request.headers});
    if(!session?.user?.id||session.user.emailVerified!==true){if(url.pathname==='/api/account')return fail(401,'Verified sign-in required');return new Response(null,{status:303,headers:{...security,Location:'/login'}})}
    // Never accept identity headers or account ownership from the browser.
    return await core.fetch(internal(request,session.user.id),env);
  }catch{return fail(500,'Unable to complete the request. Please try again.')}
}};
