// Sites dispatch authenticates the visitor and supplies the stable, site-scoped identity header.
import {validatePayload,empty} from "../shared/records.js";
export {validatePayload};
const MAX_BODY=512000;
const security={
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','Strict-Transport-Security':'max-age=31536000','Cache-Control':'no-store, private, max-age=0','Cross-Origin-Resource-Policy':'same-origin'
};
const send=(body,status=200,type='application/json; charset=utf-8',extra={})=>new Response(body,{status,headers:{...security,'Content-Type':type,...extra}});
const json=(body,status=200,extra={})=>send(JSON.stringify(body),status,'application/json; charset=utf-8',extra);
const fail=(message,status)=>json({error:message},status);
const plainObj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const ownerId=request=>{const id=request.headers.get('oai-authenticated-user-id');return typeof id==='string'&&id.length>0&&id.length<=256?id:null};
const rejectCrossSite=request=>{const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');return origin!==new URL(request.url).origin||site&&site!=='same-origin'&&site!=='none'};
async function readBounded(request){const len=request.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_BODY))throw new Error('too-large');if(!request.body)throw new Error('invalid');const reader=request.body.getReader();let n=0;const parts=[];while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>MAX_BODY){await reader.cancel();throw new Error('too-large')}parts.push(value)}const bytes=new Uint8Array(n);let i=0;for(const p of parts){bytes.set(p,i);i+=p.length}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}
async function account(request,env){
  const owner=ownerId(request);if(!owner)return fail('Sign in required',401);
  if(!env.DB)return fail('Storage is temporarily unavailable',503);
  if(request.method==='GET'){
    const row=await env.DB.prepare('SELECT revision, payload FROM account_records WHERE owner_id = ?').bind(owner).first();
    return json({revision:row?.revision??0,data:row?{...empty(),...JSON.parse(row.payload)}:empty()});
  }
  if(request.method!=='PUT')return fail('Method not allowed',405);
  if(rejectCrossSite(request))return fail('Request origin not allowed',403);
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail('JSON required',415);
  let body;try{body=await readBounded(request)}catch(e){return fail(e.message==='too-large'?'Record limit exceeded':'Invalid request body',e.message==='too-large'?413:400)}
  if(!plainObj(body)||!Number.isSafeInteger(body.revision)||body.revision<0||body.revision>=Number.MAX_SAFE_INTEGER)return fail('Invalid revision',400);
  const payload=validatePayload(body.data);if(!payload)return fail('Invalid transaction or budget data',400);
  const text=JSON.stringify(payload),next=body.revision+1,stamp=new Date().toISOString();
  // Compare-and-swap, scoped to the identity provided by trusted Sites dispatch.
  const result=body.revision===0
    ?await env.DB.prepare('INSERT INTO account_records (owner_id, revision, payload, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(owner_id) DO NOTHING').bind(owner,next,text,stamp).run()
    :await env.DB.prepare('UPDATE account_records SET revision = ?, payload = ?, updated_at = ? WHERE owner_id = ? AND revision = ?').bind(next,text,stamp,owner,body.revision).run();
  if(result.meta?.changes!==1)return fail('Records changed in another session. Reload before saving.',409);
  return json({revision:next,data:payload});
}
export default {
  async fetch(request,env){
    try{
      const url=new URL(request.url);
      if(url.pathname==='/api/account')return await account(request,env);
      // Browser access also requires the hosting site's owner-only access policy.
      if(!ownerId(request))return fail('Sign in required',401);
      if(request.method!=='GET'&&request.method!=='HEAD')return fail('Method not allowed',405);
      const asset=ASSETS[url.pathname];
      if(!asset)return fail('Not found',404);
      const body=request.method==='HEAD'?null:asset.binary?Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0)):asset.body;
      return send(body,200,asset.type);
    }catch{return fail('Something went wrong. Try again shortly.',500)}
  }
};
