'use client';
// BRINGING A MEMORY IN. Three steps, after the reference: choose the photo,
// check what we think it is, put it in a gallery.
//
// There is no recognition service and no image rectifier behind this. That is
// stated on the page rather than papered over: the "straightened" tab shows
// the original and says so, and a match is only offered when the file name
// actually names something, in which case it is labelled a guess and every
// field stays editable.
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import Icon from './Icon';
import {categories,UNFILED,type Catalog,type Work} from './collection';

type Step=0|1|2;
const steps=['選擇照片','確認資料','加入展間'];

interface Guess {title:string;artist:string;date:string;museum:string;from:string}

/**
 * What we can honestly say about a file before anyone has looked at it. The
 * only evidence available without a service is the name the visitor's own
 * device gave it, so that is all this reads — and it says where it got it.
 */
function guessFrom(name:string,catalog:Catalog):Guess|null{
  const stem=name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
  if(stem.length<2)return null;
  const low=stem.toLowerCase();
  const hit=Object.values(catalog).find(w=>
    (w.title&&low.includes(w.title.toLowerCase()))||
    (w.english&&low.includes(w.english.toLowerCase()))||
    (w.artist&&low.includes(w.artist.toLowerCase())));
  if(!hit)return null;
  return {title:hit.title,artist:hit.artist,date:hit.date,museum:hit.museum??'',from:'檔案名稱'};
}

export default function AddArtwork({collection,rooms}:{
  collection:Catalog; rooms:{id:string;name:string}[];
}){
  const [step,setStep]=useState<Step>(0);
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState('');
  const [view,setView]=useState<'original'|'straight'>('original');
  const [guess,setGuess]=useState<Guess|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState<Work|null>(null);
  const [draftNote,setDraftNote]=useState('');
  const form=useRef<HTMLFormElement>(null);

  const groups=useMemo(()=>categories(collection),[collection]);
  const museums=useMemo(()=>[...new Set(groups.map(g=>g.museum).filter(m=>m!==UNFILED))],[groups]);

  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);

  const take=useCallback((picked:File|null)=>{
    setError('');
    if(!picked)return;
    if(!/^image\/(jpeg|png|webp)$/.test(picked.type)){setError('請使用 JPEG、PNG 或 WebP 照片。');return;}
    if(picked.size>24*1024*1024){setError('單張照片上限為 24 MB。');return;}
    setPreview(old=>{if(old)URL.revokeObjectURL(old);return URL.createObjectURL(picked);});
    setFile(picked);
    setGuess(guessFrom(picked.name,collection));
    setView('original');
    setStep(1);
  },[collection]);

  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy||!file)return;
    const body=new FormData(event.currentTarget);
    body.set('image',file);
    if(!String(body.get('title')??'').trim()){setError('請填寫作品名稱。');return;}
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/works',{method:'POST',body});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'上傳失敗。');
      setSaved(data as Work);setStep(2);
    }catch(e){setError(e instanceof Error?e.message:'未能完成上傳。');}
    finally{setBusy(false);}
  }

  return <div className="add-page">
    <header className="add-top">
      <span className="add-mark">MUSEO</span>
      <nav>
        <a href="/">我的博物館</a>
        <a href="/curate">布展工作室</a>
        <span className="add-here">新增作品</span>
      </nav>
    </header>

    <ol className="add-steps" aria-label="新增流程">
      {steps.map((label,i)=><li key={label} aria-current={i===step?'step':undefined}
        className={i<step?'done':i===step?'now':''}>
        <b>{i<step?'✓':i+1}</b><span>{label}</span>
      </li>)}
    </ol>

    <div className="add-lead">
      <h1>把一段記憶帶進你的博物館</h1>
      <p>上傳你在現場拍下的照片，剩下的資料可以一起補齊。</p>
    </div>

    {step===2&&saved
      ? <section className="add-done">
          <img src={saved.image} alt=""/>
          <div>
            <h2>已加入收藏庫</h2>
            <p>《{saved.title}》已經存進你的收藏。到布展工作室就能把它掛上展間的牆面。</p>
            <div className="add-buttons">
              <a className="act-ai" href="/curate">前往布展工作室</a>
              <button className="act-listen" onClick={()=>{
                setSaved(null);setFile(null);setGuess(null);setDraftNote('');
                setPreview(old=>{if(old)URL.revokeObjectURL(old);return '';});
                setStep(0);
              }}>再加一件</button>
            </div>
          </div>
        </section>

      : <form ref={form} className="add-cards" onSubmit={submit}>
        <section className="add-card">
          {!file
            ? <label className="add-drop">
                <input type="file" accept="image/jpeg,image/png,image/webp"
                  onChange={e=>take(e.target.files?.[0]??null)}/>
                <Icon name="art" size={30}/>
                <strong>選擇一張照片</strong>
                <small>JPEG、PNG 或 WebP，單張最多 24 MB</small>
              </label>
            : <>
              <div className="add-tabs" role="tablist">
                {([['original','原始照片'],['straight','校正後']] as const).map(([key,label])=>
                  <button key={key} type="button" role="tab" aria-selected={view===key}
                    onClick={()=>setView(key)}>{label}</button>)}
              </div>
              <div className="add-photo">
                <img src={preview} alt="上傳的照片"/>
                {view==='straight'&&<p className="add-nofix">
                  尚未串接影像校正服務。這裡顯示的仍是<strong>原始照片</strong>，不是校正結果。
                </p>}
              </div>
              <label className="add-replace">
                <input type="file" accept="image/jpeg,image/png,image/webp"
                  onChange={e=>take(e.target.files?.[0]??null)}/>
                <Icon name="art" size={15}/>換一張照片
              </label>
            </>}
        </section>

        <section className="add-card">
          {guess
            ? <p className="add-match"><Icon name="cube" size={13}/>
                可能的作品　·　依據{guess.from}推測，請自行確認</p>
            : <p className="add-match none"><Icon name="help" size={13}/>
                沒有自動辨識服務，以下欄位請自行填寫</p>}

          <label>作品名稱<input name="title" maxLength={160} defaultValue={guess?.title??''}
            key={'t'+(guess?.title??'')} required/></label>
          <label>作者<input name="artist" defaultValue={guess?.artist??''} key={'a'+(guess?.artist??'')}/></label>
          <div className="form-pair">
            <label>年代<input name="date" defaultValue={guess?.date??''} key={'d'+(guess?.date??'')}/></label>
            <label>媒材<input name="medium"/></label>
          </div>
          <label>博物館<input name="museum" list="add-museums" defaultValue={guess?.museum??''}
            key={'m'+(guess?.museum??'')}/></label>
          <datalist id="add-museums">{museums.map(m=><option key={m} value={m}/>)}</datalist>
          <div className="form-pair">
            <label>參觀時間<input name="visited" maxLength={60} placeholder="例：2026 年 10 月"/></label>
            <label>參觀地點<input name="place" maxLength={80} placeholder="例：法國巴黎"/></label>
          </div>
          <label>收藏展間
            <select name="exhibition" defaultValue="">
              <option value="">依博物館分類</option>
              {rooms.map(r=><option key={r.id} value={r.name}>{r.name}</option>)}
            </select>
          </label>
          <input type="hidden" name="kind" value="flat"/>
          <p className="add-check"><Icon name="help" size={13}/>儲存前請先確認上面的資料。</p>

          <label>你的記憶
            <textarea name="note" rows={3} maxLength={2000} value={draftNote}
              onChange={e=>setDraftNote(e.target.value)}
              placeholder="當天看到這件作品的感覺，只有你會寫這一欄"/>
          </label>

          {error&&<p className="add-error" role="alert">{error}</p>}
          <div className="add-buttons">
            <button type="button" className="act-listen" disabled={!file||busy}
              onClick={()=>{
                try{localStorage.setItem('museo-draft',JSON.stringify({note:draftNote}));
                  setError('已暫存這段記憶到這台裝置。照片不會被暫存。');}
                catch{setError('這個瀏覽器不允許暫存。');}
              }}>暫存草稿</button>
            <button type="submit" className="act-ai" disabled={!file||busy}>
              {busy?'正在保存…':'加入我的博物館'}
            </button>
          </div>
        </section>
      </form>}
  </div>;
}
