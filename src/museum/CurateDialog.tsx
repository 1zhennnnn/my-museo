'use client';
// AI CURATING, from the studio. The visitor describes the exhibition they
// want; the AI proposes works from their own collection, an order, a title
// and a room; they adjust it and build it into the draft. Nothing is saved
// until they save the layout, like every other change in the studio.
import {useMemo,useRef,useState} from 'react';
import {buildCuration,capacity,fits,split,themeIdeas,whereHung,type Curation} from './curate';
import {galleryDesign,referenceIds,type GalleryTemplate} from './galleryDesign';
import type {Catalog,WorkId} from './collection';
import type {Layout} from './exhibition';
import type {GalleryRoom} from './building';
import {AiButton} from '@/components/ui/ai-button';
import {AiBadge} from '@/components/ui/ai-badge';
import {AiThinking} from '@/components/ui/ai-thinking';
import {PromptComposer} from '@/components/ui/prompt-composer';
import {SuggestedPrompts} from '@/components/ui/suggested-prompts';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Field,FieldError,FieldGroup,FieldLabel} from '@/components/ui/field';
import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '@/components/ui/collapsible';
import {Icon} from '@/components/ui/icon';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle,DialogTrigger} from '@/components/ui/dialog';

export function CurateDialog({layout,collection,onBuild}:{
  layout:Layout;collection:Catalog;onBuild:(next:Layout,room:GalleryRoom)=>void;
}){
  const [open,setOpen]=useState(false);
  const [theme,setTheme]=useState('');
  const [working,setWorking]=useState(false);
  const [error,setError]=useState('');
  const [proposal,setProposal]=useState<Curation|null>(null);
  const [title,setTitle]=useState('');
  const [blurb,setBlurb]=useState('');
  const [template,setTemplate]=useState<GalleryTemplate>('paintings');
  /** The works in the exhibition, in order: the AI's picks first, then any added by hand. */
  const [chosen,setChosen]=useState<WorkId[]>([]);
  const [buildError,setBuildError]=useState('');
  const request=useRef<AbortController|null>(null);
  const ideas=useMemo(()=>themeIdeas(collection).map(label=>({label,prompt:`想做一個關於「${label}」的展覽`})),[collection]);
  const hung=useMemo(()=>whereHung(layout),[layout]);

  async function propose(text:string){
    const brief=text.trim();
    if(!brief)return;
    setTheme(brief);setWorking(true);setError('');setBuildError('');
    request.current?.abort();
    const controller=new AbortController();request.current=controller;
    try{
      const response=await fetch('/api/ai/curate',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({theme:brief}),signal:controller.signal});
      const data=await response.json().catch(()=>({ok:false,error:'AI 回覆無法解讀。'}));
      if(!data.ok){setError(data.error||'策展提案失敗，請再試一次。');return;}
      const c=data.curation as Curation;
      if(!c.picks.length){setError('收藏裡沒有符合這個主題的作品，換個描述試試看。');return;}
      setProposal(c);setTitle(c.title);setBlurb(c.blurb);setTemplate(c.template);setChosen(c.picks.map(p=>p.id));
    }catch(e){
      if((e as Error).name!=='AbortError')setError('連線中斷，請再試一次。');
    }finally{
      if(request.current===controller){request.current=null;setWorking(false);}
    }
  }
  function stop(){request.current?.abort();request.current=null;setWorking(false);}
  function toggle(id:WorkId,on:boolean){setChosen(list=>on?[...list.filter(w=>w!==id),id]:list.filter(w=>w!==id));setBuildError('');}
  function build(){
    const built=buildCuration(layout,collection,{title,blurb,template,works:chosen});
    if('error' in built){setBuildError(built.error);return;}
    onBuild(built.layout,built.room);
    setOpen(false);
  }
  function reset(){setProposal(null);setError('');setBuildError('');}

  const reasons=new Map(proposal?.picks.map(p=>[p.id,p.reason]));
  const counts=split(collection,chosen);
  const room=capacity(template);
  const others=Object.values(collection).filter(w=>!chosen.includes(w.id)&&!reasons.has(w.id));
  const row=(id:WorkId,checked:boolean)=>{
    const w=collection[id];
    if(!w)return null;
    const from=hung.get(id);
    return <li key={id}>
      <label className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-accent">
        <Checkbox className="mt-1" checked={checked} onCheckedChange={on=>toggle(id,on===true)} aria-label={'展出「'+w.title+'」'}/>
        {w.image
          ?<img src={w.image} alt="" className="size-12 shrink-0 rounded-sm object-cover"/>
          :<span className="grid size-12 shrink-0 place-content-center rounded-sm bg-muted text-muted-foreground"><Icon name="star"/></span>}
        <span className="grid min-w-0 gap-0.5">
          <span className="font-medium">{w.title}<span className="ml-2 text-sm font-normal text-muted-foreground">{[w.artist,w.date].filter(Boolean).join('・')}</span></span>
          {reasons.get(id)&&<span className="text-sm text-muted-foreground">{reasons.get(id)}</span>}
          {from&&checked&&<span className="text-xs text-muted-foreground">目前在「{from}」，建立後會移到這個展覽</span>}
        </span>
      </label>
    </li>;
  };

  return <Dialog open={open} onOpenChange={next=>{setOpen(next);if(!next)stop();}}>
    <DialogTrigger render={<AiButton variant="outline"/>}>AI 策展</DialogTrigger>
    <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-thread">
      <DialogHeader>
        <DialogTitle>AI 策展</DialogTitle>
        <DialogDescription>描述你想要的展覽，AI 會從你的收藏中挑選作品、安排順序與展廳。建立後加入草稿，儲存配置才會正式展出。</DialogDescription>
      </DialogHeader>

      {!proposal&&<div className="flex flex-col gap-4">
        <PromptComposer size="sm" label="想要的展覽主題" placeholder="例如：想看畫家怎麼描繪光線和水面，從印象派開始"
          value={theme} onValueChange={setTheme} onSubmit={propose} onStop={stop}
          status={working?'working':error?'error':'idle'} error={error||undefined} autoFocus/>
        {working
          ?<AiThinking status="working" label="策展中" activity="正在從收藏中挑選作品"/>
          :<SuggestedPrompts label="主題靈感" suggestions={ideas} onPick={setTheme}/>}
      </div>}

      {proposal&&<div className="flex flex-col gap-6">
        {working&&<AiThinking status="working" label="重新策展中" activity="正在從收藏中挑選作品"/>}
        {error&&!working&&<FieldError>{error}</FieldError>}
        <div className="flex items-center justify-between gap-2">
          <AiBadge>AI 提案</AiBadge>
          <Button variant="ghost" size="sm" onClick={reset}><Icon name="arrow_back"/>換個主題</Button>
        </div>
        <FieldGroup className="grid gap-3">
          <Field>
            <FieldLabel htmlFor="curate-title">展覽名稱</FieldLabel>
            <Input id="curate-title" value={title} maxLength={40} onChange={e=>setTitle(e.target.value)}/>
          </Field>
          <Field>
            <FieldLabel htmlFor="curate-blurb">入口介紹</FieldLabel>
            <Textarea id="curate-blurb" value={blurb} maxLength={80} rows={2} onChange={e=>setBlurb(e.target.value)}/>
          </Field>
        </FieldGroup>

        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-2 font-medium">展廳</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {referenceIds.map(id=>{
              const d=galleryDesign(id),c=capacity(id),ok=fits(id,counts.flats.length,counts.objects.length);
              return <label key={id} className={'relative overflow-hidden rounded-md border bg-background focus-within:outline-2 focus-within:outline-ring '
                +(id===template?'border-ring ring-1 ring-ring ':'border-border ')+(ok?'cursor-pointer':'cursor-not-allowed opacity-disabled')}>
                <input className="sr-only" type="radio" name="curate-template" value={id} checked={id===template} disabled={!ok} onChange={()=>{setTemplate(id);setBuildError('');}}/>
                <img className="aspect-[1.85] w-full object-cover" src={'/galleries/templates/'+d.model+'.webp'} alt=""/>
                <span className="grid px-2 py-1.5 text-sm">{d.name}<span className="text-xs text-muted-foreground">{c.walls} 面牆・{c.stands} 個展台</span></span>
              </label>;
            })}
          </div>
        </fieldset>

        <section className="flex flex-col gap-2">
          <h3 className="text-base">展出作品
            <span className="ml-2 font-sans text-sm text-muted-foreground">平面 {counts.flats.length}/{room.walls}・立體 {counts.objects.length}/{room.stands}，依參觀順序排列</span></h3>
          <ol className="m-0 grid list-none gap-1 p-0">
            {chosen.map(id=>row(id,true))}
            {proposal.picks.filter(p=>!chosen.includes(p.id)).map(p=>row(p.id,false))}
          </ol>
          {others.length>0&&<Collapsible>
            <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="self-start"/>}><Icon name="add"/>加入其他收藏（{others.length}）</CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="m-0 grid list-none gap-1 p-0">{others.map(w=>row(w.id,false))}</ul>
            </CollapsibleContent>
          </Collapsible>}
        </section>
        {buildError&&<FieldError>{buildError}</FieldError>}
      </div>}

      {proposal&&<DialogFooter>
        <Button variant="outline" disabled={working} onClick={()=>propose(theme)}><Icon name="refresh"/>重新提案</Button>
        <Button onClick={build} disabled={!chosen.length||!fits(template,counts.flats.length,counts.objects.length)}>建立展廳</Button>
      </DialogFooter>}
    </DialogContent>
  </Dialog>;
}
