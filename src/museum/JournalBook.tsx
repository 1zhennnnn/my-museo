'use client';
import {useEffect,useRef,useState,type RefObject} from 'react';
import type {Catalog} from './collection';
import type {Frame} from './postmarks';
import {PostcardStudio} from './PostcardStudio';
import type {PostcardDraft} from './postcard';
import {deletePage,loadPages,newPage,savePage,type JournalPage} from './journalStore';
import styles from './postcard.module.css';

const recentKey='my-museo-journal-last-page';
const SYNCED='已同步到帳號，其他裝置登入後也看得到';
const LOCAL_ONLY='已存在此瀏覽器，暫時無法同步到帳號，下次開啟手帳會再試';
const visitPages:JournalPage[]=[];
export function JournalBook({collection,incomingPhoto,memory,initialStamp}:{incomingPhoto?:{current:string|null};initialStamp?:Frame;collection:Catalog;memory:RefObject<PostcardDraft|null>}){
  const [pages,setPages]=useState<JournalPage[]>([]),[index,setIndex]=useState(0);
  const [editingBusy,setEditingBusy]=useState(true);
  const [status,setStatus]=useState('');
  const writes=useRef(0),alive=useRef(false),sequence=useRef(Promise.resolve());
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let active=true;alive.current=true;
    (async()=>{
      let list:JournalPage[];
      try{
        const loaded=await loadPages(memory.current);
        list=loaded.pages;
        if(active)setStatus(loaded.synced?SYNCED:LOCAL_ONLY);
        // Retain edits from this visit if the device previously ran out of storage.
        for(const unsaved of visitPages){const i=list.findIndex(p=>p.id===unsaved.id);if(i<0)list.push(unsaved);else list[i]=unsaved;}
      }catch{
        list=visitPages.length?[...visitPages]:[newPage(memory.current)];
        if(active)setStatus('瀏覽器儲存空間無法使用，請下載備份。');
      }
      if(!active)return;
      let recent:string|null=null;try{recent=sessionStorage.getItem(recentKey);}catch{}
      memory.current=null;setPages(list);setIndex(Math.max(0,list.findIndex(p=>p.id===recent)));setReady(true);
    })();
    return ()=>{active=false;alive.current=false;};
  },[memory]);
  const page=pages[index];
  useEffect(()=>{if(page)try{sessionStorage.setItem(recentKey,page.id);}catch{}},[page]);
  const [confirming,setConfirming]=useState(false);
  useEffect(()=>setConfirming(false),[index]);
  function open(i:number){if(i!==index&&i>=0&&i<pages.length){setEditingBusy(true);setIndex(i);}}
  // Pages are added and removed in the same queue as the saves, so a page is
  // never deleted while a save of it is still on its way to the database.
  function add(){
    const p=newPage();
    const next=[...pages,p];setPages(next);setIndex(next.length-1);
    setEditingBusy(true);
    sequence.current=sequence.current.then(()=>savePage(p,null)).then(synced=>{if(alive.current)setStatus(synced?SYNCED:LOCAL_ONLY);})
      .catch(()=>{if(alive.current)setStatus('未能儲存到瀏覽器，請下載備份。');});
  }
  function remove(){
    const gone=page;if(!gone)return;
    setConfirming(false);
    const slot=visitPages.findIndex(v=>v.id===gone.id);if(slot>=0)visitPages.splice(slot,1);
    const rest=pages.filter(p=>p.id!==gone.id), fresh=rest.length?null:newPage();
    setPages(fresh?[fresh]:rest);setIndex(Math.min(index,Math.max(0,rest.length-1)));setEditingBusy(true);
    sequence.current=sequence.current.then(async()=>{const synced=await deletePage(gone.id);if(fresh)await savePage(fresh,null);return synced;})
      .then(synced=>{if(alive.current)setStatus(synced?'已刪除這一頁，其他裝置也會刪除':'已從此瀏覽器刪除；連上帳號後其他裝置才會刪除');})
      .catch(()=>{if(alive.current)setStatus('刪除失敗，請重新開啟手帳再試。');});
  }
  function record(p:JournalPage,d:PostcardDraft){
    if(p.draft?.format===d.format&&p.draft?.scene===d.scene&&p.draft.workId===d.workId&&p.draft.place===d.place)return;
    p.draft=d;
    const recovery=visitPages.findIndex(v=>v.id===p.id);
    if(recovery<0)visitPages.push(p);else visitPages[recovery]=p;
    const number=++writes.current;setStatus('儲存中…');
    sequence.current=sequence.current.then(()=>savePage(p,d)).then(synced=>{
      if(p.draft===d){const slot=visitPages.indexOf(p);if(slot>=0)visitPages.splice(slot,1);}
      if(alive.current&&number===writes.current)setStatus(visitPages.length?'部分變更尚未儲存，請下載備份。':synced?SYNCED:LOCAL_ONLY);
    }).catch(()=>{if(alive.current)setStatus('未能儲存到瀏覽器，請下載備份。');});
  }
  return <section className={styles.studio}>
    <h2>我的看展拼貼</h2>
    {!ready?<p role="status">正在鋪開底紙…</p>:<>
      <nav className={styles.archive+' '+styles.pages} aria-label="手帳頁面">
        <button type="button" aria-label="上一頁" disabled={editingBusy||index===0} onClick={()=>open(index-1)}>‹</button>
        <select aria-label="選擇頁面" disabled={editingBusy} value={index} onChange={e=>open(+e.target.value)}>
          {pages.map((p,i)=><option key={p.id} value={i}>第 {i+1} 頁 · {p.draft?.date??new Date(p.created).toLocaleDateString()}</option>)}
        </select>
        <span>共 {pages.length} 頁</span>
        <button type="button" aria-label="下一頁" disabled={editingBusy||index===pages.length-1} onClick={()=>open(index+1)}>›</button>
        <button type="button" disabled={editingBusy} onClick={add}>新增一頁</button>
        {confirming
          ?<><button type="button" className={styles.danger} onClick={remove}>確定刪除第 {index+1} 頁</button><button type="button" onClick={()=>setConfirming(false)}>取消</button></>
          :<button type="button" disabled={editingBusy} onClick={()=>setConfirming(true)}>刪除這頁</button>}
      </nav>
      <PostcardStudio incomingPhoto={incomingPhoto} key={page.id} collection={collection} initial={page.draft} initialStamp={initialStamp} onSave={d=>record(page,d)} onBusy={setEditingBusy}/>
      <small role="status">{status}</small>
    </>}
  </section>;
}
