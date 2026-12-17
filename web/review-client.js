// Draft-only feedback. This module performs no network requests, reads no
// financial storage, and never claims email was sent.
const supportPattern=/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
export function makeReviewDraft({rating,name='',text,consent=false}){
 const score=Number(rating),display=String(name).trim()||'Anonymous',feedback=String(text??'').trim();
 if(!Number.isInteger(score)||score<1||score>5)throw Error('Choose a rating from 1 to 5.');
 if(display.length>40||/[\r\n@]/.test(display))throw Error('Enter a display name, not an email address.');
 if(feedback.length<10||feedback.length>700)throw Error('Write 10–700 characters about your experience.');
 return ['ExpenseHub review','Rating: '+score+'/5','Display name: '+display,'Permission to publish: '+(consent===true?'Yes, after moderation':'No — private feedback only'),'','Feedback:',feedback].join('\n');
}
export function reviewMailto(email,draft){
 if(!supportPattern.test(email))return null;
 const [local,domain]=email.split('@');
 return 'mailto:'+encodeURIComponent(local)+'@'+domain+'?subject='+encodeURIComponent('ExpenseHub review')+'&body='+encodeURIComponent(draft);
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),panel=document.querySelector('[data-review-email]'),status=$('review-status'),box=$('review-draft-box'),compose=$('review-compose');
 const email=panel.dataset.reviewEmail;
 $('prepare-review').addEventListener('click',()=>{
  try{
   const selected=document.querySelector('input[name="rating"]:checked');
   const draft=makeReviewDraft({rating:selected?.value,name:$('review-name').value,text:$('review-text').value,consent:$('review-consent').checked});
   $('review-draft').value=draft;const href=reviewMailto(email,draft);compose.hidden=!href;
   if(href)compose.href=href;else compose.removeAttribute('href');
   $('review-to').textContent=href?'Send to: '+email:'Support address unavailable; copy this draft and use the contact on the privacy page.';
   box.hidden=false;status.textContent='Draft prepared. Send it yourself when ready.';
  }catch(e){box.hidden=true;compose.removeAttribute('href');$('review-draft').value='';status.textContent=e.message}
 });
 panel.addEventListener('input',event=>{
  if(event.target.id==='review-draft')return;
  box.hidden=true;compose.removeAttribute('href');$('review-draft').value='';status.textContent='';
 });
 $('review-copy').addEventListener('click',async()=>{
  const text=$('review-draft').value;if(!text)return;
  try{await navigator.clipboard.writeText(text);status.textContent='Draft copied. It has not been sent.'}
  catch{$('review-draft').focus();$('review-draft').select();status.textContent='Select and copy the draft manually.'}
 });
}
