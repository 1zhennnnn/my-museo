'use client';
import {entryPose,floorLayers,plot,wallRuns,type Blueprint,type Point} from './freeBuild';
import {onPlan,partEdges,partIcon,partOutline,type TemplatePart} from './templateParts';

/**
 * The whole room from above, small: floors, walls (drawn and template),
 * furniture, the way in, the one piece selected, and which way the 3D
 * camera is looking.
 */
export function Minimap({plan,parts=[],selected,eye,onSelect}:{plan:Blueprint;parts?:TemplatePart[];selected:string;eye?:Point;onSelect:(id:string)=>void}){
  const entry=entryPose(plan);
  const cx=plot.width/2,cz=plot.depth/2;
  const kind=(v:TemplatePart)=>partIcon(v.definition);
  return <svg viewBox={`-.5 -.5 ${plot.width+1} ${plot.depth+1}`} className="block w-chip text-muted-foreground" role="img" aria-label="展間縮圖">
    <rect x="-.5" y="-.5" width={plot.width+1} height={plot.depth+1} rx=".8" className="fill-background"/>
    {floorLayers(plan.floors).map(f=><polygon key={f.id} points={f.points.join(' ')} className="fill-muted"/>)}
    {parts.filter(v=>kind(v)==='floor').map(v=><polygon key={v.id} points={partOutline(v).join(' ')} className="fill-muted"/>)}
    {parts.filter(v=>onPlan(v)&&!v.definition.edges?.length&&kind(v)!=='lamp'&&kind(v)!=='door').map(v=><polygon key={v.id} points={partOutline(v).join(' ')}
      className={'cursor-pointer '+(v.id===selected?'fill-ring':'fill-current')} onClick={()=>onSelect(v.id)}><title>{v.definition.label}</title></polygon>)}
    {plan.objects.map(o=><rect key={o.id} transform={`translate(${o.p[0]} ${o.p[1]}) rotate(${-o.angle})`} x={-o.width/2} y={-o.depth/2} width={o.width} height={o.depth}
      className={'cursor-pointer '+(o.id===selected?'fill-ring':'fill-current')} onClick={()=>onSelect(o.id)}><title>{o.kind==='bench'?'長椅':'展台'}</title></rect>)}
    {parts.flatMap(v=>partEdges(v).map(([a,b],i)=><line key={v.id+i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth=".35"
      className={v.id===selected?'stroke-ring':'stroke-foreground'}/>))}
    {plan.walls.flatMap(w=>wallRuns(w).map(([a,b],i)=><line key={w.id+i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={Math.max(.35,w.thickness*1.6)}
      className={w.id===selected?'stroke-ring':'stroke-foreground'}/>))}
    <circle cx={entry.p[0]} cy={entry.p[1]} r=".55" className="fill-ring"/>
    {eye&&<g transform={`translate(${cx+eye[0]*7} ${cz+eye[1]*7}) rotate(${Math.atan2(-eye[1],-eye[0])*180/Math.PI})`} className="fill-foreground">
      <path d="M1.4 0 L-.9 -1 L-.4 0 L-.9 1 Z"/></g>}
  </svg>;
}
