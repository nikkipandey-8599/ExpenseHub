import {betterAuth} from 'better-auth';
export function configured(env){return Boolean(env.DB&&typeof env.PUBLIC_ORIGIN==='string'&&env.PUBLIC_ORIGIN&&typeof env.BETTER_AUTH_SECRET==='string'&&env.BETTER_AUTH_SECRET.length>=32&&!env.BETTER_AUTH_SECRET.includes('GENERATE_')&&env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET&&env.RESEND_API_KEY&&env.EMAIL_FROM&&env.SUPPORT_EMAIL)}
async function sendMail(env,to,subject,text){const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.EMAIL_FROM,to:[to],subject,text}),signal:AbortSignal.timeout(10000)});if(!response.ok){console.error('Authentication email provider rejected request', {status:response.status});return false}return true}
export function authOptions(env,ctx){const origin=new URL(env.PUBLIC_ORIGIN).origin;const schedule=(to,subject,text)=>{const task=sendMail(env,to,subject,text).catch(()=>{console.error('Authentication email provider unavailable')});if(ctx?.waitUntil){ctx.waitUntil(task);return Promise.resolve()}return task.then(()=>{})};return {
  appName:'ExpenseHub',database:env.DB,baseURL:origin,secret:env.BETTER_AUTH_SECRET,trustedOrigins:[origin],
  emailAndPassword:{enabled:true,minPasswordLength:12,maxPasswordLength:128,requireEmailVerification:true,revokeSessionsOnPasswordReset:true,sendResetPassword:async({user,url})=>schedule(user.email,'Reset your ExpenseHub password','Use this link to reset your password: '+url+'\nIgnore this email if you did not request a reset.')},
  emailVerification:{sendOnSignUp:true,sendOnSignIn:false,autoSignInAfterVerification:false,sendVerificationEmail:async({user,url})=>schedule(user.email,'Verify your ExpenseHub email','Verify your email address: '+url+'\nIf you did not sign up, ignore this message.')},
  socialProviders:{google:{clientId:env.GOOGLE_CLIENT_ID,clientSecret:env.GOOGLE_CLIENT_SECRET}},
  account:{accountLinking:{enabled:false}},user:{deleteUser:{enabled:true}}, // Financial record cleanup is atomic in migration 0003.
  session:{expiresIn:60*60*24*7,updateAge:60*60*24,freshAge:60*10,cookieCache:{enabled:false}},
  rateLimit:{enabled:true,storage:'database',window:10,max:100,customRules:{'/sign-in/email':{window:60,max:5},'/sign-up/email':{window:60,max:4},'/request-password-reset':{window:60,max:3},'/send-verification-email':{window:60,max:3},'/delete-user':{window:60,max:3}}},
  advanced:{useSecureCookies:origin.startsWith('https:'),ipAddress:{ipAddressHeaders:['cf-connecting-ip']}},telemetry:{enabled:false}
}}
export const createAuth=(env,ctx)=>betterAuth(authOptions(env,ctx));
