'use client';
import dynamic from 'next/dynamic';
import { useCallback,useEffect,useMemo,useRef,useState } from 'react';
import Icon from './Icon';
import { SceneBoundary } from './SceneBoundary';
import { categories, type Catalog,type WorkId } from './collection';
import { solidWalls,plinth,piers,zones,courtWalls,starWalls,currentZone } from './room';
import { getSlots, paintingWidth, type Layout } from './exhibition';
import {atrium,stairs,entrance,suites,museumPlan,contains,floorAt,destinations,portals,returnPortals,type Destination,type Floor} from './building';
import type {Jump,Movement,Pose} from './Viewer';

const Viewer=dynamic(()=>import('./Viewer'),{ssr:false});
const Focus=dynamic(()=>import('./Focus'),{ssr:false});
type Panel='help'|'catalog'|'map'|'exit'|WorkId|null;
function Floorplan({pose,layout,floor,collection}:{pose:Pose;layout:Layout;floor:Floor;collection:Catalog}){
  const slots=getSlots(layout.rooms),plan=museumPlan(layout.rooms);
  const suite=plan.galleries.filter(g=>g.floor===floor);
  const left=Math.min(atrium.minX,...suite.map(g=>g.minX))-1;
  const rect=(b:typeof atrium,key:string,fill:string)=><rect key={key} x={b.minX} y={b.minZ} width={b.maxX-b.minX} height={b.maxZ-b.minZ} fill={fill}/>;
  return <svg className="plan" viewBox={left+' -16 '+(7-left)+' 30'} role="img" aria-label={floor+' 樓平面圖'}>
    {rect(floor===1?atrium:{...atrium,maxZ:stairs.minZ},'atrium','#ded6c5')}
    {floor===1&&zones.map(({name,bounds})=>rect(bounds,name,'#e8e1d3'))}
    {suite.map(g=>rect(g,g.id,'#cfcabb'))}
    {rect(stairs,'stairs','#b8a387')}
    {Array.from({length:10},(_,i)=><path key={i} d={'M'+stairs.minX+' '+(stairs.minZ+i*1.1)+'h5'} stroke="#8b7a64" strokeWidth=".1"/>)}
    {[...(floor===1?[...solidWalls,...courtWalls,...starWalls,...piers,plinth]:[]),...plan.walls.filter(b=>Math.abs(b.center[1]-(floor===2?4.48:0)-1.2)<b.size[1]/2)].map(({center:[x,,z],size:[w,,d]},i)=><rect key={i} x={x-w/2} y={z-d/2} width={w} height={d} fill="#696456"/>)}
    {layout.placements.filter(p=>slots[p.slot].kind==='wall'&&floorAt(slots[p.slot].viewpoint[1]-1.68)===floor).map(p=>{
      const s=slots[p.slot],half=paintingWidth(p,collection[p.work])/2,[x,,z]=s.center;
      const dx=Math.cos(s.yaw)*half,dz=-Math.sin(s.yaw)*half;
      return <line key={p.work} x1={x-dx} y1={z-dz} x2={x+dx} y2={z+dz} stroke="#9d4a33" strokeWidth=".2"/>;
    })}
    {suite.map(g=><text key={g.id} x={g.minX+5} y={-8.8}>{g.name}</text>)}
    {floorAt(pose.y)===floor&&<g transform={'translate('+pose.x+' '+pose.z+') rotate('+(-pose.yaw*180/Math.PI)+')'}><path d="M0 -1.25 .58 -.02H-.58Z" fill="#ad4830"/><circle r=".35" fill="#ad4830" stroke="white" strokeWidth=".12"/></g>}
  </svg>;
}
export default function Museum({layout,collection,startInside=false}:{
  layout:Layout; collection:Catalog; startInside?:boolean;
}){
  const slots=useMemo(()=>getSlots(layout.rooms),[layout.rooms]);
  const tour=layout.tour;
  const exhibited=Object.values(collection).filter(w=>layout.placements.some(p=>p.work===w.id));
  const [entered,setEntered]=useState(startInside);
  const [panel,setPanel]=useState<Panel>(null),[station,setStation]=useState<number|null>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState(false),[atEntrance,setAtEntrance]=useState(false);
  const [fullscreen,setFullscreen]=useState(false),[screenNote,setScreenNote]=useState(''),[reset,setReset]=useState(0);
  const [fromCatalog,setFromCatalog]=useState(false);
  // A work opens in the floating focus space; everything else is a sheet.
  const work=panel&&panel in collection?collection[panel as WorkId]:null;
  const sheet=panel&&!work?panel:null;
  const [pose,setPose]=useState<Pose>({x:entrance[0],y:0,z:entrance[2],yaw:0});
  // The catalogue is divided the way the visitor collected the works — by the
  // museum and exhibition they saw them at — not by which 3D room they hang in.
  const shown=useMemo(()=>{
    const onShow=new Set(layout.placements.map(p=>p.work));
    return categories(collection).flatMap(group=>{
      const works=group.works.filter(w=>onShow.has(w.id));
      return works.length?[{...group,works}]:[];
    });
  },[collection,layout]);
  const level=floorAt(pose.y);
  const currentRoom=suites(layout.rooms).find(g=>g.floor===level&&contains(g,pose.x,pose.z));
  const location=currentRoom?.name??(contains(stairs,pose.x,pose.z)?'中央階梯':contains(atrium,pose.x,pose.z)?(level===2?'上層展廊':'中央大廳'):currentZone(pose.x,pose.z));
  const [mapFloor,setMapFloor]=useState<Floor>(1);
  const [jump,setJump]=useState<Jump|null>(null);
  const stops=destinations(layout.rooms);
  const travel=useCallback((d:Destination)=>{
    if(d.ready===false)return;
    setJump(j=>({at:d.at,yaw:d.yaw,n:(j?.n??0)+1}));
    setEntered(true);setAtEntrance(false);setStation(null);setPanel(null);setFromCatalog(false);
  },[]);
  // Stepping into a portal carries you into that museum or exhibition. The
  // arrival point is deep inside the gallery, so this cannot re-trigger.
  useEffect(()=>{
    if(!entered||panel||atEntrance||station!==null)return;
    const stops=destinations(layout.rooms);
    for(const p of portals(layout.rooms)){
      if(floorAt(p.base)!==level)continue;
      if(Math.hypot(pose.x-p.x,pose.z-p.z)>2.1)continue;
      const stop=stops.find(d=>d.id===p.id);
      if(stop){travel(stop);return;}
    }
    // The spaces are detached, so the only way out of one is its return portal.
    for(const p of returnPortals(layout.rooms)){
      if(Math.hypot(pose.x-p.x,pose.z-p.z)>2.1)continue;
      const hub=stops.find(d=>d.id==='atrium');
      if(hub){travel(hub);return;}
    }
  },[pose,level,entered,panel,atEntrance,station,layout.rooms,travel]);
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
  return <div className={'app immersive '+(entered?'visiting':'arrival')+(work?' in-focus':'')}>
    <header><div className="header-inner">
      <div className="brand"><span className="brand-mark"><Icon name="museum" size={26}/></span><span>My Museo</span></div>
      <nav aria-label="展覽導覽">
        <button className={'nav-item '+(panel!=='catalog'&&!fromCatalog?'selected':'')} onClick={()=>{setPanel(null);setFromCatalog(false);}}><Icon name="cube" size={17}/>展廳漫遊</button>
        <a className="nav-item" href="/curate"><Icon name="art" size={17}/>布展工作室</a>
        <button className={'nav-item '+(panel==='catalog'||fromCatalog?'selected':'')} onClick={()=>{setPanel('catalog');setFromCatalog(false);}}><Icon name="book" size={17}/>展品目錄</button>
      </nav>
      <button className="help-link" onClick={()=>setPanel('help')}><Icon name="help" size={18}/><span>參觀說明</span></button>
    </div></header>
    <main>
      <section className="exhibition-head">
        <div><div className="eyebrow"><i/>THE VIRTUAL GALLERY</div>
          <div className="titles"><h1>光與形之間</h1><span lang="en">Between Light &amp; Form</span></div>
          <div className="metadata"><span><Icon name="pin" size={15}/>中央大廳</span><b>·</b><span>常設展覽</span><b>·</b><span>{exhibited.length} 件展品</span></div>
        </div>
        <button className="tour-start" disabled={!ready||atEntrance||error||tour.length===0} onClick={()=>{setEntered(true);setStation(station===null?0:null);}}><Icon name="guide" size={18}/>{station===null?'開始導覽':'返回自由漫遊'}</button>
      </section>
      <div className="viewer-frame" ref={frame}>
        <div className="scene" onPointerDown={()=>setEntered(true)}>
          <SceneBoundary onError={()=>setError(true)}><Viewer collection={collection} paused={!!panel||atEntrance} layout={layout} station={station===null?null:tour[station]} reset={reset} pad={pad} onWork={inspect} onPose={reportPose} onReady={onReady} jump={jump}/></SceneBoundary>
        </div>
        <div className="scene-tag"><i/>{station===null?'自由漫遊':'依序導覽'} · {level}F · {location}</div>
        
        {!entered&&ready&&!atEntrance&&<button className="enter-gallery" onClick={()=>setEntered(true)}><Icon name="walk" size={19}/>走進展廳</button>}
        {(!ready||error)&&<div className="scene-loading">{error?'此裝置無法載入 3D 展廳，可開啟展品目錄。':'正在開啟 3D 展廳…'}</div>}
        {ready&&!atEntrance&&<>
          <button className="scene-button map-button" onClick={()=>{setMapFloor(level);setPanel('map');}}><div className="mini-plan" aria-hidden="true"><Floorplan pose={pose} layout={layout} floor={level} collection={collection}/></div><span><Icon name="map" size={15}/>全館平面圖</span></button>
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
        {atEntrance&&<div className="entry-screen"><Icon name="museum" size={34}/><h2>展廳入口</h2><button className="tour-start" onClick={()=>{setEntered(true);setReset(x=>x+1);setAtEntrance(false);}}>進入展廳</button></div>}
        {ready&&!atEntrance&&station===null&&<div className={'proximity'+(nearItem&&!panel?' shown':'')} aria-live="polite">
          {nearItem&&<><strong>{nearItem.title}</strong><small>{nearItem.artist} · {nearItem.date}</small>
          <button className="tour-start" onClick={()=>inspect(nearItem.id)}>查看作品 <kbd>Enter</kbd></button></>}
        </div>}
        {screenNote&&<button className="screen-note" onClick={()=>setScreenNote('')}>{screenNote} ×</button>}
        <dialog ref={dialog} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
          <article className="sheet" key={panel}><button className="dismiss" aria-label="關閉面板" autoFocus onClick={close}><Icon name="close"/></button>
            <div className="sheet-body">
              {panel==='catalog'&&<><div className="eyebrow">COLLECTION</div><h2>展品目錄</h2>
                <p>依參觀的博物館與展覽分類 · {exhibited.length} 件展品</p>
                {shown.map(group=><section className="catalog-group" key={group.key}>
                  <h3>{group.museum}</h3>
                  {group.exhibition&&<p className="catalog-show">{group.exhibition}</p>}
                  <div className="works">{group.works.map(w=>
                    <button key={w.id} onClick={()=>{setFromCatalog(true);setPanel(w.id);}}>
                      {w.image?<img src={w.image} alt=""/>:<span className="object-icon"><Icon name="cube" size={28}/></span>}
                      <span><strong>{w.title}</strong><small>{w.artist} · {w.date}</small></span>
                      <Icon name="next" size={16}/></button>)}</div>
                </section>)}</>}
              {panel==='help'&&<><div className="eyebrow">VISITOR GUIDE</div><h2>參觀說明</h2><dl><dt>移動與轉向</dt><dd>↑ 前進、↓ 後退、← 左轉、→ 右轉。轉向後按 ↑，即可朝新的方向行走。觸控裝置使用畫面方向鈕。</dd><dt>查看作品</dt><dd>點選畫作或雕塑可查看作品資料。關閉面板後，可從原地繼續參觀。</dd><dt>導覽與退出</dt><dd>「開始導覽」可依序切換觀賞位置。按 Esc 關閉面板或退出導覽，自由漫遊時按 Esc 可離開展廳。</dd></dl></>}
              {panel==='map'&&<><div className="eyebrow">FLOOR PLAN</div><h2>全館平面圖</h2><div className="map-levels">{([1,2] as Floor[]).map(n=><button key={n} aria-pressed={mapFloor===n} onClick={()=>setMapFloor(n)}>{n}F</button>)}</div><Floorplan pose={pose} layout={layout} floor={mapFloor} collection={collection}/><p className="map-caption"><i/>目前位置與朝向 · {level}F · {location}</p>
                <div className="jump-list"><h3>前往展廳</h3>{stops.filter(d=>d.floor===mapFloor).map(d=>
                  <button key={d.id} onClick={()=>travel(d)} disabled={d.ready===false}
                    title={d.ready===false?'尚未建置':d.blurb}
                    aria-current={d.name===location?'true':undefined}>
                    {d.name}{d.ready===false&&<small> · 尚未建置</small>}</button>)}</div></>}
              {panel==='exit'&&<><div className="eyebrow">GALLERY EXIT</div><h2>離開展廳？</h2><p>再次進入時，會從展廳入口出發。</p><div className="choices"><button className="outline" onClick={close}>繼續參觀</button><button className="tour-start" onClick={leave}>離開展廳</button></div></>}
            </div>
          </article>
        </dialog>
        {work&&<Focus work={work} note={layout.placements.find(p=>p.work===work.id)?.note} onClose={close}/>}
      </div>
      <div className="control-bar"><div className="control-label"><Icon name="walk" size={18}/>漫遊操作</div><div className="hints"><span><kbd>↑</kbd><kbd>↓</kbd> 前進／後退</span><span><kbd>←</kbd><kbd>→</kbd> 轉向</span><span><Icon name="art" size={17}/>點選展品</span></div><button onClick={()=>setPanel('help')}>操作說明 <Icon name="help" size={15}/></button></div>
    </main><footer><span>My Museo</span><span>個人數位博物館</span></footer>
  </div>;
}
