import type {PostcardDraft} from './postcard';
import {mergePages,type RemotePage} from './journalSync';

// THE JOURNAL'S PAGES: kept in this browser (IndexedDB) so the journal opens
// at once and works offline, and copied to the signed-in account so the same
// pages open on another device. Opening merges the two (journalSync.ts);
// every save and deletion is also sent to the account when it can be.

export interface JournalPage {
  id:string;
  created:number;
  /** When the page last changed, on any device; the later edit wins a merge. */
  updated?:number;
  revision:number;
  draft:PostcardDraft|null;
}
export function newPage(draft:PostcardDraft|null=null):JournalPage{
  const now=Date.now();
  return {id:Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join(''),created:now,updated:now,revision:0,draft};
}

let connection:Promise<IDBDatabase>|undefined;
function database(){
  return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('my-museo-journal',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('pages',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  }).catch(err=>{connection=undefined;throw err;});
}

// ---------------------------------------------------------------- the account's copy
async function remotePages():Promise<RemotePage<PostcardDraft>[]|null>{
  try{
    const response=await fetch('/api/journal',{cache:'no-store'});
    return response.ok?(await response.json()).pages:null;
  }catch{return null;}
}
async function upload(page:JournalPage){
  try{
    const response=await fetch('/api/journal/'+page.id,{method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({created:page.created,updated:page.updated??page.created,draft:page.draft})});
    return response.ok;
  }catch{return false;}
}

/**
 * Pages read from this browser, merged with the account's. `synced` is false
 * when the account could not be reached. One load at a time: two openings at
 * once (React mounting the journal twice while developing, two tabs) would
 * each find no pages and each start one.
 */
let loading:Promise<{pages:JournalPage[];synced:boolean}>|undefined;
export function loadPages(legacy:PostcardDraft|null){
  return loading??=load(legacy).finally(()=>{loading=undefined;});
}
async function load(legacy:PostcardDraft|null):Promise<{pages:JournalPage[];synced:boolean}>{
  const db=await database();
  const local=await new Promise<JournalPage[]>((resolve,reject)=>{
    const tx=db.transaction('pages','readwrite'),store=tx.objectStore('pages'),request=store.getAll();
    let pages:JournalPage[]=[];
    request.onsuccess=()=>{
      pages=(request.result as JournalPage[]).sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
      if(legacy&&!pages.some(p=>p.draft?.scene===legacy.scene)){
        const p=newPage(legacy);store.add(p);pages.push(p);
      }
    };
    tx.oncomplete=()=>resolve(pages);tx.onabort=()=>reject(tx.error);
  });
  const remote=await remotePages();
  let pages=local,synced=false;
  if(remote){
    const merged=mergePages(local,remote);
    pages=merged.pages;
    const take=new Set(merged.take);
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction('pages','readwrite'),store=tx.objectStore('pages');
      for(const p of pages)if(take.has(p.id))store.put(p);
      for(const id of merged.drop)store.delete(id);
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
    });
    synced=(await Promise.all(merged.push.map(id=>upload(pages.find(p=>p.id===id)!)))).every(Boolean);
  }
  // Never an empty journal: a first page to write on.
  if(!pages.length){
    const p=newPage(legacy);
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction('pages','readwrite');tx.objectStore('pages').add(p);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});
    pages=[p];
    if(remote)synced=await upload(p);
  }
  return {pages,synced};
}

// A page may be open in two tabs. Preserve the other tab's edit as its own page.
/** Save in this browser, then to the account. Resolves true when the account has it too. */
export async function savePage(page:JournalPage,draft:PostcardDraft|null){
  const db=await database();
  const updated=Date.now();
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('pages','readwrite'),store=tx.objectStore('pages'),get=store.get(page.id);
    let revision=page.revision;
    get.onsuccess=()=>{
      const previous=get.result as JournalPage|undefined;
      if(previous&&previous.revision!==page.revision&&previous.draft?.scene!==draft?.scene){
        store.add({...newPage(),draft:previous.draft});
      }
      revision=(previous?.revision??0)+1;store.put({...page,revision,updated,draft});
    };
    tx.oncomplete=()=>{page.revision=revision;page.updated=updated;resolve();};tx.onabort=()=>reject(tx.error);
  });
  return upload({...page,updated,draft});
}

/** Remove one page here and from the account. Resolves true when the account has it removed too. */
export async function deletePage(id:string){
  const db=await database();
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('pages','readwrite');tx.objectStore('pages').delete(id);
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });
  try{return (await fetch('/api/journal/'+id+'?at='+Date.now(),{method:'DELETE'})).ok;}catch{return false;}
}
