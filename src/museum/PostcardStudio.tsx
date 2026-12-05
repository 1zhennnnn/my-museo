'use client';
import {useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react';
import type {Catalog} from './collection';
import {cardHeight,cardWidth,drawPostcard,inks,papers,type Impression,type PostcardDraft,type Seal} from './postcard';
import styles from './postcard.module.css';

const paperNames={cream:'象牙白',rose:'乾燥玫瑰',sage:'鼠尾草'};
const sealNames={arch:'拱門',leaf:'葉片',star:'星芒'};
const startStamp:Impression={kind:'arch',x:.91,y:.23};
type Print={url:string;file:File};

export function PostcardStudio({collection,memory}:{collection:Catalog;memory:RefObject<PostcardDraft|null>}){
  const works=Object.values(collection);
  const [draft,setDraft]=useState<PostcardDraft>(()=>memory.current??{
    workId:(works.find(w=>w.image)??works[0])?.id??'',message:'',signature:'',paper:'cream',stamps:[],
    date:new Intl.DateTimeFormat('sv-SE').format(new Date()),
  });
  const work=collection[draft.workId]??works[0];
  const [tool,setTool]=useState<Seal>('arch');
  const [photo,setPhoto]=useState<{src:string;image:HTMLImageElement|null}|null>(null);
  const [retry,setRetry]=useState(0);
  const [print,setPrint]=useState<Print|null>(null),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const mounted=useRef(false),canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  useEffect(()=>{memory.current=draft;},[draft,memory]);
  useEffect(()=>{
    const src=work?.image;
    if(!src)return;
    let active=true;
    const img=new Image();img.crossOrigin='anonymous';
    img.onload=()=>{if(active)setPhoto({src,image:img});};
    img.onerror=()=>{if(active)setPhoto({src,image:null});};
    img.src=src;
    return ()=>{active=false;};
  },[work?.image,retry]);
  useEffect(()=>()=>{if(print)URL.revokeObjectURL(print.url);},[print]);
  const ready=Boolean(work&&(!work.image||(photo?.src===work.image&&photo.image)));
  useLayoutEffect(()=>{
    if(work&&canvas.current){
      drawPostcard(canvas.current,work,draft,photo?.src===work.image?photo?.image??null:null);
    }
  },[work,draft,photo,print]);
  function addStamp(x:number,y:number){
    if(draft.stamps.length>=8)return;
    setDraft(d=>({...d,stamps:[...d.stamps,{kind:tool,x:Math.min(.953,Math.max(.047,x)),y:Math.min(.934,Math.max(.066,y))}]}));
  }
  function finish(){
    if(!canvas.current||!ready||busy)return;
    setBusy(true);setNotice('');
    try{
      canvas.current.toBlob(blob=>{
        if(!mounted.current)return;
        setBusy(false);
        if(!blob){setNotice('輸出失敗，請再試一次。');return;}
        const title=work.title.replace(/[\\/:*?"<>|]/g,'').slice(0,80);
        const file=new File([blob],'My Museo－'+title+'－明信片.png',{type:'image/png'});
        setPrint({url:URL.createObjectURL(file),file});
      },'image/png');
    }catch{setBusy(false);setNotice('這張圖片目前無法匯出，請換一件作品再試一次。');}
  }
  async function share(){
    if(!print)return;
    try{await navigator.share({files:[print.file],title:work.title+' · My Museo'});}
    catch(error){if(!(error instanceof Error&&error.name==='AbortError'))setNotice('分享未完成，可以下載圖片後傳給朋友。');}
  }
  if(!work)return <section><h2>明信片工作台</h2><p>先加入一件喜歡的作品，就能開始製作。</p><a href="/add">新增作品</a></section>;
  const canShare=print&&typeof navigator.share==='function'&&navigator.canShare?.({files:[print.file]});
  return <section className={styles.studio}>
    <h2>{print?'你的看展明信片':'明信片工作台'}</h2>
    {!print&&<p>挑一件喜歡的作品，寫下你想記住的細節。</p>}
    <div className={styles.preview}>
      {print?<img src={print.url} alt={work.title+'的完成明信片'}/>:
        <button type="button" className={styles.surface} disabled={busy||draft.stamps.length>=8}
          aria-label={'蓋上'+sealNames[tool]+'章，可點選卡面位置，鍵盤操作會蓋在右上角'}
          onClick={e=>{
            const rect=e.currentTarget.getBoundingClientRect();
            addStamp(e.detail?(e.clientX-rect.left)/rect.width:startStamp.x,e.detail?(e.clientY-rect.top)/rect.height:startStamp.y);
          }}>
          <canvas ref={canvas} width={cardWidth} height={cardHeight} aria-label={work.title+' 明信片預覽'}/>
        </button>}
    </div>
    {print?<><div className={styles.actions}>
      <a className={styles.primary} download={print.file.name} href={print.url}>下載 PNG</a>
      {canShare&&<button className={styles.secondary} onClick={share}>分享給朋友</button>}
      <button className={styles.secondary} onClick={()=>{setPrint(null);setNotice('');}}>繼續編輯</button>
    </div>{!canShare&&<p>下載圖片後，就能用 LINE 或其他通訊軟體傳給朋友。</p>}</>:
    <fieldset className={styles.editor} disabled={busy}>
      <label>收藏作品<select value={work.id} onChange={e=>setDraft({...draft,workId:e.target.value})}>
        {works.map(w=><option key={w.id} value={w.id}>{w.title} · {w.artist}</option>)}
      </select></label>
      <label>紙色<select value={draft.paper} onChange={e=>setDraft({...draft,paper:e.target.value as keyof typeof papers})}>
        {Object.entries(paperNames).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      <label className={styles.wide}>看展手記<textarea rows={2} maxLength={120} value={draft.message} placeholder="這件作品讓我想起……"
        onChange={e=>setDraft({...draft,message:e.target.value.split('\n').slice(0,7).join('\n')})}/></label>
      <label>署名<input maxLength={26} value={draft.signature} placeholder="你的名字（選填）" onChange={e=>setDraft({...draft,signature:e.target.value})}/></label>
      <div className={styles.tools}><span>紀念章 · 點卡面蓋印</span><div>
        {(Object.keys(inks) as Seal[]).map(s=><button type="button" key={s} aria-pressed={s===tool} onClick={()=>setTool(s)}>{sealNames[s]}</button>)}
        <button type="button" disabled={!draft.stamps.length} onClick={()=>setDraft({...draft,stamps:draft.stamps.slice(0,-1)})}>復原</button>
      </div></div>
      <div className={styles.actions}>
        {work.image&&!ready&&(photo?.src===work.image?<button type="button" onClick={()=>{setPhoto(null);setRetry(n=>n+1);}}>圖片載入失敗，重試</button>:<span role="status">作品圖片載入中…</span>)}
        {draft.stamps.length>=8&&<span>已蓋滿 8 枚章，可復原後再蓋。</span>}
        <button className={styles.primary} type="button" disabled={!ready||busy} onClick={finish}>{busy?'製作中…':'完成明信片'}</button>
      </div>
    </fieldset>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
