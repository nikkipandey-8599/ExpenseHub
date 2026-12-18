'use strict';
// Financial records live in origin-scoped IndexedDB, partitioned by verified account.
globalThis.ExpenseHubDevice=(()=>{
  const DB_NAME='expensehub-device-v1', STORE='accounts';
  function open(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB_NAME,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)};
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(new Error('Device storage is unavailable.'));
      req.onblocked=()=>reject(new Error('Close other ExpenseHub tabs and retry.'));
    });
  }
  async function load(key){
    const db=await open();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readonly'),r=tx.objectStore(STORE).get(key);
      r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(new Error('Unable to read device records.'));
    })}finally{db.close()}
  }
  async function save(key,expected,state){
    const db=await open();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),r=store.get(key);
      let failure='Unable to save on this device. Check available browser storage.';
      const next={...state,version:expected+1};
      tx.oncomplete=()=>resolve(next);
      tx.onabort=()=>reject(new Error(failure));
      tx.onerror=()=>{ /* Transaction abort reports failure. */ };
      r.onsuccess=()=>{if((r.result?.version||0)!==expected){failure='Another tab changed your device records. Reload before saving.';tx.abort();return}store.put(next,key)};
    })}finally{db.close()}
  }
  async function createSpace(catalogKey,catalogVersion,key,space,initialData){
    const db=await open();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
      const list=store.get(catalogKey),record=store.get(key);
      let next=null,completed=0;
      const check=()=>{
        if(++completed!==2)return;
        const current=list.result,spaces=current?.spaces||[];
        if((current?.version||0)!==catalogVersion||record.result||spaces.length>=12||spaces.some(s=>s.id===space.id||s.name.toLowerCase()===space.name.toLowerCase())){tx.abort();return}
        next={version:catalogVersion+1,spaces:[...spaces,space]};
        store.put(next,catalogKey);
        store.put({version:1,data:initialData,cloudRevision:0,dirty:false,enabled:false},key);
      };
      list.onsuccess=record.onsuccess=check;
      tx.oncomplete=()=>resolve(next);
      tx.onabort=()=>reject(Error('Unable to create workspace. Reload if another tab changed the workspace list, or check device storage.'));
      tx.onerror=()=>{};
    })}finally{db.close()}
  }
  // Remove one extra workspace and its catalog entry in the same transaction.
  // Check both revisions so a stale tab cannot delete newer financial records.
  async function removeSpace(catalogKey,catalogVersion,key,recordVersion,spaceId){
    if(spaceId==='main'||!Array.isArray(key))throw Error('The main workspace cannot be removed.');
    const db=await open();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
      const list=store.get(catalogKey),record=store.get(key);
      let next=null,completed=0;
      const fail=()=>{try{tx.abort()}catch{}};
      const check=()=>{
        if(++completed!==2)return;
        const current=list.result,state=record.result;
        if(current?.version!==catalogVersion||state?.version!==recordVersion||!Array.isArray(current?.spaces)||!current.spaces.some(s=>s.id===spaceId)){fail();return}
        next={version:catalogVersion+1,spaces:current.spaces.filter(s=>s.id!==spaceId)};
        store.delete(key);store.put(next,catalogKey);
      };
      list.onsuccess=record.onsuccess=check;
      tx.oncomplete=()=>resolve(next);
      tx.onabort=()=>reject(Error('Workspace or records changed in another tab. Reload before removing.'));
      tx.onerror=()=>{};
    })}finally{db.close()}
  }
  // Erase every record for one account (main workspace, extra workspaces, catalog).
  async function wipeAccount(accountKey){
    const db=await open();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),cur=store.openCursor();
      cur.onsuccess=()=>{const c=cur.result;if(!c)return;const k=c.key,a=Array.isArray(k)?k:[k];if(k===accountKey||(a[0]==='account'&&a[1]===accountKey)||(a[0]==='catalog'&&a[1]==='account'&&a[2]===accountKey))c.delete();c.continue()};
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(Error('Unable to erase device records.'));
    })}finally{db.close()}
  }
  return {load,save,createSpace,removeSpace,wipeAccount};
})();
