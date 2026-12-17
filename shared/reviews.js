// Only publish genuine reviews whose authors explicitly consented to publication.
// The operator reviews submissions offline; no email addresses or account IDs belong here.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function validateReviews(value){
 if(!Array.isArray(value)||value.length>50)throw Error('Invalid published reviews list');
 const valid=value.map(r=>{
  if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).some(k=>!['name','rating','text','date','consent'].includes(k))||r.consent!==true||!Number.isInteger(r.rating)||r.rating<1||r.rating>5||typeof r.name!=='string'||!r.name.trim()||r.name.length>40||/[\r\n@]/.test(r.name)||typeof r.text!=='string'||!r.text.trim()||r.text.length>700||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||Number.isNaN(Date.parse(r.date))||new Date(r.date+'T00:00:00Z').toISOString().slice(0,10)!==r.date)throw Error('Invalid review; publish only consented reviews with name, rating, text and date');
  return {name:r.name.trim(),rating:r.rating,text:r.text.trim(),date:r.date};
 });
 return valid;
}
export function renderReviews(value){
 const reviews=validateReviews(value);
 if(!reviews.length)return '<p class="muted">No published user reviews yet. If you have used ExpenseHub, your honest feedback can help other people decide whether it fits their needs.</p>';
 return '<p class="muted">Published with permission. These are individual user experiences, not a guarantee of results.</p><div class="review-list">'+reviews.map(r=>'<article class="review-item"><div class="review-head"><h3>'+esc(r.name)+'</h3><span class="review-stars" aria-label="'+r.rating+' out of 5 stars">'+('★'.repeat(r.rating)+'☆'.repeat(5-r.rating))+'</span></div><p>'+esc(r.text)+'</p><time datetime="'+r.date+'">'+r.date+'</time></article>').join('')+'</div>';
}
