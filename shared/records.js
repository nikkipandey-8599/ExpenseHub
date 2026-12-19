const CATS=new Set(['Food & Drinks','Transport','Shopping','Bills & Utilities','Education','Health','Entertainment','Groceries','Subscriptions','Other']);
const INCOME=new Set(['Salary','Freelance','Allowance','Gifts','Other income']);
const METHODS=new Set(['UPI','Cash','Debit card','Credit card','Bank transfer','Other']);
const MAX_TX=4000,MAX_BUDGET=1200,MAX_CUSTOM=50;
const categoryKey=s=>s.toLowerCase();
const reservedCategories=new Set([...CATS,...INCOME,'__custom__'].map(categoryKey));
const customNameOK=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=60&&!/[\u0000-\u001f\u007f]/.test(s)&&!reservedCategories.has(categoryKey(s));
const plainObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const monthOK=s=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
const amountOK=v=>typeof v==='number'&&Number.isFinite(v)&&v>=.01&&v<=999999999&&Math.abs(v*100-Math.round(v*100))<.001;
export const empty=()=>({transactions:[],budgets:[],wallets:[],customCategories:[],transfers:[],goals:[],recurring:[],splits:[],sample:false});
export function validatePayload(v){
  if(!plainObj(v)||!Array.isArray(v.transactions)||!Array.isArray(v.budgets)||v.transactions.length>MAX_TX||v.budgets.length>MAX_BUDGET)return null;
  const ids=new Set(),bid=new Set(),bm=new Set(),transactions=[],budgets=[],wallets=[],transfers=[],goals=[],recurring=[],splits=[];
  const customCategories=[],customKeys=new Set();
  if(v.customCategories!==undefined&&(!Array.isArray(v.customCategories)||v.customCategories.length>MAX_CUSTOM))return null;
  for(const name of v.customCategories||[]){if(!customNameOK(name)||customKeys.has(categoryKey(name)))return null;customKeys.add(categoryKey(name));customCategories.push(name)}
  const expenseCategories=new Set([...CATS,...customCategories]);
  const nameOK=s=>typeof s==='string'&&s.trim().length>0&&s.length<=100;
  const nonnegative=v=>v===0||amountOK(v);
  const signed=v=>v===0||amountOK(Math.abs(v))&&typeof v==='number';
  const walletIDs=new Set(['general']);
  for(const key of ['wallets','transfers','goals','recurring'])if(v[key]!==undefined&&(!Array.isArray(v[key])||v[key].length>(key==='transfers'?1000:100)))return null;
  for(const w of v.wallets||[]){if(!plainObj(w)||!idOK(w.id)||walletIDs.has(w.id)||!nameOK(w.name)||!['Cash','Bank','Digital wallet','Credit card','Other','Money pot'].includes(w.kind)||!signed(w.opening))return null;walletIDs.add(w.id);wallets.push({id:w.id,name:w.name.trim(),kind:w.kind,opening:w.opening});}
  const extraIDs=new Set();
  for(const t of v.transfers||[]){if(!plainObj(t)||!idOK(t.id)||extraIDs.has(t.id)||!walletIDs.has(t.from)||!walletIDs.has(t.to)||t.from===t.to||!amountOK(t.amount)||!dateOK(t.date))return null;extraIDs.add(t.id);transfers.push({id:t.id,from:t.from,to:t.to,amount:t.amount,date:t.date});}
  for(const g of v.goals||[]){if(!plainObj(g)||!idOK(g.id)||extraIDs.has(g.id)||!nameOK(g.name)||!amountOK(g.target)||!nonnegative(g.saved)||!(g.deadline===''||dateOK(g.deadline)))return null;extraIDs.add(g.id);goals.push({id:g.id,name:g.name.trim(),target:g.target,saved:g.saved,deadline:g.deadline});}
  for(const r of v.recurring||[]){if(!plainObj(r)||!idOK(r.id)||extraIDs.has(r.id)||!nameOK(r.name)||!amountOK(r.amount)||!dateOK(r.nextDate)||!['weekly','monthly','yearly'].includes(r.frequency)||!Number.isInteger(r.anchorDay)||r.anchorDay<1||r.anchorDay>31||!['expense','income'].includes(r.type)||!(r.type==='income'?INCOME:expenseCategories).has(r.category)||!METHODS.has(r.method)||!walletIDs.has(r.walletId))return null;extraIDs.add(r.id);recurring.push({id:r.id,name:r.name.trim(),amount:r.amount,nextDate:r.nextDate,frequency:r.frequency,anchorDay:r.anchorDay,type:r.type,category:r.category,method:r.method,walletId:r.walletId});}

  if(v.splits!==undefined&&(!Array.isArray(v.splits)||v.splits.length>300))return null;
  for(const split of v.splits||[]){
    if(!plainObj(split)||!idOK(split.id)||extraIDs.has(split.id)||!nameOK(split.name)||!dateOK(split.date)||!amountOK(split.total)||!['receivable','payable'].includes(split.direction)||!Array.isArray(split.shares)||split.shares.length<1||split.shares.length>20||(split.direction==='payable'&&split.shares.length!==1))return null;
    const shares=[],shareIDs=new Set(),names=new Set();let paise=0;
    for(const sh of split.shares){if(!plainObj(sh)||!idOK(sh.id)||shareIDs.has(sh.id)||!nameOK(sh.name)||names.has(categoryKey(sh.name.trim()))||!amountOK(sh.amount)||typeof sh.settled!=='boolean')return null;shareIDs.add(sh.id);names.add(categoryKey(sh.name.trim()));paise+=Math.round(sh.amount*100);shares.push({id:sh.id,name:sh.name.trim(),amount:sh.amount,settled:sh.settled})}
    if(paise>Math.round(split.total*100))return null;
    extraIDs.add(split.id);splits.push({id:split.id,name:split.name.trim(),date:split.date,total:split.total,direction:split.direction,shares});
  }
  for(const t of v.transactions){
    if(!plainObj(t)||!idOK(t.id)||ids.has(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>100||!dateOK(t.date)||!amountOK(t.amount)||!['income','expense'].includes(t.type)||!(t.type==='income'?INCOME:expenseCategories).has(t.category)||!METHODS.has(t.method))return null;
    if(!walletIDs.has(t.walletId??'general')||t.note!==undefined&&(typeof t.note!=='string'||t.note.length>300))return null;
    ids.add(t.id);transactions.push({id:t.id,name:t.name.trim(),amount:t.amount,date:t.date,type:t.type,category:t.category,method:t.method,demo:t.demo===true,walletId:t.walletId??'general',note:t.note??''});
  }
  for(const b of v.budgets){
    if(!plainObj(b)||!idOK(b.id)||bid.has(b.id)||!monthOK(b.month)||!expenseCategories.has(b.category)||!amountOK(b.amount)||bm.has(b.month+'|'+b.category))return null;
    bid.add(b.id);bm.add(b.month+'|'+b.category);budgets.push({id:b.id,month:b.month,category:b.category,amount:b.amount,demo:b.demo===true});
  }
  return {transactions,budgets,wallets,customCategories,transfers,goals,recurring,splits,sample:transactions.some(t=>t.demo)||budgets.some(b=>b.demo)};
}
