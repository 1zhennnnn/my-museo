'use client';
// The objects a room is furnished with, in the one scene editor: what can be
// added (the built-in bench and plinth, and every template's objects), what is
// in the room, and the inspector for one template object. A template is only
// a room that starts with its objects already placed.
import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Icon as QIcon} from '@/components/ui/icon';
import {FieldGroup} from '@/components/ui/field';
import {Item,ItemActions,ItemContent,ItemDescription,ItemGroup,ItemMedia,ItemTitle} from '@/components/ui/item';
import {ToggleGroup,ToggleGroupItem} from '@/components/ui/toggle-group';
import Icon from './Icon';
import type {GalleryRoom} from './building';
import {isFlat,type Catalog,type Vec3,type Work} from './collection';
import type {Blueprint,Furnishing} from './freeBuild';
import {referenceIds} from './galleryDesign';
import {displayShelf,atelierParts,defaultParts,editPart,entryFacingCentre,partIcon,partOrigin,partSlot,templateAssets,templateParts,
  type Asset,type PartEdit,type TemplatePart} from './templateParts';
import {furniture,type StudioTool} from './studio';
import {DisplayPicker,type DisplayControls,Heading,Measure,WorkPicker} from './StudioInspector';
import {furnitureThumbnail,partThumbnail} from './partThumbs';

/** A copy of an object, or one from any template's library, added to this room. */
export function addPart(room:GalleryRoom,asset:Asset,original?:TemplatePart){
  const id='copy-'+crypto.randomUUID();
  const p:Vec3=original?[original.p[0]+.4,original.p[1],original.p[2]+.4]:[0,asset.p[1],0];
  const part={id,asset:asset.id,p,angle:original?.angle??0,scale:original?.scale??[1,1,1] as Vec3,color:original?.color};
  return {id,changes:editPart(room,part,{})};
}
/** Repeated labels get a number, so 長椅 1 and 長椅 2 can be told apart. */
function numbered(labels:string[]){
  const total=new Map<string,number>(),seen=new Map<string,number>();
  for(const l of labels)total.set(l,(total.get(l)??0)+1);
  return labels.map(l=>{const n=(seen.get(l)??0)+1;seen.set(l,n);return total.get(l)!>1?l+' '+n:l;});
}
const metres=(v:number[])=>v.map(n=>Number(n.toFixed(2))).join(' × ')+' m';
const itemClass=(on:boolean)=>'cursor-pointer text-left hover:bg-accent '+(on?'border-ring bg-muted/50':'');

type LibraryProps={room:GalleryRoom;plan:Blueprint;selected:string;tool:StudioTool;
  select:(id:string)=>void;chooseTool:(t:StudioTool)=>void;commitParts:(parts:PartEdit[])=>boolean};

/** Objects are grouped by what they are, in this order; anything else follows. */
const order=['座椅','展示設備','展品','燈具','裝飾','建築','投影'];
const byKind=(a:string,b:string)=>(order.indexOf(a)+1||99)-(order.indexOf(b)+1||99)||a.localeCompare(b);
/** The studio's own bench and plinth, filed with the other seats and display furniture. */
const builtIn=[{kind:'bench' as const,category:'座椅'},{kind:'plinth' as const,category:'展示設備'}];
/** 畫位 A to H are one thing to add, and so are 展畫 A to H. */
const kindLabel=(a:Asset)=>a.virtual?(a.slot==='stand'?'雕塑展台':'畫位'):a.label.replace(/\s[A-H]$/,'');
/** Everything any template or the atelier offers, once per kind of object. */
const catalogue:Asset[]=(()=>{
  const seen=new Set<string>(),out:Asset[]=[];
  for(const a of [...atelierParts,...referenceIds.flatMap(id=>defaultParts(id))]){
    const key=a.category+'|'+kindLabel(a);
    if(!seen.has(key)){seen.add(key);out.push(a);}
  }
  return out;
})();

function KindHeading({children,count}:{children:string;count?:number}){
  return <h4 className="m-0 flex items-baseline justify-between px-1 pt-1 text-xs font-medium text-muted-foreground">
    {children}{count!==undefined&&<span className="tabular-nums">{count}</span>}</h4>;
}

/** The 物件 tab: add objects, and every object in the room, both grouped by kind. */
export function ObjectLibrary({room,plan,selected,tool,select,chooseTool,commitParts}:LibraryProps){
  const [filter,setFilter]=useState('全部');
  const parts=templateParts(room);
  const partNames=numbered(parts.map(p=>p.definition.label));
  const hidden=(room.arrangement??[]).filter(e=>e.hidden&&templateAssets.has(e.id));
  const inRoom=plan.objects.length+parts.length;
  const kinds=[...new Set([...builtIn.map(b=>b.category),...catalogue.map(a=>a.category),...parts.map(p=>p.definition.category)])].sort(byKind);
  const shows=(kind:string)=>filter==='全部'||filter===kind;
  const furnitureOf=(o:Furnishing)=>builtIn.find(b=>b.kind===o.kind)!.category;
  // Two separate cards: what can be added, and what the room already has.
  const card='flex flex-col gap-2 rounded-xl bg-background p-3 ring-1 ring-foreground/10';
  return <div className="flex flex-col gap-4">
    {/* Every kind is one click away, not hidden in a menu. */}
    <ToggleGroup variant="outline" size="sm" aria-label="物件類別" className="w-full flex-wrap" value={[filter]}
      onValueChange={v=>{if(v[0])setFilter(v[0]);}}>
      {['全部',...kinds].map(c=><ToggleGroupItem key={c} value={c} className="aria-pressed:border-ring">{c}</ToggleGroupItem>)}
    </ToggleGroup>

    <section aria-labelledby="objects-add" className={card}>
      <div className="flex flex-col gap-1">
        <h3 id="objects-add" className="m-0 flex items-center gap-1.5 font-heading text-base"><QIcon name="add_circle"/>加入物件</h3>
        <p className="m-0 text-xs text-muted-foreground">長椅、展台點選後到地板上放置；其他物件會加在展間中央，再拖到想要的位置。</p>
      </div>
      {kinds.filter(shows).map(kind=>{
        const own=builtIn.filter(b=>b.category===kind),offered=catalogue.filter(a=>a.category===kind);
        if(!own.length&&!offered.length)return null;
        return <div key={kind} className="flex flex-col gap-1">
          <KindHeading>{kind}</KindHeading>
          <ItemGroup className="gap-1">
            {own.map(({kind:k})=>{const f=furniture[k];return <Item key={k} size="sm" variant={tool===k?'outline':'default'} className={itemClass(tool===k)}
              render={<button type="button" aria-pressed={tool===k}/>} onClick={()=>chooseTool(k)}>
              <ItemMedia variant="image"><FurnitureThumb kind={k} width={f.width} depth={f.depth} height={f.height}/></ItemMedia>
              <ItemContent><ItemTitle>{f.name}</ItemTitle><ItemDescription className="tabular-nums">{metres([f.width,f.depth,f.height])}</ItemDescription></ItemContent>
            </Item>;})}
            {offered.map(a=><Item key={a.id} size="sm" className={itemClass(false)}
              render={<button type="button" aria-label={'加入'+kindLabel(a)}/>} onClick={()=>{const added=addPart(room,a);if(commitParts(added.changes))select(added.id);}}>
              <ItemMedia variant="image"><PartThumb asset={a}/></ItemMedia>
              <ItemContent><ItemTitle>{kindLabel(a)}</ItemTitle><ItemDescription className="tabular-nums">{metres([a.size[0],a.size[2],a.size[1]])}</ItemDescription></ItemContent>
              <ItemActions><QIcon name="add"/></ItemActions>
            </Item>)}
          </ItemGroup>
        </div>;
      })}
    </section>

    <section aria-labelledby="objects-here" className={card}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="objects-here" className="m-0 flex items-center gap-1.5 font-heading text-base"><QIcon name="check_box"/>展間內的物件</h3>
        <span className="text-xs tabular-nums text-muted-foreground">{inRoom} 件</span>
      </div>
      {kinds.filter(shows).map(kind=>{
        const objects=plan.objects.filter(o=>furnitureOf(o)===kind);
        const mine=parts.map((v,i)=>({v,name:partNames[i]})).filter(({v})=>v.definition.category===kind);
        if(!objects.length&&!mine.length)return null;
        return <div key={kind} className="flex flex-col gap-1">
          <KindHeading count={objects.length+mine.length}>{kind}</KindHeading>
          <ItemGroup className="gap-1">
            {objects.map(o=><Item key={o.id} size="sm" variant={selected===o.id?'outline':'default'} className={itemClass(selected===o.id)}
              render={<button type="button" aria-pressed={selected===o.id}/>} onClick={()=>{chooseTool('select');select(o.id);}}>
              <ItemMedia variant="image"><FurnitureThumb kind={o.kind} width={o.width} depth={o.depth} height={o.height}/></ItemMedia>
              <ItemContent><ItemTitle>{furniture[o.kind].name}</ItemTitle><ItemDescription className="tabular-nums">{metres([o.width,o.depth,o.height])}</ItemDescription></ItemContent>
            </Item>)}
            {mine.map(({v,name})=><Item key={v.id} size="sm" variant={selected===v.id?'outline':'default'} className={itemClass(selected===v.id)}
              render={<button type="button" aria-pressed={selected===v.id}/>} onClick={()=>{chooseTool('select');select(v.id);}}>
              <ItemMedia variant="image"><PartThumb asset={v.definition}/></ItemMedia>
              <ItemContent><ItemTitle>{name}</ItemTitle></ItemContent>
            </Item>)}
          </ItemGroup>
        </div>;
      })}
      {inRoom===0&&<p className="m-0 text-sm text-muted-foreground">這間展廳還沒有物件，從上方「加入物件」開始。</p>}
      {hidden.length>0&&<div className="flex flex-col gap-2 border-t border-border pt-3">
        <h4 className="m-0 text-sm font-medium">已隱藏的模板物件</h4>
        <ItemGroup className="gap-1">{hidden.map(e=>{const a=templateAssets.get(e.id)!.definition;return <Item key={e.id} size="xs" variant="muted">
          <ItemMedia variant="image"><PartThumb asset={a}/></ItemMedia>
          <ItemContent><ItemTitle>{a.label}</ItemTitle></ItemContent>
          <ItemActions><Button size="xs" variant="ghost" onClick={()=>commitParts(editPart(room,e,{hidden:false}))}>恢復</Button></ItemActions>
        </Item>;})}</ItemGroup>
      </div>}
    </section>
  </div>;
}

/** The bench or plinth drawn as the studio draws it. */
function FurnitureThumb({kind,width,depth,height}:{kind:'bench'|'plinth';width:number;depth:number;height:number}){
  const [src,setSrc]=useState<string|null>(null);
  useEffect(()=>{
    let live=true;
    furnitureThumbnail(kind,width,depth,height).then(url=>{if(live)setSrc(url);});
    return ()=>{live=false;};
  },[kind,width,depth,height]);
  return src?<img src={src} alt="" className="size-full bg-muted object-contain"/>
    :<span className="grid size-full place-items-center bg-muted text-muted-foreground"><Icon name={kind}/></span>;
}

/** The object's own picture once it is rendered; its icon until then, and for objects with no model. */
function PartThumb({asset,className='size-full'}:{asset:Asset;className?:string}){
  const [src,setSrc]=useState<string|null>(null);
  useEffect(()=>{
    let live=true;setSrc(null);
    partThumbnail(asset.id).then(url=>{if(live)setSrc(url);});
    return ()=>{live=false;};
  },[asset.id]);
  return src?<img src={src} alt="" className={className+' bg-muted object-contain'}/>
    :<span className={className+' grid place-items-center bg-muted text-muted-foreground'}><Icon name={partIcon(asset)}/></span>;
}

type InspectorProps={display:DisplayControls;room:GalleryRoom;plan:Blueprint;part:TemplatePart;catalog:Catalog;work:Work;
  chooseWork:(id:string)=>void;assign:(slot:string)=>void;commitParts:(parts:PartEdit[])=>boolean;
  commitPlan:(plan:Blueprint)=>boolean;select:(id:string)=>void};

/** The right panel for one template object: where it is, how big, what colour, what it shows. */
export function PartInspector({room,plan,part,display,catalog,work,chooseWork,assign,commitParts,commitPlan,select}:InspectorProps){
  const update=(patch:Partial<PartEdit>)=>commitParts(editPart(room,part,patch));
  const slot=partSlot(room.id,part);
  const flat=displayShelf(part)?undefined:part.definition.slot!=='stand';
  const size=part.definition.size;
  const axis=(field:'p'|'scale',i:number,n:number)=>{const v=[...part[field]] as Vec3;v[i]=n;update({[field]:v});};
  return <div className="flex flex-col gap-6">
    <Heading eyebrow={part.definition.category} title={part.definition.label}>
      <span className="size-16 shrink-0 overflow-hidden rounded-lg ring-1 ring-foreground/10"><PartThumb asset={part.definition}/></span>
    </Heading>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={()=>{const added=addPart(room,part.definition,part);if(commitParts(added.changes))select(added.id);}}><QIcon name="content_copy"/>複製</Button>
      <Button size="sm" variant="outline" aria-label="逆時針轉 15 度" onClick={()=>update({angle:(part.angle+195)%360-180})}><QIcon name="undo"/>轉 15°</Button>
      <Button size="sm" variant="outline" aria-label="順時針轉 15 度" onClick={()=>update({angle:(part.angle+165+360)%360-180})}><QIcon name="undo" className="-scale-x-100"/>轉 15°</Button>
    </div>
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">位置</h3>
      <FieldGroup className="grid grid-cols-3 gap-3">
        <Measure id="part-x" label="X" unit="m" value={partOrigin[0]+part.p[0]} min={-13} max={37} step={.05} onChange={n=>axis('p',0,n-partOrigin[0])}/>
        <Measure id="part-z" label="Z" unit="m" value={partOrigin[1]+part.p[2]} min={-16} max={34} step={.05} onChange={n=>axis('p',2,n-partOrigin[1])}/>
        <Measure id="part-y" label="高度" unit="m" value={part.p[1]} min={-25} max={25} step={.05} onChange={n=>axis('p',1,n)}/>
      </FieldGroup>
      <Measure id="part-angle" label="角度" unit="°" value={part.angle} min={-180} max={180} step={5} onChange={angle=>update({angle})}/>
    </div>
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">尺寸</h3>
      {/* In metres, like every other object; stored as a multiple of the model's own size. */}
      <FieldGroup className="grid grid-cols-3 gap-3">
        {([['寬',0],['深',2],['高',1]] as const).map(([label,i])=>size[i]>=.02
          ?<Measure key={i} id={'part-size-'+i} label={label} unit="m" value={size[i]*part.scale[i]} min={size[i]*.1} max={size[i]*6} step={.05} onChange={n=>axis('scale',i,n/size[i])}/>
          :<Measure key={i} id={'part-size-'+i} label={label} unit="倍" value={part.scale[i]} min={.1} max={6} step={.05} onChange={n=>axis('scale',i,n)}/>)}
      </FieldGroup>
      <Button size="sm" variant="ghost" className="self-start" disabled={part.scale.every(v=>v===1)} onClick={()=>update({scale:[1,1,1]})}>恢復原尺寸</Button>
    </div>
    <div className="flex flex-col gap-2">
      <h3 className="m-0 text-sm font-medium">色調</h3>
      <div className="flex items-center gap-3">
        {/* quill-check: allow raw-color — a colour input needs a hex value; white means no tint */}
        <input type="color" aria-label="物件色調" value={part.color??'#ffffff'} onChange={e=>update({color:e.target.value})} className="h-8 w-12 cursor-pointer rounded-md border border-input bg-transparent"/>
        <Button size="sm" variant="ghost" disabled={!part.color} onClick={()=>update({color:undefined})}>恢復原色</Button>
      </div>
    </div>
    {part.definition.door&&<div className="flex flex-col gap-2">
      <h3 className="m-0 text-sm font-medium">入口</h3>
      <p className="m-0 text-xs text-muted-foreground">觀眾從大廳進來時，會出現在這扇門內側，離開時也從這裡回到大廳。</p>
      <Button size="sm" variant="outline" className="self-start" onClick={()=>commitPlan({...plan,entry:entryFacingCentre([partOrigin[0]+part.p[0],partOrigin[1]+part.p[2]])})}>設為入口</Button>
    </div>}
    {slot&&<div className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-medium">展出作品</h3>
      {flat===undefined?<DisplayPicker slot={slot} catalog={catalog} controls={display}/>:<>
      <WorkPicker id="part-work" catalog={catalog} work={work} flat={flat} onChoose={chooseWork}/>
      <Button className="self-start" disabled={isFlat(work)!==flat} onClick={()=>assign(slot)}><QIcon name="add"/>{flat?'掛上作品':'放上展台'}</Button></>}
    </div>}
  </div>;
}
