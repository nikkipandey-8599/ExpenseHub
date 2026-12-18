'use strict';
// Password-encrypted backups: PBKDF2-SHA-256 (600,000 iterations) derives an AES-256-GCM key in the browser.
// The password and key never leave the device and cannot be recovered by ExpenseHub.
globalThis.ExpenseHubBackup=(()=>{
  const FORMAT='expensehub-encrypted-backup',ITER=600000,MIN_PASSWORD=12,MAX_PASSWORD=256,enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode(...u8.subarray(i,i+0x8000));return btoa(s)};
  const unb64=s=>{if(typeof s!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('bad');return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
  const aad=iterations=>enc.encode(FORMAT+'|1|PBKDF2-SHA-256|AES-256-GCM|'+iterations);
  async function derive(password,salt,iterations,usage){
    const base=await crypto.subtle.importKey('raw',enc.encode(password.normalize('NFKC')),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},base,{name:'AES-GCM',length:256},false,[usage]);
  }
  const isEncrypted=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&v.format===FORMAT;
  async function encryptBackup(payload,password,iterations=ITER){
    if(typeof password!=='string'||password.length<MIN_PASSWORD||password.length>MAX_PASSWORD)throw Error('Use a backup password of at least '+MIN_PASSWORD+' characters.');
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const key=await derive(password,salt,iterations,'encrypt');
    const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(iterations)},key,enc.encode(JSON.stringify(payload))));
    return {format:FORMAT,version:1,kdf:{name:'PBKDF2',hash:'SHA-256',iterations,salt:b64(salt)},cipher:{name:'AES-GCM',iv:b64(iv)},data:b64(cipher)};
  }
  async function decryptBackup(file,password){
    const bad=Error('Wrong password or damaged backup.');
    try{
      if(!isEncrypted(file)||file.version!==1||file.kdf?.name!=='PBKDF2'||file.kdf.hash!=='SHA-256'||file.cipher?.name!=='AES-GCM')throw Error('Unsupported encrypted backup.');
      // Bound the work factor so a crafted file cannot freeze the browser.
      const iterations=file.kdf.iterations;if(!Number.isInteger(iterations)||iterations<100000||iterations>2000000)throw Error('Unsupported encrypted backup.');
      if(typeof password!=='string'||!password||password.length>MAX_PASSWORD)throw bad;
      const salt=unb64(file.kdf.salt),iv=unb64(file.cipher.iv),data=unb64(file.data);
      if(salt.length!==16||iv.length!==12||data.length<17||data.length>12e6)throw Error('Unsupported encrypted backup.');
      const key=await derive(password,salt,iterations,'decrypt');
      return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(iterations)},key,data)));
    }catch(e){throw e.message==='Unsupported encrypted backup.'?e:bad}
  }
  return {encryptBackup,decryptBackup,isEncrypted,MIN_PASSWORD};
})();
