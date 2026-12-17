import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {IDBFactory} from 'fake-indexeddb';
import {validatePayload,empty} from '../shared/records.js';
const source=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const deviceSource=readFileSync(new URL('../web/device.js',import.meta.url),'utf8');
const sampleRecord={id:'existing-1',name:'Existing expense',amount:18,type:'expense',category:'Other',method:'Cash',date:'2026-12-16'};
function make({db=new IDBFactory(),clouds=new Map(),account='alice'}={}){
  const els={},storage={},calls=[];
  const mk=()=>({innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},setAttribute(){},removeAttribute(){},addEventListener(){},dataset:{}});
  let offline=false;
  const ctx={console,Intl,Date,Math,JSON,Number,String,Array,Set,indexedDB:db,ExpenseHubValidate:validatePayload,localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]},document:{querySelector:s=>els[s]??(els[s]=mk()),querySelectorAll:()=>[],documentElement:{dataset:{}},addEventListener(){}},location:{hash:'#overview'},history:{replaceState(){}},window:{scrollTo(){},addEventListener(){}},navigator:{},crypto:webcrypto,setTimeout:()=>0,clearTimeout(){},fetch:async(url,opts)=>{
    calls.push([url,opts.method||'GET']);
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
  vm.createContext(ctx);vm.runInContext(deviceSource,ctx);
  vm.runInContext(source.replace("go(location.hash.slice(1)||'overview');loadAccount();","go(location.hash.slice(1)||'overview');"),ctx);
  return {run:code=>vm.runInContext(code,ctx),storage,els,calls,clouds,offline:()=>offline=true,online:()=>offline=false,changeAccount:k=>account=k};
}
async function settled(run){for(let i=0;i<100;i++){if(!run('syncBusy'))return;await new Promise(r=>setTimeout(r,5))}throw Error('Save did not settle')}
test('new accounts default to device only, sample data stays local and survives reload',async()=>{
  const {run,storage,calls}=make();await run('loadAccount()');assert.equal(run('ready'),true);assert.equal(run('deviceState.enabled'),false);run('demo()');await settled(run);
  assert.equal(run('total("income")'),13500);assert.equal(run('total("expense")'),4259);assert.equal(run('total("income")-total("expense")'),9241);assert.equal(run('spent("Shopping")'),1200);
  assert.match(run('breakdown()'),/conic-gradient/);assert.match(run('overview()'),/Daily average spending/);assert.equal(run('deviceState.dirty'),true);assert.equal(storage['expensehub.v1'],undefined);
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
