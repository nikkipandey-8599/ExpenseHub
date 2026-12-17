// Calculations are performed locally; no submission, storage or analytics.
const MAX=10000000000; // 100 million rupees in paise
const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2});
export function parseMoney(value){
  const s=String(value??'').trim();
  if(!/^(?:\d{1,9})(?:\.\d{1,2})?$/.test(s))throw Error('Enter a valid amount with up to two decimal places (0 is allowed).');
  const [whole,fraction='']=s.split('.');
  const paise=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(!Number.isSafeInteger(paise)||paise>MAX)throw Error('Enter an amount up to ₹10,00,00,000.');
  return paise;
}
export function calculate(type,values){
  const read=k=>parseMoney(values[k]);
  if(type==='budget'){
    const income=read('income'),essential=read('essentials'),other=read('other'),savings=read('savings');
    const allocated=essential+other+savings;
    return [{label:'Total planned allocation',paise:allocated},{label:income>=allocated?'Unallocated income':'Amount over budget',paise:Math.abs(income-allocated)}];
  }
  if(type==='savings'){
    const target=read('target'),saved=read('saved'),months=Number(values.months);
    if(!/^\d{1,4}$/.test(String(values.months))||!Number.isInteger(months)||months<1||months>1200)throw Error('Enter a whole number of months from 1 to 1,200.');
    const remaining=Math.max(0,target-saved);
    return [{label:'Amount remaining',paise:remaining},{label:'Monthly amount',paise:Math.ceil(remaining/months)}];
  }
  if(type==='subscriptions'){
    const yearly=read('monthly')*12+read('annual');
    return [{label:'Estimated yearly cost',paise:yearly},{label:'Average monthly cost',paise:Math.round(yearly/12)}];
  }
  throw Error('Unknown calculator.');
}
if(typeof document!=='undefined'){
 for(const node of document.querySelectorAll('[data-calculator]')){
   const result=node.querySelector('[data-result]'),inputs=[...node.querySelectorAll('input')];
   function run(){
     try{
       const values=Object.fromEntries(inputs.map(i=>[i.id,i.value]));
       const valuesOut=calculate(node.dataset.calculator,values);
       result.replaceChildren();
       for(const item of valuesOut){const line=document.createElement('div'),label=document.createElement('span'),amount=document.createElement('strong');label.textContent=item.label;amount.textContent=currency.format(item.paise/100);line.append(label,amount);result.append(line)}
     }catch(e){result.textContent=e.message}
   }
   node.querySelector('[data-calculate]').addEventListener('click',run);
   node.querySelector('[data-reset]').addEventListener('click',()=>{for(const i of inputs)i.value='';result.textContent='Enter your amounts to calculate.';inputs[0].focus()});
   for(const input of inputs)input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();run()}});
 }
}
