'use client';
// THE CATALOGUE. With a few works a list was enough; with dozens (a whole day
// at the Met brought home at once) one long list meant scrolling for ages to
// reach a work. So: a search box, a choice of how to sort the works into piles
// (where they were seen, flat or in the round, artist, movement), whether to
// show what is on display or still in storage, and piles that fold away, each
// showing its works as a grid of pictures rather than one row apiece.
//
// Quill: input for the search, toggle-groups for the two one-of choices,
// collapsible piles, plain buttons for the works (picture, then the title).
import {useMemo,useState} from 'react';
import type {Category,Work,WorkId} from './collection';
import {groupLabels,groupWorks,matches,type GroupBy} from './workGroups';
import OfficialBatch,{swappable} from './OfficialBatch';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Input} from '@/components/ui/input';
import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '@/components/ui/collapsible';
import {ToggleGroup,ToggleGroupItem} from '@/components/ui/toggle-group';

type Show='all'|'on'|'stored';
const showLabels:Record<Show,string>={all:'全部',on:'展出中',stored:'未展出'};
/** Up to this many works, every pile starts open; past it they start folded. */
const OPEN_ALL=16;

export default function Catalog({groups,count,onOpen,works=[],onSaved}:{
  groups:Category[];count:number;onOpen:(id:WorkId)=>void;
  /** The whole collection, for finding the museum's pictures; omit to leave that out. */
  works?:Work[];onSaved?:(work:Work)=>void;
}){
  const [batch,setBatch]=useState(false);
  const [query,setQuery]=useState('');
  const [by,setBy]=useState<GroupBy>('place');
  const [show,setShow]=useState<Show>('all');
  const [folds,setFolds]=useState<Record<string,boolean>>({});
  const onShow=useMemo(()=>new Set(groups.flatMap(g=>g.works.map(w=>w.id))),[groups]);
  const everything=useMemo(()=>works.length?works:groups.flatMap(g=>g.works),[works,groups]);
  const picked=everything.filter(w=>(show==='all'||(show==='on')===onShow.has(w.id))&&matches(w,query));
  const piles=groupWorks(picked,by);
  if(batch&&onSaved)return <OfficialBatch works={works} onSaved={onSaved} onBack={()=>setBatch(false)}/>;
  const swappableCount=works.filter(swappable).length;
  const searching=query.trim()!=='';
  const startOpen=picked.length<=OPEN_ALL||piles.length===1;
  const isOpen=(key:string)=>searching||(folds[by+key]??startOpen);
  const allOpen=piles.every(p=>isOpen(p.key));
  const setAll=(open:boolean)=>setFolds(f=>({...f,...Object.fromEntries(piles.map(p=>[by+p.key,open]))}));
  const tile=(w:Work)=><button key={w.id} type="button" onClick={()=>onOpen(w.id)}
    className="group flex min-w-0 flex-col gap-1 rounded-lg p-1 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
    <span className="relative block aspect-square w-full overflow-hidden rounded-md bg-muted">
      {w.image?<img src={w.image} alt="" loading="lazy" className="size-full object-cover"/>:
        <span className="grid size-full place-items-center text-muted-foreground"><Icon name="photo_library"/></span>}
    </span>
    <span className="line-clamp-2 text-xs leading-ui">{w.title}</span>
    {!onShow.has(w.id)&&show!=='stored'&&<span className="text-2xs text-muted-foreground">未展出</span>}
  </button>;
  return <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-1 pr-10">
      <p className="m-0 text-xs font-medium tracking-label text-muted-foreground">COLLECTION</p>
      <h2 className="m-0 font-heading text-2xl">展品目錄</h2>
      <p className="m-0 text-sm text-muted-foreground">收藏 {everything.length} 件 · 展出中 {count} 件</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <a href="/add#capture" className="w-fit text-sm underline">拍照即收藏</a>
        {onSaved&&swappableCount>0&&<Button variant="outline" size="sm" onClick={()=>setBatch(true)}>
          <Icon name="photo_library"/>為收藏尋找館方照片</Button>}
      </div>
    </div>
    <div className="flex flex-col gap-2">
      <label className="relative block">
        <span className="sr-only">搜尋作品</span>
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"/>
        <Input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜尋作品、作者、流派或博物館" className="pl-8"/>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">分類</span>
        <ToggleGroup variant="outline" size="sm" className="flex-wrap" aria-label="分類方式"
          value={[by]} onValueChange={v=>{if(v[0])setBy(v[0] as GroupBy);}}>
          {(Object.keys(groupLabels) as GroupBy[]).map(k=><ToggleGroupItem key={k} value={k}>{groupLabels[k]}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">顯示</span>
        <ToggleGroup variant="outline" size="sm" aria-label="展出狀態"
          value={[show]} onValueChange={v=>{if(v[0])setShow(v[0] as Show);}}>
          {(Object.keys(showLabels) as Show[]).map(k=><ToggleGroupItem key={k} value={k}>{showLabels[k]}</ToggleGroupItem>)}
        </ToggleGroup>
        {!searching&&piles.length>1&&<Button variant="ghost" size="sm" className="ml-auto" onClick={()=>setAll(!allOpen)}>
          {allOpen?'全部收合':'全部展開'}</Button>}
      </div>
    </div>
    {piles.length===0&&<p className="m-0 text-sm text-muted-foreground">{searching?'找不到符合「'+query.trim()+'」的作品。':'這裡還沒有作品。'}</p>}
    {piles.map(pile=><Collapsible key={by+pile.key} open={isOpen(pile.key)} onOpenChange={open=>setFolds(f=>({...f,[by+pile.key]:open}))}
      className="border-t border-border pt-2">
      <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md py-1 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        <Icon name={isOpen(pile.key)?'keyboard_arrow_down':'chevron_right'} className="text-muted-foreground"/>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-heading text-base">{pile.title}</span>
          {pile.subtitle&&<span className="text-sm text-muted-foreground">{pile.subtitle}</span>}
        </span>
        <span className="text-sm text-muted-foreground">{pile.works.length} 件</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="grid grid-cols-3 gap-1 pt-2 sm:grid-cols-4 md:grid-cols-5">{pile.works.map(tile)}</div>
      </CollapsibleContent>
    </Collapsible>)}
  </div>;
}
