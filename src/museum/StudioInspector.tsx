'use client';
import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Checkbox} from '@/components/ui/checkbox';
import {Field,FieldDescription,FieldGroup,FieldLabel} from '@/components/ui/field';
import {Icon as QIcon} from '@/components/ui/icon';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {enclose,entryPose,hangingSpace,lengthOf,slotKey,type Blueprint,type FloorPatch,type Furnishing,type Point,type Wall} from './freeBuild';
import {isFlat,type Catalog,type Work} from './collection';
import {displayModels} from './displayModels';
import {paintingWidth,type Placement} from './exhibition';
import {aisle,centimetres,clearances,furniture,paints,polygonArea,squareMetresPerPing} from './studio';

export const finishes=[
  {id:'oak',name:'橡木',image:'/materials/oak.jpg'},
  {id:'stone',name:'大理石',image:'/materials/marble_01-diff.jpg'},
] as const;

/** Round paint chips; the chosen one carries the ring. */
export function PaintSwatches({value,onPick}:{value?:string;onPick:(hex:string)=>void}){
  return <div className="flex flex-wrap gap-2" role="group" aria-label="牆面油漆">
    {paints.map(p=><button key={p.hex} type="button" title={p.name} aria-label={p.name} aria-pressed={value?.toLowerCase()===p.hex}
      onClick={()=>onPick(p.hex)} style={{background:p.hex}}
      className={'size-icon-3xl cursor-pointer rounded-full ring-1 ring-foreground/10 transition-shadow duration-quick hover:shadow-sm '+(value?.toLowerCase()===p.hex?'outline-2 outline-offset-2 outline-ring':'')}/>)}
  </div>;
}
export function FinishSwatches({value,onPick}:{value?:FloorPatch['finish'];onPick:(finish:FloorPatch['finish'])=>void}){
  return <div className="flex flex-wrap gap-3" role="group" aria-label="地板材質">
    {finishes.map(f=><button key={f.id} type="button" aria-pressed={value===f.id} onClick={()=>onPick(f.id)}
      className="flex cursor-pointer flex-col items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
      <img src={f.image} alt="" className={'size-10 rounded-full object-cover ring-1 ring-foreground/10 '+(value===f.id?'outline-2 outline-offset-2 outline-ring':'')}/>
      {f.name}</button>)}
  </div>;
}

/**
 * Which work of the collection goes into a position. With no library panel
 * in the studio, each place a work can go chooses its own.
 */
export function WorkPicker({id,catalog,work,flat,onChoose}:{id:string;catalog:Catalog;work:Work;flat?:boolean;onChoose:(id:string)=>void}){
  const options=Object.values(catalog).filter(w=>flat===undefined||isFlat(w)===flat);
  return <Field className="gap-1.5">
    <FieldLabel htmlFor={id} className="text-xs text-muted-foreground">{flat===undefined?'要陳列的作品':flat?'要掛上的作品':'要放上的雕塑'}</FieldLabel>
    <NativeSelect id={id} className="w-full" value={flat===undefined||isFlat(work)===flat?work.id:''} onChange={e=>onChoose(e.target.value)}>
      <NativeSelectOption value="" disabled>{options.length?'選擇收藏作品':'收藏裡還沒有這類作品'}</NativeSelectOption>
      {options.map(w=><NativeSelectOption key={w.id} value={w.id}>{w.title}</NativeSelectOption>)}
    </NativeSelect>
  </Field>;
}

export type DisplayControls={
  groupName:(slot:string)=>string|undefined;
  arrange:(slot:string)=>void;
  hasSamples:(slot:string)=>boolean;
  content:(slot:string)=>string;
  exhibit:(slot:string,value:string)=>void;
  inspect:(work:string,slot:string)=>void;
};
export function DisplayPicker({slot,catalog,controls}:{slot:string;catalog:Catalog;controls:DisplayControls}){
  const group=controls.groupName(slot);
  if(group)return <Button variant="outline" onClick={()=>controls.arrange(slot)}>編輯展組「{group}」</Button>;
  const current=controls.content(slot);
  return <Field className="gap-2">
    <FieldLabel htmlFor="display-content">陳列內容</FieldLabel>
    <NativeSelect id="display-content" className="w-full" value={current} onChange={e=>controls.exhibit(slot,e.target.value)}>
      {controls.hasSamples(slot)&&<NativeSelectOption value="template">模板展品</NativeSelectOption>}
      <NativeSelectOption value="">空展位</NativeSelectOption>
      <optgroup label="我的收藏">{Object.values(catalog).map(w=><option key={w.id} value={'work:'+w.id}>{w.title}</option>)}</optgroup>
      <optgroup label="物件庫・立體展品">{displayModels.map(a=><option key={a.id} value={'model:'+a.id}>{a.label}</option>)}</optgroup>
    </NativeSelect>
    <Button size="sm" variant="outline" onClick={()=>controls.arrange(slot)}>多件陳列與排列</Button>
    {current.startsWith('work:')&&<Button size="sm" variant="outline" className="self-start" onClick={()=>controls.inspect(current.slice(5),slot)}>調整作品</Button>}
  </Field>;
}

/** A number typed in metres (or degrees); it applies as soon as it is valid. */
export function Measure({id,label,value,min,max,step,unit,onChange}:{id:string;label:string;value:number;min:number;max:number;step:number;unit:string;onChange:(n:number)=>void}){
  const shown=String(Number(value.toFixed(2)));
  const [text,setText]=useState(shown);
  useEffect(()=>setText(shown),[shown]);
  const n=Number(text),bad=text.trim()===''||!Number.isFinite(n)||n<min||n>max;
  return <Field className="gap-1.5">
    <FieldLabel htmlFor={id} className="text-xs text-muted-foreground">{label}（{unit}）</FieldLabel>
    <Input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={text} aria-invalid={bad}
      className="tabular-nums" onBlur={()=>setText(shown)}
      onChange={e=>{setText(e.target.value);const v=Number(e.target.value);if(e.target.value.trim()!==''&&Number.isFinite(v)&&v>=min&&v<=max)onChange(v);}}/>
  </Field>;
}

export function Heading({eyebrow,title,children}:{eyebrow:string;title:string;children?:React.ReactNode}){
  return <div className="flex items-start justify-between gap-2">
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-eyebrow text-muted-foreground">{eyebrow}</span>
      <h2 className="m-0 font-heading text-xl">{title}</h2>
    </div>{children}
  </div>;
}

type Props={display:DisplayControls;plan:Blueprint;roomId:string;id:string;work:Work;item?:Placement;catalog:Catalog;placements:Placement[];
  commit:(plan:Blueprint,slot?:string)=>boolean;onSelectWork:(id:string,slot:string)=>void;onPlaceSculpture:(slot:string)=>void;
  chooseWork:(id:string)=>void};

/** The properties of the one structural piece selected in the studio. */
export function StudioInspector(p:Props){
  const {plan,id}=p;
  const wall=plan.walls.find(w=>w.id===id),object=plan.objects.find(o=>o.id===id),floor=plan.floors.find(f=>f.id===id);
  const anchor=plan.hangings.find(h=>h.id===id);
  if(wall)return <WallInspector {...p} wall={wall}/>;
  if(object)return <FurnitureInspector {...p} object={object}/>;
  if(floor)return <FloorInspector {...p} floor={floor}/>;
  if(id==='entry')return <EntryInspector {...p}/>;
  if(anchor)return <div className="flex flex-col gap-4">
    <Heading eyebrow="畫位" title="空畫位"/>
    <p className="m-0 text-sm text-muted-foreground">這個位置還沒有作品。選一幅收藏作品掛上來。</p>
    <WorkPicker id="anchor-work" catalog={p.catalog} work={p.work} flat onChoose={p.chooseWork}/>
    <Button className="self-start" disabled={!isFlat(p.work)} onClick={()=>p.commit(plan,slotKey(p.roomId,anchor.id))}><QIcon name="add"/>掛上作品</Button>
  </div>;
  return null;
}

function WallInspector({plan,roomId,wall:w,work,item,catalog,placements,commit,onSelectWork,chooseWork}:Props&{wall:Wall}){
  const [side,setSide]=useState<1|-1>(1);
  const length=lengthOf(w.a,w.b);
  const update=(patch:Partial<Wall>)=>commit({...plan,walls:plan.walls.map(v=>v.id===w.id?{...v,...patch}:v)});
  function hang(e:React.MouseEvent<SVGSVGElement>){
    if(!isFlat(work))return;
    const svg=e.currentTarget,pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
    const at=pt.matrixTransform(svg.getScreenCTM()!.inverse());
    const previous=plan.hangings.find(h=>item?.slot===slotKey(roomId,h.id));
    const h={id:previous?.id??crypto.randomUUID(),wall:w.id,at:side===1?at.x/length:1-at.x/length,height:w.height-at.y,side};
    commit({...plan,hangings:[...plan.hangings.filter(v=>v.id!==h.id),h]},slotKey(roomId,h.id));
  }
  const isEntry='wall' in plan.entry&&plan.entry.wall===w.id;
  return <div className="flex flex-col gap-6">
    <Heading eyebrow="展牆" title={length.toFixed(2)+' 公尺'}/>
    <FieldGroup className="grid grid-cols-2 gap-3">
      <Measure id="wall-height" label="牆高" unit="m" value={w.height} min={2.5} max={8} step={.1} onChange={height=>update({height})}/>
      <Measure id="wall-thickness" label="牆厚" unit="m" value={w.thickness} min={.1} max={.8} step={.05} onChange={thickness=>update({thickness})}/>
    </FieldGroup>
    <div className="flex flex-col gap-2">
      <h3 className="m-0 text-sm font-medium">牆面油漆</h3>
      <PaintSwatches value={w.color} onPick={color=>update({color})}/>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">自訂顏色
        <input type="color" aria-label="自訂牆面顏色" value={w.color} onChange={e=>update({color:e.target.value})} className="h-8 w-12 cursor-pointer rounded-md border border-input bg-transparent"/></label>
    </div>
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">門洞</h3>
      {w.opening?<>
        <FieldGroup className="grid grid-cols-2 gap-3">
          <Measure id="opening-at" label="位置" unit="%" value={Math.round(w.opening.at*100)} min={1} max={99} step={1} onChange={at=>update({opening:{...w.opening!,at:at/100}})}/>
          <Measure id="opening-width" label="門寬" unit="m" value={w.opening.width} min={1} max={Math.min(5,length-.12)} step={.1} onChange={width=>update({opening:{...w.opening!,width}})}/>
        </FieldGroup>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={()=>commit({...plan,entry:{wall:w.id,side}})}>設為展間入口</Button>
          <Button size="sm" variant="ghost" disabled={isEntry} onClick={()=>update({opening:undefined})}>封起門洞</Button>
        </div>
      </>:<Button size="sm" variant="outline" className="self-start" disabled={length<1.12} onClick={()=>update({opening:{at:.5,width:Math.min(1.8,length-.12)}})}>開門洞</Button>}
    </div>
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2"><h3 className="m-0 text-sm font-medium">牆面立面</h3>
        <Button size="xs" variant="outline" onClick={()=>setSide(side===1?-1:1)}>翻面 · {side===1?'正面':'背面'}</Button></div>
      <WorkPicker id="wall-work" catalog={catalog} work={work} flat onChoose={chooseWork}/>
      <p className="m-0 text-xs text-muted-foreground">{isFlat(work)?'點牆面，決定「'+work.title+'」的位置與高度；點已掛的畫可以選取它。':'先選一幅平面作品，再點牆面。'}</p>
      <svg aria-label="點牆面掛畫" viewBox={'0 0 '+length+' '+w.height} className="h-area-sm w-full cursor-crosshair rounded-md ring-1 ring-foreground/10" onClick={hang}>
        <rect width={length} height={w.height} fill={w.color}/>
        {w.opening&&<rect x={(side===1?w.opening.at:1-w.opening.at)*length-w.opening.width/2} y={w.height-2.4} width={w.opening.width} height="2.4" className="fill-muted-foreground"/>}
        {plan.hangings.filter(h=>h.wall===w.id&&h.side===side).map(h=>{
          const placement=placements.find(pl=>pl.slot===slotKey(roomId,h.id));
          if(!placement)return null;
          const art=catalog[placement.work],width=paintingWidth(placement,art,undefined,hangingSpace(w,h)),height=width/(art.aspect??1);
          const x=(side===1?h.at:1-h.at)*length,y=w.height-h.height;
          return <g key={h.id} transform={'translate('+x+' '+y+') rotate('+(-placement.angle)+')'} onClick={e=>{e.stopPropagation();onSelectWork(art.id,placement.slot);}}>
            <title>{art.title}</title><rect x={-width/2-.035} y={-height/2-.035} width={width+.07} height={height+.07} className={art.id===work.id?'fill-ring':'fill-foreground'}/>
            <image href={art.image} x={-width/2} y={-height/2} width={width} height={height}/>
          </g>;
        })}
      </svg>
    </div>
  </div>;
}

function FurnitureInspector({plan,roomId,object:o,catalog,commit,display}:Props&{object:Furnishing}){
  const update=(patch:Partial<Furnishing>)=>commit({...plan,objects:plan.objects.map(v=>v.id===o.id?{...v,...patch}:v)});
  const gaps=clearances(plan,o);
  const names=['右','左','後','前'];
  const tight=gaps.filter(g=>g.tight);
  return <div className="flex flex-col gap-6">
    <Heading eyebrow="家具" title={furniture[o.kind].name}/>
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">位置</h3>
      <FieldGroup className="grid grid-cols-2 gap-3">
        <Measure id="piece-x" label="X" unit="m" value={o.p[0]} min={0} max={24} step={.05} onChange={x=>update({p:[x,o.p[1]] as Point})}/>
        <Measure id="piece-z" label="Z" unit="m" value={o.p[1]} min={0} max={18} step={.05} onChange={z=>update({p:[o.p[0],z] as Point})}/>
      </FieldGroup>
    </div>
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">尺寸</h3>
      <FieldGroup className="grid grid-cols-3 gap-3">
        <Measure id="piece-width" label="寬" unit="m" value={o.width} min={.4} max={6} step={.05} onChange={width=>update({width})}/>
        <Measure id="piece-depth" label="深" unit="m" value={o.depth} min={.4} max={4} step={.05} onChange={depth=>update({depth})}/>
        <Measure id="piece-height" label="高" unit="m" value={o.height} min={.25} max={3} step={.05} onChange={height=>update({height})}/>
      </FieldGroup>
    </div>
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">旋轉</h3>
      <div className="flex items-end gap-2">
        <div className="flex-1"><Measure id="piece-angle" label="角度" unit="°" value={o.angle} min={-180} max={180} step={5} onChange={angle=>update({angle})}/></div>
        <Button variant="outline" aria-label="逆時針轉 15 度" onClick={()=>update({angle:(o.angle+195)%360-180})}><QIcon name="undo"/></Button>
        <Button variant="outline" aria-label="順時針轉 15 度" onClick={()=>update({angle:(o.angle+165+360)%360-180})}><QIcon name="undo" className="-scale-x-100"/></Button>
      </div>
    </div>
    <div className="flex flex-col gap-2">
      <h3 className="m-0 text-sm font-medium">與四周的距離</h3>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        {gaps.map((g,i)=><div key={i} className="flex justify-between gap-2">
          <dt className="text-muted-foreground">{names[i]}側{g.target==='wall'?'到牆':g.target==='furniture'?'到家具':'到基地邊'}</dt>
          <dd className={'m-0 tabular-nums '+(g.tight?'text-warning':'')}>{centimetres(g.distance)}</dd></div>)}
      </dl>
      {tight.length>0&&<p className="m-0 text-xs text-warning">有 {tight.length} 處走道不到 {aisle*100} cm，觀眾不容易通過。</p>}
    </div>
    {o.kind==='plinth'&&<div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">展出作品</h3>
      <DisplayPicker slot={slotKey(roomId,o.id)} catalog={catalog} controls={display}/>
    </div>}
  </div>;
}

function FloorInspector({plan,floor:f,commit}:Props&{floor:FloorPatch}){
  const update=(patch:Partial<FloorPatch>)=>commit({...plan,floors:plan.floors.map(v=>v.id===f.id?{...v,...patch}:v)});
  const [note,setNote]=useState('');
  const area=polygonArea(f.points);
  return <div className="flex flex-col gap-6">
    <Heading eyebrow="地板" title={area.toFixed(1)+' m²'}/>
    <p className="m-0 text-sm text-muted-foreground">約 {(area/squareMetresPerPing).toFixed(1)} 坪，{f.points.length} 個轉角。</p>
    <div className="flex flex-col gap-2"><h3 className="m-0 text-sm font-medium">地板材質</h3><FinishSwatches value={f.finish} onPick={finish=>update({finish})}/></div>
    <div className="flex flex-col gap-3">
      <Field orientation="horizontal">
        <Checkbox id="floor-ceiling" checked={f.ceiling!==undefined} onCheckedChange={on=>update({ceiling:on?4.2:undefined})}/>
        <FieldLabel htmlFor="floor-ceiling" className="font-normal">天花板</FieldLabel>
      </Field>
      {f.ceiling!==undefined&&<Measure id="floor-ceiling-height" label="天花板高度" unit="m" value={f.ceiling} min={2.5} max={8} step={.1} onChange={ceiling=>update({ceiling})}/>}
    </div>
    <div className="flex flex-col gap-2">
      <Button variant="outline" className="self-start" onClick={()=>{
        const next=enclose(plan,f.points,()=>crypto.randomUUID());
        if(!next){setNote('這個輪廓無法封合，請為入口和牆角留出空間。');return;}
        if(commit(next))setNote('已沿地板補齊外牆與天花板。');
      }}>沿這塊地板補外牆與天花板</Button>
      {note&&<FieldDescription role="status">{note}</FieldDescription>}
    </div>
  </div>;
}

function EntryInspector({plan,commit}:Props){
  const pose=entryPose(plan);
  return <div className="flex flex-col gap-6">
    <Heading eyebrow="入口" title="觀眾從這裡進場"/>
    {'p' in plan.entry
      ?<Measure id="entry-angle" label="進場朝向" unit="°" value={plan.entry.angle} min={-180} max={180} step={5} onChange={angle=>commit({...plan,entry:{p:pose.p,angle}})}/>
      :<Button variant="outline" className="self-start" onClick={()=>{if('wall' in plan.entry)commit({...plan,entry:{...plan.entry,side:plan.entry.side===1?-1:1}});}}>反轉進場方向</Button>}
  </div>;
}
