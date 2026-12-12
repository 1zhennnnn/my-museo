'use client';
import {useEffect,useMemo,useState} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import {isFlat,type Work,type Vec3,type WorkId} from './collection';
import {displayScale,paintingFaceOffset,paintingWidth,type Layout,type Placement} from './exhibition';
import type {Suite} from './building';
import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import {sculptureModelUrl} from './exhibitMedia';
import {ExhibitModel} from './ExhibitModel';
import {presentationBase} from './presentations';
import {StudioFurniture} from './StudioFurniture';
import {TemplateMeshes} from './TemplateMeshes';
import {closedRoomDoors,displayShelf,partSlot,templateAssets,templateParts,type TemplatePart} from './templateParts';
import {templateDoor} from './building';
import {ceilingLayers,floorLayers,entryPose,lengthOf, onWall, plot, slotKey, wallRuns, type FloorPatch,type Point,type Wall} from './freeBuild';
import {useRegistry} from './Registry';
import {ebony,frameGeometry,gilt} from './frame';
import {ribbon} from './ribbon';
import {sharedSurface,sharedTexture,type Surface} from './surfaces';

function Block({p,s,color,skin}:{p:Vec3;s:Vec3;color?:string;skin?:Surface}){
  return <mesh position={p} castShadow receiveShadow><boxGeometry args={s}/>
    {skin
      ? <meshStandardMaterial color={color??'white'} map={skin.map}
          normalMap={skin.normalMap} normalScale={new T.Vector2(.4,.4)}
          roughnessMap={skin.roughnessMap}/>
      : <meshStandardMaterial color={color??'white'} roughness={.87}/>}
  </mesh>;
}

// Warm cream plaster for the walls, after the reference, which has no white
// anywhere — the pictures carry the contrast against a warm ground, not a
// cold one. Procedural because the rooms are generated from the visitor's own
// data and there is no model file to texture.
function limestone(ctx:CanvasRenderingContext2D,size:number){
  const img=ctx.createImageData(size,size);
  let seed=47;
  function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const n=(random()-.5)*13+2*Math.sin(y/7+Math.sin(x/32))+2.8*Math.sin((x+y)/37);
    const v=238+n;
    img.data.set([v,v-7,v-16,255],i);
  }
  ctx.putImageData(img,0,0);
}

const plaqueFont='"Fancy-FreeFont1"';
// The plaque bakes its text into a canvas once, so the webfont has to be
// resident before fillText runs or the label keeps the fallback face.
let hanLoaded=false, hanRequest:Promise<void>|null=null;
function loadHan(){
  hanRequest ??= document.fonts.load(`24px ${plaqueFont}`,'展品標題名')
    .then(()=>document.fonts.ready).then(()=>{hanLoaded=true;});
  return hanRequest;
}
function useHanFont(){
  const [,bump]=useState(0);
  useEffect(()=>{
    if(hanLoaded) return;
    let live=true;
    loadHan().then(()=>{if(live) bump(n=>n+1);});
    return ()=>{live=false;};
  },[]);
  return hanLoaded;
}
function Plaque({position,workId}:{position:Vec3;workId:WorkId}){
  const {collection}=useRegistry();
  const ready=useHanFont();
  const tex=useMemo(()=>{
    const c=document.createElement('canvas'); c.width=512;c.height=280;
    const x=c.getContext('2d')!;x.fillStyle='#e8e3d6';x.fillRect(0,0,512,280);
    x.fillStyle='#322d26';x.font=`bold 33px ${plaqueFont},serif`;x.fillText(collection[workId].title,23,72);
    x.font=`24px ${plaqueFont},serif`;x.fillText(collection[workId].artist,23,137);
    x.font=`21px ${plaqueFont},sans-serif`;x.fillText(collection[workId].date,23,207);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
  },[collection,workId,ready]);
  useEffect(()=>()=>tex.dispose(),[tex]);
  return <mesh position={position}><planeGeometry args={[.4,.22]}/><meshBasicMaterial map={tex}/></mesh>;
}

function FilmSurface({video,width,height}:{video:HTMLVideoElement;width:number;height:number}){
  const texture=useMemo(()=>{const t=new T.VideoTexture(video);t.colorSpace=T.SRGBColorSpace;return t;},[video]);
  const [ratio,setRatio]=useState(()=>video.videoWidth/video.videoHeight||16/9);
  useEffect(()=>{const update=()=>setRatio(video.videoWidth/video.videoHeight||16/9);update();video.addEventListener('loadedmetadata',update);return ()=>video.removeEventListener('loadedmetadata',update);},[video]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  const w=Math.min(width,height*ratio);
  return <mesh position-z={.004}><planeGeometry args={[w,w/ratio]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>;
}
function TriggerLight({at,radius,color,editing}:{at:Vec3;radius:number;color:string;editing:boolean}){
  const eye=useMemo(()=>new T.Vector3(),[]);
  const light=useRef<T.PointLight>(null),halo=useRef<T.MeshBasicMaterial>(null);
  useFrame(({camera},dt)=>{
    if(!light.current||!halo.current)return;
    camera.getWorldPosition(eye);
    const distance=Math.hypot(eye.x-at[0],eye.z-at[2]);
    const power=editing?.4:Math.max(0,1-distance/radius);
    light.current.intensity=T.MathUtils.damp(light.current.intensity,power*15,6,dt);
    halo.current.opacity=light.current.intensity*.013;
  });
  return <group position={at}><pointLight ref={light} position-y={1.2} intensity={0} color={color} distance={radius+2}/>
    <mesh position-y={.012} rotation-x={-Math.PI/2} raycast={()=>{}}><ringGeometry args={[radius*.83,radius,64]}/><meshBasicMaterial ref={halo} color={color} transparent opacity={0} depthWrite={false}/></mesh>
  </group>;
}
export function Painting({item}:{item:Placement}){
  const {slots,collection,projection}=useRegistry();
  const slot=slots[item.slot], work=collection[item.work];
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=8;
  const w=paintingWidth(item,work,slots[item.slot].template,slots[item.slot].space), h=w/work.aspect!;
  const dark=item.frame==='dark';
  return <group position={slot.center} scale={slot.mountScale} rotation={[0,slot.yaw,0]} userData={{work:work.id,slot:item.slot}}>
    {/* `grab`: the part a visitor in a headset can take in hand — the picture
        and its frame, never the label beside it (XrHands). */}
    <group rotation={[0,0,T.MathUtils.degToRad(item.angle)]} userData={{grab:work.id}}>
      {/* Gilt, after the reference, where every frame is gold and catches the
          picture light along its mouldings. A dark frame stays dark: it is a
          choice the curator made. */}
      {item.frame!=='none'&&!slot.screen&&Math.min(w,h)>.24 &&
        <mesh geometry={frameGeometry(w,h,.064,.044)} castShadow receiveShadow>
          <meshStandardMaterial {...(dark?ebony:gilt)}/></mesh>}
      {/* Inside the frame's rebate, not stuck on the front of it: the
          moulding laps over the edge of the canvas. */}
      {!slot.screen&&<mesh position-z={paintingFaceOffset-.011} name="畫布背板">
        <boxGeometry args={[w,h,.02]}/><meshStandardMaterial color="#a99172" roughness={.95}/>
      </mesh>}
      <mesh position={[0,0,paintingFaceOffset]}><planeGeometry args={[w,h]}/>
        <meshBasicMaterial map={texture} toneMapped={false}/></mesh>
      {projection?.[work.id]&&<group position-z={paintingFaceOffset}><FilmSurface video={projection[work.id]} width={w} height={h}/></group>}
    </group>
    {!slot.group&&!slot.screen&&<Plaque position={[w/2+.4,-h/2+.1,.015]} workId={item.work}/>}
  </group>;
}

function SculpturePhoto({work}:{work:Work}){
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace;
  const aspect=work.aspect??1,w=Math.min(1.28,1.6*aspect),h=w/aspect;
  return <mesh position={[0,h/2,0]}><planeGeometry args={[w,h]}/>
    <meshBasicMaterial map={texture} side={T.DoubleSide} toneMapped={false}/></mesh>;
}
function ShelfPhoto({work,flat,width,height}:{work:Work;flat:boolean;width:number;height:number}){
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace;
  return <mesh position-y={flat?.001:height/2} rotation-x={flat?-Math.PI/2:0}>
    <planeGeometry args={[width,height]}/><meshBasicMaterial map={texture} side={T.DoubleSide} toneMapped={false}/>
  </mesh>;
}
function ShelfBronze({available,angle,scale}:{available:Vec3;angle:number;scale:number}){
  const {geometry,size}=useMemo(()=>{
    const geometry=ribbon();geometry.center();geometry.computeBoundingBox();
    const size=geometry.boundingBox!.getSize(new T.Vector3()).toArray() as Vec3;
    geometry.translate(0,size[1]/2,0);return {geometry,size};
  },[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} scale={displayScale(size,available,angle,scale)} castShadow receiveShadow>
    <meshStandardMaterial color="#a9763f" metalness={.52} roughness={.34} side={T.DoubleSide}/>
  </mesh>;
}
function DisplayWork({item}:{item:Placement}){
  const {slots,collection,projection}=useRegistry(),slot=slots[item.slot],work=collection[item.work];
  const available=slot.displaySize!,angle=T.MathUtils.degToRad(item.angle),flat=isFlat(work);
  const model=sculptureModelUrl(work),aspect=work.aspect??1;
  const fit=displayScale(flat?[aspect,.001,1]:[aspect,1,.001],available,angle,item.scale);
  return <group position={slot.center} rotation-y={slot.yaw+angle} userData={{work:work.id,slot:item.slot}}>
    {slot.screen&&projection?.[work.id]?<group position-y={.002} rotation-x={-Math.PI/2}><FilmSurface video={projection[work.id]} width={available[0]} height={available[2]}/></group>:
    <group userData={{grab:work.id}}>{model?<ExhibitModel key={model} src={model} size={available} yaw={angle} scale={item.scale} fallback={work.image&&<ShelfPhoto work={work} flat={false} width={aspect*fit} height={fit}/>}/>:work.image?<ShelfPhoto work={work} flat={flat} width={aspect*fit} height={fit}/>:
      <ShelfBronze available={available} angle={angle} scale={item.scale}/>}</group>}
  </group>;
}
function Sculpture({stone,item,id,nativeBase,part}:{part?:TemplatePart;stone?:Surface;item?:Placement;id:string;nativeBase:boolean}){
  const {slots,collection}=useRegistry();
  const [x,y,z]=slots[id].center;
  const work=item&&collection[item.work],model=work&&sculptureModelUrl(work);
  const geo=useMemo(ribbon,[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <group position={[x,y,z]} scale={part?.scale} rotation-y={(part?.angle??0)*Math.PI/180} userData={{work:item?.work,slot:id}}><group position-y={-1.85}>
    {!nativeBase&&<><Block p={[0,.045,0]} s={[1.36,.09,1.36]} color="#8c8274"/>
    <Block p={[0,.49,0]} s={[1.48,.88,1.48]} color={part?.color} skin={stone}/></>}
    {item && <group position={[0,nativeBase?-.585:0,0]}><Block p={[0,.945,0]} s={[.68,.04,.56]} color="#504235"/>
    <group position={[0,.965,0]} rotation={[0,T.MathUtils.degToRad(item.angle),0]} scale={item.scale} userData={{grab:item.work}}>
    {model?<ExhibitModel key={model} src={model} size={[1.48,2,1.48]} yaw={T.MathUtils.degToRad(item.angle)} scale={1.5} fallback={work?.image&&<SculpturePhoto work={work}/>}/>:collection[item.work].image
      ? <SculpturePhoto work={collection[item.work]}/>
      : <mesh position={[0,1.015,0]} rotation={[0,-.28,-.14]} geometry={geo} castShadow receiveShadow>
          {/* Bronze without a real HDRI: a fully metallic surface has only the
              environment to draw colour from, so the metalness is dialled back
              and the diffuse carries the form. */}
          <meshStandardMaterial color="#a9763f" metalness={.52} roughness={.34} envMapIntensity={2.6} side={T.DoubleSide}/>
        </mesh>}
    </group><Plaque position={[0,.71,.743]} workId={item.work}/></group>}
  </group></group>;
}

export function Gallery({room,layout,editing,selectedPiece}:{room:Suite;layout:Layout;editing:boolean;selectedPiece?:string}){
  if(room.blueprint)return <BuiltGallery selectedPiece={selectedPiece} room={room} layout={layout} editing={editing}/>;
  return <TemplateGallery room={room} layout={layout} editing={editing}/>;
}
/**
 * A room's template objects: their models, and the paintings, sculptures and
 * empty mounts on the display positions they carry. `parts` narrows them,
 * for the studio's cut-away view.
 */
function RoomParts({room,layout,editing,parts,cutaway}:{cutaway?:ReadonlySet<string>;room:Suite;layout:Layout;editing:boolean;parts:TemplatePart[]}){
  const {slots}=useRegistry();
  const placements=new Map(layout.placements.map(p=>[p.slot,p]));
  const occupied=new Map(layout.placements.map(p=>[p.slot,p.work]));
  const plaster=sharedSurface('gallery-plaster',()=>({draw:limestone,size:512,repeat:[3,2],relief:.5,gloss:[.8,.95]}));
  const cx=(room.minX+room.maxX)/2,cz=(room.minZ+room.maxZ)/2;
  const hosts=[
    ...parts.flatMap(p=>displayShelf(p)?[{id:p.id,slot:partSlot(room.id,p)!}]:[]),
    ...(room.blueprint?.objects??[]).filter(o=>o.kind==='plinth').map(o=>({id:o.id,slot:slotKey(room.id,o.id)})),
  ];
  const groups=room.presentations??[];
  for(const g of groups)if(g.host)occupied.set(g.host,'');
  const shownGroups=new Set(groups.filter(g=>{
    if(!cutaway||!g.host)return true;
    if(room.blueprint?.hangings.some(h=>slotKey(room.id,h.id)===g.host&&cutaway.has(h.wall)))return false;
    return !g.host.startsWith(room.id+'-')||parts.some(p=>partSlot(room.id,p)===g.host);
  }).map(g=>g.id));
  const grouped=layout.placements.filter(p=>shownGroups.has(slots[p.slot]?.group??'')&&slots[p.slot].roomId===room.id);
  const models:TemplatePart[]=hosts.flatMap(host=>{
    const slot=slots[host.slot];
    if(!slot?.displayAsset||!slot.displaySize||placements.has(host.slot))return [];
    const asset=templateAssets.get(slot.displayAsset)!;
    const scale=displayScale(asset.definition.size,slot.displaySize,0,1.3);
    return [{...asset,id:host.id,asset:slot.displayAsset,scale:[scale,scale,scale],
      angle:slot.yaw*180/Math.PI,p:[slot.center[0]-cx,slot.center[1]-room.base+asset.definition.size[1]*scale/2,slot.center[2]-cz]}];
  });
  return <>
    <group position={[cx,room.base,cz]}><TemplateMeshes roomId={room.id} parts={parts} models={models} occupied={occupied}/></group>
    {groups.flatMap(g=>{const base=presentationBase(room,g,slots);return g.zone&&base?[<TriggerLight key={g.id} at={[base.center[0],room.base,base.center[2]]} radius={g.zone.radius} color={g.zone.color} editing={editing}/>]:[];})}
    {grouped.map(item=>slots[item.slot].kind==='wall'?<Painting key={item.slot} item={item}/>:<DisplayWork key={item.slot} item={item}/>)}
    {parts.map(part=>{
      const id=partSlot(room.id,part),slot=id&&slots[id];
      if(!id||!slot||(slot.displaySize&&!slot.screen&&!displayShelf(part)))return null;
      const item=placements.get(id);
      return <group key={part.id} userData={{furniture:part.id}}>
        {slot.displaySize?<>{part.definition.virtual&&(editing||occupied.has(id)||part.displayAsset||part.id!==part.asset)&&
          <group position={slot.center} rotation-y={slot.yaw} scale={part.scale} userData={{slot:id,work:item?.work}}>
            <Block p={[0,-.885,0]} s={[1.36,.09,1.36]} color="#8c8274"/>
            <Block p={[0,-.44,0]} s={[1.48,.88,1.48]} color={part.color} skin={plaster}/>
          </group>}{item&&<DisplayWork item={item}/>}</>:slot.kind==='plinth'?(item||(editing&&part.definition.virtual))&&<Sculpture part={part} id={id} item={item} stone={plaster} nativeBase={!part.definition.virtual}/>:
          item?<Painting item={item}/>:editing&&!occupied.has(id)&&part.definition.virtual&&<group position={slot.center} scale={slot.mountScale} rotation-y={slot.yaw} userData={{slot:id}}>
            <Block p={[0,0,0]} s={[1.45,.95,.025]} color="#d9ccb7"/>
            <Block p={[0,0,.024]} s={[.24,.035,.014]} color="#896747"/><Block p={[0,0,.026]} s={[.035,.24,.014]} color="#896747"/>
          </group>}
      </group>;
    })}
  </>;
}
/** The outline round the one template object selected in the studio. */
function PartSelection({room,part}:{room:Suite;part:TemplatePart}){
  const size=part.definition.size;
  const edges=useMemo(()=>{
    const b=new T.BoxGeometry(...size.map(v=>Math.max(.06,v)+.05) as Vec3),e=new T.EdgesGeometry(b);b.dispose();return e;
  },[size]);
  useEffect(()=>()=>edges.dispose(),[edges]);
  return <group position={[(room.minX+room.maxX)/2,room.base,(room.minZ+room.maxZ)/2]}>
    <lineSegments geometry={edges} position={part.p} scale={part.scale} rotation-y={part.angle*Math.PI/180} raycast={()=>{}}>
      <lineBasicMaterial color="#a35132" depthTest={false}/>
    </lineSegments>
  </group>;
}
export function TemplateGallery({room,layout,editing}:{room:Suite;layout:Layout;editing:boolean}){
  const door=templateDoor(room);
  return <>
    <hemisphereLight args={['#fff8eb','#b7a89c',1.6]}/><ambientLight intensity={.45}/>
    <directionalLight position={[4,7,5]} intensity={1.4}/>
    <RoomParts room={room} layout={layout} editing={editing} parts={templateParts(room)}/>
    <group position={[door.x,room.base,door.z]} rotation-y={door.yaw} userData={{portal:'return-'+room.id}}>
      <mesh position={[0,1.285,0]}><planeGeometry args={[door.width,door.height]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
    </group>
  </>;
}

function Paving({floor,index}:{floor:FloorPatch;index:number}){
  const geometry=useMemo(()=>{
    const path=new T.Shape();
    floor.points.forEach(([x,z],i)=>{if(!i)path.moveTo(x,-z);else path.lineTo(x,-z);});
    path.closePath();
    const mesh=new T.ShapeGeometry(path);
    mesh.rotateX(-Math.PI/2);
    return mesh;
  },[floor]);
  const file=floor.finish==='oak'?'oak.jpg':'marble_01-diff.jpg';
  const texture=useLoader(T.TextureLoader,'/materials/'+file);
  const tile=useMemo(()=>{
    const t=texture.clone();t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(.45,.45);
    t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t;
  },[texture]);
  useEffect(()=>()=>tile.dispose(),[tile]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} userData={{floorId:floor.id}} position-y={.006+index*.0003} receiveShadow>
    <meshStandardMaterial map={tile} roughness={.68} polygonOffset polygonOffsetFactor={-1-index}/>
  </mesh>;
}
function WallPiece({a,b,base,top,depth,color,plaster,wallId}:{a:Point;b:Point;base:number;top:number;depth:number;color:string;plaster?:T.Texture;wallId?:string}){
  const span=lengthOf(a,b),height=top-base;
  const geometry=useMemo(()=>{
    const g=new T.BoxGeometry(span,height,depth);
    const uv=g.attributes.uv,n=g.attributes.normal;
    for(let i=0;i<uv.count;i++){
      const horizontal=Math.abs(n.getX(i))>.5?depth:span;
      const vertical=Math.abs(n.getY(i))>.5?depth:height;
      uv.setXY(i,uv.getX(i)*horizontal/2,uv.getY(i)*vertical/2);
    }
    return g;
  },[span,height,depth]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} receiveShadow castShadow userData={{wallId}} position={[(a[0]+b[0])/2,(base+top)/2,(a[1]+b[1])/2]} rotation-y={Math.atan2(a[1]-b[1],b[0]-a[0])}>
    <meshStandardMaterial map={plaster} color={color} roughness={.86}/>
  </mesh>;
}
function DoorLeaves({width,swing,portal}:{width:number;swing:boolean;portal?:string}){
  const oak=useLoader(T.TextureLoader,'/materials/oak.jpg');
  const root=useRef<T.Group>(null),left=useRef<T.Group>(null),right=useRef<T.Group>(null);
  const eye=useMemo(()=>new T.Vector3(),[]);
  const direction=useRef(0);
  useEffect(()=>{
    direction.current=0;
    if(left.current&&right.current)left.current.rotation.y=right.current.rotation.y=0;
  },[swing]);
  useFrame(({camera},dt)=>{
    if(!swing||!root.current||!left.current||!right.current)return;
    root.current.worldToLocal(camera.getWorldPosition(eye));
    const near=Math.abs(eye.x)<width/2+.65&&Math.abs(eye.z)<width/2+2.2&&eye.y>-.2&&eye.y<3;
    if(near&&!direction.current)direction.current=eye.z>=0?1:-1;
    const target=near?direction.current*Math.PI/2:0;
    left.current.rotation.y=T.MathUtils.damp(left.current.rotation.y,target,9,dt);
    right.current.rotation.y=-left.current.rotation.y;
    if(!near&&Math.abs(left.current.rotation.y)<.01)direction.current=0;
  });
  const leaf=width/2;
  return <group ref={root} name="展間雙扇木門" userData={{portal}}>
    {[-1,1].map(side=><group key={side} ref={side<0?left:right} position-x={side*leaf}>
      <group position-x={-side*leaf/2}>
        <mesh position-y={1.2} castShadow receiveShadow>
          <boxGeometry args={[leaf,2.4,.072]}/>
          <meshStandardMaterial map={oak} color="#967253" roughness={.58}/>
        </mesh>
        {[1,-1].map(face=><group key={face} rotation-y={face===1?0:Math.PI}>
          <Block p={[0,1.48,.04]} s={[leaf*.74,1.44,.018]} color="#694b38"/>
          <mesh position={[0,1.48,.054]} castShadow><boxGeometry args={[leaf*.68,1.38,.018]}/>
            <meshStandardMaterial map={oak} color="#bc9977" roughness={.6}/></mesh>
          <mesh position={[-side*face*leaf*.32,1.04,.09]}><boxGeometry args={[.035,.21,.066]}/>
            <meshStandardMaterial color="#b79561" metalness={.58} roughness={.32}/></mesh>
        </group>)}
      </group>
    </group>)}
  </group>;
}
function DoorSurround({w,swing,portal}:{w:Wall;swing:boolean;portal?:string}){
  const door=w.opening!,span=lengthOf(w.a,w.b),half=door.width/2;
  // Fit the casing to the smaller return even when the opening is near a corner.
  const trim=Math.min(.11,span*Math.min(door.at,1-door.at)-half,w.height-2.4);
  const [x,z]=onWall(w,door.at);
  return <group position={[x,0,z]} rotation-y={Math.atan2(w.a[1]-w.b[1],w.b[0]-w.a[0])}>
    <DoorLeaves width={door.width} swing={swing} portal={portal}/>
    {[-1,1].map(side=><group key={side}>
      <Block p={[side*(half+trim/2),1.2,0]} s={[trim,2.4,w.thickness+.072]} color="#d9cbb7"/>
      <Block p={[side*(half+trim*.80),1.2,0]} s={[trim*.12,2.4,w.thickness+.082]} color="#a68a69"/>
    </group>)}
    <Block p={[0,2.4+trim/2,0]} s={[door.width+2*trim,trim,w.thickness+.072]} color="#d9cbb7"/>
    <Block p={[0,2.4+trim*.8,0]} s={[door.width+trim*1.72,trim*.12,w.thickness+.082]} color="#a68a69"/>
  </group>;
}
function FinishedWall({w,plaster,swing,portal}:{w:Wall;plaster:T.Texture;swing:boolean;portal?:string}){
  return <group>{wallRuns(w).map(([a,b],i)=><group key={i}>
    <WallPiece a={a} b={b} depth={w.thickness} base={0} top={w.height} color={w.color} plaster={plaster} wallId={w.id}/>
    <WallPiece a={a} b={b} depth={w.thickness+.06} base={.015} top={.15} color="#bbad99"/>
    <WallPiece a={a} b={b} depth={w.thickness+.08} base={.14} top={.168} color="#d9cbb4"/>
  </group>)}
    {w.opening&&<DoorSurround w={w} swing={swing} portal={portal}/>}
    {w.opening&&<WallPiece a={onWall(w,w.opening.at-w.opening.width/2/lengthOf(w.a,w.b))} b={onWall(w,w.opening.at+w.opening.width/2/lengthOf(w.a,w.b))}
      depth={w.thickness} base={2.4} top={w.height} color={w.color} plaster={plaster} wallId={w.id}/>}
    <WallPiece a={w.a} b={w.b} depth={w.thickness+.08} base={w.height-.14} top={w.height-.05} color="#d2c3ac"/>
    <WallPiece a={w.a} b={w.b} depth={w.thickness+.14} base={w.height-.05} top={w.height} color="#eee3d1"/>
  </group>;
}
function TrackHead({x,z,height,aimZ,lit}:{x:number;z:number;height:number;aimZ:number;lit:boolean}){
  const target=useMemo(()=>new T.Object3D(),[]);
  const angle=-Math.atan2(aimZ-z,height-1.7);
  return <>
    <group position={[x,-.15,z]}>
      <Block p={[0,.06,0]} s={[.052,.17,.052]} color="#7e6b56"/>
      <group rotation-x={angle}>
        <mesh position-y={-.115}><cylinderGeometry args={[.11,.106,.24,24]}/><meshStandardMaterial color="#ab9981" metalness={.35} roughness={.5}/></mesh>
        <mesh position-y={-.239} rotation-x={Math.PI/2}><circleGeometry args={[.087,24]}/><meshBasicMaterial color="#fff0cc" toneMapped={false}/></mesh>
      </group>
    </group>
    {lit&&<><primitive object={target} position={[x,1.65-height,aimZ]}/>
      <spotLight position={[x,-.28,z]} target={target} angle={.72} penumbra={1} intensity={68} distance={17} color="#fff2d9"/></>}
  </>;
}
function Ceiling({floor,lit}:{floor:FloorPatch;lit:boolean}){
  const {points,ceiling}=floor;
  const geometry=useMemo(()=>{
    const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
    const g=new T.ExtrudeGeometry(shape,{depth:.16,bevelEnabled:false});
    g.rotateX(-Math.PI/2);
    return g;
  },[points]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  // Intersect each lighting rail with the polygon so lights follow L-shaped rooms too.
  const rails=useMemo(()=>{
    const zs=points.map(p=>p[1]),min=Math.min(...zs),depth=Math.max(...zs)-min;
    return (depth<5?[.5]:[.26,.74]).flatMap(f=>{
      const z=min+depth*f,xs:number[]=[];
      points.forEach((a,i)=>{const b=points[(i+1)%points.length];
        if((a[1]>z)!==(b[1]>z))xs.push(a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]));});
      xs.sort((a,b)=>a-b);
      return xs.flatMap((x,i)=>i%2===0&&xs[i+1]-x>1.4?[{x:(x+xs[i+1])/2,z,length:(xs[i+1]-x)*.76,toward:f<=.5?-1:1}]:[]);
    });
  },[points]);
  return <group position-y={ceiling}>
    <mesh geometry={geometry} receiveShadow><meshStandardMaterial color="#f0e8da" roughness={.94}/></mesh>
    {rails.map((r,i)=><group key={i}><group position={[r.x,-.04,r.z]}>
      <Block p={[0,0,0]} s={[r.length,.075,.1]} color="#766651"/>
      <mesh position-y={-.042}><boxGeometry args={[r.length-.08,.018,.055]}/><meshStandardMaterial color="#fff4d8" emissive="#ffdcab" emissiveIntensity={1.6}/></mesh>
    </group>
      {Array.from({length:Math.max(2,Math.ceil(r.length/3.5))},(_,j)=>{
        const count=Math.max(2,Math.ceil(r.length/3.5)),x=r.x+r.length*((j+.5)/count-.5);
        const intersections:number[]=[];
        points.forEach((a,k)=>{const b=points[(k+1)%points.length];
          if((a[0]>x)!==(b[0]>x))intersections.push(a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));});
        const ends=intersections.filter(z=>(z-r.z)*r.toward>0).sort((a,b)=>Math.abs(a-r.z)-Math.abs(b-r.z));
        return <TrackHead key={j} x={x} z={r.z} height={ceiling!} aimZ={ends[0]??r.z+r.toward}
          lit={lit&&i<2&&(j===Math.floor(count/3)||j===Math.floor(2*count/3))}/>;
      })}
    </group>)}
  </group>;
}
export function BuiltGallery({room,layout,editing,selectedPiece,cutaway,parts}:{room:Suite;layout:Layout;editing:boolean;selectedPiece?:string;cutaway?:ReadonlySet<string>;parts?:TemplatePart[]}){
  const allParts=useMemo(()=>templateParts(room),[room]);
  const chosenPart=editing?allParts.find(p=>p.id===selectedPiece):undefined;
  const plan=room.blueprint!, entry=entryPose(plan);
  const closedDoors=useMemo(()=>closedRoomDoors(plan,allParts),[plan,allParts]);
  const sky=useLoader(T.TextureLoader,'/materials/hall-dusk.jpg');
  sky.mapping=T.EquirectangularReflectionMapping;
  sky.colorSpace=T.SRGBColorSpace;
  const plasterSource=useLoader(T.TextureLoader,'/materials/white_plaster_02-diff.jpg');
  const plaster=sharedTexture('studio-limewash',(ctx,size)=>{
    ctx.fillStyle='#fffdf8';ctx.fillRect(0,0,size,size);
    ctx.globalAlpha=.095;ctx.drawImage(plasterSource.image,0,0,size,size);ctx.globalAlpha=1;
  });
  const floors=useMemo(()=>floorLayers(plan.floors),[plan.floors]);
  const roofs=useMemo(()=>ceilingLayers(floors),[floors]);
  const sunTarget=useMemo(()=>new T.Object3D(),[]);
  const {slots}=useRegistry();
  const items=layout.placements.filter(p=>p.slot.startsWith(room.id+'.'));
  return <>
    {!cutaway&&<primitive object={sky} attach="background" dispose={null}/>}
    <hemisphereLight args={['#fff5df','#b1a6a0',1.65]}/>
    <primitive object={sunTarget} position={[(room.minX+room.maxX)/2,0,(room.minZ+room.maxZ)/2]}/>
    <directionalLight position={[room.minX+24,18,room.minZ+15]} target={sunTarget} intensity={1.8} color="#ffebcf" castShadow
      shadow-mapSize={[1024,1024]} shadow-camera-left={-17} shadow-camera-right={17} shadow-camera-top={17} shadow-camera-bottom={-17} shadow-camera-far={55} shadow-normalBias={.025}/>
    <group position={[room.minX,room.base,room.minZ]}>
      <Block p={[plot.width/2,-.09,plot.depth/2]} s={[plot.width,.18,plot.depth]} color="#c9beab"/>
      {floors.map((f,i)=><Paving key={f.id} floor={f} index={i}/>)}
      {plan.walls.map(w=>cutaway?.has(w.id)?<group key={w.id} userData={{cutWall:w.id}}>
        {wallRuns(w).map(([a,b],i)=><WallPiece key={i} a={a} b={b} depth={w.thickness} base={0} top={.16} color={selectedPiece===w.id?'#bd744b':w.color}/>)}
      </group>:<group key={w.id} userData={{buildWall:w.id}}><FinishedWall w={w} plaster={plaster} swing={!editing&&!closedDoors.has(w.id)}
        portal={'wall' in plan.entry&&w.id===plan.entry.wall?'return-'+room.id:undefined}/>
        {selectedPiece===w.id&&<WallPiece a={w.a} b={w.b} depth={w.thickness+.15} base={w.height+.002} top={w.height+.04} color="#aa6444"/>}
      </group>)}
      {!cutaway&&roofs.map((f,i)=><Ceiling key={f.id} floor={f} lit={i===0}/>)}
      {plan.objects.map(o=><StudioFurniture key={o.id} piece={o} selected={editing&&selectedPiece===o.id}/>)}
      <group position={[entry.p[0],.065,entry.p[1]]} rotation-y={entry.yaw} userData={{portal:'return-'+room.id}}>
        <mesh rotation-x={-Math.PI/2}><ringGeometry args={[.51,.59,48]}/><meshBasicMaterial color="#995a34"/></mesh>
        <Block p={[0,.004,0]} s={[.92,.012,.085]} color="#b28a55"/>
      </group>
    </group>
    {editing&&plan.hangings.map(h=>{
      const slot=slotKey(room.id,h.id),s=slots[slot];
      if(cutaway?.has(h.wall)||room.presentations?.some(g=>g.host===slot)||items.some(p=>p.slot===slot))return null;
      return <group key={slot} position={s.center} rotation-y={s.yaw} userData={{slot}}>
        <Block p={[0,0,0]} s={[.72,.5,.018]} color="#b29b7f"/>
        <Block p={[0,0,.014]} s={[.68,.46,.014]} color="#f1e5d4"/>
        <Block p={[0,0,.026]} s={[.21,.028,.012]} color="#795a42"/>
        <Block p={[0,0,.026]} s={[.028,.21,.012]} color="#795a42"/>
      </group>;
    })}
    <RoomParts room={room} layout={layout} editing={editing} cutaway={cutaway} parts={parts??allParts}/>
    {chosenPart&&<PartSelection room={room} part={chosenPart}/>}
    {items.filter(p=>!cutaway||!plan.hangings.some(h=>slotKey(room.id,h.id)===p.slot&&cutaway.has(h.wall))).map(p=>slots[p.slot].kind==='wall'?<Painting key={p.slot} item={p}/>:<DisplayWork key={p.slot} item={p}/>)}
  </>;
}
