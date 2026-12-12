'use client';
import {useState} from 'react';
import {Canvas} from '@react-three/fiber';
import {Button} from '@/components/ui/button';
import {mediaAccept,mediaLabels,mediaUrl,readerItems,type ExhibitMedia,type MediaKind} from './exhibitMedia';
import {ExhibitModel,InspectOrbit} from './ExhibitModel';
import type {Work,Catalog} from './collection';

/** Generate the catalogue cover from a decoded frame on the visitor's device. */
async function filmCover(file:File):Promise<Blob|null>{
  const video=document.createElement('video'),url=URL.createObjectURL(file);
  video.muted=true;video.playsInline=true;video.preload='auto';
  try{
    const ready=await new Promise<boolean>(resolve=>{
      const finish=(ok:boolean)=>{clearTimeout(timer);resolve(ok);};
      const timer=setTimeout(()=>finish(false),6000);
      video.onloadeddata=()=>finish(true);video.onerror=()=>finish(false);video.src=url;
    });
    if(!ready||!video.videoWidth)return null;
    const canvas=document.createElement('canvas');canvas.width=Math.min(900,video.videoWidth);canvas.height=Math.max(1,Math.round(canvas.width*video.videoHeight/video.videoWidth));
    canvas.getContext('2d')?.drawImage(video,0,0,canvas.width,canvas.height);
    return await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.86));
  }finally{video.onloadeddata=null;video.onerror=null;video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}

export function MediaEditor({catalog,onSaved}:{catalog:Catalog;onSaved:(work:Work)=>void}){
  const [id,setId]=useState(''),[kind,setKind]=useState<MediaKind>('view'),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const work=catalog[id];
  async function upload(files:File[]){
    if(!files.length)return;
    setBusy(true);setStatus('');let target=id;
    try{
      for(const file of files){
        const q=new URLSearchParams({kind,name:file.name.replace(/\.[^.]+$/,'').slice(0,160)||'作品'});
        if(target)q.set('work',target);
        let body:File|FormData=file;
        if(!target&&kind==='video'){
          const cover=await filmCover(file);
          if(cover){body=new FormData();body.append('file',file);body.append('cover',cover,'cover.webp');}
        }
        const res=await fetch('/api/exhibit-media?'+q,{method:'POST',body});
        const result=await res.json();if(!res.ok)throw Error(result.error);
        target=result.id;setId(target);onSaved(result);
      }
      setStatus('已存入收藏。');
    }catch(e){setStatus(e instanceof Error?e.message:'上傳失敗。');}finally{setBusy(false);}
  }
  async function edit(asset:ExhibitMedia,direction:number){
    setBusy(true);setStatus('');
    try{
      const res=await fetch('/api/exhibit-media?'+new URLSearchParams({id:asset.id,direction:String(direction)}),{method:direction?'PATCH':'DELETE'});
      const result=await res.json();if(!res.ok)throw Error(result.error);onSaved(result);
    }catch(e){setStatus(e instanceof Error?e.message:'更新失敗。');}finally{setBusy(false);}
  }
  return <details className="rounded-lg border p-3 text-sm"><summary className="cursor-pointer font-medium">作品素材與影音</summary>
    <fieldset disabled={busy} className="mt-3 grid gap-3">
      <label>素材所屬作品<select aria-label="素材所屬作品" className="w-full rounded border p-1" value={id} onChange={e=>setId(e.target.value)}>
        <option value="">建立新作品</option>{Object.values(catalog).map(w=><option key={w.id} value={w.id}>{w.title}</option>)}</select></label>
      <label>素材類型<select className="w-full rounded border p-1" value={kind} onChange={e=>setKind(e.target.value as MediaKind)}>{Object.entries(mediaLabels).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
      <label>加入檔案（每檔最多 64 MB）<input aria-label="加入展示素材" type="file" multiple accept={mediaAccept[kind]} className="w-full" onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';void upload(files);}}/></label>
      {work?.media?.map((m,i,all)=><div key={m.id} className="flex flex-wrap items-center gap-1"><span className="grow">{mediaLabels[m.kind]} · {m.name}</span>
        <button aria-label={'提前'+m.name} disabled={!i} onClick={()=>edit(m,-1)}>↑</button><button aria-label={'延後'+m.name} disabled={i===all.length-1} onClick={()=>edit(m,1)}>↓</button>
        <button aria-label={'移除'+m.name} onClick={()=>edit(m,0)}>移除</button></div>)}
    </fieldset><p role="status">{busy?'正在更新素材…':status}</p>
  </details>;
}

export function MediaReader({work,onJournal}:{work:Work;onJournal?:(src:string)=>void}){
  const items=readerItems(work);
  const [failed,setFailed]=useState('');
  const [index,setIndex]=useState(0),[zoom,setZoom]=useState(false);
  const i=Math.min(index,items.length-1),item=items[i];
  if(!item)return null;
  const src=item.src,captions=work.media?.filter(m=>m.kind==='caption');
  function turn(n:number){setIndex(n);setZoom(false);}
  return <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted p-4 pt-20 text-foreground">
    <div className="relative min-h-0 w-full flex-1 overflow-auto rounded-md text-center">
      {item.kind==='video'?<video key={src} className="h-full w-full" controls playsInline preload="metadata" src={src}>{captions?.map((c,i)=><track key={c.id} kind="captions" label={c.name} srcLang="zh-Hant" default={!i} src={mediaUrl(c.id)}/>)}</video>:
       item.kind==='audio'?<div className="grid h-full place-content-center"><audio key={src} controls src={src}/></div>:
       item.kind==='model'&&failed===src?<div className="grid h-full place-content-center gap-2"><span>無法顯示立體模型。可從「作品素材與影音」上傳 GLB。</span>{work.image&&<img src={work.image} alt={work.title} className="mx-auto max-h-64 max-w-full object-contain"/>}</div>:
       item.kind==='model'?<Canvas camera={{position:[0,.3,3]}}><ambientLight intensity={1.7}/><directionalLight position={[2,3,3]} intensity={2}/><group position-y={-.8}><ExhibitModel key={src} src={src} onFailure={()=>setFailed(src)} size={[2,2,2]} scale={1.3} yaw={0}/></group><InspectOrbit/></Canvas>:
       <button className={zoom?'w-[180%] cursor-zoom-out':'h-full w-full cursor-zoom-in'} aria-label={zoom?'縮小':'放大細節'} onClick={()=>setZoom(!zoom)}><img src={src} alt={item.name} className={zoom?'w-full max-w-none':'size-full object-contain'}/></button>}
    </div>
    {'source' in item&&typeof item.source==='string'&&<a className="underline" href={item.source} target="_blank" rel="noreferrer">館方模型來源</a>}
    {onJournal&&(item.kind==='view'||item.kind==='page')&&<Button size="sm" variant="outline" onClick={()=>onJournal(src)}>將這張圖加入手帳</Button>}
    <div className="flex items-center gap-3"><Button variant="outline" disabled={i===0} onClick={()=>turn(i-1)}>{item.kind==='page'?'上一頁':'上一件素材'}</Button>
      <span aria-live="polite">{i+1} / {items.length} · {item.name}</span><Button variant="outline" disabled={i===items.length-1} onClick={()=>turn(i+1)}>{item.kind==='page'?'下一頁':'下一件素材'}</Button></div>
  </div>;
}
