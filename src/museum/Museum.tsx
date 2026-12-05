'use client';
import dynamic from 'next/dynamic';
import { useCallback,useEffect,useMemo,useRef,useState } from 'react';
import Icon from './Icon';
import Logo from './Logo';
import SiteHeader from './SiteHeader';
import CatalogPanel from './Catalog';
import {Button} from '@/components/ui/button';
import {Icon as QIcon} from '@/components/ui/icon';
import { SceneBoundary } from './SceneBoundary';
import { categories, type Catalog,type WorkId } from './collection';
import type { BoxSpec } from './room';
import { entranceFacts, getSlots, paintingWidth, type Layout } from './exhibition';
import {hall,suites,museumPlan,contains,returnPortals,type Destination,type Suite} from './building';
import {destinations,hallEntry,hallReturn,portals,postcardDesk} from './petalHall';
import type {PostcardDraft} from './postcard';
import type {Jump,Movement,Pose} from './Viewer';

const Viewer=dynamic(()=>import('./Viewer'),{ssr:false});
const PostcardStudio=dynamic(()=>import('./PostcardStudio').then(m=>m.PostcardStudio),{ssr:false});
const Focus=dynamic(()=>import('./Focus'),{ssr:false});
type Panel='help'|'catalog'|'map'|'exit'|WorkId|null;
// Two plans, because the museum is two kinds of place. Inside a gallery it is
// the room you are standing in. Everywhere else it is the hall: a disc with its
// screens drawn as the arcs they are, and the doorways as the gaps in them.
// Neither tries to draw the galleries themselves — they are detached spaces
// kilometres apart, and a plan that contained them all would show nothing.
function Floorplan({pose,layout,collection,here}:{pose:Pose;layout:Layout;collection:Catalog;here?:Suite}){
  const marker=<g transform={'translate('+pose.x+' '+pose.z+') rotate('+(-pose.yaw*180/Math.PI)+')'}>
    <path d="M0 -1.25 .58 -.02H-.58Z" fill="#ad4830"/>
    <circle r=".35" fill="#ad4830" stroke="white" strokeWidth=".12"/></g>;
  if(here){
    const slots=getSlots(layout.rooms,layout.placements), plan=museumPlan(layout.rooms), pad=1.8;
    const near=(b:BoxSpec)=>contains({minX:here.minX-1,maxX:here.maxX+1,minZ:here.minZ-1,maxZ:here.maxZ+1},b.center[0],b.center[2]);
    return <svg className="plan" role="img" aria-label={here.name+' 平面圖'}
      viewBox={[here.minX-pad,here.minZ-pad,here.maxX-here.minX+pad*2,here.maxZ-here.minZ+pad*2].join(' ')}>
      {here.design.model==='oval'?<ellipse cx={(here.minX+here.maxX)/2} cy={(here.minZ+here.maxZ)/2} rx={here.design.width/2} ry={here.design.depth/2} fill="#e8e1d3" stroke="#696456" strokeWidth=".18"/>:<rect x={here.minX} y={here.minZ} width={here.maxX-here.minX} height={here.maxZ-here.minZ} fill="#e8e1d3"/>}
      {here.design.fixtures.map((f,i)=><rect key={f.kind+i} x={(here.minX+here.maxX-f.w)/2+f.x} y={(here.minZ+here.maxZ-f.d)/2+f.z} width={f.w} height={f.d} rx=".16" fill="#bbae97"/>)}
      {here.design.model!=='oval'&&plan.walls.filter(b=>near(b)&&b.center[1]-b.size[1]/2<1.2).map(({center:[x,,z],size:[w,,d]},i)=>
        <rect key={i} x={x-w/2} y={z-d/2} width={w} height={d} fill="#696456"/>)}
      {layout.placements.filter(p=>slots[p.slot].kind==='wall'&&contains(here,slots[p.slot].center[0],slots[p.slot].center[2])).map(p=>{
        const s=slots[p.slot],half=paintingWidth(p,collection[p.work],s.template)/2,[x,,z]=s.center;
        const dx=Math.cos(s.yaw)*half,dz=-Math.sin(s.yaw)*half;
        return <line key={p.work} x1={x-dx} y1={z-dz} x2={x+dx} y2={z+dz} stroke="#9d4a33" strokeWidth=".2"/>;
      })}
      <text x={(here.minX+here.maxX)/2} y={here.minZ-.5}>{here.name}</text>
      {marker}
    </svg>;
  }
  return <svg className="plan" role="img" aria-label="花瓣拱廳平面圖" viewBox={[-15,hall.cz-25,30,57].join(' ')}>
    <g transform={'translate('+hall.cx+' '+hall.cz+')'}>
      <path d="M-3 29H3V15Q8.8 14 8.8 10.8V-10.8Q8.5 -14 5.8 -14.6V-21.65H-2.5V-14.8Q-8.8 -14 -8.8 -10.8V10.8Q-8.8 14 -3 15Z" fill="#e8e1d3" stroke="#756953" strokeWidth=".28"/>
      <path d="M-4.94 8.46C-5 7 -6.9 6.1 -6.93 4.36S-5.49 1.28 -5.66 -.28S-7.05 -3.09 -7.05 -4.64" fill="none" stroke="#bfa985" strokeWidth="1.6"/>
      <circle cx="-.25" cy=".88" r="1.65" fill="#cabda7"/><circle cx="1.65" cy="-18.795" r=".97" fill="#bfa985"/>
    </g>
    <rect x={postcardDesk.x-1} y={postcardDesk.z-.48} width="2" height=".96" fill="#486455"><title>明信片工作台</title></rect>
    {portals(layout.rooms).map(d=><circle key={d.id} cx={d.x} cy={d.z} r=".5" fill={d.open?'#9d4a33':'#b0a998'}><title>{d.name}</title></circle>)}
    {marker}
  </svg>;
}
export default function Museum({layout,collection,startInside=false,intro=false}:{
  layout:Layout; collection:Catalog; startInside?:boolean;
  /** Play the opening shot. The hall is the front door, so this is the first
      thing a visit sees; coming back from a gallery it does not run again. */
  intro?:boolean;
}){
  const slots=useMemo(()=>getSlots(layout.rooms,layout.placements),[layout.rooms,layout.placements]);
  const tour=layout.tour;
  const exhibited=Object.values(collection).filter(w=>layout.placements.some(p=>p.work===w.id));
  const [entered,setEntered]=useState(startInside);
  const [panel,setPanel]=useState<Panel>(null),[station,setStation]=useState<number|null>(null);
  // Other pages link to the catalog as /?view=catalog: it is a panel here,
  // not a page of its own, so arriving with that asks for it to be opened.
  useEffect(()=>{
    const view=new URLSearchParams(window.location.search).get('view');
    if(view==='catalog'||view==='postcard')setPanel(view);
  },[]);
  const [ready,setReady]=useState(false),[error,setError]=useState(false),[atEntrance,setAtEntrance]=useState(false);
  const [fullscreen,setFullscreen]=useState(false),[screenNote,setScreenNote]=useState(''),[reset,setReset]=useState(0);
  const postcardMemory=useRef<PostcardDraft|null>(null);
  const openDesk=useCallback(()=>{setEntered(true);setFromCatalog(false);setPanel('postcard');},[]);
  const [fromCatalog,setFromCatalog]=useState(false);
  // The opening owns the screen until it hands over: no chrome, no walking,
  // and one way out of it.
  // Anyone who has asked for less motion gets the room, not the shot: the
  // opening is a camera move from end to end, so there is nothing in it to
  // soften — it is simply not played.
  const [play]=useState(()=>intro&&!(typeof window!=='undefined'&&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  const [live,setLive]=useState(!play);
  const [skip,setSkip]=useState(0);
  const opened=useCallback(()=>setLive(true),[]);
  // A work opens in the floating focus space; everything else is a sheet.
  const work=panel&&panel in collection?collection[panel as WorkId]:null;
  const sheet=panel&&!work?panel:null;
  const [pose,setPose]=useState<Pose>(()=>{
    const [x,,z]=hallEntry;return {x,y:0,z,yaw:0};
  });
  // The catalogue is divided the way the visitor collected the works — by the
  // museum and exhibition they saw them at — not by which 3D room they hang in.
  const shown=useMemo(()=>{
    const onShow=new Set(layout.placements.map(p=>p.work));
    return categories(collection).flatMap(group=>{
      const works=group.works.filter(w=>onShow.has(w.id));
      return works.length?[{...group,works}]:[];
    });
  },[collection,layout]);
  const currentRoom=suites(layout.rooms).find(g=>contains(g,pose.x,pose.z));
  const inHall=!currentRoom;
  const nearDesk=inHall&&pose.y<1&&Math.hypot(pose.x-postcardDesk.x,pose.z-postcardDesk.z)<3;
  // The fixed viewing points of the room you are in: one in front of every
  // work hanging in it, in the order they are hung. The reference's "explore
  // room" control walks these rather than asking anyone to steer.
  const roomStops=useMemo(()=>{
    if(!currentRoom)return [];
    return layout.placements
      .filter(p=>contains(currentRoom,slots[p.slot].center[0],slots[p.slot].center[2]))
      .sort((a,b)=>a.slot.localeCompare(b.slot))
      .map(p=>({work:p.work,position:slots[p.slot].viewpoint,target:slots[p.slot].center}));
  },[currentRoom,layout.placements,slots]);
  const [viewing,setViewing]=useState<number|null>(null);
  useEffect(()=>{setViewing(null);},[currentRoom?.id]);
  const location=currentRoom?.name??'花瓣拱廳';
  const [jump,setJump]=useState<Jump|null>(null);
  // Travelling is a fade, not a cut: the visitor is told where they are going
  // while the arrival is set up behind the curtain. `moving` blocks a second
  // trip being started from inside the first — the portal test runs on every
  // pose report, and the pose does not change until the jump lands.
  const [transit,setTransit]=useState<{name:string;blurb?:string;out?:boolean}|null>(null);
  // An entrance is approached before it is entered: the camera crosses the
  // floor and arrives in the opening, and only then does the curtain cover
  // the step through the wall into a gallery that is a kilometre away.
  const [approach,setApproach]=useState<{id:string;n:number}|null>(null);
  // Only ever increments: deriving the request number from the state would
  // start again at one after a trip cleared it, and the viewer would take the
  // repeat for the request it had already flown.
  const trips=useRef(0);
  const moving=useRef(false), timers=useRef<number[]>([]);
  useEffect(()=>()=>{timers.current.forEach(clearTimeout);},[]);
  const stops=destinations(layout.rooms);
  // Every entrance described from the collection itself: the name it was given,
  // the first picture behind it and how many works are there. The doorway, the
  // card you get near it and the standing list all read from this one place.
  const facts=useMemo(()=>new Map(layout.rooms.map(room=>
    [room.id,entranceFacts(layout,collection,room)] as const)),[layout,collection]);
  const roomFacts=currentRoom?facts.get(currentRoom.id):undefined;
  const travel=useCallback((d:Destination)=>{
    if(d.ready===false||transit)return;
    moving.current=true;
    setApproach(null);
    setTransit({name:d.name,blurb:d.blurb});
    setPanel(null);setFromCatalog(false);
    timers.current.push(window.setTimeout(()=>{
      setJump(j=>({at:d.at,yaw:d.yaw,n:(j?.n??0)+1}));
      setEntered(true);setAtEntrance(false);setStation(null);
      setTransit(t=>t&&{...t,out:true});
      timers.current.push(window.setTimeout(()=>{
        setTransit(null);moving.current=false;
      },420));
    },300));
  },[transit]);
  /**
   * Going through an arch. From the hall it is a move first and a cut second;
   * from anywhere else — the gallery rail, the floor plan, a return doorway —
   * there is nothing to walk across, so it travels straight away.
   */
  const head=useCallback((id:string,walk:boolean)=>{
    if(moving.current)return;
    const stop=destinations(layout.rooms).find(d=>d.id===id);
    if(!stop||stop.ready===false)return;
    if(!walk){travel(stop);return;}
    moving.current=true;
    setPanel(null);
    setApproach({id,n:++trips.current});
  },[layout.rooms,travel]);
  const arrivedAtDoor=useCallback((id:string)=>{
    moving.current=false;
    const stop=destinations(layout.rooms).find(d=>d.id===id);
    if(stop)travel(stop);
  },[layout.rooms,travel]);
  // Stepping into a portal carries you into that museum or exhibition. The
  // arrival point is deep inside the gallery, so this cannot re-trigger.
  useEffect(()=>{
    if(!entered||panel||atEntrance||station!==null||moving.current)return;
    const stops=destinations(layout.rooms);
    for(const p of portals(layout.rooms)){
      if(!p.open||Math.abs(pose.y-p.base)>1||Math.hypot(pose.x-p.x,pose.z-p.z)>(p.floor===2?1:2.1))continue;
      if(stops.some(d=>d.id===p.id)){head(p.id,false);return;}
    }
    // The spaces are detached, so the only way out of one is its return portal,
    // and it puts the visitor back at the doorway they came in by.
    for(const p of returnPortals(layout.rooms)){
      if(Math.hypot(pose.x-p.x,pose.z-p.z)>2.1)continue;
      travel(hallReturn(layout.rooms,p.id));return;
    }
  },[pose,entered,panel,atEntrance,station,layout.rooms,head]);
  // Standing near an entrance brings up what is behind it, the same way
  // standing near a work brings up its caption.
  const nearEntrance=useMemo(()=>{
    if(currentRoom)return null;
    let found:ReturnType<typeof portals>[number]|null=null, nearest=3.8;
    for(const p of portals(layout.rooms)){
      const d=Math.hypot(pose.x-p.x,pose.z-p.z);
      if(Math.abs(pose.y-p.base)<1&&d<nearest){nearest=d;found=p;}
    }
    return found;
  },[pose,layout.rooms,currentRoom]);
  // Tapping a doorway is the same journey as walking into it.
  const enterPortal=useCallback((id:string)=>{
    if(id.startsWith('return-')){travel(hallReturn(layout.rooms,id.slice(7)));return;}
    head(id,true);
  },[layout.rooms,travel,head]);
  const frame=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null);
  const pad=useRef(new Set<Movement>());
  const close=useCallback(()=>{setPanel(p=>fromCatalog&&p&&p in collection?'catalog':null);setFromCatalog(false);},[fromCatalog]);
  const inspect=useCallback((id:WorkId)=>{setEntered(true);setFromCatalog(false);setPanel(id);},[]);
  const onReady=useCallback(()=>setReady(true),[]);
  const reportPose=useCallback((p:Pose)=>setPose(last=>Math.abs(last.y-p.y)+Math.abs(last.x-p.x)+Math.abs(last.z-p.z)+Math.abs(last.yaw-p.yaw)>.001?p:last),[]);
  useEffect(()=>{
    const d=dialog.current;
    if(sheet&&d&&!d.open)d.showModal();else if(!sheet&&d?.open)d.close();
  },[sheet]);
  useEffect(()=>{
    const esc=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||panel||document.fullscreenElement)return;
      if(station!==null)setStation(null);else if(!atEntrance)setPanel('exit');
    };
    const change=()=>setFullscreen(!!document.fullscreenElement);
    window.addEventListener('keydown',esc);document.addEventListener('fullscreenchange',change);
    return ()=>{window.removeEventListener('keydown',esc);document.removeEventListener('fullscreenchange',change);};
  },[panel,station,atEntrance]);
  useEffect(()=>{
    if(entered||panel||atEntrance)return;
    function onMove(e:KeyboardEvent){if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE'].includes(e.code))setEntered(true);}
    window.addEventListener('keydown',onMove);return ()=>window.removeEventListener('keydown',onMove);
  },[entered,panel,atEntrance]);
  async function toggleFull(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await frame.current!.requestFullscreen();}
    catch{setScreenNote('此瀏覽器未提供全螢幕模式');}
  }
  function leave(){setStation(null);setPanel(null);setAtEntrance(true);if(document.fullscreenElement)void document.exitFullscreen();}
  // Stepping into a work's viewing ring brings up its caption, so walking the
  // room — not clicking — is what surfaces the labels.
  const nearWork=useMemo(()=>{
    let found:WorkId|null=null, nearest=1.5;
    for(const pl of layout.placements){
      const [vx,vy,vz]=slots[pl.slot].viewpoint;
      const d=Math.hypot(pose.x-vx,pose.z-vz,pose.y+1.68-vy);
      if(d<nearest){nearest=d;found=pl.work;}
    }
    return found;
  },[pose,layout,slots]);
  const nearItem=nearWork?collection[nearWork]:null;
  useEffect(()=>{
    if(!nearWork||panel||atEntrance)return;
    const open=(e:KeyboardEvent)=>{
      if(e.key!=='Enter')return;
      const el=e.target instanceof Element?e.target:null;
      if(el?.closest('input,select,textarea,button,a'))return;
      inspect(nearWork);
    };
    window.addEventListener('keydown',open);
    return ()=>window.removeEventListener('keydown',open);
  },[nearWork,panel,atEntrance,inspect]);
  return <div className={'app immersive '+(entered?'visiting':'arrival')
    +(work?' in-focus':'')+(inHall?' hall':'')+(live?'':' opening')}>
    <SiteHeader current={panel==='catalog'||fromCatalog?'catalog':'hall'}
      onPlace={place=>{
        // The hall and the catalog are both on this page: switch, don't reload.
        if(place==='hall'){setPanel(null);setFromCatalog(false);if(currentRoom){setStation(null);setViewing(null);travel(hallReturn(layout.rooms,currentRoom.id));}return true;}
        if(place==='catalog'){setPanel('catalog');setFromCatalog(false);return true;}
        return false;
      }}
      tone="overlay"
      extra={<Button variant="ghost" size="sm" className="text-current hover:bg-current/10 hover:text-current" onClick={()=>setPanel('help')}><QIcon name="help"/>參觀說明</Button>}/>
    <main>
      <section className="exhibition-head">
        <div><div className="eyebrow"><i/>THE VIRTUAL GALLERY</div>
          <div className="titles"><h1>光與形之間</h1><span lang="en">Between Light &amp; Form</span></div>
          <div className="metadata"><span><Icon name="pin" size={15}/>{location}</span><b>·</b><span>常設展覽</span><b>·</b><span>{exhibited.length} 件展品</span></div>
        </div>
        <button className="tour-start" disabled={!ready||atEntrance||error||tour.length===0} onClick={()=>{setEntered(true);setStation(station===null?0:null);}}><Icon name="guide" size={18}/>{station===null?'開始導覽':'返回自由漫遊'}</button>
      </section>
      <div className="viewer-frame" ref={frame}>
        <div className="scene" onPointerDown={()=>setEntered(true)}>
          <SceneBoundary onError={()=>setError(true)}><Viewer collection={collection} paused={!live||!!panel||atEntrance||!!transit} layout={layout} station={viewing!==null?roomStops[viewing]??null:station===null?null:tour[station]} reset={reset} pad={pad} onWork={inspect} onPose={reportPose} onReady={onReady} jump={jump} onPortal={enterPortal} onPostcard={openDesk} intro={play} skip={skip} onOpened={opened} approach={approach} onApproached={arrivedAtDoor}/></SceneBoundary>
        </div>
        <div className="scene-tag"><i/>{station===null?'自由漫遊':'依序導覽'} · {location}</div>
        
        {!entered&&ready&&!atEntrance&&<button className="enter-gallery" onClick={()=>setEntered(true)}><Icon name="walk" size={19}/>走進展廳</button>}
        {(!ready||error)&&<div className="scene-loading">{error?'此裝置無法載入 3D 展廳，可開啟展品目錄。':'正在開啟 3D 展廳…'}</div>}
        {!live&&ready&&<button className="skip-opening" onClick={()=>setSkip(n=>n+1)}>略過開場動畫</button>}
        {/* The hall says one thing, where the reference says it. */}
        {live&&inHall&&ready&&!atEntrance&&!panel&&!approach&&!transit&&<button className="hall-caption" onClick={()=>setPanel('map')}><i/>選擇展間<i/></button>}
        {ready&&!atEntrance&&live&&<>
          <button className="scene-button map-button" onClick={()=>setPanel('map')}><div className="mini-plan" aria-hidden="true"><Floorplan pose={pose} layout={layout} here={currentRoom} collection={collection}/></div><span><Icon name="map" size={15}/>全館平面圖</span></button>
          <div className="scene-tools"><button className="scene-button" aria-label="離開展廳" title="離開展廳" onClick={()=>setPanel('exit')}><Icon name="exit" size={17}/></button>
            <button className="scene-button" aria-label={fullscreen?'退出全螢幕':'全螢幕'} title="全螢幕" onClick={toggleFull}><Icon name="expand" size={17}/></button></div>
          {station!==null?<div className="tour-controls">
            <button disabled={station===0} aria-label="上一站" onClick={()=>setStation(station-1)}><Icon name="back" size={17}/></button>
            <button className="station-info" onClick={()=>inspect(tour[station].work)}><small>{station+1} / {tour.length}</small>{collection[tour[station].work].title}</button>
            <button disabled={station===tour.length-1} aria-label="下一站" onClick={()=>setStation(station+1)}><Icon name="next" size={17}/></button>
            <button aria-label="退出導覽" onClick={()=>setStation(null)}><Icon name="close" size={16}/></button>
          </div>:<div className="touch-pad" aria-label="行走方向">{(['forward','left','back','right'] as Movement[]).map((d,i)=><button key={d} aria-label={['前進','左轉','後退','右轉'][i]}
            onPointerDown={e=>{setEntered(true);e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);pad.current.add(d);}}
            onLostPointerCapture={()=>pad.current.delete(d)} onPointerUp={()=>pad.current.delete(d)} onPointerCancel={()=>pad.current.delete(d)}>{['▲','◀','▼','▶'][i]}</button>)}</div>}
        </>}
        {atEntrance&&<div className="entry-screen"><Logo size={34}/><h2>展廳入口</h2><button className="tour-start" onClick={()=>{setEntered(true);setReset(x=>x+1);setAtEntrance(false);}}>進入展廳</button></div>}
        {/* The standing list of galleries: always on screen, never buried in a
            dialog, and derived from the rooms so a new one simply appears. */}
        {/* In a gallery the reference puts the name where it belongs: a
            breadcrumb at the top, the title at the foot, and a control that
            steps from work to work. No stack of cards over the pictures. */}
        {ready&&!atEntrance&&live&&currentRoom&&<>
          <nav className="room-crumb" aria-label="目前位置">
            <button onClick={()=>travel(hallReturn(layout.rooms,currentRoom.id))}>返回大廳</button>
            <i aria-hidden="true">/</i><span>{currentRoom.name}</span>
          </nav>
          <div className="room-count">
            <span>館藏 {roomFacts?.count ?? 0} 件</span>
            <button aria-label="全館平面圖" onClick={()=>setPanel('map')}><Icon name="map" size={17}/></button>
          </div>
          <div className="room-title">
            <h2>{currentRoom.name}</h2>
            {currentRoom.blurb&&<p>{currentRoom.blurb}</p>}
          </div>
          {roomStops.length>0&&<div className="room-explore">
            <button aria-label="上一件" onClick={()=>setViewing(v=>
              v===null?roomStops.length-1:(v+roomStops.length-1)%roomStops.length)}>
              <Icon name="back" size={16}/></button>
            <span>{viewing===null?'探索展間'
              :collection[roomStops[viewing].work]?.title ?? '探索展間'}</span>
            <button aria-label="下一件" onClick={()=>setViewing(v=>
              v===null?0:(v+1)%roomStops.length)}>
              <Icon name="next" size={16}/></button>
            {viewing!==null&&<button className="room-free" onClick={()=>setViewing(null)}>自由漫遊</button>}
          </div>}
        </>}
        {ready&&!atEntrance&&live&&!approach&&station===null&&!currentRoom&&<div className={'proximity entrance'+(nearEntrance&&!panel?' shown':'')} aria-live="polite">
          {nearEntrance&&<>
            {facts.get(nearEntrance.id)?.cover&&<img src={facts.get(nearEntrance.id)!.cover} alt=""/>}
            <span><strong>{nearEntrance.name}</strong>
              <small>{facts.get(nearEntrance.id)?.count??0} 件展品{nearEntrance.open&&nearEntrance.blurb?' · '+nearEntrance.blurb:''}</small></span>
            {nearEntrance.open
              ? <button className="tour-start" onClick={()=>{const d=stops.find(x=>x.id===nearEntrance.id);if(d)travel(d);}}><Icon name="walk" size={16}/>進入展間</button>
              : <em>尚未建置</em>}
          </>}
        </div>}
        {ready&&!atEntrance&&live&&station===null&&<div className={'proximity'+(nearItem&&!panel?' shown':'')} aria-live="polite">
          {nearItem&&<><strong>{nearItem.title}</strong><small>{nearItem.artist} · {nearItem.date}</small>
          <button className="tour-start" onClick={()=>inspect(nearItem.id)}>查看作品 <kbd>Enter</kbd></button></>}
        </div>}
        {ready&&live&&nearDesk&&!atEntrance&&!panel&&!approach&&!transit&&station===null&&<div className="proximity shown"><button className="tour-start" onClick={openDesk}>製作明信片</button></div>}
        {transit&&<div className={'transit'+(transit.out?' out':'')} role="status">
          <div><p className="eyebrow"><i/>TRAVELLING</p>
            <strong>正在前往　{transit.name}</strong>
            {transit.blurb&&<small>{transit.blurb}</small>}
            <span className="transit-bar"><i/></span></div>
        </div>}
        {screenNote&&<button className="screen-note" onClick={()=>setScreenNote('')}>{screenNote} ×</button>}
        <dialog ref={dialog} aria-label={sheet==='postcard'?'明信片工作台':undefined} style={sheet==='postcard'?{width:'min(760px,calc(100vw - 24px))'}:undefined} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
          {/* Quill surface: popover paper, a hairline, the ghost icon button to close. */}
          <article key={panel} className={'quill relative max-h-[88dvh] overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground'}>
            <Button variant="ghost" size="icon-sm" className="absolute top-3 right-3 z-raised" aria-label="關閉面板" autoFocus onClick={close}><QIcon name="close"/></Button>
            <div className="p-6">
              {panel==='postcard'&&<PostcardStudio collection={collection} memory={postcardMemory}/>}
              {panel==='catalog'&&<CatalogPanel groups={shown} count={exhibited.length} onOpen={id=>{setFromCatalog(true);setPanel(id);}}/>}
              {panel==='help'&&<><p className="m-0 text-xs font-medium tracking-label text-muted-foreground">VISITOR GUIDE</p><h2 className="m-0 mb-4 pr-10 font-heading text-2xl">參觀說明</h2><dl className="flex flex-col gap-1 text-sm leading-reading [&_dd]:mb-3 [&_dd]:text-muted-foreground [&_dt]:font-medium"><dt>移動與轉向</dt><dd>↑ 前進、↓ 後退、← 左轉、→ 右轉。轉向後按 ↑，即可朝新的方向行走。按住畫面拖曳可環視四周。觸控裝置使用畫面方向鈕。</dd><dt>前往展間</dt><dd>走近全館平面圖上標示為開放入口的拱門，即可進入展間。也可以按「選擇展間」查看全館清單。從展間的返回門可回到大廳。</dd><dt>查看作品</dt><dd>點選畫作或雕塑可查看作品資料。關閉面板後，可從原地繼續參觀。</dd><dt>製作明信片</dt><dd>點選大廳一樓的明信片工作台，或從全館平面圖開啟，挑作品、寫手記並蓋上紀念章。</dd><dt>導覽與退出</dt><dd>「開始導覽」可依序切換觀賞位置。按 Esc 關閉面板或退出導覽，自由漫遊時按 Esc 可離開展廳。</dd></dl></>}
              {panel==='map'&&<><p className="m-0 text-xs font-medium tracking-label text-muted-foreground">FLOOR PLAN</p><h2 className="m-0 mb-3 pr-10 font-heading text-2xl">{currentRoom?currentRoom.name:'花瓣拱廳'}</h2>
                <div className="[&_.plan]:h-auto [&_.plan]:max-h-[45svh] [&_.plan]:w-full"><Floorplan pose={pose} layout={layout} here={currentRoom} collection={collection}/></div>
                {!currentRoom&&<Button variant="outline" size="sm" onClick={openDesk}>明信片工作台</Button>}
                <p className="map-caption"><i/>目前位置與朝向 · {location}</p>
                <div className="mt-4 flex flex-col gap-2"><h3 className="m-0 font-heading text-base">{currentRoom?'返回大廳':'前往展廳'}</h3>{!layout.rooms.some(r=>!r.placeholder)&&<a href="/curate">到布展工作室建立第一個展間</a>}<div className="flex flex-wrap gap-2">{stops.filter(d=>!currentRoom||d.id==='hall').map(d=>
                  <Button key={d.id} size="sm" variant={d.name===location?'secondary':'outline'} onClick={()=>travel(currentRoom?hallReturn(layout.rooms,currentRoom.id):d)} disabled={d.ready===false}
                    title={d.ready===false?'尚未建置':d.blurb}
                    aria-current={d.name===location?'true':undefined}>
                    {d.name}{d.id!=='hall'&&(portals(layout.rooms).some(p=>p.id===d.id)?' · '+d.floor+'F':' · 地圖入口')}{d.ready===false&&<span className="text-muted-foreground"> · 尚未建置</span>}</Button>)}</div></div></>}
              {panel==='exit'&&<><p className="m-0 text-xs font-medium tracking-label text-muted-foreground">GALLERY EXIT</p><h2 className="m-0 pr-10 font-heading text-2xl">離開展廳？</h2><p className="mt-1 mb-5 text-sm text-muted-foreground">再次進入時，會從展廳入口出發。</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={close}>繼續參觀</Button><Button onClick={leave}>離開展廳</Button></div></>}
            </div>
          </article>
        </dialog>
        {work&&<Focus work={work} note={layout.placements.find(p=>p.work===work.id)?.note} onClose={close}
          collection={collection}
          walkable={id=>roomStops.some(s=>s.work===id)}
          onRelated={id=>{
            // In this room: close the panel and walk to it. Elsewhere: open it.
            const i=roomStops.findIndex(s=>s.work===id);
            if(i>=0){setPanel(null);setFromCatalog(false);setStation(null);setViewing(i);}
            else setPanel(id);
          }}/>}
      </div>
      <div className="control-bar"><div className="control-label"><Icon name="walk" size={18}/>漫遊操作</div><div className="hints"><span><kbd>↑</kbd><kbd>↓</kbd> 前進／後退</span><span><kbd>←</kbd><kbd>→</kbd> 轉向</span><span>拖曳環視</span><span><Icon name="art" size={17}/>點選展品</span></div><button onClick={()=>setPanel('help')}>操作說明 <Icon name="help" size={15}/></button></div>
    </main><footer><span>My Museo</span><span>個人數位博物館</span></footer>
  </div>;
}
