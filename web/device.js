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
  return {load,save};
})();
