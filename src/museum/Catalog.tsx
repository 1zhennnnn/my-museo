'use client';
// THE CATALOGUE, divided the way the visitor collected the works — by the
// museum and exhibition they saw them at — and, when the records say, by the
// movement each belongs to (印象派、浮世繪…), which the AI now reads at upload.
//
// Quill: a toggle-group to narrow by movement (one choice at a time), item rows
// for the works (media, title and description, a trailing chevron), each row a
// real button that opens the work.
import {useMemo,useState} from 'react';
import type {Category,Work,WorkId} from './collection';
import OfficialBatch,{swappable} from './OfficialBatch';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Item,ItemActions,ItemContent,ItemDescription,ItemGroup,ItemMedia,ItemTitle} from '@/components/ui/item';
import {ToggleGroup,ToggleGroupItem} from '@/components/ui/toggle-group';

const ALL='__all';

export default function Catalog({groups,count,onOpen,works=[],onSaved}:{
  groups:Category[];count:number;onOpen:(id:WorkId)=>void;
  /** The whole collection, for finding the museum's pictures; omit to leave that out. */
  works?:Work[];onSaved?:(work:Work)=>void;
}){
  const movements=useMemo(()=>[...new Set(groups.flatMap(g=>g.works.map(w=>w.movement?.trim()).filter((m):m is string=>!!m)))],[groups]);
  const [movement,setMovement]=useState(ALL);
  const [batch,setBatch]=useState(false);
  if(batch&&onSaved)return <OfficialBatch works={works} onSaved={onSaved} onBack={()=>setBatch(false)}/>;
  const swappableCount=works.filter(swappable).length;
  const shown=movement===ALL?groups:groups.flatMap(g=>{
    const works=g.works.filter(w=>w.movement?.trim()===movement);
    return works.length?[{...g,works}]:[];
  });
  // Collected but not hung anywhere yet (a batch of photos brought home from
  // one museum, say): still the visitor's, still openable and editable here.
  const onShow=new Set(groups.flatMap(g=>g.works.map(w=>w.id)));
  const stored=works.filter(w=>!onShow.has(w.id)&&(movement===ALL||w.movement?.trim()===movement));
  const row=(w:Work)=><Item key={w.id} size="sm" variant="outline" className="cursor-pointer text-left hover:bg-muted"
    render={<button type="button"/>} onClick={()=>onOpen(w.id)}>
    <ItemMedia variant="image">
      {w.image?<img src={w.image} alt="" loading="lazy"/>:<span className="grid size-full place-items-center bg-muted text-muted-foreground"><Icon name="photo_library"/></span>}
    </ItemMedia>
    <ItemContent>
      <ItemTitle className="line-clamp-1">{w.title}</ItemTitle>
      <ItemDescription className="line-clamp-1">{[w.artist,w.date,w.movement].filter(Boolean).join(' · ')}</ItemDescription>
    </ItemContent>
    <ItemActions><Icon name="chevron_right" className="text-muted-foreground"/></ItemActions>
  </Item>;
  return <div className="flex flex-col gap-5">
    <div className="flex flex-col gap-1 pr-10">
      <p className="m-0 text-xs font-medium tracking-label text-muted-foreground">COLLECTION</p>
      <h2 className="m-0 font-heading text-2xl">展品目錄</h2>
      <p className="m-0 text-sm text-muted-foreground">依參觀的博物館與展覽分類 · {count} 件展品</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <a href="/add#capture" className="w-fit text-sm underline">拍照即收藏</a>
        {onSaved&&swappableCount>0&&<Button variant="outline" size="sm" onClick={()=>setBatch(true)}>
          <Icon name="photo_library"/>為收藏尋找館方照片</Button>}
      </div>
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
      <ItemGroup>{group.works.map(row)}</ItemGroup>
    </section>)}
    {stored.length>0&&<section className="flex flex-col gap-2" aria-label="收藏中，尚未展出">
      <div>
        <h3 className="m-0 font-heading text-base">收藏中・尚未展出</h3>
        <p className="m-0 text-sm text-muted-foreground">{stored.length} 件，可到布展工作室掛進展廳</p>
      </div>
      <ItemGroup>{stored.map(row)}</ItemGroup>
    </section>}
  </div>;
}
