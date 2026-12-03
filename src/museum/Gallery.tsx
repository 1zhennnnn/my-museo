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
import {Wisteria} from './Foliage';
import {sharedSurface,sharedTexture,stoneGrain,type Surface} from './surfaces';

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

/** The floor of a gallery: rose marble, as in the reference, lightly veined. */
function roseMarble(ctx:CanvasRenderingContext2D,size:number){
  ctx.fillStyle='#e7d3dc';ctx.fillRect(0,0,size,size);
  let seed=3301;
  const roll=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<22;i++){
    ctx.beginPath();
    let x=roll()*size,y=roll()*size;
    ctx.moveTo(x,y);
    for(let k=0;k<20;k++){x+=(roll()-.35)*42;y+=(roll()-.5)*26;ctx.lineTo(x,y);}
    ctx.strokeStyle=i%3?'#ffffff80':'#c5a2b45e';
    ctx.lineWidth=.5+roll()*2.1;ctx.stroke();
  }
}

/** What is above the glazing: sky, and the blossom the reference has in it. */
function skylight(ctx:CanvasRenderingContext2D,size:number){
  const g=ctx.createLinearGradient(0,0,0,size);
  g.addColorStop(0,'#bcd9f4');g.addColorStop(.5,'#e3d4ee');g.addColorStop(1,'#fbdce4');
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  let seed=6677;
  const roll=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<120;i++){
    const x=roll()*size,y=roll()*size,r=2+roll()*7;
    ctx.fillStyle=roll()>.4?'#f6c9d8bb':'#ffffffa8';
    ctx.beginPath();ctx.ellipse(x,y,r,r*.7,roll()*3,0,6.3);ctx.fill();
  }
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
      {/* Gilt, after the reference, where every frame is gold and catches the
          picture light along its mouldings. A dark frame stays dark: it is a
          choice the curator made. */}
      {item.frame!=='none' && <>
        <mesh position={[0,0,0]} castShadow receiveShadow>
          <boxGeometry args={[w+.26,h+.26,.11]}/>
          <meshStandardMaterial color={dark?'#272824':'#b08b45'}
            roughness={dark?.8:.34} metalness={dark?.05:.72} envMapIntensity={1.5}/></mesh>
        <mesh position={[0,0,.04]}>
          <boxGeometry args={[w+.1,h+.1,.03]}/>
          <meshStandardMaterial color={dark?'#43443e':'#e2c589'}
            roughness={dark?.7:.26} metalness={dark?.05:.8} envMapIntensity={1.9}/></mesh>
      </>}
      <mesh position={[0,0,.072]}><planeGeometry args={[w,h]}/>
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
function Sculpture({stone,item,id}:{stone:Surface;item?:Placement;id:string}){
  const {slots,collection}=useRegistry();
  const [x,y,z]=slots[id].center;
  const geo=useMemo(ribbon,[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return <group position={[x,y-1.85,z]} userData={{work:item?.work,slot:id}}>
    <Block p={[0,.045,0]} s={[1.36,.09,1.36]} color="#8c8274"/>
    <Block p={[0,.49,0]} s={[1.48,.88,1.48]} skin={stone}/>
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
      intensity={wall?34:26} distance={8} decay={1.8} color="#fff3df"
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

/**
 * The roof. Two cream slabs with a glazed strip between them down the length
 * of the room: in the reference there are no lamps on the ceiling at all,
 * only a long skylight and the daylight falling out of it. An earlier attempt
 * extruded a barrel vault, which closed over the opening and lit the room
 * like a furnace.
 */
function Roof({g,sky}:{g:Building['galleries'][number];sky:T.Texture}){
  const midX=(g.minX+g.maxX)/2, midZ=(g.minZ+g.maxZ)/2, depth=g.maxZ-g.minZ;
  const top=g.base+space.height, glazed=space.width*.26;
  const side=(space.width-glazed)/2;
  return <group>
    {[-1,1].map(e=><mesh key={e} castShadow receiveShadow
      position={[midX+e*(glazed+side)/2,top,midZ]}>
      <boxGeometry args={[side,.18,depth]}/>
      <meshStandardMaterial color="#f7ece0" roughness={.95}/></mesh>)}
    {/* The glazing, set a little above the soffit so the opening has a reveal. */}
    <mesh position={[midX,top-.04,midZ]} rotation={[Math.PI/2,0,0]} raycast={()=>null}>
      <planeGeometry args={[glazed,depth]}/>
      <meshBasicMaterial map={sky}/></mesh>
    {[-1,1].map(e=><mesh key={'j'+e} position={[midX+e*glazed/2,top-.02,midZ]}>
      <boxGeometry args={[.14,.3,depth]}/>
      <meshStandardMaterial color="#fdf6ee" roughness={.7}/></mesh>)}
    {/* Glazing bars across it. */}
    {Array.from({length:8},(_,i)=><mesh key={i} raycast={()=>null}
      position={[midX,top-.07,g.minZ+depth*(i+.5)/8]}>
      <boxGeometry args={[glazed,.06,.1]}/>
      <meshStandardMaterial color="#fdf6ee" roughness={.7}/></mesh>)}
    {/* Daylight out of the opening, which is most of the light in this room. */}
    {[-.3,0,.3].map(f=><pointLight key={f} color="#fff3e2" intensity={30} distance={20} decay={1.7}
      position={[midX,top-1.4,midZ+depth*f]}/>)}
  </group>;
}

/**
 * The room going on. Two shallow arched niches in the long wall, each with a
 * lit recess behind it, which is what the reference's enfilade reads as from
 * where the visitor stands. They are set at the ends of the wall, where no
 * work hangs, so nothing has to move to make room for them — and they are
 * recesses, not openings, so the collision plan is unchanged.
 */
function Enfilade({g}:{g:Building['galleries'][number]}){
  const depth=g.maxZ-g.minZ, half=1.25, spring=2.5;
  const outline=useMemo(()=>{
    const s=new T.Shape();
    s.moveTo(-half,0);s.lineTo(-half,spring);
    for(let i=0;i<=28;i++){
      const a=Math.PI*(1-i/28);
      s.lineTo(half*Math.cos(a),spring+half*Math.sin(a));
    }
    s.lineTo(half,0);s.closePath();
    return s;
  },[]);
  const band=useMemo(()=>{
    const outer=new T.Shape();
    const w=half+.26;
    outer.moveTo(-w,0);outer.lineTo(-w,spring);
    for(let i=0;i<=28;i++){
      const a=Math.PI*(1-i/28);
      outer.lineTo(w*Math.cos(a),spring+w*Math.sin(a));
    }
    outer.lineTo(w,0);outer.closePath();
    outer.holes.push(new T.Path(outline.getPoints(40)));
    return new T.ExtrudeGeometry(outer,{depth:.22,bevelEnabled:false});
  },[outline]);
  const face=useMemo(()=>new T.ShapeGeometry(outline,24),[outline]);
  useEffect(()=>()=>{band.dispose();face.dispose();},[band,face]);
  return <>{[.12,.88].map((f,i)=>{
    const z=g.minZ+depth*f;
    return <group key={f} position={[g.minX+.13,g.base,z]} rotation={[0,Math.PI/2,0]}>
      {/* The far room, a little way back and lit from above. */}
      <mesh geometry={face} position={[0,0,-.95]} raycast={()=>null} receiveShadow>
        <meshStandardMaterial color={i?'#e7dcef':'#f0dfd6'} roughness={.95}/></mesh>
      <mesh geometry={band} position={[0,0,-.06]} castShadow>
        <meshStandardMaterial color="#fbf0e4" roughness={.8}/></mesh>
      <pointLight position={[0,spring*.8,-.7]} intensity={9} distance={5} decay={1.7}
        color="#fff2e2"/>
    </group>;
  })}</>;
}

/** A bench of the same bouclé as the hall's, down the middle of the room. */
function RoomBench({g}:{g:Building['galleries'][number]}){
  const midX=(g.minX+g.maxX)/2, midZ=(g.minZ+g.maxZ)/2;
  const seat=useMemo(()=>new T.TorusGeometry(1.7,.36,12,36,1.9),[]);
  const foot=useMemo(()=>new T.TorusGeometry(1.7,.07,8,36,1.9),[]);
  useEffect(()=>()=>{seat.dispose();foot.dispose();},[seat,foot]);
  return <group position={[midX-1.2,0,midZ+3.4]} rotation={[0,2.3,0]}>
    <group rotation={[-Math.PI/2,0,0]}>
      <mesh geometry={seat} position={[0,0,.4]} scale={[1,1,.5]} castShadow receiveShadow>
        <meshStandardMaterial color="#fbf2e9" roughness={.97}/></mesh>
      <mesh geometry={foot} position={[0,0,.05]} scale={[1,1,.6]} castShadow>
        <meshStandardMaterial color="#c9a46a" roughness={.34} metalness={.72} envMapIntensity={1.5}/></mesh>
    </group>
  </group>;
}

export function Gallery({plan,layout,editing}:{plan:Building;layout:Layout;editing:boolean}){
  const {slots}=useRegistry(), slotIds=Object.keys(slots);
  // Shared by name across every gallery and every mount: a room's plaster is
  // a property of the museum, not of the component that asked for it first.
  const plaster=sharedSurface('gallery-plaster',()=>({draw:limestone,size:512,
    repeat:[3,2],relief:.5,gloss:[.8,.95]}));
  const floor=sharedSurface('gallery-floor',()=>({draw:roseMarble,size:512,
    repeat:[9,7],relief:.7,gloss:[.26,.46],height:stoneGrain}));
  const sky=sharedTexture('gallery-skylight',skylight,256,[1,1]);
  return <>
    {/* A warm room lit from above. The old version was a cold white box with
        track lighting; the reference has cream plaster, a rose marble floor
        and one long skylight, and the pictures read against warm, not white. */}
    <color attach="background" args={['#efe2d6']}/>
    <fogExp2 attach="fog" args={['#eadcd2',.0035]}/>
    <hemisphereLight args={['#fff4e8','#e4cdd2',.86]}/>
    <ambientLight intensity={.1} color="#fff0e4"/>
    <directionalLight position={[-4.8,5.4,3.8]} intensity={.8} color="#fff1dd" castShadow
      shadow-mapSize={[2048,2048]} shadow-camera-left={-16} shadow-camera-right={16}
      shadow-camera-top={16} shadow-camera-bottom={-16} shadow-normalBias={.022} shadow-bias={-.00015}/>
    {plan.walls.map((b,i)=><Block key={i} p={b.center} s={b.size} skin={plaster}/>)}
    {plan.galleries.map(g=><group key={g.id}>
      <mesh position={[(g.minX+g.maxX)/2,g.base+.003,(g.minZ+g.maxZ)/2]} rotation={[-Math.PI/2,0,0]} receiveShadow>
        <planeGeometry args={[space.width,g.maxZ-g.minZ]}/>
        <meshStandardMaterial map={floor.map} normalMap={floor.normalMap}
          normalScale={new T.Vector2(.3,.3)} roughnessMap={floor.roughnessMap}
          metalness={.16} envMapIntensity={.9}/></mesh>
      <Roof g={g} sky={sky}/>
      <Enfilade g={g}/>
      <RoomBench g={g}/>
      {/* Wisteria over the far left corner, which is where it falls in the
          reference's view down the room. */}
      <Wisteria seed={23} width={4.6} drop={3.2} strands={16}
        at={[g.minX+2.6,g.base+space.height-.5,g.maxZ-2.2]}/>
      {/* A skirting, which the reference has and a white box never did. */}
      {[[g.minZ,0],[g.maxZ,0]].map(([z],i)=>
        <Block key={'s'+i} p={[(g.minX+g.maxX)/2,g.base+.14,z+(i?-.09:.09)]}
          s={[space.width,.28,.18]} color="#f3e6d8"/>)}
      <Block p={[g.minX+.09,g.base+.14,(g.minZ+g.maxZ)/2]} s={[.18,.28,g.maxZ-g.minZ]} color="#f3e6d8"/>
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
