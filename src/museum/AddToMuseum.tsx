'use client';
import {useRef,useState} from 'react';
import {categories,UNFILED,type Catalog,type Work} from './collection';
import type {GalleryRoom} from './building';

export function AddToMuseum({rooms,collection,onWork,onRoom}:{
  rooms:GalleryRoom[];collection:Catalog;onWork:(work:Work)=>void;onRoom:(room:GalleryRoom)=>void;
}){
  // Offer the museums and exhibitions already in the collection so the same
  // visit is not spelled three different ways.
  const groups=categories(collection);
  const museums=[...new Set(groups.map(g=>g.museum).filter(m=>m!==UNFILED))];
  const exhibitions=[...new Set(groups.map(g=>g.exhibition).filter((e):e is string=>!!e))];
  const [session,setSession]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const [mode,setMode]=useState<'work'|'room'>('work');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  function open(which:typeof mode){setSession(i=>i+1);setMode(which);setError('');dialog.current?.showModal();}
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy)return;
    const form=new FormData(event.currentTarget);
    if(mode==='room'){
      const museum=String(form.get('roomMuseum')??'').trim();
      const exhibition=String(form.get('roomExhibition')??'').trim();
      const name=exhibition||museum;
      if(!name){setError('請填寫博物館或展覽名稱。');return;}
      if(rooms.some(r=>r.name===name)){setError('已經有同名的展間了。');return;}
      // The museum has one level: every space is detached and reached from the
      // hall, so there is no floor for the visitor to choose. The field stays
      // in the data for configurations saved before that was true.
      onRoom({id:crypto.randomUUID(),name,floor:1,museum:museum||undefined,exhibition:exhibition||undefined});
      dialog.current?.close();return;
    }
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/works',{method:'POST',body:form});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'上傳失敗。');
      onWork(data);dialog.current?.close();
    }catch(e){setError(e instanceof Error?e.message:'未能完成上傳。');}
    finally{setBusy(false);}
  }
  return <div className="add-tools">
    <button type="button" className="outline" onClick={()=>open('work')}>＋ 新增作品</button>
    <button type="button" className="outline" onClick={()=>open('room')}>＋ 增設展廳</button>
    <dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault();}} onClose={()=>setError('')}>
      {<form key={session} className="sheet-body add-form" onSubmit={submit} onReset={()=>dialog.current?.close()}>
        <h2>{mode==='work'?'新增作品':'增設展廳'}</h2>
        {mode==='work'?<>
          <label>收藏類型<select name="kind"><option value="flat">平面作品</option><option value="sculpture">雕塑（照片展示）</option></select></label>
          <label>作品照片<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required/></label>
          <small>JPEG、PNG 或 WebP，單張最多 24 MB。原圖會保存在收藏庫。</small>
          <label>作品名稱<input name="title" maxLength={160} required/></label>
          <div className="form-pair"><label>作者<input name="artist"/></label><label>年代<input name="date"/></label></div>
          <div className="form-pair"><label>媒材<input name="medium"/></label><label>參觀博物館<input name="museum" list="museum-list"/></label></div>
          <label>展覽名稱<input name="exhibition" list="exhibition-list" placeholder="沒有特展可留空"/></label>
          <label>作品介紹<textarea name="description" rows={2}/></label>
          <label>個人筆記<textarea name="note" rows={2} maxLength={2000} placeholder="當天看到這件作品的想法，只有你會寫這一欄"/></label>
          <small>個人筆記只屬於你。系統不會改寫，也不會替你猜測。</small>
        </>:<>
          <label>博物館<input name="roomMuseum" list="museum-list" maxLength={60} placeholder="例：芝加哥藝術博物館"/></label>
          <label>展覽名稱<input name="roomExhibition" list="exhibition-list" maxLength={60} placeholder="整館收藏可留空"/></label>
          <p>展間依你參觀的博物館或展覽命名。填了展覽就以展覽為名，否則以博物館為名。
             每個展間都是獨立的空間，在幻境大廳多開一道門進出，設有八個牆面展位與一座展示台。
             儲存配置後即可進場。</p>
        </>}
        <datalist id="museum-list">{museums.map(m=><option key={m} value={m}/>)}</datalist>
        <datalist id="exhibition-list">{exhibitions.map(e=><option key={e} value={e}/>)}</datalist>
        {error&&<p role="alert">{error}</p>}
        <div className="choices"><button className="outline" type="reset" disabled={busy}>取消</button><button className="tour-start" disabled={busy}>{busy?'正在保存…':mode==='work'?'加入收藏庫':'建立展廳'}</button></div>
      </form>}
    </dialog>
  </div>;
}
