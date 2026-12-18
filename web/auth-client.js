'use strict';
const el=id=>document.getElementById(id);
const form=el('auth-form'),status=el('auth-status'),params=new URLSearchParams(location.search);
const siteKey=document.querySelector('meta[name="turnstile-sitekey"]')?.content||'';
let mode=location.pathname==='/reset-password'?'reset':'login',busy=false,widget=null,challengeToken='',scriptState='idle';
const display=(msg,err=false)=>{status.textContent=msg;status.classList.toggle('error',err)};
const gatedMode=m=>m==='signup'||m==='forgot'||m==='resend';
// Cloudflare Turnstile: the token is only a request; the server validates it before any account or email action.
function loadTurnstile(){
  if(scriptState!=='idle')return;scriptState='loading';
  if(!siteKey){scriptState='error';display('Human verification is not available right now. Try again later.',true);return}
  const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;
  s.onload=()=>{scriptState='ready';mountTurnstile()};
  s.onerror=()=>{scriptState='error';display('Human verification could not load. Check your connection and reload.',true)};
  document.head.append(s);
}
function mountTurnstile(){
  const box=el('turnstile');if(!gatedMode(mode)||scriptState!=='ready'||!window.turnstile)return;
  if(widget!==null){window.turnstile.reset(widget);challengeToken='';return}
  widget=window.turnstile.render(box,{sitekey:siteKey,action:'auth',callback:t=>{challengeToken=t},'expired-callback':()=>{challengeToken=''},'error-callback':()=>{challengeToken='';display('Human verification failed. Refresh and try again.',true)}});
}
function setMode(m){
  mode=m;const signup=m==='signup',forgot=m==='forgot',resend=m==='resend',reset=m==='reset',noPassword=forgot||resend;
  el('auth-title').textContent=signup?'Create your account':forgot?'Reset your password':resend?'Resend verification email':reset?'Choose a new password':'Welcome back';
  el('auth-caption').textContent=signup?'Create a secure account to save your records. Use at least 12 characters.':forgot?'We will send a reset link if the account exists.':resend?'We will send a new link if the account exists and is not yet verified.':reset?'Choose at least 12 characters.':'Sign in to your account workspace, or use ExpenseHub without an account.';
  el('google').hidden=noPassword||reset;el('name-label').hidden=!signup;form.elements.name.required=signup;form.elements.name.disabled=!signup;
  el('email-label').hidden=reset;form.elements.email.required=!reset;form.elements.email.disabled=reset;
  el('password-label').hidden=noPassword;form.elements.password.required=!noPassword;form.elements.password.disabled=noPassword;form.elements.password.autocomplete=signup||reset?'new-password':'current-password';
  el('submit-auth').textContent=signup?'Create account':forgot?'Send reset link':resend?'Send verification email':reset?'Reset password':'Sign in';
  el('toggle').textContent=signup||noPassword||reset?'Back to sign in':'Create account';el('forgot').hidden=signup||noPassword||reset;el('resend').hidden=true;
  el('turnstile').hidden=!gatedMode(m);display('');
  if(gatedMode(m)){loadTurnstile();mountTurnstile()}
}
async function post(path,body){const r=await fetch('/api/auth/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});let value;try{value=await r.json()}catch{value={}};if(!r.ok){const err=Error(typeof value.message==='string'?value.message:typeof value.error==='string'?value.error:'Request failed. Please try again.');err.status=r.status;throw err}return value}
el('toggle').addEventListener('click',()=>{if(busy)return;if(mode==='reset'){location.assign('/login');return}setMode(mode==='login'?'signup':'login')});el('forgot').addEventListener('click',()=>{if(!busy)setMode('forgot')});el('resend').addEventListener('click',()=>{if(!busy)setMode('resend')});
el('google').addEventListener('click',async()=>{if(busy)return;busy=true;el('google').disabled=true;try{const result=await post('sign-in/social',{provider:'google',callbackURL:location.origin});if(typeof result.url!=='string')throw Error('Unable to begin Google sign-in.');const u=new URL(result.url);if(u.protocol!=='https:'||u.hostname!=='accounts.google.com')throw Error('Unexpected sign-in destination.');location.assign(u.href)}catch(e){display(e.message,true);busy=false;el('google').disabled=false}});
form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  if(gatedMode(mode)&&!challengeToken){display(scriptState==='error'?'Human verification is unavailable. Try again later.':'Complete the human verification first.',true);return}
  busy=true;el('submit-auth').disabled=true;const email=form.elements.email.value.trim(),password=form.elements.password.value,name=form.elements.name.value.trim(),turnstileToken=challengeToken;let used=false;
  try{
    if(mode==='signup'){used=true;await post('sign-up/email',{name,email,password,callbackURL:location.origin+'/login',turnstileToken});setMode('login');display('Check your email for a verification link. You can sign in after verification.')}
    else if(mode==='forgot'){used=true;await post('request-password-reset',{email,redirectTo:location.origin+'/reset-password',turnstileToken});display('If the account exists, a reset link has been sent.')}
    else if(mode==='resend'){used=true;await post('send-verification-email',{email,callbackURL:location.origin+'/login',turnstileToken});display('If the account exists and is not verified, a new link has been sent.')}
    else if(mode==='reset'){const token=params.get('token');if(!token)throw Error('This reset link is invalid or expired.');await post('reset-password',{newPassword:password,token});location.replace('/login?reset=success')}
    else{await post('sign-in/email',{email,password,callbackURL:location.origin});location.assign('/')}
  }catch(e){display(e.message,true);if(mode==='login'&&e.status===403)el('resend').hidden=false}
  finally{busy=false;el('submit-auth').disabled=false;if(used){challengeToken='';if(widget!==null&&window.turnstile)window.turnstile.reset(widget)}}
});
setMode(mode);if(params.get('reset')==='success')display('Password reset successfully. Sign in again.');if(params.get('error'))display('This sign-in or verification link could not be completed.',true)
