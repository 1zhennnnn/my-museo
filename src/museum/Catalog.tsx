'use client';
// THE CATALOGUE, divided the way the visitor collected the works — by the
// museum and exhibition they saw them at — and, when the records say, by the
// movement each belongs to (印象派、浮世繪…), which the AI now reads at upload.
//
// Quill: a toggle-group to narrow by movement (one choice at a time), item rows
// for the works (media, title and description, a trailing chevron), each row a
// real button that opens the work.
import {useMemo,useState} from 'react';
import type {Category,WorkId} from './collection';
import {Icon} from '@/components/ui/icon';
import {Item,ItemActions,ItemContent,ItemDescription,ItemGroup,ItemMedia,ItemTitle} from '@/components/ui/item';
import {ToggleGroup,ToggleGroupItem} from '@/components/ui/toggle-group';

const ALL='__all';

export default function Catalog({groups,count,onOpen}:{
  groups:Category[];count:number;onOpen:(id:WorkId)=>void;
}){
  const movements=useMemo(()=>[...new Set(groups.flatMap(g=>g.works.map(w=>w.movement?.trim()).filter((m):m is string=>!!m)))],[groups]);
  const [movement,setMovement]=useState(ALL);
  const shown=movement===ALL?groups:groups.flatMap(g=>{
    const works=g.works.filter(w=>w.movement?.trim()===movement);
    return works.length?[{...g,works}]:[];
  });
  return <div className="flex flex-col gap-5">
    <div className="flex flex-col gap-1 pr-10">
      <p className="m-0 text-xs font-medium tracking-label text-muted-foreground">COLLECTION</p>
      <h2 className="m-0 font-heading text-2xl">展品目錄</h2>
      <p className="m-0 text-sm text-muted-foreground">依參觀的博物館與展覽分類 · {count} 件展品</p>
    </div>
    {movements.length>0&&<ToggleGroup variant="outline" size="sm" className="flex-wrap" aria-label="依流派篩選"
      value={[movement]} onValueChange={v=>setMovement(v[0]??ALL)}>
      <ToggleGroupItem value={ALL}>全部</ToggleGroupItem>
      {movements.map(m=><ToggleGroupItem key={m} value={m}>{m}</ToggleGroupItem>)}
    </ToggleGroup>}
    {shown.map(group=><section key={group.key} className="flex flex-col gap-2">
      <div>
        <h3 className="m-0 font-heading text-base">{group.museum}</h3>
        {group.exhibition&&<p className="m-0 text-sm text-muted-foreground">{group.exhibition}</p>}
      </div>
      <ItemGroup>{group.works.map(w=>
        <Item key={w.id} size="sm" variant="outline" className="cursor-pointer text-left hover:bg-muted"
          render={<button type="button"/>} onClick={()=>onOpen(w.id)}>
          <ItemMedia variant="image">
            {w.image?<img src={w.image} alt=""/>:<span className="grid size-full place-items-center bg-muted text-muted-foreground"><Icon name="photo_library"/></span>}
          </ItemMedia>
          <ItemContent>
            <ItemTitle className="line-clamp-1">{w.title}</ItemTitle>
            <ItemDescription className="line-clamp-1">{[w.artist,w.date,w.movement].filter(Boolean).join(' · ')}</ItemDescription>
          </ItemContent>
          <ItemActions><Icon name="chevron_right" className="text-muted-foreground"/></ItemActions>
        </Item>)}
      </ItemGroup>
    </section>)}
  </div>;
}
