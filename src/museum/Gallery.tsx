'use client';
// THE WHITE BOXES. One detached room per museum or exhibition, and the only
// kind of space in this museum that is a room at all. Like the dreamscape it
// carries its own air and its own light, because the two have nothing in common
// — here the walls are the light source and the works carry all the contrast.
import {useEffect,useMemo,useRef,useState} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import type {Work,Vec3,WorkId} from './collection';
import {paintingWidth,type Layout,type Placement,type Slot} from './exhibition';
import {returnPortals,space,type Building,type Portal} from './building';
import {useRegistry} from './Registry';
import {ribbon} from './ribbon';

function Block({p,s,color,map}:{p:Vec3;s:Vec3;color?:string;map?:T.Texture}){
  return <mesh position={p} castShadow receiveShadow><boxGeometry args={s}/>
    <meshStandardMaterial color={color??'white'} map={map??null} roughness={.87}/></mesh>;
}

// Plaster, for the walls and the plinths. Procedural because the rooms are
// generated from the visitor's own data and there is no model file to texture.
function limestone(){
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;
  const img=ctx.createImageData(512,512);
  let seed=47;
  function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
  for(let y=0;y<512;y++) for(let x=0;x<512;x++){
    const i=(y*512+x)*4;
    const n=(random()-.5)*13+2*Math.sin(y/7+Math.sin(x/32))+2.8*Math.sin((x+y)/37);
    const v=235+n;
    img.data.set([v,v-3,v-9,255],i);
  }
  ctx.putImageData(img,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping; texture.repeat.set(3,2);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=4;
  return texture;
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

function Painting({item}:{item:Placement}){
  const {slots,collection}=useRegistry();
  const slot=slots[item.slot], work=collection[item.work];
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=8;
  const w=paintingWidth(item,work), h=w/work.aspect!;
  const dark=item.frame==='dark';
  return <group position={slot.center} rotation={[0,slot.yaw,0]} userData={{work:work.id,slot:item.slot}}>
    <group rotation={[0,0,T.MathUtils.degToRad(item.angle)]}>
      {item.frame!=='none' && <>
        <Block p={[0,0,0]} s={[w+.14,h+.14,.09]} color={dark?'#272824':'#553b26'}/>
        <Block p={[0,0,.045]} s={[w+.065,h+.065,.025]} color={dark?'#43443e':'#bda16b'}/>
      </>}
      <mesh position={[0,0,.062]}><planeGeometry args={[w,h]}/>
        <meshBasicMaterial map={texture} toneMapped={false}/></mesh>
    </group>
    <Plaque position={[w/2+.29,-h/2+.12,.015]} workId={item.work}/>
  </group>;
}

function SculpturePhoto({work}:{work:Work}){
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace;
  const aspect=work.aspect??1,w=Math.min(1.28,1.6*aspect),h=w/aspect;
  return <mesh position={[0,h/2,0]}><planeGeometry args={[w,h]}/>
    <meshBasicMaterial map={texture} side={T.DoubleSide} toneMapped={false}/></mesh>;
}
function Sculpture({stone,item,id}:{stone:T.Texture;item?:Placement;id:string}){
  const {slots,collection}=useRegistry();
  const [x,y,z]=slots[id].center;
  const geo=useMemo(ribbon,[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <group position={[x,y-1.85,z]} userData={{work:item?.work,slot:id}}>
    <Block p={[0,.045,0]} s={[1.36,.09,1.36]} color="#8c8274"/>
    <Block p={[0,.49,0]} s={[1.48,.88,1.48]} map={stone}/>
    {item && <><Block p={[0,.945,0]} s={[.68,.04,.56]} color="#504235"/>
    <group position={[0,.965,0]} rotation={[0,T.MathUtils.degToRad(item.angle),0]} scale={item.scale}>
    {collection[item.work].image
      ? <SculpturePhoto work={collection[item.work]}/>
      : <mesh position={[0,1.015,0]} rotation={[0,-.28,-.14]} geometry={geo} castShadow receiveShadow>
          {/* Bronze without a real HDRI: a fully metallic surface has only the
              environment to draw colour from, so the metalness is dialled back
              and the diffuse carries the form. */}
          <meshStandardMaterial color="#a9763f" metalness={.52} roughness={.34} envMapIntensity={2.6} side={T.DoubleSide}/>
        </mesh>}
    </group><Plaque position={[0,.71,.743]} workId={item.work}/></>}
  </group>;
}

// Track-mounted picture lights, the thing that makes a real gallery read as lit
// rather than just bright: a pooled spot on each piece, aimed from the ceiling
// in front of it. Every wall slot shares the same normal convention
// (sin(yaw), cos(yaw)) so one rule places the fixture in any room.
function PictureLight({slot}:{slot:Slot}){
  const target=useMemo(()=>new T.Object3D(),[]);
  const light=useRef<T.SpotLight>(null);
  const [cx,cy,cz]=slot.center;
  const wall=slot.kind==='wall';
  const nx=Math.sin(slot.yaw), nz=Math.cos(slot.yaw);
  const at:Vec3=wall?[cx+nx*1.28,cy+2.18,cz+nz*1.28]:[cx,cy+2.45,cz];
  useEffect(()=>{
    target.position.set(cx,wall?cy-.1:cy-.5,cz);
    if(light.current)light.current.target=target;
  },[target,cx,cy,cz,wall]);
  return <>
    <primitive object={target}/>
    <Block p={[at[0],at[1]+.3,at[2]]} s={[.05,.6,.05]} color="#d7d2c6"/>
    <mesh position={at} rotation={[0,slot.yaw,0]}>
      <cylinderGeometry args={[.055,.075,.17,16]}/>
      <meshStandardMaterial color="#e6e1d5" roughness={.6} metalness={.1}/>
    </mesh>
    <spotLight ref={light} position={at} angle={wall?.56:.5} penumbra={.78}
      intensity={wall?90:60} distance={9} decay={1.7} color="#fff3df"
      castShadow={!wall} shadow-mapSize={[1024,1024]} shadow-bias={-.0005}/>
  </>;
}

function WallText({p,yaw=0,width,height,title,lines,dark=false}:{
  p:Vec3;yaw?:number;width:number;height:number;title:string;lines:string[];dark?:boolean;
}){
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=1200;c.height=Math.round(1200*height/width);
    const ctx=c.getContext('2d')!;ctx.fillStyle=dark?'#272723':'#ebe7de';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=dark?'#ebe2ce':'#352e25';ctx.font='42px Georgia';ctx.fillText('MY MUSEO',64,83);
    ctx.fillRect(64,111,1072,2);ctx.font='70px serif';ctx.fillText(title,64,216,1060);
    ctx.font='33px sans-serif';lines.forEach((line,i)=>ctx.fillText(line,68,302+i*62,1055));
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex;
  },[width,height,title,lines,dark]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={p} rotation={[0,yaw,0]}><planeGeometry args={[width,height]}/>
    <meshBasicMaterial map={texture} toneMapped={false}/></mesh>;
}

// The way out, back to the dreamscape. It reads as a doorway in the gallery's
// own wall, which is the one thing in the room that is not a work. The light
// standing in it is cold, because that is what is on the other side.
function ReturnDoor({portal:p}:{portal:Portal}){
  const half=p.width/2, jamb=.34;
  return <group userData={{portal:'return-'+p.id}}>
    {[-1,1].map(edge=><mesh key={edge} position={[p.x-.16,p.base+p.height/2,p.z+edge*(half+jamb/2)]}>
      <boxGeometry args={[.5,p.height,jamb]}/><meshStandardMaterial color="#efece4" roughness={.9}/></mesh>)}
    <mesh position={[p.x-.16,p.base+p.height+.2,p.z]}>
      <boxGeometry args={[.5,.44,p.width+jamb*2]}/><meshStandardMaterial color="#efece4" roughness={.9}/></mesh>
    <mesh position={[p.x-.02,p.base+p.height/2,p.z]} rotation={[0,-Math.PI/2,0]}>
      <planeGeometry args={[p.width,p.height]}/>
      <meshBasicMaterial color="#cfdcf6" toneMapped={false} transparent opacity={.95}/></mesh>
    <pointLight position={[p.x-1.5,p.base+p.height*.6,p.z]} intensity={24} distance={9} color="#d8e2f6"/>
    <WallText p={[p.x-.2,p.base+p.height+.95,p.z]} yaw={-Math.PI/2} width={p.width+.6} height={1.15}
      title="返回幻境大廳" lines={['RETURN TO THE HALL']}/>
  </group>;
}

export function Gallery({plan,layout,editing}:{plan:Building;layout:Layout;editing:boolean}){
  const {slots}=useRegistry(), slotIds=Object.keys(slots);
  const plaster=useMemo(()=>limestone(),[]);
  useEffect(()=>()=>{plaster.dispose();},[plaster]);
  return <>
    {/* A closed white box: bright, even and almost fogless, so the plaster
        reads flat and the pictures carry every bit of the contrast. */}
    <color attach="background" args={['#e4ded0']}/>
    <fogExp2 attach="fog" args={['#d9cfbb',.004]}/>
    <hemisphereLight args={['#fffaf2','#cfcbc3',1.9]}/>
    <directionalLight position={[-4.8,4.25,3.8]} intensity={1.55} color="#fff1dd" castShadow
      shadow-mapSize={[2048,2048]} shadow-camera-left={-8} shadow-camera-right={8}
      shadow-camera-top={8} shadow-camera-bottom={-8} shadow-normalBias={.022} shadow-bias={-.00015}/>
    {plan.walls.map((b,i)=><Block key={i} p={b.center} s={b.size} map={plaster}/>)}
    {plan.galleries.map(g=><group key={g.id}>
      <mesh position={[(g.minX+g.maxX)/2,g.base+.003,(g.minZ+g.maxZ)/2]} rotation={[-Math.PI/2,0,0]} receiveShadow>
        <planeGeometry args={[space.width,g.maxZ-g.minZ]}/>
        <meshStandardMaterial color="#e8e5de" roughness={.95}/></mesh>
      <Block p={[(g.minX+g.maxX)/2,g.base+space.height,(g.minZ+g.maxZ)/2]} s={[space.width,.16,g.maxZ-g.minZ]} color="#f6f4ef"/>
      <Block p={[(g.minX+g.maxX)/2,g.base+space.height-1.5,g.minZ+2.6]} s={[space.width*.78,.04,.055]} color="#484945"/>
      {[.28,.72].map(f=><mesh key={f} position={[g.minX+space.width*f,g.base+space.height-1.64,g.minZ+2.6]} rotation={[.66,0,0]}>
        <cylinderGeometry args={[.075,.095,.2,12]}/><meshStandardMaterial color="#41413b"/></mesh>)}
      <pointLight position={[(g.minX+g.maxX)/2,g.base+space.height-2,(g.minZ+g.maxZ)/2]} intensity={120} distance={34} color="#fff6ea"/>
      {/* Even fill so the white box reads flat and the works carry the contrast. */}
      {[-.26,.26].map(f=><pointLight key={f} position={[g.minX+space.width*(.5+f),g.base+space.height-2.4,(g.minZ+g.maxZ)/2]} intensity={70} distance={26} color="#fffaf2"/>)}
      <WallText p={[g.maxX+.115,g.base+1.59,g.minZ+2.2]} yaw={Math.PI/2} width={.84} height={.38}
        title={g.name} lines={[g.exhibition?'EXHIBITION':'MUSEUM']}/>
    </group>)}
    {returnPortals(layout.rooms).map(p=><ReturnDoor key={'back-'+p.id} portal={p}/>)}
    {layout.placements.map(p=><PictureLight key={'light-'+p.slot} slot={slots[p.slot]}/>)}
    {layout.placements.filter(p=>slots[p.slot].kind==='wall').map(p=><Painting key={p.work} item={p}/>)}
    {editing && slotIds.filter(id=>slots[id].kind==='wall' && !layout.placements.some(p=>p.slot===id)).map(id=>
      <group key={id} position={slots[id].center} rotation={[0,slots[id].yaw,0]} userData={{slot:id}}>
        <Block p={[0,0,0]} s={[1.5,1.05,.025]} color="#ab9379"/>
        <Block p={[0,0,.017]} s={[1.43,.98,.016]} color="#d9ccb7"/>
        <Block p={[0,0,.035]} s={[.24,.035,.015]} color="#9a674a"/>
        <Block p={[0,0,.037]} s={[.035,.24,.015]} color="#9a674a"/>
      </group>)}
    {slotIds.filter(id=>slots[id].kind==='plinth').map(id=>
      <Sculpture key={id} id={id} stone={plaster} item={layout.placements.find(p=>p.slot===id)}/>)}
  </>;
}
