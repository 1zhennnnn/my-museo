'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { type Work, type Vec3, type WorkId } from './collection';
import { paintingWidth, type Placement, type Layout, type Slot } from './exhibition';
import {GrandHall,Timber} from './GrandHall';
import {space,type Building} from './building';
import {useRegistry} from './Registry';
import Wings from './Wings';
import { ribbon } from './ribbon';
import { solidWalls, lintel, plinth, room, arcadeZ, piers } from './room';

function limestone() {
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;
  const img=ctx.createImageData(512,512);
  let seed=47;
  function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
  for(let y=0;y<512;y++) for(let x=0;x<512;x++) {
    const i=(y*512+x)*4;
    const n=(random()-.5)*13+2*Math.sin(y/7+Math.sin(x/32))+2.8*Math.sin((x+y)/37);
    const v=228+n;
    img.data.set([v,v-6,v-16,255],i);
  }
  ctx.putImageData(img,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping; texture.repeat.set(3,2);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=4;
  return texture;
}
// A soft studio box supplies the diffuse bounce a real gallery gets from its
// own white walls. Applied to the whole scene it lifts the plaster and the
// floor into a brighter, airier room, and it gives metal something to reflect
// — without it the bronze had no light source at all and rendered solid black.
function useStudioEnvironment(intensity:number){
  const gl=useThree(s=>s.gl), scene=useThree(s=>s.scene);
  const env=useMemo(()=>{
    const studio=new RoomEnvironment(), gen=new T.PMREMGenerator(gl);
    const target=gen.fromScene(studio,.04);studio.dispose();gen.dispose();return target;
  },[gl]);
  useEffect(()=>()=>{env.dispose();},[env]);
  useEffect(()=>{
    scene.environment=env.texture;scene.environmentIntensity=intensity;
    return ()=>{scene.environment=null;};
  },[scene,env,intensity]);
}

// The air and the light, which are not the same in the two kinds of space this
// museum has. A white box wants flat, bright, even light and crisp air; the
// hall wants its edges to dissolve and its own lamps and doorways to be the
// only things giving light. Both are scene-wide settings in three.js, so they
// follow the camera between the two and are eased rather than switched —
// walking through a doorway is a transition, not a cut.
const air={
  hall:{fog:.026,sky:.16,sun:.06,env:.18},
  room:{fog:.004,sky:1.8,sun:1.65,env:.64},
};
function Atmosphere({plan}:{plan:Building}){
  const scene=useThree(s=>s.scene);
  const sky=useRef<T.HemisphereLight>(null), sun=useRef<T.DirectionalLight>(null);
  const fog=useMemo(()=>new T.FogExp2(0x4a463f,air.room.fog),[]);
  const mist=useMemo(()=>new T.Color('#4a463f'),[]);
  const indoors=useMemo(()=>new T.Color('#d9cfbb'),[]);
  const here=useMemo(()=>new T.Vector3(),[]);
  useEffect(()=>{scene.fog=fog;return ()=>{scene.fog=null;};},[scene,fog]);
  useFrame(({camera},delta)=>{
    // The camera rides a rig, so its own position is local to that rig.
    camera.getWorldPosition(here);
    const h=plan.hall;
    const to=air[Math.hypot(here.x-h.cx,here.z-h.cz)<space.gap?'hall':'room'];
    const ease=Math.min(1,delta*3.4), step=(from:number,goal:number)=>from+(goal-from)*ease;
    fog.density=step(fog.density,to.fog);
    fog.color.lerp(to===air.hall?mist:indoors,ease);
    if(sky.current)sky.current.intensity=step(sky.current.intensity,to.sky);
    if(sun.current)sun.current.intensity=step(sun.current.intensity,to.sun);
    scene.environmentIntensity=step(scene.environmentIntensity,to.env);
  });
  return <>
    <hemisphereLight ref={sky} args={['#fffaf2','#c7c3bb',air.room.sky]}/>
    <directionalLight ref={sun} position={[-4.8,4.25,3.8]} intensity={air.room.sun} color="#fff1dd" castShadow shadow-mapSize={[2048,2048]}
      shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-normalBias={.022} shadow-bias={-.00015}/>
  </>;
}

function Block({p,s,color,map}:{p:Vec3;s:Vec3;color?:string;map?:T.Texture}) {
  return <mesh position={p} castShadow receiveShadow><boxGeometry args={s}/><meshStandardMaterial color={color??'white'} map={map??null} roughness={.87}/></mesh>;
}

function Painting({item}:{item:Placement}) {
  const {slots,collection}=useRegistry();
  const slot = slots[item.slot], work = collection[item.work];
  const texture = useLoader(T.TextureLoader, work.image!);
  texture.colorSpace = T.SRGBColorSpace; texture.anisotropy = 8;
  const w = paintingWidth(item,work), h = w/work.aspect!;
  const dark = item.frame === 'dark';
  return <group position={slot.center} rotation={[0,slot.yaw,0]} userData={{work:work.id,slot:item.slot}}>
    <group rotation={[0,0,T.MathUtils.degToRad(item.angle)]}>
      {item.frame !== 'none' && <>
        <Block p={[0,0,0]} s={[w+.14,h+.14,.09]} color={dark?'#272824':'#553b26'}/>
        <Block p={[0,0,.045]} s={[w+.065,h+.065,.025]} color={dark?'#43443e':'#bda16b'}/>
      </>}
      <mesh position={[0,0,.062]}><planeGeometry args={[w,h]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>
    </group>
    <Plaque position={[w/2+.29,-h/2+.12,.015]} workId={item.work}/>
  </group>;
}
const plaqueFont='"Fancy-FreeFont1"';
// The plaque bakes its text into a canvas once, so the webfont has to be
// resident before fillText runs or the label keeps the fallback face. The
// request waits for mount, by which point the stylesheet declaring the
// @font-face has been applied.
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
  },[workId,ready]);
  useEffect(()=>()=>tex.dispose(),[tex]);
  return <mesh position={position}><planeGeometry args={[.4,.22]}/><meshBasicMaterial map={tex}/></mesh>;
}

function SculpturePhoto({work}:{work:Work}){
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace;
  const aspect=work.aspect??1,w=Math.min(1.28,1.6*aspect),h=w/aspect;
  return <mesh position={[0,h/2,0]}><planeGeometry args={[w,h]}/><meshBasicMaterial map={texture} side={T.DoubleSide} toneMapped={false}/></mesh>;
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
    {collection[item.work].image?<SculpturePhoto work={collection[item.work]}/>:<mesh position={[0,1.015,0]} rotation={[0,-.28,-.14]} geometry={geo} castShadow receiveShadow>
      {/* Bronze without a real HDRI: a fully metallic surface has only the
          environment to draw colour from, which is why the original metalness
          of .94 rendered the piece solid black. Dialling the metalness back
          lets the diffuse bronze carry the form while the scene environment
          supplies the sheen. */}
      <meshStandardMaterial color="#a9763f" metalness={.52} roughness={.34} envMapIntensity={2.6} side={T.DoubleSide}/>
    </mesh>}
    </group><Plaque position={[0,.71,.743]} workId={item.work}/></>}
  </group>;
}

// Shallow arched window recess with stone jambs and a continuous curved frame.
function ArchWindow({z}:{z:number}) {
  const outline=useMemo(()=>{
    const shape=new T.Shape();shape.moveTo(-.89,0);shape.lineTo(.89,0);shape.lineTo(.89,1.83);
    shape.absarc(0,1.83,.89,0,Math.PI,false);shape.closePath();
    const pts=[new T.Vector3(-.89,0,0),new T.Vector3(-.89,1.83,0)];
    for(let i=1;i<=32;i++){
      const a=Math.PI-Math.PI*i/32;pts.push(new T.Vector3(.89*Math.cos(a),1.83+.89*Math.sin(a),0));
    }
    pts.push(new T.Vector3(.89,0,0));return {shape,pts};
  },[]);
  return <group position={[-8.758,.93,z]} rotation={[0,Math.PI/2,0]}>
    <mesh><shapeGeometry args={[outline.shape]}/><meshBasicMaterial color="#ffecd2" toneMapped={false}/></mesh>
    {outline.pts.slice(1).map((p,i)=>{
      const prev=outline.pts[i],diff=p.clone().sub(prev);
      return <mesh key={i} position={prev.clone().addScaledVector(diff,.5)} rotation={[0,0,Math.atan2(diff.y,diff.x)-Math.PI/2]}>
        <boxGeometry args={[.085,diff.length()+.018,.11]}/><meshStandardMaterial color="#ab9b82"/></mesh>;
    })}
    <Block p={[0,1.35,.02]} s={[.034,2.68,.04]} color="#b7a991"/>
    <Block p={[0,1.82,.03]} s={[1.73,.036,.04]} color="#b7a991"/>
    <Block p={[0,-.045,.02]} s={[2.02,.13,.23]} color="#c2b29a"/>
  </group>;
}
function Arcade(){
  const bays=useMemo(()=>[[-8.8,-5.58],[-4.91,4.91],[5.58,8.8]].map(([left,right])=>{
    const half=(right-left)/2, center=(left+right)/2;
    const spring=2.56,rise=Math.min(2.32,half);
    const shape=new T.Shape();
    shape.moveTo(left,room.height);shape.lineTo(left,spring);
    for(let i=0;i<=48;i++){
      const a=Math.PI*(1-i/48);
      shape.lineTo(center+half*Math.cos(a),spring+rise*Math.sin(a));
    }
    shape.lineTo(right,room.height);shape.closePath();return shape;
  }),[]);
  return <group>
    {piers.map((p,i)=><Block key={i} p={p.center} s={p.size} color="#eeeae2"/>)}
    {bays.map((shape,i)=><mesh key={i} position={[0,0,arcadeZ-.2]} castShadow receiveShadow>
      <extrudeGeometry args={[shape,{depth:.4,bevelEnabled:false}]}/><meshStandardMaterial color="#eeeae2" roughness={.91}/>
    </mesh>)}
  </group>;
}
// Track-mounted picture lights, the thing that makes a real gallery read as
// lit rather than just bright: a pooled spot on each piece, aimed from the
// ceiling in front of it. Every wall slot shares the same normal convention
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
    {/* the fixture itself: a short stem off the ceiling and a small head */}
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

export function Architecture({layout,editing,plan}:{layout:Layout;editing:boolean;plan:Building}){
  const {slots}=useRegistry(),slotIds=Object.keys(slots);
  useStudioEnvironment(.64);
  const plaster=useMemo(()=>limestone(),[]);
  useEffect(()=>()=>{plaster.dispose();},[plaster]);
  return <>
    <color attach="background" args={['#d9cfbb']}/>
    <pointLight position={[1.9,3.4,-2.6]} color="#ffdda9" intensity={13} distance={10}/>
    <Atmosphere plan={plan}/>
    <GrandHall plan={plan} rooms={layout.rooms}/><Wings/><Arcade/>
    <Timber x={0} z={1.84} w={18.27} d={21.76}/>
    <Block p={[0,room.height+.08,1.84]} s={[18.27,.16,21.76]} map={plaster}/>
    {[...solidWalls,lintel].map((b,i)=><Block key={i} p={b.center} s={b.size} map={plaster}/>)}
    {[-5.84,0,4.72].map(z=><ArchWindow key={z} z={z}/>)}
    {[-7.17,-2.37,2.43,7.23].map(z=><group key={z}>
      <Block p={[0,room.height-.15,z]} s={[17.89,.30,.19]} color="#d7d4cc"/>
      <Block p={[0,room.height-.33,z]} s={[17.89,.06,.27]} color="#e8e5df"/>
    </group>)}
    {[-1,1].map(sign=><group key={sign}>
      {sign>0 ? <Block p={[sign*8.70,.13,0]} s={[.14,.26,17.6]} color="#bcae95"/> :
        [-5.76,5.76].map(z=><Block key={z} p={[-8.70,.13,z]} s={[.14,.26,6.08]} color="#bcae95"/>)}
      <Block p={[sign*8.69,room.height-.45,0]} s={[.18,.13,17.6]} color="#c6b79e"/>
      <Block p={[sign*8.64,room.height-.52,0]} s={[.22,.045,17.6]} color="#e9dcc6"/>
    </group>)}
    <Block p={[-3.32,.13,-8.62]} s={[11.28,.26,.14]} color="#baad97"/>
    <Block p={[8.20,.13,-8.62]} s={[1.52,.26,.14]} color="#baad97"/>
    <Block p={[0,room.height-.45,-8.62]} s={[17.84,.12,.17]} color="#bdae93"/>
    <mesh position={[0,room.height-.015,1.68]} rotation={[Math.PI/2,0,0]}>
      <planeGeometry args={[5.44,9.12]}/><meshBasicMaterial color="#fff9ed" toneMapped={false}/>
    </mesh>
    {[-2.72,0,2.72].map(x=><Block key={x} p={[x,room.height-.05,1.68]} s={[.045,.05,9.15]} color="#a5a39c"/>)}
    {layout.placements.map(p=><PictureLight key={'light-'+p.slot} slot={slots[p.slot]}/>)}
    {layout.placements.filter(p=>slots[p.slot].kind==='wall').map(p=><Painting key={p.work} item={p}/>)}
    {editing && slotIds.filter(id=>slots[id].kind==='wall' && !layout.placements.some(p=>p.slot===id)).map(id=>
      <group key={id} position={slots[id].center} rotation={[0,slots[id].yaw,0]} userData={{slot:id}}>
        <Block p={[0,0,0]} s={[1.5,1.05,.025]} color="#ab9379"/>
        <Block p={[0,0,.017]} s={[1.43,.98,.016]} color="#d9ccb7"/>
        <Block p={[0,0,.035]} s={[.24,.035,.015]} color="#9a674a"/>
        <Block p={[0,0,.037]} s={[.035,.24,.015]} color="#9a674a"/>
      </group>)}
    {slotIds.filter(id=>slots[id].kind==='plinth').map(id=><Sculpture key={id} id={id} stone={plaster} item={layout.placements.find(p=>p.slot===id)}/>)}
  </>;
}
