'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import {AddToMuseum} from './AddToMuseum';
import Icon from './Icon';
import {Button} from '@/components/ui/button';
import {Icon as QIcon} from '@/components/ui/icon';
import {Card,CardContent,CardDescription,CardHeader,CardTitle,CardAction} from '@/components/ui/card';
import {Item,ItemActions,ItemContent,ItemDescription,ItemGroup,ItemMedia,ItemTitle} from '@/components/ui/item';
import {Field,FieldDescription,FieldGroup,FieldLabel} from '@/components/ui/field';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Slider} from '@/components/ui/slider';
import {Checkbox} from '@/components/ui/checkbox';
import {Textarea} from '@/components/ui/textarea';
import {ToggleGroup,ToggleGroupItem} from '@/components/ui/toggle-group';
import {Alert,AlertAction,AlertDescription} from '@/components/ui/alert';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle,AlertDialogTrigger} from '@/components/ui/alert-dialog';
import {Breadcrumb,BreadcrumbItem,BreadcrumbLink,BreadcrumbList,BreadcrumbPage,BreadcrumbSeparator} from '@/components/ui/breadcrumb';
import SiteHeader from './SiteHeader';
import WorkEditor from './WorkEditor';
import { isFlat, type WorkId } from './collection';
import { compatible, makeStop, paintingWidth, place, getSlots, withPlacements, withoutRoom, worksShown,
  type Frame, type Layout, type Placement, type SlotId, type Snapshot } from './exhibition';
import { destinations, type Destination } from './building';
import type { Jump, Movement } from './Viewer';
import { SceneBoundary } from './SceneBoundary';

const Viewer = dynamic(()=>import('./Viewer'),{ssr:false});
const ignore = () => {};
const frames: Record<Frame,string> = {wood:'木框', dark:'深色框', none:'無框'};

export default function Curator({initial}:{initial:Snapshot}) {
  const [saved,setSaved] = useState(initial);
  const [draft,setDraft] = useState(initial.layout);
  const [collection,setCollection]=useState(initial.collection);
  const slots=useMemo(()=>getSlots(draft.rooms,draft.placements),[draft.rooms,draft.placements]);
  const slotIds=Object.keys(slots);
  const [selected,setSelected] = useState<WorkId>('seurat');
  const [focus,setFocus] = useState(false);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');
  const [conflict,setConflict] = useState(false);
  const [sceneError,setSceneError] = useState(false);
  const [ready,setReady] = useState(false);
  const pad = useRef(new Set<Movement>());
  // The galleries are detached spaces hundreds of metres apart, so the preview
  // needs a way between them: without it the studio could only ever edit the
  // one room it happened to open in.
  const [jump,setJump] = useState<Jump|null>(null);
  const [visiting,setVisiting] = useState<string|null>(null);
  const rooms = useMemo(()=>destinations(draft.rooms).filter(d=>d.id!=='hall'),[draft.rooms]);
  const here = visiting ?? rooms.find(d=>d.ready!==false)?.id ?? null;
  function visit(room:Destination){
    setJump(j=>({at:room.at,yaw:room.yaw,n:(j?.n??0)+1}));
    setVisiting(room.id);setFocus(false);
  }
  const hereRoom = draft.rooms.find(r=>r.id===here);
  const [confirming,setConfirming] = useState(false);
  const hereShown = hereRoom ? worksShown(draft,collection,hereRoom).length : 0;
  /** Take a gallery out of the draft. Nothing is lost until the draft is saved. */
  function remove(id:string) {
    const room=draft.rooms.find(r=>r.id===id);
    if(!room)return;
    const taken=worksShown(draft,collection,room).length;
    const next=withoutRoom(draft,id);
    change(next);
    setFocus(false);setVisiting(null);
    const elsewhere=destinations(next.rooms).find(d=>d.id!=='hall'&&d.ready!==false);
    if(elsewhere)visit(elsewhere);
    setMessage('「'+room.name+'」已從草稿刪除'+(taken?'，展出的 '+taken+' 件作品已撤回收藏庫':'')+'。按「儲存配置」後才會生效。');
  }
  const dirty = JSON.stringify(saved.layout) !== JSON.stringify(draft);
  const item = draft.placements.find(p=>p.work===selected);
  const work = collection[selected];
  const isPainting = isFlat(work);
  const activeStop = focus && item ? slots[item.slot] : null;
  const cameraStop = useRef<ReturnType<typeof makeStop>|null>(null);
  if (activeStop && item) {
    if (cameraStop.current?.target !== activeStop.center)
      cameraStop.current = makeStop(item,slots);
  } else cameraStop.current = null;

  useEffect(()=>{
    if (!dirty) return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);

  function change(next:Layout) {
    setDraft(next);
    if (!conflict) setMessage('');
  }
  function assign(slot:SlotId) {
    if (!compatible(selected,slot,collection,slots)) {setMessage(isPainting?'請選擇牆面展位。':'請選擇雕塑展示台。');return;}
    const occupant = draft.placements.find(p=>p.slot===slot);
    if (occupant && occupant.work!==selected) {setMessage('此展位已有作品，請先將它移位或撤下。');return;}
    if (item?.slot === slot) {setFocus(true);return;}
    const next = item ? {...item,slot} : place(selected,slot);
    change(withPlacements(draft,[...draft.placements.filter(p=>p.work!==selected),next]));
    setFocus(true);
  }
  function update(settings:Partial<Pick<Placement,'scale'|'angle'|'frame'|'note'>>) {
    change({...draft,placements:draft.placements.map(p=>p.work===selected?{...p,...settings}:p)});
  }
  function moveStop(index:number,offset:number) {
    const tour = [...draft.tour];
    [tour[index],tour[index+offset]] = [tour[index+offset],tour[index]];
    change({...draft,tour});
  }
  async function save() {
    if(saving||!dirty) return;
    setSaving(true);setMessage('');
    try {
      const response = await fetch('/api/exhibition',{method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({revision:saved.revision,layout:draft})});
      if(!response.ok) {
        setConflict(response.status===409);
        const body=await response.json().catch(()=>null);
        throw new Error(body?.error || '儲存失敗，草稿仍然保留。');
      }
      setSaved(await response.json());setConflict(false);setMessage('配置與導覽順序已儲存。');
    } catch(error) {
      setMessage(error instanceof Error?error.message:'連線失敗，請再試一次。');
    } finally {setSaving(false);}
  }
  // Built from Quill: page-header (breadcrumb, title, actions), three cards
  // (collection · preview · settings), item rows for the works and the tour,
  // a toggle-group for the rooms, and field / native-select / slider /
  // checkbox for a placement. Quill marks the one selected item with `ring`.
  return <div className="quill museo-page min-h-screen text-foreground">
    <SiteHeader current="curate"/>
    <main className="mx-auto flex w-[min(1570px,95%)] flex-col gap-6 py-8">
      <div className="flex flex-col gap-3">
        <Breadcrumb><BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="/">My Museo</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator/>
          <BreadcrumbItem><BreadcrumbPage>布展工作室</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList></Breadcrumb>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="fraunces-text m-0 font-heading text-3xl">布展工作室</h1>
            <p className="m-0 text-sm text-muted-foreground">挑選作品、指定展位、排好導覽順序；儲存後，展廳就照這份配置開放。</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground" role="status">{dirty?'有未儲存的變更':'已儲存'}</span>
            <AddToMuseum rooms={draft.rooms} collection={collection} onRoom={room=>{
              const updated=[...draft.rooms,room];
              change({...draft,rooms:updated});visit(destinations(updated).find(d=>d.id===room.id)!);setMessage('「'+room.name+'」已加入草稿，可以開始布展。');
            }}/>
            <Button variant="outline" render={<a href="/"/>} nativeButton={false}><QIcon name="visibility"/>參觀展廳</Button>
            <Button onClick={save} disabled={!dirty||saving||conflict}><QIcon name="save"/>{saving?'儲存中…':'儲存配置'}</Button>
          </div>
        </div>
      </div>

      {(message||conflict)&&<Alert variant={conflict?'destructive':'default'} role="status">
        <QIcon name={conflict?'warning':'info'}/>
        <AlertDescription>{message}</AlertDescription>
        {conflict&&<AlertAction><Button size="sm" variant="outline" onClick={()=>location.reload()}>重新載入最新版</Button></AlertAction>}
      </Alert>}

      <div className="grid gap-4 lg:grid-cols-[minmax(250px,320px)_1fr_minmax(280px,360px)]">
        <Card className="lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
          <CardHeader><CardTitle>收藏庫</CardTitle><CardDescription>選擇作品，再指定展位。</CardDescription></CardHeader>
          <CardContent className="flex flex-col gap-6">
            <ItemGroup>
              {Object.values(collection).map(w=>{
                const placement=draft.placements.find(p=>p.work===w.id);
                return <Item key={w.id} size="sm" variant={selected===w.id?'outline':'default'}
                  render={<button type="button" aria-pressed={selected===w.id}/>}
                  className={'cursor-pointer text-left hover:bg-muted '+(selected===w.id?'border-ring bg-muted/50':'')}
                  onClick={()=>{setSelected(w.id);if(!conflict)setMessage('');}}>
                  <ItemMedia variant="image">
                    {w.image?<img src={w.image} alt=""/>:<span className="grid size-full place-items-center bg-muted text-muted-foreground"><Icon name="cube"/></span>}
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="line-clamp-1">{w.title}</ItemTitle>
                    <ItemDescription className="line-clamp-1">{placement?slots[placement.slot].name:'未展出'}</ItemDescription>
                  </ItemContent>
                </Item>;
              })}
            </ItemGroup>
            <div className="flex flex-col gap-2">
              <h3 className="m-0 font-heading text-base">導覽順序</h3>
              {draft.tour.length===0&&<p className="m-0 text-sm text-muted-foreground">選取已展出作品，勾選「列入導覽」。</p>}
              <ItemGroup>{draft.tour.map((stop,i)=><Item key={stop.work} size="xs" variant="muted">
                <ItemMedia className="font-heading tabular-nums text-muted-foreground">{i+1}</ItemMedia>
                <ItemContent><ItemTitle className="line-clamp-1">{collection[stop.work].title}</ItemTitle></ItemContent>
                <ItemActions>
                  <Button size="icon-xs" variant="ghost" aria-label={'提前'+collection[stop.work].title} disabled={i===0} onClick={()=>moveStop(i,-1)}><QIcon name="arrow_upward"/></Button>
                  <Button size="icon-xs" variant="ghost" aria-label={'延後'+collection[stop.work].title} disabled={i===draft.tour.length-1} onClick={()=>moveStop(i,1)}><QIcon name="arrow_downward"/></Button>
                </ItemActions>
              </Item>)}</ItemGroup>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 max-lg:order-first">
          <CardHeader>
            <CardTitle>展間預覽</CardTitle>
            <CardDescription>先選展間，再點牆上的「＋」或用右側選單指定展位。上下鍵行走，左右鍵轉向，拖曳環視。</CardDescription>
            <CardAction><Button variant="ghost" size="sm" disabled={!item} onClick={()=>setFocus(!focus)}>
              <QIcon name={focus?'arrow_back':'search'}/>{focus?'返回全景':'近看所選展品'}</Button></CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <ToggleGroup variant="outline" size="sm" className="flex-wrap" value={here?[here]:[]}
              onValueChange={v=>{const room=rooms.find(r=>r.id===v[0]);if(room)visit(room);}}>
              {rooms.map(room=><ToggleGroupItem key={room.id} value={room.id} disabled={room.ready===false}
                title={room.ready===false?'這個分類還沒有建成展間':room.blurb}>
                {room.name}{room.ready===false&&<span className="text-muted-foreground"> · 尚未建置</span>}</ToggleGroupItem>)}
            </ToggleGroup>
            {hereRoom&&<AlertDialog open={confirming} onOpenChange={setConfirming}>
              <AlertDialogTrigger render={<Button variant="destructive" size="sm" className="self-start"/>}>
                <QIcon name="delete"/>刪除「{hereRoom.name}」</AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>刪除「{hereRoom.name}」？</AlertDialogTitle>
                  <AlertDialogDescription>
                    {hereShown?`裡面展出的 ${hereShown} 件作品會撤回收藏庫，作品本身不會被刪除。`:'這個展廳目前沒有展出作品。'}
                    大廳裡通往它的拱門也會一併移除。按「儲存配置」之前，都還可以重新載入頁面復原。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>保留展廳</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={()=>{setConfirming(false);remove(hereRoom.id);}}>刪除展廳</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>}
            <div className="relative aspect-[16/10] overflow-hidden rounded-lg border border-border bg-muted">
              {rooms.length>0?<SceneBoundary onError={()=>setSceneError(true)}><Viewer collection={collection} layout={draft} onSlot={assign} station={cameraStop.current} paused={false} reset={0}
                pad={pad} jump={jump} onPose={ignore} onWork={ignore} onReady={()=>setReady(true)}/></SceneBoundary>:<div className="grid h-full place-items-center text-muted-foreground">從「增設展廳」挑選第一個空間模板。</div>}
              {rooms.length>0&&(!ready||sceneError)&&<div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">{sceneError?'3D 預覽無法載入，仍可使用展位選單。':'正在開啟 3D 展廳…'}</div>}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
          <CardHeader>
            <CardDescription>展品設定</CardDescription>
            <CardTitle className="font-heading text-xl">{work.title}</CardTitle>
            {work.original&&<CardAction><Button variant="link" size="sm" render={<a href={work.original} target="_blank" rel="noreferrer"/>} nativeButton={false}>收藏原圖<QIcon name="open_in_new"/></Button></CardAction>}
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <WorkEditor work={work} onSaved={next=>{setCollection(all=>({...all,[next.id]:next}));setMessage('「'+next.title+'」的資料已更新。');}}/>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="placement-slot">展位</FieldLabel>
                <NativeSelect id="placement-slot" className="w-full" value={item?.slot??''} onChange={e=>assign(e.target.value as SlotId)}>
                  <NativeSelectOption value="" disabled>選擇展位</NativeSelectOption>
                  {slotIds.filter(id=>compatible(selected,id,collection,slots)).map(id=>{
                    const occupant=draft.placements.find(p=>p.slot===id && p.work!==selected);
                    return <NativeSelectOption key={id} value={id} disabled={!!occupant}>{slots[id].name}{occupant?'（已使用）':''}</NativeSelectOption>;
                  })}
                </NativeSelect>
                {!item&&<FieldDescription>指定展位後，即可調整展示設定。</FieldDescription>}
              </Field>
              {item&&<>
                <Field>
                  <div className="flex items-center justify-between"><FieldLabel>展示尺寸</FieldLabel><output className="text-sm tabular-nums text-muted-foreground">{Math.round(item.scale*100)}%</output></div>
                  <Slider min={50} max={150} step={1} value={[Math.round(item.scale*100)]} aria-label="展示尺寸"
                    onValueChange={v=>update({scale:(Array.isArray(v)?v[0]:v)/100})}/>
                  <FieldDescription>{isPainting?`寬 ${paintingWidth(item,work,slots[item.slot].template).toFixed(2)} × 高 ${(paintingWidth(item,work,slots[item.slot].template)/work.aspect!).toFixed(2)} 公尺`:'顯示尺寸為示意'}</FieldDescription>
                </Field>
                <Field>
                  <div className="flex items-center justify-between"><FieldLabel>{isPainting?'畫面傾角':'雕塑朝向'}</FieldLabel><output className="text-sm tabular-nums text-muted-foreground">{item.angle}°</output></div>
                  <Slider min={isPainting?-12:-180} max={isPainting?12:180} step={1} value={[item.angle]} aria-label={isPainting?'畫面傾角':'雕塑朝向'}
                    onValueChange={v=>update({angle:Array.isArray(v)?v[0]:v})}/>
                </Field>
                {isPainting&&<Field>
                  <FieldLabel htmlFor="placement-frame">畫框</FieldLabel>
                  <NativeSelect id="placement-frame" className="w-full" value={item.frame} onChange={e=>update({frame:e.target.value as Frame})}>
                    {Object.entries(frames).map(([key,label])=><NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
                  </NativeSelect>
                </Field>}
                <Field>
                  <FieldLabel htmlFor="placement-note">本展說明</FieldLabel>
                  <Textarea id="placement-note" rows={3} maxLength={1000} value={item.note} placeholder="寫下這件作品在本展的看點" onChange={e=>update({note:e.target.value})}/>
                </Field>
                <Field orientation="horizontal">
                  <Checkbox id="placement-tour" checked={draft.tour.some(s=>s.work===selected)}
                    onCheckedChange={checked=>change({...draft,tour:checked?[...draft.tour,makeStop(item,slots)]:draft.tour.filter(s=>s.work!==selected)})}/>
                  <FieldLabel htmlFor="placement-tour" className="font-normal">列入導覽</FieldLabel>
                </Field>
                <Button variant="destructive" className="self-start" onClick={()=>{change(withPlacements(draft,draft.placements.filter(p=>p.work!==selected)));setFocus(false);}}>
                  <QIcon name="remove"/>從展廳撤下</Button>
              </>}
            </FieldGroup>
          </CardContent>
        </Card>
      </div>
    </main>
  </div>;
}
