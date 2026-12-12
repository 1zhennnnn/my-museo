'use client';
// THE MUSEUM'S OWN PICTURES, FOR THE WHOLE COLLECTION AT ONCE. One work at a
// time it asks the same question OfficialPicture asks of one (no AI, nothing
// paid: see src/server/findOfficial.ts), then lays every find beside the
// visitor's photo. Finds from the work's catalogue record or from matching
// the photo come ticked; a find by title alone was never compared with the
// photo, so it waits for the visitor to look. Nothing changes until they apply.
//
// Quill: a progress bar while it searches (the count is known), item rows with
// a checkbox for the finds, two figures per row, ink for the one action.
import {useRef,useState} from 'react';
import type {Work,WorkId} from './collection';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Icon} from '@/components/ui/icon';
import {Progress} from '@/components/ui/progress';

interface Candidate{image:string;full:string;source:string;label:string;how:'catalogue'|'picture'|'title'}
interface Find{work:Work;candidate:Candidate}
const howText={catalogue:'依館藏資料找到',picture:'照片比對找到',title:'只依名稱找到，請確認'} as const;

/** A work can take part when its picture is stored here, its photo is kept, and it still shows that photo. */
export const swappable=(w:Work)=>Boolean(w.image?.startsWith('/api/works/')&&w.original&&!w.credit);

export default function OfficialBatch({works,onSaved,onBack}:{
  works:Work[];onSaved:(work:Work)=>void;onBack:()=>void;
}){
  const queue=works.filter(swappable);
  const [phase,setPhase]=useState<'ready'|'finding'|'review'|'applying'|'done'>('ready');
  const [at,setAt]=useState(0);
  const [finds,setFinds]=useState<Find[]>([]);
  const [missed,setMissed]=useState(0);
  const [picked,setPicked]=useState<Set<WorkId>>(new Set());
  const [result,setResult]=useState({applied:0,failed:0});
  const stop=useRef(false);
  const official=(id:WorkId)=>`/api/works/${encodeURIComponent(id)}/official`;

  async function find(){
    stop.current=false;setPhase('finding');setFinds([]);setMissed(0);
    const found:Find[]=[];let none=0;
    for(let i=0;i<queue.length&&!stop.current;i++){
      setAt(i);
      const candidate=await fetch(official(queue[i].id)).then(r=>r.json()).then(d=>d.ok?d.candidate as Candidate|null:null).catch(()=>null);
      if(candidate){found.push({work:queue[i],candidate});setFinds([...found]);}
      else setMissed(++none);
    }
    setPicked(new Set(found.filter(f=>f.candidate.how!=='title').map(f=>f.work.id)));
    setPhase('review');
  }
  async function apply(){
    const chosen=finds.filter(f=>picked.has(f.work.id));
    setPhase('applying');setAt(0);
    let applied=0,failed=0;
    for(let i=0;i<chosen.length;i++){
      setAt(i);
      const {work,candidate}=chosen[i];
      const data=await fetch(official(work.id),{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({full:candidate.full,source:candidate.source})}).then(r=>r.json()).catch(()=>({ok:false}));
      if(data.ok){onSaved(data.work as Work);applied++;}else failed++;
    }
    setResult({applied,failed});setPhase('done');
  }
  const toggle=(id:WorkId,on:boolean)=>setPicked(p=>{const n=new Set(p);if(on)n.add(id);else n.delete(id);return n;});
  const chosen=finds.filter(f=>picked.has(f.work.id)).length;

  return <div className="flex flex-col gap-5">
    <div className="flex flex-col gap-1 pr-10">
      <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={onBack} disabled={phase==='finding'||phase==='applying'}>
        <Icon name="arrow_back"/>展品目錄</Button>
      <h2 className="m-0 font-heading text-2xl">為收藏尋找館方照片</h2>
      <p className="m-0 text-sm text-muted-foreground">依館藏資料、本機照片比對與 Wikidata 尋找，不使用 AI，不花費額度。你拍的照片都會保留，之後可在作品的「展示照片」改回。</p>
    </div>

    {phase==='ready'&&(queue.length
      ? <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm">共有 {queue.length} 件作品還在展示你拍的照片，每件約需 1 到 10 秒。</p>
          <Button onClick={find}><Icon name="search"/>開始尋找</Button>
        </div>
      : <p className="m-0 text-sm text-muted-foreground">沒有可替換的作品：只有你上傳、仍展示自己照片的作品可以換成館方照片。</p>)}

    {(phase==='finding'||phase==='applying')&&<div className="flex flex-col gap-2" role="status">
      <p className="m-0 text-sm">{phase==='finding'
        ? `正在尋找第 ${at+1} / ${queue.length} 件：${queue[at]?.title??''}`
        : `正在套用第 ${at+1} / ${chosen} 件`}</p>
      <Progress aria-label="進度" value={phase==='finding'?(at/queue.length)*100:(at/Math.max(chosen,1))*100}/>
      {phase==='finding'&&<p className="m-0 text-sm text-muted-foreground">已找到 {finds.length} 件 · 找不到 {missed} 件</p>}
      {phase==='finding'&&<Button variant="outline" size="sm" className="w-fit" onClick={()=>{stop.current=true;}}>
        <Icon name="stop"/>停止，先看已找到的</Button>}
    </div>}

    {phase==='review'&&<>
      {finds.length===0
        ? <p className="m-0 text-sm text-muted-foreground">{missed} 件都找不到可用的館方照片。目前支援大都會藝術博物館開放資料與維基共享資源；冷門作品通常沒有。</p>
        : <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-label="找到的館方照片">
            {finds.map(({work,candidate})=>{
              const id='official-'+work.id;
              return <li key={work.id} className="flex gap-3 rounded-lg border border-border p-3">
                <Checkbox id={id} className="mt-1" checked={picked.has(work.id)} onCheckedChange={v=>toggle(work.id,v===true)}/>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <label htmlFor={id} className="flex cursor-pointer flex-col">
                    <span className="line-clamp-1 font-medium">{work.title}</span>
                    <span className={'text-xs '+(candidate.how==='title'?'text-warning':'text-muted-foreground')}>{howText[candidate.how]} · {candidate.label}</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <figure className="m-0 flex flex-col gap-1">
                      <img src={candidate.image} alt="" loading="lazy" className="aspect-square w-full rounded-md bg-muted object-contain"/>
                      <figcaption className="fraunces-caption text-xs text-muted-foreground italic">館方照片</figcaption>
                    </figure>
                    <figure className="m-0 flex flex-col gap-1">
                      <img src={work.original} alt="" loading="lazy" className="aspect-square w-full rounded-md bg-muted object-contain"/>
                      <figcaption className="fraunces-caption text-xs text-muted-foreground italic">我拍的照片</figcaption>
                    </figure>
                  </div>
                </div>
              </li>;
            })}
          </ul>}
      {finds.length>0&&missed>0&&<p className="m-0 text-sm text-muted-foreground">另有 {missed} 件找不到館方照片。</p>}
      {finds.length>0&&<div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={onBack}>取消</Button>
        <Button onClick={apply} disabled={!chosen}><Icon name="check"/>套用選取的 {chosen} 件</Button>
      </div>}
    </>}

    {phase==='done'&&<div className="flex flex-col items-start gap-3" role="status">
      <p className="m-0 text-sm">已改用 {result.applied} 件館方照片{result.failed?`，${result.failed} 件下載失敗，可稍後再試`:''}。</p>
      <Button variant="outline" onClick={onBack}><Icon name="arrow_back"/>回到展品目錄</Button>
    </div>}
  </div>;
}
