'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import {AddToMuseum} from './AddToMuseum';
import Icon from './Icon';
import Logo from './Logo';
import { isFlat, type WorkId } from './collection';
import { compatible, makeStop, paintingWidth, place, getSlots, withPlacements,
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
  const slots=useMemo(()=>getSlots(draft.rooms),[draft.rooms]);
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
  return <div className="studio">
    <header><div className="header-inner"><a className="brand" href="/"><span className="brand-mark"><Logo size={24}/></span>My Museo</a>
      <nav aria-label="展覽導覽"><a className="nav-item" href="/">展廳漫遊</a><span className="nav-item selected">布展工作室</span></nav>
    </div></header>
    <main><section className="studio-heading"><div><div className="eyebrow">My Museo · 光與形之間</div><h1>布展工作室</h1></div>
      <div className="studio-actions"><span>{dirty?'有未儲存的變更':'已儲存'}</span><button className="tour-start" onClick={save} disabled={!dirty||saving||conflict}>{saving?'儲存中…':'儲存配置'}</button><a className="outline" href="/">參觀展廳</a></div></section>
    <AddToMuseum rooms={draft.rooms} collection={collection} onWork={work=>{
      setCollection(all=>({...all,[work.id]:work}));setSelected(work.id);setFocus(false);setMessage('作品已加入收藏庫，請選擇展位。');
    }} onRoom={room=>{
      change({...draft,rooms:[...draft.rooms,room]});setMessage(room.floor+'F「'+room.name+'」已加入草稿，可以開始布展。');
    }}/>
    <div className="studio-message" role="status">{message}{conflict&&<button className="text-link" onClick={()=>location.reload()}>重新載入最新版</button>}</div>
    <div className="workspace">
      <aside className="library"><h2>收藏庫</h2><p>選擇作品，再指定展位。</p>
        {Object.values(collection).map(w=>{
          const placement=draft.placements.find(p=>p.work===w.id);
          return <button className="library-work" key={w.id} aria-pressed={selected===w.id} onClick={()=>{setSelected(w.id);if(!conflict)setMessage('');}}>
            {w.image?<img src={w.image} alt=""/>:<span className="sculpture-icon"><Icon name="cube"/></span>}
            <span><strong>{w.title}</strong><small>{placement?slots[placement.slot].name:'未展出'}</small></span>
          </button>;
        })}
        <div className="tour-list"><h2>導覽順序</h2>
          {draft.tour.length===0&&<p>選取已展出作品，勾選「列入導覽」。</p>}
          <ol>{draft.tour.map((stop,i)=><li key={stop.work}><span>{collection[stop.work].title}</span><div>
            <button aria-label={'提前'+collection[stop.work].title} disabled={i===0} onClick={()=>moveStop(i,-1)}>↑</button>
            <button aria-label={'延後'+collection[stop.work].title} disabled={i===draft.tour.length-1} onClick={()=>moveStop(i,1)}>↓</button></div></li>)}</ol>
        </div>
      </aside>
      <section className="studio-preview"><div className="preview-heading"><h2>展間預覽</h2>
        <button className="text-link" disabled={!item} onClick={()=>setFocus(!focus)}>{focus?'返回全景':'近看所選展品'}</button></div>
        <div className="preview-rooms">{rooms.map(room=>
          <button key={room.id} aria-pressed={here===room.id} disabled={room.ready===false}
            title={room.ready===false?'這個分類還沒有建成展間':room.blurb} onClick={()=>visit(room)}>
            {room.name}{room.ready===false&&<small> · 尚未建置</small>}</button>)}
        </div>
        <div className="preview-canvas"><SceneBoundary onError={()=>setSceneError(true)}><Viewer collection={collection} layout={draft} onSlot={assign} station={cameraStop.current} paused={false} reset={0}
          pad={pad} jump={jump} onPose={ignore} onWork={ignore} onReady={()=>setReady(true)}/></SceneBoundary>
          {(!ready||sceneError)&&<div className="scene-loading">{sceneError?'3D 預覽無法載入，仍可使用展位選單。':'正在開啟 3D 展廳…'}</div>}
        </div><p className="preview-tip">先選展間，再點牆上的「＋」或用右側選單指定展位。上下鍵行走，左右鍵轉向，拖曳環視。</p>
      </section>
      <aside className="inspector"><h2>展品設定</h2><h3>{work.title}</h3>{work.original&&<a className="text-link" href={work.original} target="_blank" rel="noreferrer">查看收藏原圖</a>}
        <label>展位<select value={item?.slot??''} onChange={e=>assign(e.target.value as SlotId)}>
          <option value="" disabled>選擇展位</option>{slotIds.filter(id=>compatible(selected,id,collection,slots)).map(id=>{
            const occupant=draft.placements.find(p=>p.slot===id && p.work!==selected);
            return <option key={id} value={id} disabled={!!occupant}>{slots[id].name}{occupant?'（已使用）':''}</option>;
          })}</select></label>
        {item?<><label>展示尺寸 <output>{Math.round(item.scale*100)}%</output>
          <input type="range" min="50" max="150" step="1" value={Math.round(item.scale*100)} onChange={e=>update({scale:Number(e.target.value)/100})}/></label>
          <small>{isPainting?`寬 ${paintingWidth(item,work).toFixed(2)} × 高 ${(paintingWidth(item,work)/work.aspect!).toFixed(2)} 公尺`:'顯示尺寸為示意'}</small>
          <label>{isPainting?'畫面傾角':'雕塑朝向'} <output>{item.angle}°</output>
            <input type="range" min={isPainting?-12:-180} max={isPainting?12:180} step="1" value={item.angle} onChange={e=>update({angle:Number(e.target.value)})}/></label>
          {isPainting&&<label>畫框<select value={item.frame} onChange={e=>update({frame:e.target.value as Frame})}>
            {Object.entries(frames).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
          <label>本展說明<textarea rows={3} maxLength={1000} value={item.note} placeholder="寫下這件作品在本展的看點" onChange={e=>update({note:e.target.value})}/></label>
          <label className="check"><input type="checkbox" checked={draft.tour.some(s=>s.work===selected)} onChange={e=>change({...draft,tour:e.target.checked?[...draft.tour,makeStop(item,slots)]:draft.tour.filter(s=>s.work!==selected)})}/>列入導覽</label>
          <button className="remove" onClick={()=>{change(withPlacements(draft,draft.placements.filter(p=>p.work!==selected)));setFocus(false);}}>從展廳撤下</button>
        </>:<p>指定展位後，即可調整展示設定。</p>}
      </aside>
    </div></main>
  </div>;
}
