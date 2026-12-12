'use client';
import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {Button} from '@/components/ui/button';
import {enclose,floorLayers,moveCorner,entryPose,lengthOf,onWall,plot,wallRuns,type Blueprint,type Furnishing,type Point} from './freeBuild';
import type {GalleryRoom} from './building';
import {centimetres,clearances,defaultWall,newFurniture,type StudioTool,type Surroundings} from './studio';
import {asPiece,editPart,fixedPart,onPlan,partEdges,partIcon,partOrigin,partOutline,surroundings,templateParts,type PartEdit} from './templateParts';

const uid=()=>crypto.randomUUID();

/** Dimension lines from a piece to what is around it, in plan metres. */
function Clearances({plan,piece,around}:{plan:Blueprint;piece:Furnishing;around:Surroundings}){
  return <g pointerEvents="none">{clearances(plan,piece,around).filter(c=>c.distance>.04).map((c,i)=>{
    const mx=(c.from[0]+c.to[0])/2,mz=(c.from[1]+c.to[1])/2;
    const across=c.from[0]===c.to[0]?[.18,0]:[0,.18];
    // An aisle too narrow to walk through is drawn in the danger colour.
    return <g key={i} strokeWidth=".05" className={c.tight?'stroke-destructive':'stroke-foreground'}>
      <line x1={c.from[0]} y1={c.from[1]} x2={c.to[0]} y2={c.to[1]} strokeDasharray=".16 .08"/>
      {[c.from,c.to].map((p,k)=><line key={k} x1={p[0]-across[0]} y1={p[1]-across[1]} x2={p[0]+across[0]} y2={p[1]+across[1]}/>)}
      <rect x={mx-.62} y={mz-.22} width="1.24" height=".44" rx=".22" className={'fill-foreground '+(c.tight?'stroke-destructive':'stroke-none')} strokeWidth=".07"/>
      <text x={mx} y={mz} fontSize=".27" className="fill-background stroke-none" textAnchor="middle" dominantBaseline="central">{centimetres(c.distance)}</text>
    </g>;
  })}</g>;
}

/**
 * The room's plan, drawn to scale. The tool, the selection and the edits all
 * belong to the studio around it: this draws, and turns clicks into edits.
 */
export function BuildStudio({room,id,select,points,draw,commit,commitParts,tool,setTool,snap,dimensions,setHint}:{
  room:GalleryRoom;id:string;points:Point[];draw:(points:Point[],continuing?:boolean)=>void;select:(id:string)=>void;
  commit:(plan:Blueprint)=>boolean;commitParts:(parts:PartEdit[])=>boolean;tool:StudioTool;setTool:(t:StudioTool)=>void;snap:boolean;dimensions:boolean;setHint:(hint:string)=>void;
}){
  const plan=room.blueprint!;
  const [drag,setDrag]=useState<{from:Point;to:Point;pointer:Point;object?:string;part?:string}|null>(null);
  const parts=templateParts(room);
  const [hover,setHover]=useState<Point|null>(null);
  const board=useRef<SVGSVGElement>(null);
  const entry=entryPose(plan);
  useEffect(()=>{setHover(null);setDrag(null);},[tool]);
  useEffect(()=>{
    function escape(e:KeyboardEvent){
      if(e.key!=='Escape'||(e.target instanceof Element&&e.target.closest('input,textarea,select,[role="dialog"]')))return;
      draw([]);setHover(null);setDrag(null);setTool('select');
    }
    window.addEventListener('keydown',escape);return ()=>window.removeEventListener('keydown',escape);
  },[draw,setTool]);
  function done(){draw([]);setTool('select');}
  function position(e:PointerEvent<SVGElement>):Point{
    const svg=board.current!,pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
    const p=pt.matrixTransform(svg.getScreenCTM()!.inverse());
    const round=(v:number,max:number)=>Math.max(0,Math.min(max,snap?Math.round(v*4)/4:Number(v.toFixed(2))));
    return [round(p.x,plot.width),round(p.y,plot.depth)];
  }
  function finishFloor(){
    const f={id:uid(),points,finish:'oak' as const};
    if(commit({...plan,floors:[...plan.floors,f]})){select(f.id);done();}
  }
  function down(e:PointerEvent<SVGSVGElement>){
    if(e.button!==0)return;
    const p=position(e),el=e.target as SVGElement;
    const hit=el.closest('[data-id]')?.getAttribute('data-id')??'';
    setHint('');
    if(tool==='room'){
      if(!points.length){draw([p]);return;}
      const [a]=points;
      const left=Math.min(a[0],p[0]),right=Math.max(a[0],p[0]),top=Math.min(a[1],p[1]),bottom=Math.max(a[1],p[1]);
      if(right-left<3.5||bottom-top<3.5){setHint('請點更遠的對角，房間寬深至少 3.5 公尺。');return;}
      const outline:Point[]=[[left,top],[right,top],[right,bottom],[left,bottom]];
      const next=enclose(plan,outline,uid);
      if(!next){setHint('這個輪廓無法封合。請拉大房間，並為入口和牆角留出空間。');return;}
      if(commit(next)){select(next.floors.find(f=>f.points===outline)?.id??'');done();setHint('已補齊外牆、地板與天花板。');}
      return;
    }
    if(tool==='wall'){
      if(!points.length){draw([p]);return;}
      const v={id:uid(),a:points[0],b:p,height:3.5,thickness:.2,color:defaultWall};
      if(commit({...plan,walls:[...plan.walls,v]})){select(v.id);draw([p],true);}return;
    }
    if(tool==='floor'){if(points.length>=3&&lengthOf(points[0],p)<.35)finishFloor();else draw([...points,p]);return;}
    if(tool==='entry'){
      if(commit({...plan,entry:{p,angle:'angle' in plan.entry?plan.entry.angle:0}})){select('entry');done();}return;
    }
    if(tool==='bench'||tool==='plinth'){
      const o=newFurniture(tool,p,uid());
      if(commit({...plan,objects:[...plan.objects,o]})){select(o.id);done();}return;
    }
    if(tool==='art'){setHint('在 2D 平面上，請先選取一面展牆，再從右側的牆面立面點選掛畫位置。');return;}
    select(hit);
    const part=parts.find(v=>v.id===hit);
    if(part&&!fixedPart(part)){
      const from:Point=[partOrigin[0]+part.p[0],partOrigin[1]+part.p[2]];
      setDrag({from,to:from,pointer:p,part:part.id});e.currentTarget.setPointerCapture(e.pointerId);return;
    }
    const handle=el.getAttribute('data-end'),wall=plan.walls.find(v=>v.id===hit),object=plan.objects.find(v=>v.id===hit);
    if((handle&&wall)||object){
      const from=object?object.p:wall![handle as 'a'|'b'];
      setDrag({from,to:from,pointer:p,object:object?.id});e.currentTarget.setPointerCapture(e.pointerId);
    }
  }
  function dragPoint(e:PointerEvent<SVGElement>):Point{
    const p=position(e);
    return drag?[drag.from[0]+p[0]-drag.pointer[0],drag.from[1]+p[1]-drag.pointer[1]]:p;
  }
  function end(e:PointerEvent<SVGSVGElement>){
    if(!drag)return;
    const to=dragPoint(e);setDrag(null);
    if(lengthOf(to,drag.from)<.025)return;
    const part=parts.find(v=>v.id===drag.part);
    if(part){commitParts(editPart(room,part,{p:[to[0]-partOrigin[0],part.p[1],to[1]-partOrigin[1]]}));return;}
    if(drag.object){commit({...plan,objects:plan.objects.map(v=>v.id===drag.object?{...v,p:to}:v)});return;}
    commit(moveCorner(plan,drag.from,to));
  }
  const dragged=drag?.object?plan.objects.find(o=>o.id===drag.object):undefined;
  const draggedPart=drag?.part?parts.find(v=>v.id===drag.part):undefined;
  const measuredPlan=dragged&&drag?{...plan,objects:plan.objects.map(o=>o.id===dragged.id?{...o,p:drag.to}:o)}:plan;
  const chosenPart=parts.find(v=>v.id===id);
  const measured=!dimensions?undefined:dragged&&drag?{...dragged,p:drag.to}:
    draggedPart&&drag?asPiece(draggedPart,drag.to):
    hover&&(tool==='bench'||tool==='plinth')?newFurniture(tool,hover,'preview'):
    plan.objects.find(o=>o.id===id)??(chosenPart&&!fixedPart(chosenPart)?asPiece(chosenPart):undefined);
  const around=surroundings(parts,measured?.id??'');
  const shift=(partId:string)=>drag&&drag.part===partId?`translate(${drag.to[0]-drag.from[0]} ${drag.to[1]-drag.from[1]})`:undefined;
  const trackHover=tool==='bench'||tool==='plinth'||points.length>0;
  return <div className="absolute inset-0 grid place-items-center bg-muted p-3" aria-label="2D 建築平面">
    <svg ref={board} aria-label={'展間建築平面，'+plot.width+' 乘 '+plot.depth+' 公尺'} viewBox="-.8 -.8 25.6 19.6" className="h-full max-h-full w-full max-w-full touch-none rounded-lg bg-background" style={{cursor:tool==='select'?'default':'crosshair'}}
      onPointerDown={down} onPointerMove={e=>{if(drag)setDrag({...drag,to:dragPoint(e)});else if(trackHover)setHover(position(e));}} onPointerLeave={()=>setHover(null)} onPointerUp={end} onPointerCancel={()=>setDrag(null)}>
      <defs><pattern id="build-grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M 1 0 H 0 V 1" fill="none" className="stroke-border" strokeWidth=".035"/></pattern></defs>
      <rect width={plot.width} height={plot.depth} fill="url(#build-grid)" className="stroke-input" strokeWidth=".05"/>
      {floorLayers(plan.floors).map(f=><polygon key={f.id} data-id={f.id} points={f.points.join(' ')} fillOpacity={f.finish==='oak'?.35:.22} className={(f.finish==='oak'?'fill-gold ':'fill-muted-foreground ')+(id===f.id?'stroke-ring':'stroke-input')} strokeWidth=".08"/>)}
      {parts.filter(v=>partIcon(v.definition)==='floor').map(v=><polygon key={v.id} pointerEvents="none" points={partOutline(v).join(' ')} fillOpacity=".22"
        className={'fill-gold '+(id===v.id?'stroke-ring':'stroke-input')} strokeWidth=".06"/>)}
      {parts.filter(onPlan).map(v=>{
        const on=id===v.id,edges=partEdges(v),icon=partIcon(v.definition);
        return <g key={v.id} data-id={v.id} transform={shift(v.id)}>
          {edges.length?edges.map(([a,b],i)=><g key={i}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="transparent" strokeWidth=".6"/>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={on?'stroke-ring':'stroke-foreground'} strokeWidth=".14" strokeLinecap="round"/>
          </g>):<polygon points={partOutline(v).join(' ')} strokeWidth=".05" fillOpacity={icon==='lamp'?0:.35}
            className={(on?'stroke-ring ':icon==='lamp'?'stroke-muted-foreground ':'stroke-foreground ')+'fill-muted-foreground'} strokeDasharray={icon==='lamp'?'.1 .08':undefined}/>}
        </g>;})}
      {plan.walls.map(v=>{const displayed=drag&&!drag.object?{...v,a:lengthOf(v.a,drag.from)<.001?drag.to:v.a,b:lengthOf(v.b,drag.from)<.001?drag.to:v.b}:v;
        const len=lengthOf(displayed.a,displayed.b);
        const angle=Math.atan2(displayed.b[1]-displayed.a[1],displayed.b[0]-displayed.a[0])*180/Math.PI,upright=angle>90||angle<-90?angle+180:angle;
        const [lx,lz]=len>.1?onWall(displayed,.5,.5):[0,0];
        return <g key={v.id} data-id={v.id}>
          <line x1={v.a[0]} y1={v.a[1]} x2={v.b[0]} y2={v.b[1]} stroke="transparent" strokeWidth=".75"/>
          {len>.1&&wallRuns(displayed).map(([a,b],i)=><line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={id===v.id?'stroke-ring':'stroke-foreground'} strokeWidth={Math.max(.16,v.thickness)}/>)}
          {dimensions&&len>=1.2&&<text pointerEvents="none" x={lx} y={lz} transform={`rotate(${upright} ${lx} ${lz})`} fontSize=".34" className="fill-muted-foreground" textAnchor="middle" dominantBaseline="central">{len.toFixed(2)} m</text>}
          {id===v.id&&tool==='select'&&(['a','b'] as const).map(k=><circle key={k} data-end={k} cx={displayed[k][0]} cy={displayed[k][1]} r=".3" className="fill-background stroke-ring" strokeWidth=".09"/>)}</g>;})}
      {plan.hangings.map(h=>{const wall=plan.walls.find(v=>v.id===h.wall)!;const [x,z]=onWall(wall,h.at,h.side*(wall.thickness/2+.1));return <circle key={h.id} className={'fill-foreground '+(id===h.id?'stroke-ring':'stroke-none')} strokeWidth=".25" data-id={h.id} cx={x} cy={z} r=".14"/>;})}
      {plan.objects.map(o=>{const [x,z]=drag?.object===o.id?drag.to:o.p;return <rect key={o.id} data-id={o.id} transform={'translate('+x+' '+z+') rotate('+(-o.angle)+')'} x={-o.width/2} y={-o.depth/2} width={o.width} height={o.depth} rx=".08" className={(o.kind==='bench'?'fill-muted-foreground ':'fill-card ')+(id===o.id?'stroke-ring':'stroke-foreground')} strokeWidth=".1"/>;})}
      {hover&&(tool==='bench'||tool==='plinth')&&(()=>{const o=newFurniture(tool,hover,'preview');return <rect pointerEvents="none" transform={'translate('+hover.join(' ')+')'} x={-o.width/2} y={-o.depth/2} width={o.width} height={o.depth} rx=".08" fillOpacity=".55" className={(tool==='bench'?'fill-muted-foreground':'fill-card')+' stroke-ring'} strokeWidth=".08" strokeDasharray=".2 .1"/>;})()}
      <g data-id="entry" transform={'translate('+entry.p.join(' ')+') rotate('+(-entry.yaw*180/Math.PI)+')'} className="fill-foreground stroke-foreground">
        <circle r=".29" className="fill-background" strokeWidth=".12"/><path d="M0 -.32 V-2.62 M-.23 -2.22 L0 -2.65 .23 -2.22" strokeWidth=".11" fill="none"/></g>
      {measured&&<Clearances plan={measured.id==='preview'?plan:measuredPlan} piece={measured} around={around}/>}
      {!!points.length&&hover&&(tool==='room'?<g pointerEvents="none"><rect x={Math.min(points[0][0],hover[0])} y={Math.min(points[0][1],hover[1])}
        width={Math.abs(points[0][0]-hover[0])} height={Math.abs(points[0][1]-hover[1])} fillOpacity=".12" className="fill-ring stroke-ring" strokeWidth=".12" strokeDasharray=".24 .12"/>
        {dimensions&&<text x={(points[0][0]+hover[0])/2} y={(points[0][1]+hover[1])/2} fontSize=".4" className="fill-muted-foreground" textAnchor="middle" dominantBaseline="central">{Math.abs(points[0][0]-hover[0]).toFixed(2)} × {Math.abs(points[0][1]-hover[1]).toFixed(2)} m</text>}</g>:
        <g pointerEvents="none"><line x1={points[points.length-1][0]} y1={points[points.length-1][1]} x2={hover[0]} y2={hover[1]} className="stroke-ring" strokeWidth=".12" strokeDasharray=".24 .12"/>
        {dimensions&&<text x={(points[points.length-1][0]+hover[0])/2} y={(points[points.length-1][1]+hover[1])/2-.35} fontSize=".36" className="fill-muted-foreground" textAnchor="middle">{lengthOf(points[points.length-1],hover).toFixed(2)} m</text>}</g>)}
      {points.length>0&&<g pointerEvents="none"><polyline points={points.join(' ')} fill="none" className="stroke-ring" strokeWidth=".1" strokeDasharray=".2 .1"/>{points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r=".16" className="fill-ring"/>)}</g>}
    </svg>
    {!!points.length&&<div className="absolute top-3 left-1/2 flex -translate-x-1/2 gap-2 rounded-lg bg-popover p-1.5 shadow ring-1 ring-foreground/10">
      {tool==='floor'&&<Button size="sm" disabled={points.length<3} onClick={finishFloor}>完成鋪地</Button>}
      <Button size="sm" variant="outline" onClick={done}>{tool==='wall'?'結束畫牆':'取消輪廓'}</Button>
    </div>}
  </div>;
}
