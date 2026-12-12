'use client';
// WHICH PICTURE A WORK SHOWS, after it is in the collection: the visitor's
// photo, or the museum's own open picture of it. Finding one asks no AI (see
// src/server/findOfficial.ts); choosing it keeps the photo as the original,
// and going back is one click.
//
// Quill: buttons for the actions, the two pictures side by side as figures
// with captions, a muted line for the source.
import {useEffect,useState} from 'react';
import type {Work} from './collection';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Spinner} from '@/components/ui/spinner';

interface Candidate{image:string;full:string;source:string;label:string;how:'catalogue'|'picture'|'title'}
const howText={
  catalogue:'依這件作品存的館藏資料找到。',
  picture:'用你的照片和大都會館藏比對找到。',
  title:'依作品名稱在 Wikidata 找到，沒有比對過照片：請確認是同一件再使用。',
} as const;

export default function OfficialPicture({work,onSaved}:{work:Work;onSaved:(work:Work)=>void}){
  const [state,setState]=useState<'idle'|'finding'|'saving'>('idle');
  const [candidate,setCandidate]=useState<Candidate|null|undefined>(undefined);
  const [note,setNote]=useState('');
  useEffect(()=>{setCandidate(undefined);setNote('');},[work.id]);
  const url=`/api/works/${encodeURIComponent(work.id)}/official`;
  // Only pictures stored here can be swapped; a shipped work's is a file in the build.
  if(!work.image?.startsWith('/api/works/')||!work.original)return null;

  async function find(){
    setState('finding');setNote('');
    try{
      const data=await (await fetch(url)).json();
      setCandidate(data.ok?data.candidate:null);
      if(!data.ok)setNote(data.error||'查詢失敗，請再試一次。');
    }catch{setNote('連線中斷，請再試一次。');}
    finally{setState('idle');}
  }
  async function change(method:'POST'|'DELETE',body?:object){
    setState('saving');setNote('');
    try{
      const response=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
      const data=await response.json().catch(()=>({ok:false}));
      if(!data.ok)throw new Error(data.error||'更換失敗。');
      onSaved(data.work as Work);setCandidate(undefined);
      setNote(method==='POST'?'已改用館方照片，你拍的照片仍保留在「我的參觀」。':'已改回你拍的照片。');
    }catch(e){setNote(e instanceof Error?e.message:'更換失敗。');}
    finally{setState('idle');}
  }

  return <div className="flex flex-col gap-3 rounded-lg border border-border px-4 py-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-medium">展示照片</span>
      {work.credit
        ? <Button variant="outline" size="sm" disabled={state!=='idle'} onClick={()=>change('DELETE')}>
            <Icon name="undo"/>改回我拍的照片</Button>
        : candidate===undefined&&<Button variant="outline" size="sm" disabled={state!=='idle'} onClick={find}>
            {state==='finding'?<Spinner/>:<Icon name="search"/>}尋找館方照片</Button>}
    </div>
    {work.credit&&<p className="fraunces-caption m-0 text-muted-foreground italic">目前展示館方照片。{work.credit}</p>}
    {candidate===null&&<p className="m-0 text-muted-foreground">找不到可用的館方照片。目前支援大都會藝術博物館開放資料與維基共享資源；冷門作品通常沒有。</p>}
    {candidate&&<>
      <div className="grid grid-cols-2 gap-3">
        <figure className="m-0 flex flex-col gap-1">
          <img src={candidate.image} alt="館方照片" className="aspect-square w-full rounded-md bg-muted object-contain"/>
          <figcaption className="fraunces-caption text-xs text-muted-foreground italic">館方照片</figcaption>
        </figure>
        <figure className="m-0 flex flex-col gap-1">
          <img src={work.original} alt="你拍的照片" className="aspect-square w-full rounded-md bg-muted object-contain"/>
          <figcaption className="fraunces-caption text-xs text-muted-foreground italic">我拍的照片</figcaption>
        </figure>
      </div>
      <p className="m-0">{candidate.label}</p>
      <p className="m-0 text-muted-foreground">{howText[candidate.how]}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={state!=='idle'} onClick={()=>change('POST',{full:candidate.full,source:candidate.source})}>
          {state==='saving'?<Spinner/>:<Icon name="check"/>}改用館方照片</Button>
        <Button variant="ghost" size="sm" disabled={state!=='idle'} onClick={()=>setCandidate(undefined)}>不是這件</Button>
      </div>
    </>}
    {note&&<p className="m-0 text-muted-foreground" role="status">{note}</p>}
  </div>;
}
