import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import {empty,validatePayload} from '../shared/records.js';
import platform from '../worker/platform.js';
const ctx=vm.createContext({document:{addEventListener(){}}});
vm.runInContext(readFileSync(new URL('../web/smart.js',import.meta.url),'utf8'),ctx);
const S=ctx.ExpenseHubSmart, plain=x=>JSON.parse(JSON.stringify(x));
test('payment text extracts rupees, Indian date, merchant and category locally',()=>{
 const r=S.payment('Payment successful\nAmount: INR 350.00\nPaid to: Cafe Sample\n18/12/2026\nUPI','2026-01-01');
 assert.deepEqual(plain(r),{name:'Cafe Sample',amount:350,date:'2026-12-18',type:'expense',category:'Food & Drinks',method:'UPI',note:''});
 assert.equal(S.payment('Paid ₹350 to Cafe on 18/12/2026 via UPI','2026-01-01').name,'Cafe');
 assert.equal(S.payment('Received from Salary\nCredited ₹8,500.50\n20 December 2026','2026-01-01').type,'income');
});
test('failed/pending payments, invalid dates and isolated balances are not treated as confirmed expenses',()=>{
 for(const text of ['Payment failed\n₹1,000','Transaction pending\n₹50','Available balance: ₹19,000','Closing balance ₹500','hello'])assert.equal(S.payment(text,'2026-12-19'),null);
 assert.equal(S.date('31/02/2026'),null);assert.equal(S.date('29/02/2024'),'2024-02-29');
});
test('statement parser reads explicit debit/credit rows and avoids ambiguous numbers and balance-only rows',()=>{
 const result=S.statement([['18/12/2026 Cafe 350.00 DR','19/12/2026 Salary 1000.00 CR','19/12/2026 Account balance 19000.00 CR','19/12/2026 Some merchant 200 18800 CR','20/12/2026 Unknown 12 17 20']]);
 assert.deepEqual(plain(result.rows.map(r=>[r.name,r.amount,r.type])),[['Cafe',350,'expense'],['Salary',1000,'income']]);
 assert.equal(result.skipped,3);
});
test('statement parser uses explicit debit and credit columns, not the balance column',()=>{
 const line=cells=>({cells:cells.map(([x,text])=>({x,text})),text:cells.map(c=>c[1]).join(' ')});
 const result=S.statement([[line([[20,'Date'],[90,'Description'],[250,'Debit'],[350,'Credit'],[450,'Balance']]),line([[20,'18/12/2026'],[90,'Cafe'],[250,'350.00'],[450,'19,000.00']]),line([[20,'19/12/2026'],[90,'Salary'],[350,'1000.00'],[450,'20,000.00']]),line([[20,'20/12/2026'],[90,'Unknown'],[450,'20,000.00']])]]);
 assert.deepEqual(plain(result.rows.map(r=>[r.name,r.amount,r.type])),[['Cafe',350,'expense'],['Salary',1000,'income']]);assert.equal(result.skipped,1);
});
test('duplicate candidate key ignores capitalization and extra spaces but distinguishes date and amount',()=>{
 const r={date:'2026-12-19',type:'expense',amount:1.01,name:'Cafe Sample'};
 assert.equal(S.duplicateKey(r),S.duplicateKey({...r,name:'  CAFE   Sample  '}));assert.notEqual(S.duplicateKey(r),S.duplicateKey({...r,amount:1.02}));
});
test('split equal shares in integer paise and enforce distinct names',()=>{
 let i=0;const shares=plain(S.equalShares(100,['A','B'],()=>String(++i)));assert.equal(shares[0].amount,33.33);assert.equal(shares[1].amount,33.33);
 assert.throws(()=>S.equalShares(100,['A','a'],()=>String(++i)),/distinct/);assert.throws(()=>S.equalShares(.01,['A','B'],()=>String(++i)),/small/);
});
test('shared expense validation preserves settlement, rejects tampering and defaults legacy data',()=>{
 const bill={id:'bill-1',name:'Dinner',date:'2026-12-19',total:100,direction:'receivable',shares:[{id:'p-1',name:'A',amount:40,settled:true,owner:'other'}],owner:'other'};
 const clean=validatePayload({...empty(),splits:[bill]});
 assert.equal(clean.splits[0].shares[0].settled,true);assert.equal(clean.splits[0].owner,undefined);assert.equal(clean.splits[0].shares[0].owner,undefined);
 assert.deepEqual(validatePayload({transactions:[],budgets:[]}).splits,[]);
 for(const bad of [{...bill,total:39},{...bill,shares:[{...bill.shares[0],amount:0}]},{...bill,shares:[bill.shares[0],{...bill.shares[0],id:'p-2',name:'a'}]},{...bill,shares:[{...bill.shares[0],settled:'true'}]},{...bill,direction:'transfer'}])assert.equal(validatePayload({...empty(),splits:[bad]}),null);
});
test('rolling weekly recap across month boundary excludes income, future and out-of-range records',()=>{
 const tx=(date,amount,category='Food & Drinks',type='expense')=>({date,amount,category,type});
 const w=S.week('2026-12-02',[tx('2026-11-25',50),tx('2026-11-26',30),tx('2026-12-02',40,'Transport'),tx('2026-12-03',10),tx('2026-12-02',200,'Salary','income')]);
 assert.equal(w.from,'2026-11-26');assert.equal(w.total,70);assert.equal(w.average,10);assert.equal(w.top.name,'Transport');assert.equal(w.activeDays,2);
 assert.deepEqual(plain(S.upcoming([{nextDate:'2026-12-10'},{nextDate:'2026-12-01'},{nextDate:'2026-12-08'}],'2026-12-01').map(s=>s.nextDate)),['2026-12-01','2026-12-08']);
});
test('reader assets exposed only by exact public route with no cookies or user query forwarded',async()=>{
 const origin='https://expense.test',seen=[];
 const env={PUBLIC_ORIGIN:origin,READERS:{fetch:async r=>{seen.push(r);return new Response('reader',{headers:{'Content-Type':'text/javascript'}})}}};
 const req=(p,options={})=>platform.fetch(new Request(origin+p,options),env);
 const r=await req('/reader/worker.min.js?token=secret',{headers:{Cookie:'session=private'}});
 assert.equal(r.status,200);assert.match(r.headers.get('Content-Security-Policy'),/wasm-unsafe-eval/);assert.match(r.headers.get('cache-control'),/public/);assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(seen[0].url,origin+'/reader/worker.min.js');assert.equal(seen[0].headers.get('cookie'),null);
 assert.equal((await req('/reader/unknown.js')).status,404);assert.equal((await req('/reader/worker.min.js',{method:'POST'})).status,404);assert.equal((await platform.fetch(new Request('https://evil.example/reader/worker.min.js'),env)).status,403);assert.equal(seen.length,1);
 for(const file of ['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','eng.traineddata.gz','pdf.min.mjs','pdf.worker.min.mjs'])assert.ok(existsSync(new URL('../dist/vendor/reader/'+file,import.meta.url)));
});
