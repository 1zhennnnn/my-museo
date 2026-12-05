'use client';
import {useEffect,useMemo,useState} from 'react';
import {useLoader,useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Work,Vec3,WorkId} from './collection';
import {paintingWidth,type Layout,type Placement} from './exhibition';
import type {Suite} from './building';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {DoorSign} from './DoorSign';
import {useRegistry} from './Registry';
import {ebony,frameGeometry,gilt} from './frame';
import {ribbon} from './ribbon';
import {sharedSurface,type Surface} from './surfaces';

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

export function Painting({item}:{item:Placement}){
  const {slots,collection}=useRegistry();
  const slot=slots[item.slot], work=collection[item.work];
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=8;
  const w=paintingWidth(item,work,slots[item.slot].template), h=w/work.aspect!;
  const dark=item.frame==='dark';
  return <group position={slot.center} rotation={[0,slot.yaw,0]} userData={{work:work.id,slot:item.slot}}>
    <group rotation={[0,0,T.MathUtils.degToRad(item.angle)]}>
      {/* Gilt, after the reference, where every frame is gold and catches the
          picture light along its mouldings. A dark frame stays dark: it is a
          choice the curator made. */}
      {item.frame!=='none' &&
        <mesh geometry={frameGeometry(w,h,.064,.044)} castShadow receiveShadow>
          <meshStandardMaterial {...(dark?ebony:gilt)}/></mesh>}
      {/* Inside the frame's rebate, not stuck on the front of it: the
          moulding laps over the edge of the canvas. */}
      <mesh position={[0,0,.008]}><planeGeometry args={[w,h]}/>
        <meshBasicMaterial map={texture} toneMapped={false}/></mesh>
    </group>
    <Plaque position={[w/2+.4,-h/2+.1,.015]} workId={item.work}/>
  </group>;
}

function SculpturePhoto({work}:{work:Work}){
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace;
  const aspect=work.aspect??1,w=Math.min(1.28,1.6*aspect),h=w/aspect;
  return <mesh position={[0,h/2,0]}><planeGeometry args={[w,h]}/>
    <meshBasicMaterial map={texture} side={T.DoubleSide} toneMapped={false}/></mesh>;
}
function Sculpture({stone,item,id,nativeBase}:{stone:Surface;item?:Placement;id:string;nativeBase:boolean}){
  const {slots,collection}=useRegistry();
  const [x,y,z]=slots[id].center;
  const geo=useMemo(ribbon,[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <group position={[x,y-1.85,z]} userData={{work:item?.work,slot:id}}>
    {!nativeBase&&<><Block p={[0,.045,0]} s={[1.36,.09,1.36]} color="#8c8274"/>
    <Block p={[0,.49,0]} s={[1.48,.88,1.48]} skin={stone}/></>}
    {item && <group position={[0,nativeBase?-.585:0,0]}><Block p={[0,.945,0]} s={[.68,.04,.56]} color="#504235"/>
    <group position={[0,.965,0]} rotation={[0,T.MathUtils.degToRad(item.angle),0]} scale={item.scale}>
    {collection[item.work].image
      ? <SculpturePhoto work={collection[item.work]}/>
      : <mesh position={[0,1.015,0]} rotation={[0,-.28,-.14]} geometry={geo} castShadow receiveShadow>
          {/* Bronze without a real HDRI: a fully metallic surface has only the
              environment to draw colour from, so the metalness is dialled back
              and the diffuse carries the form. */}
          <meshStandardMaterial color="#a9763f" metalness={.52} roughness={.34} envMapIntensity={2.6} side={T.DoubleSide}/>
        </mesh>}
    </group><Plaque position={[0,.71,.743]} workId={item.work}/></group>}
  </group>;
}

export function Gallery({room,layout,editing}:{room:Suite;layout:Layout;editing:boolean}){
  const {slots}=useRegistry();
  const file=useLoader(GLTFLoader,'/galleries/'+room.design.model+'.glb');
  const sampleSlots=useMemo(()=>[...'abcdefgh','stand'].map(key=>room.id+'-'+key),[room.id]);
  const items=useMemo(()=>layout.placements.filter(p=>sampleSlots.includes(p.slot)),[layout.placements,sampleSlots]);
  const model=useMemo(()=>{
    const root=file.scene.clone(true);
    const materials=new Map<T.Material,T.Material>();
    let projection:T.Texture|undefined;
    function adapt(m:T.MeshStandardMaterial){
      const cached=materials.get(m);
      if(cached)return cached;
      let result:T.Material=m;
      if(m.name.startsWith('Gallery bake')||m.name.startsWith('Print ')||m.name==='Projected light'){
        let map=m.map;
        if(map && m.name==='Projected light'){
          projection=map.clone();projection.wrapS=T.RepeatWrapping;projection.needsUpdate=true;map=projection;
        }
        result=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false});
      }else if(m.name.startsWith('Glass')){
        result=m.clone();result.depthWrite=false;result.side=T.DoubleSide;
      }
      if(result!==m)materials.set(m,result);
      return result;
    }
    const removed:T.Object3D[]=[];
    root.traverse(o=>{
      if(o.name.startsWith('Sample_')){
        const slot=room.id+'-'+o.name.slice(7);
        if(items.some(p=>p.slot===slot)||editing)removed.push(o);
        else o.userData.slot=slot;
      }
      if(o instanceof T.Mesh)o.material=Array.isArray(o.material)?o.material.map(adapt):adapt(o.material);
    });
    for(const o of removed)o.removeFromParent();
    return {root,materials,projection};
  },[file,room.id,items,editing]);
  useEffect(()=>()=>{model.materials.forEach(m=>m.dispose());model.projection?.dispose();},[model]);
  const motion=useMemo(()=>window.matchMedia('(prefers-reduced-motion: reduce)'),[]);
  useFrame((_,dt)=>{if(model.projection&&!motion.matches)model.projection.offset.x=(model.projection.offset.x+Math.min(.12,dt)*.014)%1;});
  const plaster=sharedSurface('gallery-plaster',()=>({draw:limestone,size:512,repeat:[3,2],relief:.5,gloss:[.8,.95]}));
  const cx=(room.minX+room.maxX)/2,cz=(room.minZ+room.maxZ)/2;
  const stand=room.id+'-stand', onStand=items.find(p=>p.slot===stand);
  return <>
    <hemisphereLight args={['#fff8eb','#b7a89c',1.6]}/><ambientLight intensity={.45}/>
    <directionalLight position={[4,7,5]} intensity={1.4}/>
    <group name={'Gallery-'+room.id} position={[cx,room.base,cz]}><primitive object={model.root} dispose={null}/></group>
    <group position={[room.maxX-.38,room.base,cz]} rotation={[0,-Math.PI/2,0]} userData={{portal:'return-'+room.id}}>
      <DoorSign text="返回大廳" position={[0,1.74,-.154]} width={.86} light={['blackbox','salon','craft'].includes(room.design.model)}/>
      <mesh position={[0,1.285,0]}><planeGeometry args={[1.45,2.57]}/>
        <meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
    </group>
    {items.filter(p=>slots[p.slot].kind==='wall').map(p=><Painting key={p.slot} item={p}/>)}
    {(onStand||editing)&&<Sculpture id={stand} item={onStand} stone={plaster} nativeBase={room.design.model==='oval'}/>}
    {editing&&sampleSlots.filter(id=>slots[id].kind==='wall'&&!items.some(p=>p.slot===id)).map(id=>
      <group key={id} position={slots[id].center} rotation={[0,slots[id].yaw,0]} userData={{slot:id}}>
        <Block p={[0,0,0]} s={[1.5,1.05,.025]} color="#ab9379"/>
        <Block p={[0,0,.018]} s={[1.43,.98,.015]} color="#d9ccb7"/>
        <Block p={[0,0,.034]} s={[.24,.035,.014]} color="#9a674a"/>
        <Block p={[0,0,.035]} s={[.035,.24,.014]} color="#9a674a"/>
      </group>)}
  </>;
}
