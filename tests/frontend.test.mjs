import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {IDBFactory} from 'fake-indexeddb';
import {validatePayload,empty} from '../shared/records.js';
const source=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const deviceSource=readFileSync(new URL('../web/device.js',import.meta.url),'utf8');
const smartSource=readFileSync(new URL('../web/smart.js',import.meta.url),'utf8');
const backupSource=readFileSync(new URL('../web/backup-crypto.js',import.meta.url),'utf8');
const sampleRecord={id:'existing-1',name:'Existing expense',amount:18,type:'expense',category:'Other',method:'Cash',date:'2026-12-16'};
function make({db=new IDBFactory(),clouds=new Map(),account='alice',guest=false}={}){
  const els={},storage={},calls=[];
  const mk=()=>({innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},setAttribute(){},removeAttribute(){},listeners:{},addEventListener(type,fn){this.listeners[type]=fn},focus(){this.focused=true},scrollIntoView(){},showModal(){this.open=true},close(){this.open=false},dataset:{}});
  let offline=false;
  const ctx={console,TextEncoder,TextDecoder,Uint8Array,atob,btoa,FormData:class{},Intl,Date,Math,JSON,Number,String,Array,Set,indexedDB:db,ExpenseHubValidate:validatePayload,localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]},document:{querySelector:s=>els[s]??(els[s]=mk()),querySelectorAll:()=>[],documentElement:{dataset:guest?{mode:'guest'}:{}},addEventListener(){}},location:{hash:'#overview',assign(v){this.assigned=v}},history:{replaceState(){}},window:{scrollTo(){},addEventListener(){}},navigator:{},crypto:webcrypto,setTimeout:()=>0,clearTimeout(){},fetch:async(url,opts)=>{
    calls.push([url,opts.method||'GET']);
    if(url==='/api/auth/sign-out')return {ok:!offline};
    if(url==='/api/workspace')return {ok:true,json:async()=>({accountKey:account})};
    if(offline)return {ok:false,status:503,json:async()=>({error:'Cloud unavailable'})};
    assert.equal(url,'/api/account');assert.equal(opts.headers['X-ExpenseHub-Account'],account);
    let row=clouds.get(account)||{revision:0,data:empty()};
    if(opts.method==='PUT'){
      const req=JSON.parse(opts.body);if(req.revision!==row.revision)return {ok:false,status:409,json:async()=>({error:'Conflict'})};
      row={revision:row.revision+1,data:validatePayload(req.data)};clouds.set(account,row);
    }
    return {ok:true,json:async()=>JSON.parse(JSON.stringify(row))}
  }};
  vm.createContext(ctx);vm.runInContext(deviceSource,ctx);vm.runInContext(backupSource,ctx);vm.runInContext(smartSource,ctx);
  vm.runInContext(source.replace("go(location.hash.slice(1)||'overview');loadAccount();","go(location.hash.slice(1)||'overview');"),ctx);
  return {run:code=>vm.runInContext(code,ctx),storage,els,calls,clouds,offline:()=>offline=true,online:()=>offline=false,changeAccount:k=>account=k};
}
async function settled(run){for(let i=0;i<100;i++){if(!run('syncBusy'))return;await new Promise(r=>setTimeout(r,5))}throw Error('Save did not settle')}
test('new accounts default to device only, sample data stays local and survives reload',async()=>{
  const {run,storage,calls}=make();await run('loadAccount()');assert.equal(run('ready'),true);assert.equal(run('deviceState.enabled'),false);run('demo()');await settled(run);
  assert.equal(run('total("income")'),13500);assert.equal(run('total("expense")'),4259);assert.equal(run('total("income")-total("expense")'),9241);assert.equal(run('spent("Shopping")'),1200);
  assert.match(run('breakdown()'),/donut-segment/);assert.match(run('overview()'),/Daily average spending/);assert.equal(run('deviceState.dirty'),true);assert.equal(storage['expensehub.v1'],undefined);
  assert.equal(calls.filter(c=>c[1]==='PUT').length,0);await run('loadAccount()');assert.equal(run('total("income")'),13500);assert.equal(calls.filter(c=>c[0]==='/api/account').length,1);
});
test('escape transaction HTML and neutralize dangerous CSV formula',async()=>{const {run}=make();await run('loadAccount()');assert.equal(run('esc("<script>x</script>")'),'&lt;script&gt;x&lt;/script&gt;');const output=run('csv([{date:"2026-12-16",name:"  =1+2",type:"expense",category:"Other",amount:1,method:"UPI"}])');assert.ok(output.includes("'  =1+2"));});
test('device write failure restores last confirmed state',async()=>{const {run}=make();await run('loadAccount()');run('ExpenseHubDevice.save=async()=>{throw Error("quota")}');run('demo()');await settled(run);assert.equal(run('data.transactions.length'),0);assert.equal(run('syncBusy'),false)});
test('monthly transaction filters work',async()=>{const {run}=make();await run('loadAccount()');run('demo()');await settled(run);run('search="college"');assert.equal(run('filtered().length'),1);run('search="";typeFilter="income"');assert.equal(run('filtered().length'),2);run('typeFilter="all";categoryFilter="Transport"');assert.equal(run('filtered().length'),1)});
test('prior cloud records copied once; device edits persist without cloud access',async()=>{const clouds=new Map([['alice',{revision:4,data:{...empty(),transactions:[sampleRecord]}}]]);const {run,offline,calls}=make({clouds});await run('loadAccount()');assert.equal(run('data.transactions[0].name'),'Existing expense');assert.equal(run('deviceState.enabled'),false);offline();await run('data.transactions[0].amount=25; update("Edited")');assert.equal(run('data.transactions[0].amount'),25);assert.equal(clouds.get('alice').data.transactions[0].amount,18);assert.equal(calls.filter(c=>c[1]==='PUT').length,0)});
test('optional cloud sync requires explicit enable and sync action',async()=>{const {run,calls,clouds}=make();await run('loadAccount()');run('demo()');await settled(run);await run('syncCloud()');assert.equal(calls.filter(c=>c[1]==='PUT').length,0);await run('setCloudEnabled(true)');assert.equal(calls.filter(c=>c[1]==='PUT').length,0);await run('syncCloud()');assert.equal(clouds.get('alice').revision,1);assert.equal(run('deviceState.dirty'),false);assert.equal(run('revision'),1)});
test('cloud conflict does not overwrite device or remote records; explicit pull works',async()=>{const {run,clouds}=make();await run('loadAccount()');run('demo()');await settled(run);await run('setCloudEnabled(true)');clouds.set('alice',{revision:2,data:{...empty(),transactions:[sampleRecord]}});await run('syncCloud()');assert.equal(run('deviceState.dirty'),true);assert.equal(run('total("income")'),13500);assert.equal(clouds.get('alice').revision,2);await run('syncCloud("pull")');assert.equal(run('data.transactions.length'),1);assert.equal(run('data.transactions[0].name'),'Existing expense');assert.equal(run('deviceState.dirty'),false)});
test('cloud failure never rolls back successfully saved device data',async()=>{const {run,offline}=make();await run('loadAccount()');run('demo()');await settled(run);await run('setCloudEnabled(true)');offline();await run('syncCloud()');assert.equal(run('data.transactions.length'),9);assert.equal(run('deviceState.dirty'),true)});
test('clearing cloud leaves device records and disables sync',async()=>{const {run,clouds}=make();await run('loadAccount()');run('demo()');await settled(run);await run('setCloudEnabled(true)');await run('syncCloud()');await run('syncCloud("clear")');assert.equal(run('total("income")'),13500);assert.equal(clouds.get('alice').data.transactions.length,0);assert.equal(run('deviceState.enabled'),false)});
test('device data is scoped to verified identity',async()=>{const {run,changeAccount}=make();await run('loadAccount()');run('demo()');await settled(run);changeAccount('bob');await run('loadAccount()');assert.equal(run('data.transactions.length'),0);changeAccount('alice');await run('loadAccount()');assert.equal(run('total("income")'),13500)});
test('two tabs cannot silently overwrite device records',async()=>{const db=new IDBFactory();const a=make({db}),b=make({db});await a.run('loadAccount()');await b.run('loadAccount()');a.run('demo()');await settled(a.run);b.run('demo()');await settled(b.run);assert.equal(b.run('data.transactions.length'),0);await b.run('loadAccount()');assert.equal(b.run('total("income")'),13500)});
test('local saves reject invalid data using shared server validation',async()=>{const {run}=make();await run('loadAccount()');await run('data.transactions=[{id:"bad",name:"invalid",amount:-5}];update("failed")');assert.equal(run('data.transactions.length'),0)});

test('guest starts offline without authentication, persists local records, and never calls cloud APIs',async()=>{
 const db=new IDBFactory(),g=make({db,guest:true});g.offline();
 await g.run('loadAccount()');assert.equal(g.run('ready'),true);
 g.run('demo()');await settled(g.run);assert.equal(g.run('data.transactions.length'),9);
 await g.run('setCloudEnabled(true)');await g.run('syncCloud("clear")');
 assert.equal(g.run('deviceState.enabled'),false);assert.equal(g.calls.length,0);
 const reopened=make({db,guest:true});reopened.offline();await reopened.run('loadAccount()');
 assert.equal(reopened.run('data.transactions.length'),9);assert.equal(reopened.calls.length,0);
});
test('guest records never carry over to an account even if account ID looks like guest key',async()=>{
 const db=new IDBFactory(),g=make({db,guest:true});await g.run('loadAccount()');g.run('demo()');await settled(g.run);
 const a=make({db,account:'guest'});await a.run('loadAccount()');assert.equal(a.run('data.transactions.length'),0);
 await a.run('setCloudEnabled(true)');await a.run('syncCloud("push")');assert.equal(a.clouds.get('guest').data.transactions.length,0);
 await g.run('loadAccount()');assert.equal(g.run('data.transactions.length'),9);
});
test('additional account spaces are independent, device-only, isolated by user and removable',async()=>{
 const db=new IDBFactory(),a=make({db});await a.run('loadAccount()');a.run('demo()');await settled(a.run);
 await a.run('createSpace("Household")');const space=a.run('spaceId');
 assert.notEqual(space,'main');assert.equal(a.run('data.transactions.length'),0);
 await a.run('data.transactions.push(quickRecord({amount:15,category:"Transport",method:"Cash",walletId:"general"}));update("Added")');
 assert.equal(a.run('data.transactions[0].amount'),15);
 await a.run('setCloudEnabled(true)');await a.run('syncCloud("push")');assert.equal(a.calls.filter(x=>x[1]==='PUT').length,0);
 await a.run('renameSpace("Home")');assert.equal(a.run('spaceName()'),'Home');
 await a.run('switchSpace("main")');assert.equal(a.run('data.transactions.length'),9);
 await a.run('switchSpace('+JSON.stringify(space)+')');assert.equal(a.run('data.transactions.length'),1);
 const b=make({db,account:'bob'});await b.run('loadAccount()');assert.equal(b.run('spaceList().length'),1);
 await a.run('removeSpace()');assert.equal(a.run('spaceId'),'main');assert.equal(a.run('data.transactions.length'),9);assert.equal(a.run('spaceList().length'),1);
 assert.equal(await a.run('ExpenseHubDevice.load(keyForSpace('+JSON.stringify(space)+'))'),null);
});
test('workspace deletion rejects stale financial revision and stale tabs cannot resurrect removed records',async()=>{
 const db=new IDBFactory(),a=make({db,guest:true}),b=make({db,guest:true});
 await a.run('loadAccount()');await a.run('createSpace("Shop")');const space=a.run('spaceId');
 await b.run('loadAccount()');await b.run('switchSpace('+JSON.stringify(space)+')');
 await a.run('data.transactions.push(quickRecord({amount:50,category:"Other",method:"UPI"}));update("Added")');
 await b.run('removeSpace()');assert.equal(b.run('spaceId'),space);assert.match(b.els['#toast'].textContent,/changed in another tab/);
 await a.run('removeSpace()');assert.equal(a.run('spaceId'),'main');
 await b.run('data.transactions.push(quickRecord({amount:60,category:"Other",method:"UPI"}));update("Added")');
 assert.equal(b.run('data.transactions.length'),0);assert.equal(await b.run('ExpenseHubDevice.load(keyForSpace('+JSON.stringify(space)+'))'),null);
});
test('quick expense enforces valid inputs, optional description, wallet references and selected workspace reports',async()=>{
 const {run}=make({guest:true});await run('loadAccount()');
 const record=run('quickRecord({amount:"15.25",category:"Transport",method:"UPI",walletId:"general"})');
 assert.equal(record.name,'Transport');assert.equal(record.amount,15.25);assert.equal(record.type,'expense');
 for(const expr of ['{amount:0,category:"Other",method:"UPI"}','{amount:"1.234",category:"Other",method:"UPI"}','{amount:15,category:"Other",method:"UPI",walletId:"not-a-wallet"}','{amount:1,category:"Salary",method:"UPI"}'])assert.throws(()=>run('quickRecord('+expr+')'));
 await run('data.transactions.push(quickRecord({amount:15,category:"Transport",method:"UPI",name:"Rickshaw"}));update("Saved")');assert.equal(run('data.transactions.length'),1);
 assert.match(run('reportsPage()'),/Monthly transactions/);assert.match(run('reportsPage()'),/Print \/ save as PDF/);assert.match(run('csv(data.transactions)'),/Wallet,Note/);
});

test('successful sign-out clears visible account state before navigation while preserving local backups',async()=>{
 const a=make();await a.run('loadAccount()');a.run('demo()');await settled(a.run);
 await a.run('signOut()');assert.equal(a.run('ready'),false);assert.equal(a.run('accountKey'),'');assert.equal(a.run('data.transactions.length'),0);assert.equal(a.run('location.assigned'),'/login');
 assert.equal((await a.run('ExpenseHubDevice.load("alice")')).data.transactions.length,9);
});

test('overview quick entry uses current workspace defaults and saves keyboard-friendly input without cloud access',async()=>{
 const a=make({guest:true});await a.run('loadAccount()');
 assert.match(a.run('overview()'),/quick-amount-inline/);assert.match(a.run('overview()'),/Save expense/);assert.match(a.run('overview()'),/More details \/ income/);
 a.run('document.querySelector("#quick-amount-inline").value="15";document.querySelector("#quick-category-inline").value="Food & Drinks";document.querySelector("#quick-method-inline").value="UPI";document.querySelector("#quick-wallet-inline").value="general"');
 await a.run('saveQuickInline()');assert.equal(a.run('data.transactions[0].amount'),15);assert.equal(a.run('data.transactions[0].category'),'Food & Drinks');assert.equal(a.run('data.transactions[0].method'),'UPI');assert.equal(a.calls.length,0);
 assert.equal(a.run('quickDefaults().method'),'UPI');
});
test('inline quick entry preserves the draft if IndexedDB rejects save',async()=>{
 const a=make({guest:true});await a.run('loadAccount()');a.run('document.querySelector("#quick-amount-inline").value="40";document.querySelector("#quick-category-inline").value="Transport";document.querySelector("#quick-method-inline").value="Cash";document.querySelector("#quick-wallet-inline").value="general";ExpenseHubDevice.save=async()=>{throw Error("quota exceeded")}');
 await a.run('saveQuickInline()');assert.equal(a.run('data.transactions.length'),0);assert.equal(a.run('document.querySelector("#quick-amount-inline").value'),'40');assert.match(a.els['#toast'].textContent,/quota exceeded/);
});
test('allowance balance label is grounded in recorded income and all expenses',async()=>{
 const a=make({guest:true});await a.run('loadAccount()');assert.equal(a.run('balanceContext().label'),'Net balance');
 await a.run('data.transactions.push({id:"allowance-1",name:"Allowance",type:"income",category:"Allowance",amount:9000,date:today(),method:"UPI",walletId:"general"});update("Saved")');
 assert.equal(a.run('balanceContext().label'),'Allowance left');assert.equal(a.run('total("income")-total("expense")'),9000);
 await a.run('data.transactions.push(quickRecord({amount:15,category:"Food & Drinks",method:"UPI"}));update("Saved")');
 assert.equal(a.run('total("income")-total("expense")'),8985);assert.match(a.run('overview()'),/Allowance left/);
 await a.run('data.transactions.push({id:"salary-1",name:"Salary",type:"income",category:"Salary",amount:1000,date:today(),method:"UPI",walletId:"general"});update("Saved")');assert.equal(a.run('balanceContext().label'),'Net balance');
});

test('oversized cloud writes are blocked locally before network transmission',async()=>{
 const {run,calls}=make();await run('loadAccount()');
 const before=calls.length;
 await assert.rejects(run("cloudCall('PUT',0,{text:'₹'.repeat(610000)})"),/cloud sync limit/);
 assert.equal(calls.length,before);
});


test('restore validates all records before confirmation and does not modify data for invalid or future versions',async()=>{
 const {run,els,calls}=make({guest:true});await run('loadAccount()');run('demo()');await settled(run);
 const existing=run('JSON.stringify(deviceState.data)'),networkBefore=calls.length;
 const restore=async input=>{const text=JSON.stringify(input);await els['#restore'].listeners.change({target:{value:'chosen',files:[{size:Buffer.byteLength(text),text:async()=>text}]}})};
 for(const invalid of [{...empty(),wallets:[{id:'bad',name:'Bad',opening:0,kind:'invalid'}]},{...empty(),transfers:[{id:'x',from:'general',to:'unknown',amount:1,date:'2026-12-16'}]},{...empty(),version:2}]){
   await restore(invalid);assert.match(els['#toast'].textContent,/Invalid backup/);assert.ok(!els['#dialog'].open);assert.equal(run('JSON.stringify(deviceState.data)'),existing);
 }
 const valid={...empty(),version:1,transactions:[sampleRecord],wallets:[{id:'bank',name:'Bank',kind:'Bank',opening:100}],transfers:[{id:'move',from:'general',to:'bank',amount:5,date:'2026-12-16'}]};
 await restore(valid);assert.equal(els['#dialog'].open,true);assert.match(els['#modal-content'].innerHTML,/1 transactions, 0 budgets, 1 wallets, 1 transfers/);assert.equal(run('JSON.stringify(deviceState.data)'),existing);
 els['#modal-form'].onsubmit({preventDefault(){}});await settled(run);
 assert.equal(run('data.transactions.length'),1);assert.equal(run('data.wallets[0].name'),'Bank');assert.equal(run('data.transfers.length'),1);
 await run('loadAccount()');assert.equal(run('data.transactions[0].name'),'Existing expense');assert.equal(calls.length,networkBefore);
});

test('keyboard skip link focuses app without changing the current section',async()=>{
 const {run,els}=make({guest:true});await run('loadAccount()');run('go("budgets")');
 let prevented=false;els['.skip-link'].listeners.click({preventDefault(){prevented=true}});
 assert.equal(prevented,true);assert.equal(els['#app'].focused,true);assert.equal(run('page'),'budgets');
});

// ---- production hardening: encrypted backups, erase on sign-out, CSV wallet + note round trip ----
test('encrypted backup round-trips, rejects wrong password, tampering, weak passwords and absurd work factors',async()=>{
 const {run}=make();await run('loadAccount()');
 const B=run('ExpenseHubBackup'),payload={transactions:[sampleRecord],budgets:[],wallets:[],transfers:[],goals:[],recurring:[],version:1};
 const file=await B.encryptBackup(payload,'correct horse battery staple',100000);
 assert.equal(B.isEncrypted(file),true);assert.ok(!JSON.stringify(file).includes('Existing expense'));
 assert.deepEqual(JSON.parse(JSON.stringify(await B.decryptBackup(file,'correct horse battery staple'))),payload);
 await assert.rejects(()=>B.decryptBackup(file,'wrong password entirely'),/Wrong password/);
 const flip=s=>s.slice(0,-6)+(s.at(-6)==='A'?'B':'A')+s.slice(-5);
 await assert.rejects(()=>B.decryptBackup({...file,data:flip(file.data)},'correct horse battery staple'),/Wrong password or damaged/);
 await assert.rejects(()=>B.decryptBackup({...file,kdf:{...file.kdf,iterations:100001}},'correct horse battery staple'),/Wrong password or damaged/);
 await assert.rejects(()=>B.decryptBackup({...file,kdf:{...file.kdf,iterations:5e9}},'x'.repeat(12)),/Unsupported/);
 await assert.rejects(()=>B.encryptBackup(payload,'short'),/at least 12/);
 const a=await B.encryptBackup(payload,'correct horse battery staple',100000),b=await B.encryptBackup(payload,'correct horse battery staple',100000);
 assert.notEqual(a.data,b.data);assert.notEqual(a.kdf.salt,b.kdf.salt);
});
test('CSV export/import preserves wallet and note, creates missing wallets, reuses existing and restores formula-looking text',async()=>{
 const {run}=make();await run('loadAccount()');
 run('data.wallets=[{id:"w1",name:"Cash box",kind:"Cash",opening:0}];data.transactions=[{id:"a",name:"Lunch, \\"quoted\\"",amount:120.5,date:"2026-12-16",type:"expense",category:"Food & Drinks",method:"Cash",walletId:"w1",note:"=SUM(A1) with, comma\\nand newline",demo:false},{id:"b",name:"Salary",amount:5000,date:"2026-12-01",type:"income",category:"Salary",method:"Bank transfer",walletId:"general",note:"",demo:false}]');
 const text=run('csv(sortTx(data.transactions))');assert.match(text,/Wallet,Note/);
 const same=run('importRows('+JSON.stringify(text)+')');
 assert.equal(same.wallets.length,0);assert.equal(same.transactions.find(t=>t.amount===120.5).walletId,'w1');assert.equal(same.transactions.find(t=>t.amount===120.5).note,'=SUM(A1) with, comma\nand newline');assert.equal(same.transactions.find(t=>t.amount===5000).walletId,'general');
 assert.equal(same.transactions.find(t=>t.amount===120.5).name,'Lunch, "quoted"');
 // into an empty workspace the wallet is created once and shared by rows
 const fresh=make();await fresh.run('loadAccount()');
 const imp=fresh.run('importRows('+JSON.stringify(text+'\n"2026-12-17","Tea","expense","Food & Drinks",10,"Cash","cash box",""')+')');
 assert.equal(imp.wallets.length,1);assert.equal(imp.wallets[0].name,'Cash box');assert.equal(new Set(imp.transactions.filter(t=>t.walletId!=='general').map(t=>t.walletId)).size,1);
 // legacy 6-column files still import into General
 const legacy=fresh.run('importRows("Date,Description,Type,Category,Amount (INR),Payment Method\\n2026-12-17,Tea,expense,Food & Drinks,10,UPI")');assert.equal(legacy.transactions[0].walletId,'general');assert.equal(legacy.wallets.length,0);
 assert.throws(()=>fresh.run('importRows("Date,Description,Type,Category,Amount (INR),Payment Method,Wallet,Note\\n2026-12-17,Tea,expense,Food & Drinks,10,UPI,,"+"n".repeat(301))'),/Invalid row/);
});
test('erase-on-sign-out: wipes only the signed-out account on this device, after sign-out succeeds; off by default',async()=>{
 const clouds=new Map(),db=new IDBFactory();
 const a=make({db,clouds,account:'alice'});await a.run('loadAccount()');a.run('demo()');await settled(a.run);
 const b=make({db,clouds,account:'bob'});await b.run('loadAccount()');b.run('demo()');await settled(b.run);
 await a.run('signOut()');assert.equal((await a.run('ExpenseHubDevice.load("alice")')).data.transactions.length,9);       // default keeps records
 const a2=make({db,clouds,account:'alice'});await a2.run('loadAccount()');
 a2.offline();await a2.run('signOut(true)');assert.equal((await a2.run('ExpenseHubDevice.load("alice")')).data.transactions.length,9); // failed sign-out must not erase
 a2.online();await a2.run('signOut(true)');
 assert.equal(await a2.run('ExpenseHubDevice.load("alice")'),null);
 assert.equal((await a2.run('ExpenseHubDevice.load("bob")')).data.transactions.length,9);                                  // other account untouched
 const a3=make({db,clouds,account:'alice'});a3.storage['expensehub.eraseOnSignOut']='1';await a3.run('loadAccount()');a3.run('demo()');await settled(a3.run);await a3.run('signOut()');assert.equal(await a3.run('ExpenseHubDevice.load("alice")'),null);
});

test('money pots allocate a new opening balance exactly once and require spending source',async()=>{
 const a=make({guest:true});await a.run('loadAccount()');
 assert.match(a.run('overview()'),/Set up starting balance/);
 const expr='allocationPlan({source:"new",total:"19000",accountName:"Bank",pots:[{name:"Family",amount:"13000"},{name:"Personal",amount:"5000"}]})';
 const plan=a.run(expr);assert.equal(plan.remaining,1000);assert.equal(plan.wallets.length,3);assert.equal(plan.transfers.length,0);
 await a.run('data.wallets.push(...('+expr+').wallets);update("Saved")');
 assert.equal(a.run('walletTotal()'),19000);assert.equal(a.run('total("income")'),0);
 assert.throws(()=>a.run('quickRecord({amount:1,category:"Other",method:"UPI"})'),/pot/);
 await a.run('data.transactions.push(quickRecord({amount:500,category:"Transport",method:"UPI",walletId:data.wallets[1].id}));update("Saved")');
 assert.equal(a.run('walletBalance(data.wallets[0])'),13000);assert.equal(a.run('walletBalance(data.wallets[1])'),4500);assert.equal(a.run('walletTotal()'),18500);
 assert.match(a.run('walletSummary()'),/₹18,500/);assert.match(a.run('walletSpendingReport()'),/₹500/);
 a.run('walletFilter=data.wallets[0].id');assert.equal(a.run('filtered().length'),0);a.run('walletFilter=data.wallets[1].id');assert.equal(a.run('filtered().length'),1);
 await a.run('loadAccount()');assert.equal(a.run('walletTotal()'),18500);assert.equal(a.calls.length,0);
});
test('money pots split existing wallet through internal transfers without changing recorded total',async()=>{
 const a=make();await a.run('loadAccount()');await a.run('data.wallets=[{id:"bank",name:"Bank",kind:"Bank",opening:19000}];update("Saved")');
 const expr='allocationPlan({source:"bank",pots:[{name:"Family",amount:13000},{name:"Personal",amount:5000}]})';
 const plan=a.run(expr);assert.equal(plan.wallets.every(w=>w.opening===0),true);assert.equal(plan.transfers.length,2);assert.equal(plan.remaining,1000);
 await a.run('const allocated='+expr+';data.wallets.push(...allocated.wallets);data.transfers.push(...allocated.transfers);update("Saved")');
 assert.equal(a.run('walletTotal()'),19000);assert.equal(a.run('walletBalance(data.wallets[0])'),1000);assert.equal(a.run('total("expense")'),0);assert.equal(a.run('total("income")'),0);
});
test('money pot setup refuses over-allocation, duplicate names, invalid precision and sample records',async()=>{
 const a=make({guest:true});await a.run('loadAccount()');
 for(const pots of [[{name:'One',amount:100.01}],[{name:'One',amount:50},{name:'one',amount:50}],[{name:'One',amount:0.001}],[{name:'General',amount:20}]])assert.throws(()=>a.run('allocationPlan({source:"new",total:100,accountName:"Bank",pots:'+JSON.stringify(pots)+'})'));
 assert.equal(a.run('data.wallets.length'),0);a.run('demo()');await settled(a.run);assert.throws(()=>a.run('allocationPlan({source:"new",total:100,accountName:"Bank",pots:[{name:"One",amount:20}]})'),/sample/);
});
test('custom expense category created through Other is retained, totals and CSV use the same heading',async()=>{
 const a=make({guest:true});await a.run('loadAccount()');
 await a.run('const custom=quickRecord({amount:60,category:"Other",customCategory:"Family gifts",method:"UPI"});rememberCategory(custom.category);data.transactions.push(custom);update("Saved")');
 assert.equal(a.run('data.customCategories[0]'),'Family gifts');assert.equal(a.run('spent("Family gifts")'),60);assert.match(a.run('breakdown()'),/Family gifts/);assert.match(a.run('quickEntry()'),/Family gifts/);assert.match(a.run('chart()'),/data-chart-value/);
 const csv=a.run('csv(data.transactions)'); const fresh=make({guest:true});await fresh.run('loadAccount()');const imported=fresh.run('importRows('+JSON.stringify(csv)+')');assert.equal(imported.transactions[0].category,'Family gifts');assert.equal(imported.customCategories[0],'Family gifts');
 assert.throws(()=>a.run('customCategory("__custom__","Salary")'));assert.throws(()=>a.run('customCategory("__custom__","")'));
 await a.run('loadAccount()');assert.equal(a.run('data.customCategories[0]'),'Family gifts');
});
test('chart selections expose exact amounts through accessible controls and install UI is available',async()=>{
 const a=make({guest:true});await a.run('loadAccount()');a.run('demo()');await settled(a.run);
 assert.match(a.run('chart()'),/aria-pressed="false"/);assert.match(a.run('chart()'),/Income ₹13,500 · Expenses ₹4,259/);assert.match(a.run('breakdown()'),/₹1,200 · 28.2%/);assert.match(a.run('workspaceBar()'),/Install app/);await a.run('requestInstall()');assert.match(a.els['#modal-content'].innerHTML,/Add to Home Screen/);
});

test('smart views render in guest mode and do not send any financial network calls',async()=>{
 const {run,calls}=make({guest:true});await run('loadAccount()');
 run('month="2026-12";data.transactions=[{id:"x",name:"Cafe",date:"2026-12-19",amount:350,type:"expense",category:"Food & Drinks",method:"UPI",walletId:"general"}];calendarDay="2026-12-19";');
 assert.match(run('overview()'),/Scan a payment/);assert.match(run('calendarPage()'),/Cafe/);assert.match(run('calendarPage()'),/₹350/);
 assert.match(run('splitsPage()'),/No shared bills/);assert.match(run('weeklyCard()'),/weekly recap/i);
 assert.equal(calls.length,0);
});
test('split settlement is device-scoped, persists and leaves financial totals untouched',async()=>{
 const {run,calls}=make({guest:true});await run('loadAccount()');
 run('data.splits=[{id:"bill",name:"Dinner",date:"2026-12-19",total:100,direction:"receivable",shares:[{id:"a",name:"<b>A</b>",amount:40,settled:false}]}];update("Split saved")');await settled(run);
 assert.match(run('splitsPage()'),/&lt;b&gt;A&lt;\/b&gt;/);assert.equal(run('total("expense")'),0);
 run('smartAction("split-settle",{dataset:{id:"bill",share:"a"}})');await settled(run);await run('loadAccount()');
 assert.equal(run('data.splits[0].shares[0].settled'),true);assert.equal(run('total("expense")'),0);assert.equal(calls.length,0);
});
