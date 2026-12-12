'use client';
import {useState} from 'react';
import type {Work} from './collection';
import type {Museum,MuseumModel} from '@/server/museumModels';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';

export default function MuseumModelSearch({work,onSaved}:{work:Work;onSaved:(work:Work)=>void}){
  const initialId=work.source?.match(/^https:\/\/(?:www\.)?clevelandart\.org\/art\/([^/?#]+)/)?.[1];
  const metId=work.source?.match(/^https:\/\/(?:www\.)?metmuseum\.org\/art\/collection\/search\/(\d+)/)?.[1]||work.id.match(/^met-(\d+)$/)?.[1];
  const [museum,setMuseum]=useState<Museum>('cleveland'),[query,setQuery]=useState(initialId||work.english||work.title);
  const [items,setItems]=useState<MuseumModel[]>([]),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
  const path='/api/works/'+encodeURIComponent(work.id)+'/model/museum';
  async function search(){
    setBusy(true);setNote('');setItems([]);
    try{
      const r=await fetch(path+'?'+new URLSearchParams({museum,q:query.trim()}));
      const data=await r.json();if(!r.ok)throw Error(data.error);
      setItems(data.items);if(!data.items.length)setNote('這個館藏查無可匯入的模型。可改用原文名稱或編號查詢。');
    }catch(e){setNote(e instanceof Error?e.message:'查詢失敗。');}finally{setBusy(false);}
  }
  async function choose(item:MuseumModel){
    setBusy(true);setNote('');
    try{
      const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({museum:item.museum,id:item.id})});
      const data=await r.json();if(!r.ok)throw Error(data.error);
      onSaved(data);setItems([]);setNote('已匯入「'+item.title+'」，原照已保留。');
    }catch(e){setNote(e instanceof Error?e.message:'匯入失敗。');}finally{setBusy(false);}
  }
  return <details className="text-sm"><summary className="cursor-pointer font-medium">搜尋館方 3D 模型</summary>
    <fieldset disabled={busy} className="mt-2 grid gap-2">
      {metId&&<a className="underline" href={'https://www.metmuseum.org/art/collection/search/'+metId} target="_blank" rel="noreferrer">查看這件作品的大都會館藏頁與可用下載 ↗</a>}
      <label>館藏來源 <select value={museum} onChange={e=>{setMuseum(e.target.value as Museum);setItems([]);setNote('');}}>
        <option value="cleveland">克里夫蘭美術館</option><option value="smithsonian">史密森尼</option>
      </select></label>
      <label>作品原文名稱或館藏編號<Input value={query} maxLength={200} onChange={e=>{setQuery(e.target.value);setItems([]);setNote('');}}/></label>
      <Button type="button" variant="outline" size="sm" disabled={!query.trim()||busy} onClick={search}>查詢模型</Button>
      {items.map(item=><div key={item.id} className="grid gap-1 border-t pt-2">
        <a href={item.source} target="_blank" rel="noreferrer" className="underline">{item.title} ↗</a>
        <small>{item.id} · {item.license}</small>
        <Button type="button" size="sm" variant="outline" onClick={()=>choose(item)}>確認是同一件，匯入模型</Button>
      </div>)}
    </fieldset>
    <p role="status" className="m-0 text-muted-foreground">{busy?'正在連線館方…':note}</p>
  </details>;
}
