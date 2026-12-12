'use client';
// THE RECORD OF ONE WORK, after it is in the collection: its title, date or
// introduction can be corrected here, and the AI can draft an introduction from
// what the record says and what the picture shows. A draft is only a draft
// until the visitor saves it.
//
// Quill: a collapsible (one show/hide region), field + input / textarea for the
// record, ai-button for the one action that calls the AI, ai-badge to say the
// introduction was written by it.
import {useEffect,useState} from 'react';
import type {Work} from './collection';
import OfficialPicture from './OfficialPicture';
import AiModel from './AiModel';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {AiButton} from '@/components/ui/ai-button';
import {AiBadge} from '@/components/ui/ai-badge';
import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '@/components/ui/collapsible';
import {Field,FieldDescription,FieldGroup,FieldLabel} from '@/components/ui/field';

const fields=[['title','作品名稱',160],['artist','作者',120],['date','年代',60],
  ['movement','流派',60],['medium','媒材',120],['museum','博物館',120]] as const;
type Key=typeof fields[number][0]|'description';

export default function WorkEditor({work,onSaved}:{work:Work;onSaved:(work:Work)=>void}){
  const [values,setValues]=useState<Record<Key,string>>(()=>pick(work));
  const [ai,setAi]=useState(Boolean(work.aiIntro));
  const [state,setState]=useState<'idle'|'writing'|'saving'>('idle');
  const [note,setNote]=useState('');
  // The record changed (saved here, or another work selected): show it as it now stands.
  useEffect(()=>{setValues(pick(work));setAi(Boolean(work.aiIntro));},[work]);
  // Only another work clears the note, so「已儲存」survives its own save.
  useEffect(()=>setNote(''),[work.id]);

  const dirty=(Object.keys(values) as Key[]).some(k=>values[k]!==(work[k]??''))||ai!==Boolean(work.aiIntro);

  async function write(){
    setState('writing');setNote('');
    try{
      // The fields as they stand on screen, so a corrected title is used.
      const body=new FormData();
      for(const [k] of fields)body.set(k,values[k]);
      body.set('english',work.english??'');body.set('exhibition',work.exhibition??'');
      const picture=work.image?await fetch(work.image).then(r=>r.ok?r.blob():null).catch(()=>null):null;
      if(picture)body.set('image',picture,'work.jpg');
      const response=await fetch('/api/ai/introduce',{method:'POST',body});
      const data=await response.json().catch(()=>({ok:false}));
      if(data.ok){setValues(v=>({...v,description:data.introduction}));setAi(true);setNote('AI 已草擬介紹，確認後按「儲存作品資料」。');}
      else setNote(data.error||'AI 暫時無法撰寫，請再試一次。');
    }catch{setNote('連線中斷，請再試一次。');}
    finally{setState('idle');}
  }
  async function save(){
    if(!values.title.trim()){setNote('作品名稱不能空白。');return;}
    setState('saving');setNote('');
    try{
      const response=await fetch(`/api/works/${encodeURIComponent(work.id)}`,{method:'PATCH',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,aiIntro:ai&&Boolean(values.description.trim())})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'儲存失敗。');
      onSaved(data as Work);setNote('作品資料已儲存。');
    }catch(e){setNote(e instanceof Error?e.message:'儲存失敗。');}
    finally{setState('idle');}
  }

  return <div className="flex flex-col gap-3">
  <OfficialPicture work={work} onSaved={onSaved}/>
  <AiModel key={work.id} work={work} onSaved={onSaved}/>
  <Collapsible className="rounded-lg border border-border">
    <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left text-sm font-medium hover:bg-muted/50">
      <Icon name="chevron_right" className="size-icon-md transition-transform group-data-[panel-open]:rotate-90"/>
      作品資料與介紹
      {!work.description&&<span className="ml-auto text-xs font-normal text-muted-foreground">尚無介紹</span>}
    </CollapsibleTrigger>
    <CollapsibleContent className="border-t border-border px-4 py-4">
      <FieldGroup>
        <div className="grid grid-cols-2 gap-3">
          {fields.map(([k,label,max])=><Field key={k} className={k==='title'?'col-span-2':''}>
            <FieldLabel htmlFor={'work-'+k}>{label}</FieldLabel>
            <Input id={'work-'+k} value={values[k]} maxLength={max} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))}/>
          </Field>)}
        </div>
        <Field>
          <div className="flex items-center gap-2">
            <FieldLabel htmlFor="work-description">作品介紹</FieldLabel>
            {ai&&values.description&&<AiBadge>AI 草稿</AiBadge>}
          </div>
          <Textarea id="work-description" rows={6} maxLength={2000} value={values.description}
            onChange={e=>setValues(v=>({...v,description:e.target.value}))}/>
          {note&&<FieldDescription role="status">{note}</FieldDescription>}
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AiButton variant="outline" size="sm" onClick={write} disabled={state!=='idle'}>
            {state==='writing'?'AI 正在撰寫…':values.description?'請 AI 重新撰寫':'請 AI 補齊介紹'}</AiButton>
          <Button size="sm" onClick={save} disabled={state!=='idle'||!dirty}>
            <Icon name="save"/>{state==='saving'?'儲存中…':'儲存作品資料'}</Button>
        </div>
      </FieldGroup>
    </CollapsibleContent>
  </Collapsible>
  </div>;
}

function pick(work:Work):Record<Key,string>{
  return {title:work.title??'',artist:work.artist??'',date:work.date??'',movement:work.movement??'',
    medium:work.medium??'',museum:work.museum??'',description:work.description??''};
}
