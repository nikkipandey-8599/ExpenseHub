'use strict';
const el=id=>document.getElementById(id);
const form=el('auth-form'),status=el('auth-status'),params=new URLSearchParams(location.search);
const siteKey=document.querySelector('meta[name="turnstile-sitekey"]')?.content||'';
let mode=location.pathname==='/reset-password'?'reset':'login',busy=false,widget=null,challengeToken='',scriptState='idle',challengeEpoch=0;
const cooldowns=new Map();
let countdownTimer=null;
const display=(msg,err=false)=>{status.textContent=msg;status.classList.toggle('error',err)};
const gatedMode=m=>m==='signup'||m==='forgot'||m==='resend';
const buttonLabel=m=>m==='signup'?'Create account':m==='forgot'?'Send reset link':m==='resend'?'Send verification email':m==='reset'?'Reset password':'Sign in';
const remaining=()=>Math.max(0,Math.ceil(((cooldowns.get(mode)||0)-Date.now())/1000));
function updateSubmit(){
  const seconds=remaining();
  el('submit-auth').textContent=seconds?'Try again in '+seconds+'s':buttonLabel(mode);
  el('submit-auth').disabled=busy||seconds>0||(gatedMode(mode)&&!challengeToken);
}
function startCooldown(seconds){
  cooldowns.set(mode,Date.now()+seconds*1000);
  if(countdownTimer===null)countdownTimer=setInterval(()=>{
    updateSubmit();
    if([...cooldowns.values()].every(end=>end<=Date.now())){clearInterval(countdownTimer);countdownTimer=null}
  },250);
  updateSubmit();
}
function verification(msg='',retry=false){
  el('verification-status').textContent=msg;el('verification-status').hidden=!msg||!gatedMode(mode);
  el('retry-verification').hidden=!retry||!gatedMode(mode);
  updateSubmit();
}
// Cloudflare Turnstile is verified on the server; expired/failed tokens must never be submitted.
function loadTurnstile(){
  if(scriptState!=='idle')return;scriptState='loading';
  if(!siteKey){scriptState='error';verification('Human verification is not configured. Please try again later.');return}
  verification('Loading human verification…');
  const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;
  s.onload=()=>{scriptState='ready';mountTurnstile()};
  s.onerror=()=>{scriptState='error';s.remove();verification('Human verification could not load. Check your connection.',true)};
  document.head.append(s);
}
function clearChallenge(){
  challengeEpoch++;challengeToken='';
  if(widget!==null&&window.turnstile){window.turnstile.remove(widget);widget=null}
  verification();
}
function mountTurnstile(){
  if(!gatedMode(mode)||scriptState!=='ready'||!window.turnstile)return;
  if(widget!==null)return;
  const epoch=++challengeEpoch;
  const current=()=>epoch===challengeEpoch&&gatedMode(mode);
  verification('Complete human verification to continue.');
  try{
    widget=window.turnstile.render(el('turnstile'),{sitekey:siteKey,action:'auth',size:el('turnstile').clientWidth<300?'compact':'flexible',callback:t=>{if(current()){challengeToken=t;verification()}},'expired-callback':()=>{if(current()){challengeToken='';verification('Verification expired. Please retry.',true)}},'timeout-callback':()=>{if(current()){challengeToken='';verification('Verification timed out. Please retry.',true)}},'error-callback':()=>{if(current()){challengeToken='';verification('Verification failed. Retry or check your connection and browser settings.',true)}}});
  }catch{verification('Verification could not start. Please retry.',true)}
}
function setMode(m){
  clearChallenge();mode=m;const signup=m==='signup',forgot=m==='forgot',resend=m==='resend',reset=m==='reset',noPassword=forgot||resend;
  el('auth-title').textContent=signup?'Create your account':forgot?'Reset your password':resend?'Resend verification email':reset?'Choose a new password':'Welcome back';
  el('auth-caption').textContent=signup?'Create a secure account to save your records. Use at least 12 characters.':forgot?'Enter your account email. Check your inbox and spam folder for a reset link.':resend?'We will send a new link if the account exists and is not yet verified.':reset?'Choose at least 12 characters.':'Sign in to your account workspace, or use ExpenseHub without an account.';
  el('google').hidden=noPassword||reset;el('name-label').hidden=!signup;form.elements.name.required=signup;form.elements.name.disabled=!signup;
  el('email-label').hidden=reset;form.elements.email.required=!reset;form.elements.email.disabled=reset;
  el('password-label').hidden=noPassword;form.elements.password.required=!noPassword;form.elements.password.disabled=noPassword;form.elements.password.autocomplete=signup||reset?'new-password':'current-password';
  el('toggle').textContent=signup||noPassword||reset?'Back to sign in':'Create account';el('forgot').hidden=signup||noPassword||reset;el('resend').hidden=true;
  el('turnstile').hidden=!gatedMode(m);display('');
  if(gatedMode(m)){if(scriptState==='error')scriptState='idle';loadTurnstile();mountTurnstile()}
  updateSubmit();
}
async function post(path,body){
  let r;try{r=await fetch('/api/auth/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch{throw Error('Unable to connect. Check your connection and try again.')}
  let value;try{value=await r.json()}catch{value={}};
  if(!r.ok){
    const err=Error(typeof value.message==='string'?value.message:typeof value.error==='string'?value.error:'Request failed. Please try again.');
    err.status=r.status;
    if(r.status===429){
      // Better Auth returns X-Retry-After; also support standard Retry-After (seconds or date).
      const header=r.headers.get('Retry-After')||r.headers.get('X-Retry-After')||'';
      const seconds=/^\d+$/.test(header)?Number(header):Math.ceil((Date.parse(header)-Date.now())/1000);
      err.retryAfter=Number.isFinite(seconds)&&seconds>0?seconds:60;
    }
    throw err;
  }
  return value;
}
el('retry-verification').addEventListener('click',()=>{if(busy||!gatedMode(mode))return;clearChallenge();if(scriptState==='error')scriptState='idle';loadTurnstile();mountTurnstile()});
el('toggle').addEventListener('click',()=>{if(busy)return;if(mode==='reset'){location.assign('/login');return}setMode(mode==='login'?'signup':'login')});el('forgot').addEventListener('click',()=>{if(!busy)setMode('forgot')});el('resend').addEventListener('click',()=>{if(!busy)setMode('resend')});
el('google').addEventListener('click',async()=>{if(busy)return;busy=true;updateSubmit();el('google').disabled=true;try{const result=await post('sign-in/social',{provider:'google',callbackURL:location.origin});if(typeof result.url!=='string')throw Error('Unable to begin Google sign-in.');const u=new URL(result.url);if(u.protocol!=='https:'||u.hostname!=='accounts.google.com')throw Error('Unexpected sign-in destination.');location.assign(u.href)}catch(e){display(e.message,true);busy=false;el('google').disabled=false;updateSubmit()}});
form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||remaining())return;
  if(gatedMode(mode)&&!challengeToken){verification('Complete the human verification first.',true);return}
  busy=true;updateSubmit();const email=form.elements.email.value.trim(),password=form.elements.password.value,name=form.elements.name.value.trim(),turnstileToken=challengeToken;let used=false;
  try{
    if(mode==='signup'){used=true;await post('sign-up/email',{name,email,password,callbackURL:location.origin+'/login',turnstileToken});setMode('login');display('Check your email for a verification link. You can sign in after verification.')}
    else if(mode==='forgot'){used=true;await post('request-password-reset',{email,redirectTo:location.origin+'/reset-password',turnstileToken});startCooldown(60);display('If an account exists, a reset email has been requested. Check your inbox and spam folder. If nothing arrives, wait before requesting another, or contact support.')}
    else if(mode==='resend'){used=true;await post('send-verification-email',{email,callbackURL:location.origin+'/login',turnstileToken});startCooldown(60);display('If the account exists and is not verified, a verification email has been requested. Check your inbox and spam folder.')}
    else if(mode==='reset'){const token=params.get('token');if(!token)throw Error('This reset link is invalid or expired.');await post('reset-password',{newPassword:password,token});location.replace('/login?reset=success')}
    else{await post('sign-in/email',{email,password,callbackURL:location.origin});location.assign('/')}
  }catch(e){
    if(e.status===429){startCooldown(e.retryAfter);display('Too many attempts. Please wait for the countdown before trying again.',true)}
    else display(e.message,true);
    if(mode==='login'&&e.status===403)el('resend').hidden=false;
  }
  finally{busy=false;if(used){clearChallenge();mountTurnstile()}updateSubmit()}
});
setMode(mode);if(params.get('reset')==='success')display('Password reset successfully. Sign in again.');if(params.get('error'))display('This sign-in or verification link could not be completed.',true)
