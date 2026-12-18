// Sites dispatch authenticates the visitor and supplies the stable, site-scoped identity header.
import {validatePayload,empty} from "../shared/records.js";
export {validatePayload};
const WRITE_GAP_MS=2000,DAILY_WRITES=300;
const limit=(v,fallback,min,max)=>{const n=Number(v);return v!==undefined&&Number.isInteger(n)&&n>=min&&n<=max?n:fallback};
const MAX_BODY=1900000,MAX_PAYLOAD=1800000; // stays below D1's 2 MB row limit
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
async function readBounded(request){const len=request.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_BODY))throw new Error('too-large');if(!request.body)throw new Error('invalid');const reader=request.body.getReader();let n=0,bytes=new Uint8Array(Math.min(MAX_BODY, Math.max(4096,Number(len)||4096)));try{while(true){const {value,done}=await reader.read();if(done)break;if(value.byteLength>MAX_BODY-n){void reader.cancel().catch(()=>{});throw new Error('too-large')}if(n+value.byteLength>bytes.length){const next=new Uint8Array(Math.min(MAX_BODY,Math.max(n+value.byteLength,bytes.length*2)));next.set(bytes.subarray(0,n));bytes=next}bytes.set(value,n);n+=value.byteLength}}finally{reader.releaseLock()}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)))}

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
  const text=JSON.stringify(payload);if(new TextEncoder().encode(text).length>MAX_PAYLOAD)return fail('Record limit exceeded',413);const next=body.revision+1,now=Date.now(),stamp=new Date(now).toISOString(),day=stamp.slice(0,10);
  // Per-user throttle: minimum gap between saves and a daily cap, enforced inside the same compare-and-swap statement (no extra D1 query when allowed).
  const gap=limit(env.WRITE_MIN_INTERVAL_MS,WRITE_GAP_MS,0,60000),cap=limit(env.DAILY_WRITE_LIMIT,DAILY_WRITES,1,100000),cutoff=new Date(now-gap).toISOString();
  const result=body.revision===0
    ?await env.DB.prepare('INSERT INTO account_records (owner_id, revision, payload, updated_at, write_day, write_count) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT(owner_id) DO NOTHING').bind(owner,next,text,stamp,day).run()
    :await env.DB.prepare('UPDATE account_records SET revision = ?, payload = ?, updated_at = ?, write_count = CASE WHEN write_day = ? THEN write_count + 1 ELSE 1 END, write_day = ? WHERE owner_id = ? AND revision = ? AND updated_at <= ? AND (write_day <> ? OR write_count < ?)').bind(next,text,stamp,day,day,owner,body.revision,cutoff,day,cap).run();
  if(result.meta?.changes!==1){
    // Failure path only: one extra read distinguishes a stale revision from throttling.
    const row=await env.DB.prepare('SELECT revision, updated_at, write_day, write_count FROM account_records WHERE owner_id = ?').bind(owner).first();
    if(row&&row.revision===body.revision){
      const dailyFull=row.write_day===day&&row.write_count>=cap,wait=dailyFull?Math.max(1,Math.ceil((Date.parse(day+'T00:00:00Z')+86400000-now)/1000)):Math.max(1,Math.ceil((Date.parse(row.updated_at)+gap-now)/1000));
      return json({error:dailyFull?'Daily cloud save limit reached. Your device records are safe; try again tomorrow.':'Saving too quickly. Wait a moment and try again.'},429,{'Retry-After':String(wait)});
    }
    return fail('Records changed in another session. Reload before saving.',409);
  }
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
