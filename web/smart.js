'use strict';
// Local-only parsers. Imported text is never sent to a server and only reviewed records are saved.
globalThis.ExpenseHubSmart=(()=>{
 const MAX=999999999;
 const strip=s=>String(s??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
 const paise=n=>Math.round(Number(n)*100);
 const validAmount=n=>Number.isFinite(n)&&n>=.01&&n<=MAX&&Math.abs(n*100-paise(n))<.001;
 const amount=s=>{const v=String(s).trim().replace(/,/g,'');return /^\d+(?:\.\d{1,2})?$/.test(v)&&validAmount(Number(v))?Number(v):null};
 const moneyPattern='(?:₹|INR\\s*|Rs\\.?\\s*)\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)';
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 const iso=(y,m,d)=>{const s=String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?s:null};
 const datePattern='(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}[\\s/-]+[A-Za-z]{3,9}[\\s,/-]+\\d{2,4})';
 function date(s){
   const m=String(s).match(new RegExp(datePattern,'i'));if(!m)return null;
   const x=m[0];if(/^\d{4}-/.test(x)){const [y,mm,d]=x.split('-');return iso(+y,+mm,+d)}
   const parts=x.split(/[\s,/-]+/);let [d,mm,y]=parts;y=+y;if(y<100)y+=2000;mm=/^\d+$/.test(mm)?+mm:months.indexOf(mm.toLowerCase().slice(0,3))+1;return iso(y,mm,+d);
 }
 const method=s=>/\bupi\b|phonepe|gpay|google pay|paytm|@(?:ybl|ibl|okaxis|okhdfcbank|paytm)/i.test(s)?'UPI':/credit card/i.test(s)?'Credit card':/debit card/i.test(s)?'Debit card':/\b(?:neft|imps|rtgs|bank transfer)\b/i.test(s)?'Bank transfer':/\bcash\b/i.test(s)?'Cash':'Other';
 const category=(s,type='expense')=>{
  if(type==='income')return /salary|payroll/i.test(s)?'Salary':/freelanc/i.test(s)?'Freelance':/allowance/i.test(s)?'Allowance':'Other income';
  const rules=[['Food & Drinks',/swiggy|zomato|food|restaurant|cafe|coffee|chai|pizza|burger|canteen|tea stall|bakery/i],['Groceries',/grocer|blinkit|zepto|dmart|bigbasket|vegetable|supermarket/i],['Transport',/uber|ola\b|rapido|metro|railway|irctc|auto fare|fuel|petrol|bus fare|train ticket/i],['Bills & Utilities',/electric|water bill|recharge|jio\b|airtel|broadband|internet bill|gas bill/i],['Subscriptions',/netflix|spotify|subscription|amazon prime|youtube premium/i],['Education',/college|tuition|course|bookshop|school|exam fee/i],['Health',/hospital|pharma|clinic|doctor|medicine|medical/i],['Entertainment',/cinema|movie|game|bookmyshow/i],['Shopping',/amazon|flipkart|myntra|ajio|shopping|clothing/i]];
  return rules.find(([,re])=>re.test(s))?.[0]||'Other';
 };
 function payment(text,fallbackDate){
  const lines=String(text).slice(0,30000).split(/\r?\n/).map(strip).filter(Boolean);
  const all=lines.join('\n');
  if(/\b(?:transaction|payment)\s+(?:has\s+)?(?:failed|pending|declined|cancelled|canceled|unsuccessful)\b|\b(?:failed|pending|declined)\s+(?:transaction|payment)\b/i.test(all))return null;
  const type=/\b(?:received from|credited to|credited with|money received|payment received)\b/i.test(all)?'income':'expense';
  let value=null,source='';
  for(const line of lines){
    if(/\b(?:available|closing|opening|remaining|current)\s+balance\b|\bbal(?:ance)?\s*[:=]/i.test(line)&&!/(?:debited|credited|paid|spent|received)\b/i.test(line))continue;
    const labeled=line.match(/\b(?:amount|total paid|paid|debited|credited|spent|received)\s*[:=-]?\s*(?:₹|INR|Rs\.?)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?!\d)/i);
    const explicit=line.match(new RegExp(moneyPattern,'i'));
    if(labeled||explicit){const n=amount((labeled||explicit)[1]);if(n!==null){value=n;source=line;break}}
  }
  if(value===null)return null;
  let name='';
  for(let i=0;i<lines.length;i++){const m=lines[i].match(/^(?:paid to|received from|merchant(?: name)?|payee|to|from)\s*[:\-]?\s*(.*)$/i);if(m){name=strip(m[1]||lines[i+1]);break}}
  if(!name){const paid=all.match(new RegExp('(?:paid|sent|debited)\\s+'+moneyPattern+'\\s+to\\s+([^\\n]+?)(?=\\s+(?:on|via|ref|using|upi)\\b|\\n|$)','i'));if(paid)name=strip(paid[2])}
  if(!name){const m=all.match(/\b(?:paid to|received from|at|towards)\s+([A-Za-z][A-Za-z0-9 &.'_-]{1,65})(?=\s+(?:on|via|ref|using|upi)\b|\n|$)/i);if(m)name=strip(m[1])}
  if(!name||/^[\d\s]+$|@|\b(?:account|a\/c|reference|transaction id|utr|balance)\b/i.test(name))name=type==='income'?'Incoming payment':'Imported payment';
  name=name.slice(0,100);return {name,amount:value,date:date(all)||fallbackDate,type,category:category(name+' '+source,type),method:method(all),note:''};
 }
 // Extract text-layer statement rows. Debit/credit must be explicit or appear in known columns;
 // balances, reference numbers and ambiguous numeric rows must never become expenses.
 function statement(pages){
  const result=[];let skipped=0,columns=null;
  for(const rows of pages){
   for(const line of rows){
    if(result.length>=500)return {rows:result,skipped:skipped+1,truncated:true};
    const text=strip(typeof line==='string'?line:line.text);
    const cells=typeof line==='string'?[]:line.cells||[];
    if(/\b(?:debit|withdrawal)s?\b/i.test(text)&&/\b(?:credit|deposit)s?\b/i.test(text)){
      const deb=cells.find(c=>/^(?:debit|withdrawals?)$/i.test(strip(c.text))),cre=cells.find(c=>/^(?:credit|deposits?)$/i.test(strip(c.text))),bal=cells.find(c=>/^balance$/i.test(strip(c.text)));
      if(deb&&cre)columns={debit:deb.x,credit:cre.x,balance:bal?.x};continue;
    }
    const match=text.match(new RegExp('^'+datePattern+'(?=\\s|$)','i'));if(!match)continue;
    const txnDate=date(match[0]);if(!txnDate){skipped++;continue}
    const body=text.slice(match[0].length).trim();
    if(/\b(?:opening|closing|brought forward|carried forward)\s+balance\b/i.test(body)||!body){continue}
    let value=null,type=null,name=body;
    // Explicit amount followed by DR/CR (or words). Do not mistake closing balance for transaction value.
    const explicit=[...body.matchAll(/(?:₹|INR|Rs\.?)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(DR|CR|DEBIT|CREDIT)\b/gi)];
    if(!columns&&explicit.length===1&&!/(?:₹|INR|Rs\.?)\s*\d|\b\d[\d,]*\.\d{2}\b|\d\s*$/i.test(body.slice(0,explicit[0].index))&&!/\bbalance\b/i.test(body.slice(0,explicit[0].index))){value=amount(explicit[0][1]);type=/^(?:DR|DEBIT)$/i.test(explicit[0][2])?'expense':'income';name=body.slice(0,explicit[0].index).trim()}
    else if(columns&&cells.length){
      const colEntries=Object.entries(columns).filter(([,x])=>Number.isFinite(x));const values={debit:[],credit:[],balance:[]};
      for(const c of cells){const n=amount(strip(c.text).replace(/^(?:₹|INR|Rs\.?)\s*/i,''));if(n===null)continue;const closest=colEntries.slice().sort((a,b)=>Math.abs(a[1]-c.x)-Math.abs(b[1]-c.x))[0];if(closest&&Math.abs(closest[1]-c.x)<=35)values[closest[0]].push(n)}
      if(values.debit.length===1&&!values.credit.length){value=values.debit[0];type='expense'}
      if(values.credit.length===1&&!values.debit.length){value=values.credit[0];type='income'}
      const start=Math.min(columns.credit,columns.debit);name=cells.filter(c=>c.x<start-35).map(c=>strip(c.text)).join(' ').replace(new RegExp('^'+datePattern,'i'),'').trim();
    }
    if(!type||!validAmount(value)||!name){skipped++;continue}
    name=strip(name).slice(0,100);result.push({name,amount:value,date:txnDate,type,category:category(name,type),method:method(name),note:''});
   }
  }
  return {rows:result,skipped,truncated:false};
 }
 function duplicateKey(r){return [r.date,r.type,paise(r.amount),strip(r.name).toLowerCase().replace(/\s+/g,' ')].join('|')}
 function equalShares(total,names,makeId){
  if(!validAmount(total)||!Array.isArray(names)||!names.length||names.length>20)throw Error('Enter a valid bill and 1–20 people.');
  const clean=names.map(strip);if(clean.some(n=>!n||n.length>100)||new Set(clean.map(n=>n.toLowerCase())).size!==clean.length)throw Error('Enter distinct names, up to 100 characters.');
  const each=Math.floor(paise(total)/(clean.length+1));if(each<1)throw Error('The bill is too small to split.');
  return clean.map(name=>({id:makeId(),name,amount:each/100,settled:false}));
 }
 function week(endDate,tx){
   const end=new Date(endDate+'T12:00:00Z'),start=new Date(end);start.setUTCDate(start.getUTCDate()-6);const from=start.toISOString().slice(0,10);
   const list=tx.filter(t=>t.date>=from&&t.date<=endDate&&t.type==='expense'),total=list.reduce((a,t)=>a+paise(t.amount),0),cats=new Map();
   for(const t of list)cats.set(t.category,(cats.get(t.category)||0)+paise(t.amount));
   const top=[...cats].sort((a,b)=>b[1]-a[1])[0]||null;
   return {from,to:endDate,total:total/100,count:list.length,average:total/700,top:top?{name:top[0],amount:top[1]/100}:null,activeDays:new Set(list.map(t=>t.date)).size};
 }
 function upcoming(items,now,horizon=7){const end=new Date(now+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+horizon);const until=end.toISOString().slice(0,10);return items.filter(r=>r.nextDate<=until).sort((a,b)=>a.nextDate.localeCompare(b.nextDate))}
 return {payment,statement,category,method,date,validAmount,duplicateKey,equalShares,week,upcoming};
})();

// App integrations are functions (called only after app.js opens the workspace).
const Smart=globalThis.ExpenseHubSmart;
let importRun=0,calendarDay='',wrappedStep=0,readerPromise=null;
function localReaderScript(){
 if(globalThis.Tesseract)return Promise.resolve();
 if(!readerPromise)readerPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/reader/tesseract.min.js';s.onload=resolve;s.onerror=()=>{s.remove();readerPromise=null;reject(Error('Reader download failed. Check your connection and retry.'))};document.head.append(s)});
 return readerPromise;
}
async function recognizeImage(file,progress){
 if(file.size>10*1024*1024)throw Error('Choose an image smaller than 10 MB.');
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP screenshot.');
 if(typeof createImageBitmap!=='function')throw Error('Image reading requires a modern browser. Paste payment text instead.');
 await localReaderScript();
 const bitmap=await createImageBitmap(file);
 let canvas,worker,expired=false,timer;
 try{
  if(bitmap.width*bitmap.height>24000000)throw Error('Image dimensions are too large. Crop to the payment details and retry.');
  const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
  canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  const task=(async()=>{
   const created=await globalThis.Tesseract.createWorker('eng',1,{workerPath:location.origin+'/reader/worker.min.js',corePath:location.origin+'/reader/tesseract-core-lstm.wasm.js',langPath:location.origin+'/reader',workerBlobURL:false,cacheMethod:'write',logger:m=>{if(!expired)progress(m.status==='recognizing text'?'Reading text · '+Math.round(m.progress*100)+'%':'Preparing private text reader…')},errorHandler:()=>{}});
   if(expired){await created.terminate();throw Error('Reader timed out.')}
   worker=created;const result=await worker.recognize(canvas);return String(result?.data?.text||'');
  })();
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error('Reading timed out. Crop the screenshot or paste payment text.'))},90000)});
  return await Promise.race([task,deadline]);
 }finally{clearTimeout(timer);expired=true;bitmap.close();if(worker)await worker.terminate().catch(()=>{});if(canvas){canvas.width=0;canvas.height=0}}
}
async function readPdf(file,progress){
 if(file.size>20*1024*1024)throw Error('Choose a PDF smaller than 20 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('This file is not a valid PDF.');
 const lib=await import('/reader/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='/reader/pdf.worker.min.mjs';
 const loading=lib.getDocument({data:bytes,isEvalSupported:false,useWasm:false,disableFontFace:true,enableXfa:false,useSystemFonts:false,stopAtErrors:true});
 let timer;const task=(async()=>{
  const pdf=await loading.promise;if(pdf.numPages>50)throw Error('Use a statement with at most 50 pages.');
  const pages=[];let chars=0;
  for(let i=1;i<=pdf.numPages;i++){
   progress('Reading page '+i+' of '+pdf.numPages+'…');const pg=await pdf.getPage(i),content=await pg.getTextContent();const rows=[],rowBuckets=new Map();
   for(const item of content.items){if(typeof item.str!=='string'||!item.str.trim())continue;chars+=item.str.length;if(chars>600000)throw Error('This statement contains too much text. Import a shorter range.');
    const [,,,,x,y]=item.transform;if(!Number.isFinite(x)||!Number.isFinite(y))continue;const bucket=Math.round(y/3);let row=[rowBuckets.get(bucket),rowBuckets.get(bucket-1),rowBuckets.get(bucket+1)].find(r=>r&&Math.abs(r.y-y)<3);if(!row){if(rows.length>10000)throw Error('Too many PDF rows. Import a shorter statement.');row={y,cells:[]};rows.push(row);rowBuckets.set(bucket,row)}row.cells.push({x,text:item.str.trim()});
   }
   pages.push(rows.sort((a,b)=>b.y-a.y).map(r=>{r.cells.sort((a,b)=>a.x-b.x);return {cells:r.cells,text:r.cells.map(c=>c.text).join(' ')}}));pg.cleanup();
  }
  return Smart.statement(pages);
 })();
 try{return await Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('PDF reader timed out. Try a smaller statement.')),60000)})])}
 catch(e){if(e?.name==='PasswordException')throw Error('Unlock the statement on your own device first, then choose an unlocked PDF.');throw e}
 finally{clearTimeout(timer);await loading.destroy().catch(()=>{})}
}
function smartTools(){return '<section class="smart-actions" aria-label="Tracking tools"><button class="smart-tile capture-tile" data-action="smart-import"><span class="tile-icon" aria-hidden="true">⌗</span><span><strong>Scan a payment</strong><small>Screenshot, PDF or payment text</small></span><span class="tile-arrow" aria-hidden="true">↗</span></button><button class="smart-tile calendar-tile" data-page="calendar"><span class="tile-icon" aria-hidden="true">▦</span><span><strong>Spending calendar</strong><small>See every day at a glance</small></span><span class="tile-arrow" aria-hidden="true">↗</span></button><button class="smart-tile split-tile" data-page="splits"><span class="tile-icon" aria-hidden="true">↔</span><span><strong>Split a bill</strong><small>Track what friends owe</small></span><span class="tile-arrow" aria-hidden="true">↗</span></button></section>'}
function importModal(){
 importRun++;
 modal('Smart import','<div class="import-intro"><span class="tile-icon" aria-hidden="true">⌗</span><div><b>Turn payments into records</b><p>Read English screenshots, text-based bank PDFs or pasted payment messages. Files and text stay in this browser. Review every amount before saving.</p></div></div><label class="form-label import-file">Select screenshot or statement<input class="field" type="file" name="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"></label><label class="form-label">Or paste payment / SMS text<textarea class="field" name="text" rows="4" maxlength="30000" placeholder="e.g. Paid ₹350 to Cafe on 18/12/2026 via UPI"></textarea></label><p class="muted small-print">The first file scan downloads the local reader. Password-protected or scanned PDFs and some statement formats are unsupported. Never paste OTPs, passwords or PINs.</p><p id="reader-status" role="status" aria-live="polite"></p>',buttons('Read locally'),async f=>{
  const run=++importRun,epoch=contextEpoch,version=deviceState?.version,file=f.get('file'),text=String(f.get('text')||'').trim();const status=document.querySelector('#reader-status'),submit=form.querySelector('button[type="submit"],.modal-buttons .primary');
  if(submit?.disabled)return;
  if(!file?.size&&!text){notify('Choose a file or paste payment text.');return}
  if(file?.size&&text){notify('Choose one source at a time.');return}
  if(submit)submit.disabled=true;const current=()=>run===importRun&&epoch===contextEpoch&&version===deviceState?.version&&dialog.open&&!syncBusy;
  const progress=s=>{if(current()&&status)status.textContent=s};
  try{
   let result;progress('Preparing reader…');
   if(file?.size&&(file.type==='application/pdf'||/\.pdf$/i.test(file.name)))result=await readPdf(file,progress);
   else{const raw=file?.size?await recognizeImage(file,progress):text;const row=Smart.payment(raw,today());result={rows:row?[row]:[],skipped:row?0:1};}
   if(!current())return;
   if(!result.rows.length)throw Error('No reliable payment rows were found. Try a clearer screenshot, a different text-based statement or manual entry.');
   reviewImported(result,epoch,version);
  }catch(e){if(current()){progress(e.message||'Unable to read this file.');if(submit)submit.disabled=false}}
 });
 // The modal is nonpersistent and discarded when closed.
}
function reviewImported(result,epoch,version){
 const keys=new Set(data.transactions.filter(t=>!t.demo).map(Smart.duplicateKey)),seen=new Set();let duplicates=0;
 const rows=result.rows.map((r,i)=>{const k=Smart.duplicateKey(r),dup=keys.has(k)||seen.has(k);seen.add(k);if(dup)duplicates++;return '<div class="import-row"><div class="import-row-top"><label><input type="checkbox" name="include" value="'+i+'" '+(dup?'':'checked')+'> Include record '+(i+1)+'</label>'+(dup?'<span class="import-duplicate">Possible duplicate</span>':'')+'</div><label class="form-label">Description<input class="field" name="name'+i+'" maxlength="100" value="'+esc(r.name)+'"></label><div class="split-fields"><label class="form-label">Amount (₹)<input class="field" name="amount'+i+'" type="number" step=".01" min=".01" max="999999999" value="'+r.amount+'"></label><label class="form-label">Date<input class="field" name="date'+i+'" type="date" value="'+esc(r.date)+'"></label></div><div class="split-fields"><label class="form-label">Type<select class="field" name="type'+i+'" data-import-type="'+i+'">'+options(['expense','income'],r.type)+'</select></label><label class="form-label">Category<select class="field" name="category'+i+'" id="import-category-'+i+'">'+options(r.type==='expense'?expenseCategories():INC,r.category)+'</select></label></div><label class="form-label">Payment method<select class="field" name="method'+i+'">'+options(METHODS,r.method)+'</select></label></div>'}).join('');
 modal('Review extracted records','<p class="muted">Detected '+result.rows.length+' candidate'+(result.rows.length===1?'':'s')+'. '+(result.skipped?'Skipped '+result.skipped+' ambiguous row(s). ':'')+(result.truncated?'Import limited to 500 candidates. ':'')+(duplicates?duplicates+' possible duplicate(s) are unchecked. ':'')+'Verify dates, amounts and categories. Missing screenshot dates default to today. Nothing has been saved.</p><label class="form-label">Import into wallet / money pot<select class="field" name="walletId" required>'+walletOptions(hasPots()?'':'general',hasPots())+'</select></label><div class="import-review-list">'+rows+'</div>',buttons('Save selected'),f=>{
  if(epoch!==contextEpoch||version!==deviceState?.version){dialog.close();notify('Workspace changed. Reopen import.');return}
  const selected=[...new Set(f.getAll('include').map(Number))],walletId=String(f.get('walletId'));
  if(!selected.length)return notify('Select at least one record.');
  if(data.transactions.length+selected.length>4000)return notify('Workspace transaction limit reached.');
  if(!walletList().some(w=>w.id===walletId))return notify('Choose a wallet or money pot.');
  try{const added=selected.map(i=>{if(!Number.isInteger(i)||i<0||i>=result.rows.length)throw Error('Invalid import selection.');const rec={id:id(),name:String(f.get('name'+i)||'').trim(),amount:Number(f.get('amount'+i)),date:String(f.get('date'+i)),type:String(f.get('type'+i)),category:String(f.get('category'+i)),method:String(f.get('method'+i)),walletId,note:'',demo:false};return rec});
    const next={...data,transactions:[...data.transactions,...added]};recordSet(next);data=next;month=added[0].date.slice(0,7);dialog.close();update(added.length+' reviewed record'+(added.length===1?'':'s')+' added');
  }catch(e){notify(e.message)}
 });
}
function billsCard(){
 const upcoming=Smart.upcoming(data.recurring,today()),out=upcoming.filter(r=>r.type==='expense');
 if(!upcoming.length)return '<section class="panel due-panel">'+panelHead('Coming up','No schedules due in the next 7 days',navLink('plans','Plan ahead'))+'<p class="muted">Add recurring expenses or income to see reminders here.</p></section>';
 return '<section class="panel due-panel">'+panelHead('Coming up',money(sum(out))+' of expenses due within 7 days or overdue',navLink('plans','All schedules'))+upcoming.slice(0,5).map(r=>'<div class="due-line"><div><b>'+esc(r.name)+'</b><small>'+esc(r.nextDate)+(r.nextDate<today()?' · Overdue':r.nextDate===today()?' · Today':'')+'</small></div><strong>'+money(r.amount)+'</strong><button class="secondary" data-action="recurring-log" data-id="'+esc(r.id)+'" '+(r.nextDate>today()?'disabled':'')+'>Record</button></div>').join('')+'</section>';
}
function calendarPage(){
 const [year,m]=month.split('-').map(Number),count=new Date(year,m,0).getDate(),offset=(new Date(year,m-1,1).getDay()+6)%7;
 const amounts=new Map(),schedules=new Set();for(const t of thisMonth())if(t.type==='expense')amounts.set(t.date,rounded((amounts.get(t.date)||0)+t.amount));for(const r of data.recurring)if(r.nextDate.startsWith(month))schedules.add(r.nextDate);
 if(!calendarDay.startsWith(month))calendarDay=month===today().slice(0,7)?today():month+'-01';
 const selected=calendarDay,list=sortTx(thisMonth().filter(t=>t.date===selected)),due=data.recurring.filter(r=>r.nextDate===selected);
 const cells=Array.from({length:offset},()=>'<span aria-hidden="true"></span>').join('')+Array.from({length:count},(_,i)=>{const day=month+'-'+String(i+1).padStart(2,'0'),n=amounts.get(day)||0;return '<button class="day-tile '+(selected===day?'day-selected':'')+'" type="button" data-action="calendar-day" data-id="'+day+'" aria-pressed="'+(selected===day)+'" aria-label="'+esc(day+', spending '+money(n)+(schedules.has(day)?', scheduled item':''))+'"><b>'+String(i+1)+'</b>'+(n?'<small>'+money(n)+'</small>':'')+(schedules.has(day)?'<i aria-hidden="true"></i>':'')+'</button>'}).join('');
 return heading('Spending','calendar','Pick a date to review payments and scheduled bills.')+'<div class="calendar-layout"><section class="panel calendar-panel">'+panelHead(monthName(),'Daily expense totals · dots mark scheduled items')+'<div class="calendar-grid">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span class="day-name">'+d+'</span>').join('')+cells+'</div></section><section class="panel calendar-detail">'+panelHead(dateName(selected),money(total('expense',list))+' spent', '<button class="primary" data-action="calendar-add">＋ Add</button>')+(list.length?txTable(list):'<p class="muted">No transactions recorded on this date.</p>')+(due.length?'<h3>Scheduled</h3>'+due.map(r=>'<div class="item-row"><b>'+esc(r.name)+'</b><span>'+money(r.amount)+'</span></div>').join(''):'')+'</section></div>'+billsCard();
}
function weeklyCard(){
 const w=Smart.week(today(),data.transactions);
 return '<section class="wrapped-preview"><div class="wrapped-copy"><span>Last 7 days · '+dateName(w.from)+' – '+dateName(w.to)+'</span><h2>Your money, in perspective.</h2><p>'+ (w.count?money(w.total)+' across '+w.count+' expense'+(w.count===1?'':'s')+'.':'Your weekly recap starts with your first expense.')+'</p><button class="primary wrapped-button" data-action="wrapped">View weekly recap <span aria-hidden="true">↗</span></button></div><div class="wrapped-art" aria-hidden="true"><div class="orb orb-one"></div><div class="orb orb-two"></div><div class="wrapped-number">'+money(w.total)+'</div><div class="wrapped-spark">✳</div></div></section>';
}
function wrappedModal(){
 const w=Smart.week(today(),data.transactions);const slides=[
  ['Your week in money',money(w.total),'Total expenses · '+dateName(w.from)+' – '+dateName(w.to)],
  ['Your busiest category',w.top?w.top.name:'No expenses',w.top?money(w.top.amount)+' in the last 7 days':'No category to report yet.'],
  ['Day by day',money(w.average),'Average daily spending over 7 days · '+w.activeDays+' active days'],
  ['Every record counts',String(w.count), 'Recorded expense'+(w.count===1?'':'s')+' this week']
 ];const slide=slides[wrappedStep];modal('Weekly recap','<div class="story-progress">'+slides.map((_,i)=>'<span class="'+(i<=wrappedStep?'filled':'')+'"></span>').join('')+'</div><div class="story-slide story-'+wrappedStep+'" aria-live="polite"><p>'+esc(slide[0])+'</p><strong>'+esc(slide[1])+'</strong><span>'+esc(slide[2])+'</span></div><div class="story-navigation"><button type="button" class="secondary" data-action="wrapped-prev" '+(wrappedStep===0?'disabled':'')+'>Previous</button><span>'+String(wrappedStep+1)+' / '+slides.length+'</span><button type="button" class="primary" data-action="'+(wrappedStep===slides.length-1?'cancel':'wrapped-next')+'">'+(wrappedStep===slides.length-1?'Done':'Next')+'</button></div>','',()=>{});
}
function splitsPage(){
 const all=data.splits||[],owed=rounded(all.filter(s=>s.direction==='receivable').flatMap(s=>s.shares.filter(sh=>!sh.settled)).reduce((a,sh)=>a+sh.amount,0)),owe=rounded(all.filter(s=>s.direction==='payable').flatMap(s=>s.shares.filter(sh=>!sh.settled)).reduce((a,sh)=>a+sh.amount,0));
 return heading('Shared','expenses','Track who owes what. Recording or settling a split does not move money or alter your bank balance.','<button class="primary" data-action="split-add">＋ New split</button>')+'<section class="stats">'+stat('Owed to you',owed,'Outstanding shares','mint','↙')+stat('You owe',owe,'Outstanding shares','pink','↗')+stat('Net outstanding',rounded(owed-owe),'Receivable minus payable','balance-card','↔')+'</section><section class="panel">'+panelHead('Shared bills','Record actual payments separately in Transactions')+(all.length?all.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(s=>'<article class="split-card"><div class="split-card-head"><div><b>'+esc(s.name)+'</b><small>'+esc(dateName(s.date))+' · '+(s.direction==='receivable'?'You paid':'Friend paid')+' · '+money(s.total)+' total</small></div><button class="subtle" data-action="split-delete" data-id="'+esc(s.id)+'">Remove</button></div>'+s.shares.map(sh=>'<div class="due-line"><div><b>'+esc(sh.name)+'</b><small>'+(sh.settled?'Settled':s.direction==='receivable'?'Owes you':'You owe')+'</small></div><strong>'+money(sh.amount)+'</strong><button class="secondary" data-action="split-settle" data-id="'+esc(s.id)+'" data-share="'+esc(sh.id)+'">'+(sh.settled?'Reopen':'Mark settled')+'</button></div>').join('')+'</article>').join(''):empty('↔','No shared bills yet','Split an expense with one or more friends, or record what you owe.','split-add','New split'))+'</section>';
}
function splitModal(direction='receivable'){
 modal('New shared bill','<div class="type-switch"><button type="button" data-action="split-paid-me" class="'+(direction==='receivable'?'selected':'')+'">I paid</button><button type="button" data-action="split-paid-other" class="'+(direction==='payable'?'selected':'')+'">Friend paid</button></div><label class="form-label">Bill description<input class="field" name="name" maxlength="100" required placeholder="e.g. Dinner with friends"></label><div class="split-fields"><label class="form-label">Total bill (₹)<input class="field" name="total" type="number" required min=".01" max="999999999" step=".01"></label><label class="form-label">Date<input class="field" name="date" type="date" required value="'+today()+'"></label></div>'+(direction==='receivable'?'<label class="form-label">Friends (one name per line)<textarea class="field" name="names" rows="3" maxlength="1200" required placeholder="Aarav\nRiya"></textarea></label><label class="form-label">Split method<select class="field" name="method"><option value="equal">Equal shares including me</option><option value="custom">Manual shares (name, amount per line)</option></select></label><p class="muted small-print">For manual shares, enter each line as Name, amount (e.g. Riya, 350). Your share is the remainder. Rounding paise stays in your share.</p>':'<label class="form-label">Person who paid<input class="field" name="payer" maxlength="100" required></label><label class="form-label">Your share (₹)<input class="field" name="share" type="number" required min=".01" max="999999999" step=".01"></label>')+'<p class="muted small-print">This is a separate tracked obligation. Log actual payments and reimbursements in Transactions when money moves.</p>',buttons('Save split'),f=>{
  try{
   const total=Number(f.get('total')),name=String(f.get('name')).trim(),date=String(f.get('date'));if(!Smart.validAmount(total)||!name)throw Error('Enter a valid bill.');
   let shares;if(direction==='payable')shares=[{id:id(),name:String(f.get('payer')).trim(),amount:Number(f.get('share')),settled:false}];
   else{const lines=String(f.get('names')).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(f.get('method')==='equal')shares=Smart.equalShares(total,lines,id);else shares=lines.map(line=>{const pos=line.lastIndexOf(',');if(pos<1)throw Error('Use Name, amount on each line.');return {id:id(),name:line.slice(0,pos).trim(),amount:Number(line.slice(pos+1).trim()),settled:false}})}
   const record={id:id(),name,date,total,direction,shares};const next={...data,splits:[...(data.splits||[]),record]};recordSet(next);data=next;dialog.close();update('Split saved');
  }catch(e){notify(e.message)}
 });
}
function smartAction(action,button){
 const key=button.dataset.id;
 switch(action){
 case 'smart-import':importModal();return true;
 case 'calendar-day':if(/^\d{4}-\d{2}-\d{2}$/.test(key)&&key.startsWith(month)){calendarDay=key;render()}return true;
 case 'calendar-add':txnModal(undefined,calendarDay);return true;
 case 'wrapped':wrappedStep=0;wrappedModal();return true;
 case 'wrapped-prev':wrappedStep=Math.max(0,wrappedStep-1);wrappedModal();return true;
 case 'wrapped-next':wrappedStep=Math.min(3,wrappedStep+1);wrappedModal();return true;
 case 'split-add':case 'split-paid-me':splitModal('receivable');return true;
 case 'split-paid-other':splitModal('payable');return true;
 case 'split-delete':confirmAction('Remove shared bill?','This removes the tracked obligation only. Financial transactions are unchanged.','Remove',()=>{data.splits=data.splits.filter(s=>s.id!==key);update('Split removed')});return true;
 case 'split-settle':{const split=data.splits.find(s=>s.id===key),share=split?.shares.find(s=>s.id===button.dataset.share);if(share){share.settled=!share.settled;update(share.settled?'Share marked settled':'Share reopened')}return true}
 default:return false;
 }
}
document.addEventListener('change',e=>{const i=e.target.dataset?.importType;if(i!==undefined){const select=document.querySelector('#import-category-'+i);if(select)select.innerHTML=options(e.target.value==='expense'?expenseCategories():INC)}});
