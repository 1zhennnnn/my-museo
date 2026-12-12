'use client';
// THE COLLECTION, READY TO HANG. Every work as a card that can be dragged
// straight onto the 3D room: a painting onto a wall or a picture position, a
// sculpture onto a plinth, a case or the floor (Curator's hangOne decides
// what the drop means). Clicking a card selects the work instead, for the
// inspector's position list. Works not on show yet come first.
//
// Quill: an input to search, a toggle-group to narrow (one choice at a time),
// cards as real buttons, a badge for what is already on show.
import {useMemo,useState} from 'react';
import {isFlat,type Catalog,type WorkId} from './collection';
import type {Placement} from './exhibition';
import {worksDrag} from './PresentationEditor';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {ToggleGroup,ToggleGroupItem} from '@/components/ui/toggle-group';

/** Marks a drag as one work to hang, not a set for a display group. */
export const singleDrag='application/x-museo-single';
type Filter='all'|'stored'|'flat'|'object';
const filters:[Filter,string][]=[['all','全部'],['stored','未展出'],['flat','平面'],['object','立體']];

export default function WorkLibrary({catalog,placements,selected,onPick}:{
  catalog:Catalog;placements:Placement[];selected:WorkId;onPick:(id:WorkId)=>void;
}){
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<Filter>('all');
  const shown=useMemo(()=>new Set(placements.map(p=>p.work)),[placements]);
  const works=useMemo(()=>{
    const q=query.trim().toLowerCase();
    return Object.values(catalog)
      .filter(w=>!q||[w.title,w.artist,w.english].some(t=>t?.toLowerCase().includes(q)))
      .filter(w=>filter==='all'||(filter==='stored'?!shown.has(w.id):filter==='flat'?isFlat(w):!isFlat(w)))
      .sort((a,b)=>Number(shown.has(a.id))-Number(shown.has(b.id)));
  },[catalog,query,filter,shown]);
  return <section className="flex flex-col gap-3" aria-labelledby="library-title">
    <div className="flex flex-col gap-1">
      <h3 id="library-title" className="m-0 font-heading text-base">收藏作品</h3>
      <p className="m-0 text-xs text-muted-foreground">把作品拖到 3D 畫面上：畫作放上牆面或畫位，雕塑放上展台、展櫃或地面。放到已有作品的位置會互換，原作品回到收藏。</p>
    </div>
    <Input type="search" placeholder="搜尋名稱或作者" value={query} onChange={e=>setQuery(e.target.value)} aria-label="搜尋收藏作品"/>
    <ToggleGroup variant="outline" size="sm" className="flex-wrap" aria-label="篩選收藏作品" value={[filter]} onValueChange={v=>setFilter((v[0] as Filter)??'all')}>
      {filters.map(([v,label])=><ToggleGroupItem key={v} value={v}>{label}</ToggleGroupItem>)}
    </ToggleGroup>
    <ul className="m-0 grid max-h-frame-sm grid-cols-2 gap-2 overflow-y-auto p-0" aria-label="收藏作品，可拖曳">
      {works.map(w=><li key={w.id} className="list-none">
        <button type="button" draggable title={'拖到 3D 畫面展出「'+w.title+'」'} aria-pressed={selected===w.id}
          className="flex w-full cursor-grab flex-col gap-1 rounded-lg border border-border bg-card p-1.5 text-left text-xs hover:bg-muted active:cursor-grabbing aria-pressed:ring-3 aria-pressed:ring-ring/50"
          onDragStart={e=>{e.dataTransfer.setData(worksDrag,JSON.stringify([w.id]));e.dataTransfer.setData(singleDrag,'1');e.dataTransfer.effectAllowed='copyMove';}}
          onClick={()=>onPick(w.id)}>
          {w.image?<img src={w.image} alt="" loading="lazy" draggable={false} className="h-area-sm w-full rounded-md bg-muted object-contain"/>
            :<span className="grid h-area-sm place-items-center rounded-md bg-muted text-muted-foreground">{isFlat(w)?'平面':'立體'}</span>}
          <span className="line-clamp-2 font-medium">{w.title}</span>
          {shown.has(w.id)&&<Badge variant="secondary" className="self-start">展出中</Badge>}
        </button>
      </li>)}
      {!works.length&&<li className="col-span-2 list-none text-sm text-muted-foreground">沒有符合的作品。</li>}
    </ul>
  </section>;
}
