'use client';
import {useState,type PointerEvent} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {isFlat,type Catalog} from './collection';
import type {Suite} from './building';
import {arrangeCells,cellSlot,type ExhibitCell,type Presentation} from './presentations';
import {slotInRoom,type Placement,type Slots} from './exhibition';

export const floorHost='@floor';
export const worksDrag='application/x-museo-exhibits';
type Props={room:Suite;slots:Slots;catalog:Catalog;placements:Placement[];target:string;choose:(id:string)=>void;
  commit:(group:Presentation,works:string[])=>void;remove:(group:Presentation)=>void};
export function PresentationEditor(props:Props){
  const {room,target,choose,slots,placements,catalog}=props;
  const hosts=Object.entries(slots).filter(([,s])=>slotInRoom(s,room)&&!s.group&&(s.kind==='wall'||s.displaySize));
  const groups=room.presentations??[];
  const active=groups.find(g=>g.id===target||g.host===target);
  const host=active?.host??(target===floorHost?'':hosts.find(([id])=>id===target)?.[0]??hosts[0]?.[0]??'');
  const key=active?.id??host;
  const initial=active?.cells.flatMap(c=>{
    const p=placements.find(p=>p.slot===cellSlot(room.id,active.id,c.id));
    return p?[{...c,id:p.work}]:[];
  })??arrangeCells(placements.filter(p=>p.slot===host).map(p=>p.work),'row',.1);
  return <div className="grid gap-4">
    <label className="grid gap-1 text-sm">展示位置<select className="rounded-md border p-2" value={active?.id??(host||floorHost)} onChange={e=>choose(e.target.value)}>
      {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
      {hosts.filter(([id])=>!groups.some(g=>g.host===id)).map(([id,s])=><option key={id} value={id}>{s.name}</option>)}
      <option value={floorHost}>新增落地裝置</option>
    </select></label>
    <Arrangement key={key+JSON.stringify(active)+JSON.stringify(initial)} {...props} host={host} group={active} initial={initial}
      wall={!!host&&slots[host]?.kind==='wall'} works={Object.values(catalog)}/>
  </div>;
}
type EditorProps=Props&{host:string;group?:Presentation;initial:ExhibitCell[];wall:boolean;works:Catalog[string][]};
const bound=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
function Arrangement({room,host,group,initial,wall,works,catalog,slots,commit,remove}:EditorProps){
  const [cells,setCells]=useState(initial),[mode,setMode]=useState<Presentation['layout']>(group?.layout??'row');
  const [name,setName]=useState(group?.name??(wall?'系列掛畫':host?'櫃內陳列':'落地裝置'));
  const [floor,setFloor]=useState(group?.floor??{x:(room.maxX-room.minX)/2,z:(room.maxZ-room.minZ)/2,width:3,depth:2,yaw:0});
  const [zone,setZone]=useState(group?.zone),[gap,setGap]=useState(.12),[active,setActive]=useState(initial[0]?.id??'');
  const selected=cells.find(c=>c.id===active);
  function arrange(ids:string[],layout=mode,spacing=gap){
    setCells(arrangeCells(ids,layout==='row'?'row':'grid',spacing));setMode(layout==='free'?'grid':layout);
  }
  function toggle(id:string){
    if(cells.some(c=>c.id===id)){
      const kept=cells.filter(c=>c.id!==id);if(mode==='free')setCells(kept);else arrange(kept.map(c=>c.id));
    }
    else if(cells.length<24){
      if(mode==='free')setCells([...cells,{id,x:.5,y:.5,width:.22,height:.28}]);else arrange([...cells.map(c=>c.id),id]);
      setActive(id);
    }
  }
  function patch(id:string,values:Partial<ExhibitCell>){
    setCells(prev=>prev.map(c=>{if(c.id!==id)return c;const n={...c,...values};return {...n,x:bound(n.x,n.width/2,1-n.width/2),y:bound(n.y,n.height/2,1-n.height/2)};}));setMode('free');
  }
  function move(e:PointerEvent<HTMLButtonElement>,cell:ExhibitCell){
    if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const r=e.currentTarget.parentElement!.getBoundingClientRect();
    patch(cell.id,{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});
  }
  const base=slots[host],ratio=base?.displaySize?base.displaySize[0]/base.displaySize[2]:wall?(base.space?.width??3.4)/(base.space?.height??2.2):floor.width/floor.depth;
  return <div className="grid gap-3 text-sm">
    <label>展組名稱<Input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label>
    <div className="grid max-h-52 grid-cols-3 gap-1 overflow-auto" aria-label="多選展出作品">
      {works.filter(w=>!wall||isFlat(w)).map(w=><button key={w.id} type="button" title={w.title} aria-label={w.title} aria-pressed={cells.some(c=>c.id===w.id)}
        className="rounded border p-1 text-xs aria-pressed:border-primary aria-pressed:bg-accent" draggable
        onDragStart={e=>e.dataTransfer.setData(worksDrag,JSON.stringify(cells.some(c=>c.id===w.id)?cells.map(c=>c.id):[w.id]))} onClick={()=>toggle(w.id)}>
        {w.image&&<img src={w.image} alt="" className="h-10 w-full object-contain"/>}{w.title}
      </button>)}
    </div>
    <div className="flex gap-1">{(['row','grid','free'] as const).map((v,i)=><Button key={v} size="sm" variant={mode===v?'default':'outline'} onClick={()=>v==='free'?setMode(v):arrange(cells.map(c=>c.id),v)}>{['單列','網格','自由'][i]}</Button>)}</div>
    <label>間距 <input type="range" min=".02" max=".48" step=".02" value={gap} onChange={e=>{const v=e.target.valueAsNumber;setGap(v);arrange(cells.map(c=>c.id),mode,v);}}/></label>
    <div aria-label="展示排列預覽" className="relative w-full overflow-hidden rounded-md border bg-muted" style={{aspectRatio:bound(ratio,.7,3)}}>
      {cells.map(c=><button key={c.id} title={catalog[c.id].title} aria-label={'移動'+catalog[c.id].title} className="absolute touch-none overflow-hidden border bg-card focus:ring-2" style={{left:(c.x-c.width/2)*100+'%',top:(c.y-c.height/2)*100+'%',width:c.width*100+'%',height:c.height*100+'%'}}
        onPointerDown={e=>{setActive(c.id);e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>move(e,c)} onKeyDown={e=>{
          const delta:Record<string,[number,number]>={ArrowRight:[.02,0],ArrowLeft:[-.02,0],ArrowUp:[0,-.02],ArrowDown:[0,.02]};
          if(delta[e.key]){e.preventDefault();patch(c.id,{x:c.x+delta[e.key][0],y:c.y+delta[e.key][1]});}
        }}>{catalog[c.id].image?<img draggable={false} alt="" className="size-full object-contain" src={catalog[c.id].image}/>:catalog[c.id].title}</button>)}
    </div>
    {selected&&<label>{catalog[selected.id].title}・佔用寬度 <input type="range" min=".02" max="1" step=".01" value={selected.width} onChange={e=>patch(active,{width:e.target.valueAsNumber,height:bound(selected.height*e.target.valueAsNumber/selected.width,.02,1)})}/></label>}
    {!host&&<div className="grid grid-cols-2 gap-2">{(['x','z','width','depth','yaw'] as const).map((k,i)=><label key={k}>{['地面 X','地面 Z','寬度','深度','朝向 °'][i]}<Input type="number" step={k==='yaw'?5:.25} min={k==='yaw'?-180:k==='x'||k==='z'?0:.5} max={k==='yaw'?180:k==='x'?24:k==='z'?18:8} value={floor[k]} onChange={e=>{if(Number.isFinite(e.target.valueAsNumber))setFloor({...floor,[k]:e.target.valueAsNumber});}}/></label>)}</div>}
    <label><input type="checkbox" checked={!!zone} onChange={e=>setZone(e.target.checked?{radius:3,color:'#e7a968'}:undefined)}/> 靠近時啟動燈光與作品影音</label>
    {zone&&<div className="flex flex-wrap items-center gap-2"><label>燈色 <input type="color" value={zone.color} onChange={e=>setZone({...zone,color:e.target.value})}/></label><label>半徑 {zone.radius} m <input type="range" min=".5" max="8" step=".25" value={zone.radius} onChange={e=>setZone({...zone,radius:e.target.valueAsNumber})}/></label></div>}
    <Button disabled={!cells.length||!name.trim()} onClick={()=>commit({id:group?.id??crypto.randomUUID(),host,name:name.trim(),layout:mode,cells,...(!host?{floor}:{}),zone},cells.map(c=>c.id))}>套用到展間</Button>
    {group&&<Button variant="outline" onClick={()=>remove(group)}>撤下整組</Button>}
  </div>;
}
