// Sites dispatch authenticates the visitor and supplies the stable, site-scoped identity header.
const CATS=new Set(['Food & Drinks','Transport','Shopping','Bills & Utilities','Education','Health','Entertainment','Groceries','Subscriptions','Other']);
const INCOME=new Set(['Salary','Freelance','Allowance','Gifts','Other income']);
const METHODS=new Set(['UPI','Cash','Debit card','Credit card','Bank transfer','Other']);
const MAX_BODY=512000,MAX_TX=4000,MAX_BUDGET=1200;
const security={
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','Strict-Transport-Security':'max-age=31536000','Cache-Control':'no-store, private, max-age=0','Cross-Origin-Resource-Policy':'same-origin'
};
const send=(body,status=200,type='application/json; charset=utf-8',extra={})=>new Response(body,{status,headers:{...security,'Content-Type':type,...extra}});
const json=(body,status=200,extra={})=>send(JSON.stringify(body),status,'application/json; charset=utf-8',extra);
const fail=(message,status)=>json({error:message},status);
const plainObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const monthOK=s=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
const amountOK=v=>typeof v==='number'&&Number.isFinite(v)&&v>=.01&&v<=999999999&&Math.abs(v*100-Math.round(v*100))<.001;
const empty=()=>({transactions:[],budgets:[],wallets:[],transfers:[],goals:[],recurring:[],sample:false});
export function validatePayload(v){
  if(!plainObj(v)||!Array.isArray(v.transactions)||!Array.isArray(v.budgets)||v.transactions.length>MAX_TX||v.budgets.length>MAX_BUDGET)return null;
  const ids=new Set(),bid=new Set(),bm=new Set(),transactions=[],budgets=[],wallets=[],transfers=[],goals=[],recurring=[];
  const nameOK=s=>typeof s==='string'&&s.trim().length>0&&s.length<=100;
  const nonnegative=v=>v===0||amountOK(v);
  const signed=v=>v===0||amountOK(Math.abs(v))&&typeof v==='number';
  const walletIDs=new Set(['general']);
  for(const key of ['wallets','transfers','goals','recurring'])if(v[key]!==undefined&&(!Array.isArray(v[key])||v[key].length>(key==='transfers'?1000:100)))return null;
  for(const w of v.wallets||[]){if(!plainObj(w)||!idOK(w.id)||walletIDs.has(w.id)||!nameOK(w.name)||!['Cash','Bank','Digital wallet','Credit card','Other'].includes(w.kind)||!signed(w.opening))return null;walletIDs.add(w.id);wallets.push({id:w.id,name:w.name.trim(),kind:w.kind,opening:w.opening});}
  const extraIDs=new Set();
  for(const t of v.transfers||[]){if(!plainObj(t)||!idOK(t.id)||extraIDs.has(t.id)||!walletIDs.has(t.from)||!walletIDs.has(t.to)||t.from===t.to||!amountOK(t.amount)||!dateOK(t.date))return null;extraIDs.add(t.id);transfers.push({id:t.id,from:t.from,to:t.to,amount:t.amount,date:t.date});}
  for(const g of v.goals||[]){if(!plainObj(g)||!idOK(g.id)||extraIDs.has(g.id)||!nameOK(g.name)||!amountOK(g.target)||!nonnegative(g.saved)||!(g.deadline===''||dateOK(g.deadline)))return null;extraIDs.add(g.id);goals.push({id:g.id,name:g.name.trim(),target:g.target,saved:g.saved,deadline:g.deadline});}
  for(const r of v.recurring||[]){if(!plainObj(r)||!idOK(r.id)||extraIDs.has(r.id)||!nameOK(r.name)||!amountOK(r.amount)||!dateOK(r.nextDate)||!['weekly','monthly','yearly'].includes(r.frequency)||!Number.isInteger(r.anchorDay)||r.anchorDay<1||r.anchorDay>31||!['expense','income'].includes(r.type)||!(r.type==='income'?INCOME:CATS).has(r.category)||!METHODS.has(r.method)||!walletIDs.has(r.walletId))return null;extraIDs.add(r.id);recurring.push({id:r.id,name:r.name.trim(),amount:r.amount,nextDate:r.nextDate,frequency:r.frequency,anchorDay:r.anchorDay,type:r.type,category:r.category,method:r.method,walletId:r.walletId});}

  for(const t of v.transactions){
    if(!plainObj(t)||!idOK(t.id)||ids.has(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>100||!dateOK(t.date)||!amountOK(t.amount)||!['income','expense'].includes(t.type)||!(t.type==='income'?INCOME:CATS).has(t.category)||!METHODS.has(t.method))return null;
    if(!walletIDs.has(t.walletId??'general')||t.note!==undefined&&(typeof t.note!=='string'||t.note.length>300))return null;
    ids.add(t.id);transactions.push({id:t.id,name:t.name.trim(),amount:t.amount,date:t.date,type:t.type,category:t.category,method:t.method,demo:t.demo===true,walletId:t.walletId??'general',note:t.note??''});
  }
  for(const b of v.budgets){
    if(!plainObj(b)||!idOK(b.id)||bid.has(b.id)||!monthOK(b.month)||!CATS.has(b.category)||!amountOK(b.amount)||bm.has(b.month+'|'+b.category))return null;
    bid.add(b.id);bm.add(b.month+'|'+b.category);budgets.push({id:b.id,month:b.month,category:b.category,amount:b.amount,demo:b.demo===true});
  }
  return {transactions,budgets,wallets,transfers,goals,recurring,sample:transactions.some(t=>t.demo)||budgets.some(b=>b.demo)};
}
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
