'use client';
import {Suspense,useEffect,useMemo} from 'react';
import {useLoader,useThree} from '@react-three/fiber';
import * as T from 'three';
import type {Building,Portal} from './building';
import {archApex,balconyWalls,portals,screens} from './building';
import type {Opening} from './intro';
import {entranceFacts,type Layout} from './exhibition';
import {useRegistry} from './Registry';
import {designHall} from './hallDesign';
import {HallModel} from './HallModel';
import {ArtCube} from './ArtCube';
import {frameGeometry,gilt} from './frame';
import {Painting} from './Gallery';
import type {Work} from './collection';

interface Entry {count:number;cover?:string}
function FramedWork({work,width,height}:{work:Work;width:number;height:number}){
  const texture=useLoader(T.TextureLoader,work.image!);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=6;
  const w=Math.min(width,height*(work.aspect??1)),h=w/(work.aspect??1);
  return <group userData={{work:work.id}}>
    <mesh geometry={frameGeometry(w,h,.086,.058)} castShadow><meshStandardMaterial {...gilt}/></mesh>
    <mesh position={[0,0,.018]}><planeGeometry args={[w,h]}/>
      <meshStandardMaterial map={texture} emissiveMap={texture} emissive="white" emissiveIntensity={.38} roughness={.63}/>
    </mesh>
  </group>;
}
function Daylight({side,reach}:{side:number;reach:number}){
  const scene=useThree(s=>s.scene);
  const sky=useLoader(T.TextureLoader,'/materials/hall-dusk.jpg');
  useEffect(()=>{
    const previous=scene.background;
    sky.colorSpace=T.SRGBColorSpace;sky.mapping=T.EquirectangularReflectionMapping;
    scene.background=sky;scene.backgroundRotation.y=1.8;
    return ()=>{scene.background=previous;scene.backgroundRotation.y=0;};
  },[sky,scene]);
  const aim=useMemo(()=>new T.Object3D(),[]);
  return <><primitive object={aim}/>
    <hemisphereLight args={['#fff2df','#e3c5d2',1.38]}/>
    <directionalLight position={[side*27,16,6]} target={aim} color="#ffe2bd" intensity={3.12}
      castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-reach} shadow-camera-right={reach}
      shadow-camera-bottom={-reach} shadow-camera-top={reach} shadow-camera-near={.1} shadow-camera-far={reach*2+44}
      shadow-normalBias={.014} shadow-bias={-.00012}/>
    <directionalLight position={[-side*6,9,-10]} target={aim} intensity={1.12} color="#f4deef"/>
  </>;
}
function Sign({portal,entry,y,arc}:{portal:Portal;entry:Entry;y:number;arc:number}){
  const texture=useMemo(()=>{
    // Lettering on the plaster, not a card hung on it. There are no signs
    // anywhere in the design; a white panel over every arch was the one
    // thing in the room that looked printed. Leaving the ground transparent
    // and cutting the text into the wall's own colour keeps the wayfinding
    // without putting a notice board in a marble rotunda. Traditional
    // Chinese throughout, as the rest of the interface is.
    const c=document.createElement('canvas');c.width=1400;c.height=320;
    const ctx=c.getContext('2d')!;
    ctx.textAlign='center';
    ctx.fillStyle=portal.open?'#7f4d5c':'#9b8a85';
    ctx.font='38px "Fancy-FreeFont1",sans-serif';
    ctx.fillText(portal.open?'入口':'尚未建置',700,54);
    ctx.fillStyle=portal.open?'#3a1f28':'#746762';
    ctx.font='138px "Fancy-FreeFont1",serif';ctx.fillText(portal.name,700,190,1280);
    ctx.fillStyle=portal.open?'#7f4d5c':'#9b8a85';
    ctx.font='38px "Fancy-FreeFont1",sans-serif';
    ctx.fillText(portal.blurb
      ? portal.blurb+'　·　'+entry.count+' 件展品'
      : entry.count+' 件展品',700,262,1280);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  },[portal.name,portal.blurb,portal.open,entry.count]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  const width=4.6, stand=.06+Math.max(0,arc-Math.sqrt(Math.max(0,arc*arc-width*width/4)));
  return <mesh raycast={()=>null}
    position={[portal.x+Math.sin(portal.yaw)*stand,y,portal.z+Math.cos(portal.yaw)*stand]}
    rotation={[0,portal.yaw,0]}>
    <planeGeometry args={[width,width*320/1400]}/>
    <meshBasicMaterial map={texture} transparent depthWrite={false}
      toneMapped={false} side={T.DoubleSide}/>
  </mesh>;
}
export function Dreamscape({plan,layout,opening,editing}:{plan:Building;layout:Layout;opening:Opening;editing:boolean}){
  const rooms=layout.rooms,h=plan.hall;
  const {collection,slots}=useRegistry();
  const design=useMemo(()=>designHall(rooms),[rooms]);
  const works=useMemo(()=>Object.values(collection),[collection]);
  const pictures=useMemo(()=>works.filter(w=>w.image),[works]);
  const doors=useMemo(()=>portals(rooms),[rooms]),walls=useMemo(()=>screens(rooms),[rooms]);
  const entries=useMemo(()=>new Map(rooms.map(r=>[r.id,entranceFacts(layout,collection,r)])),[rooms,layout,collection]);
  const upper=useMemo(()=>balconyWalls(rooms),[rooms]);
  return <>
    <group position={[h.cx,h.base,h.cz]}>
      <Daylight side={design.lightSide} reach={h.straight/2+h.half+2}/>
      <HallModel design={design}/>
      <ArtCube works={works} opening={opening} size={design.cube.size} tilt={design.cube.tilt} centre={design.cube.at}/>
      {pictures.length>0&&design.units.filter(u=>u.name.endsWith('Salon')).map((salon,i)=>
        <group key={i} position={salon.at} rotation={[0,salon.yaw,0]}>
          {[[-3.855,2.62,-3.6,Math.PI/2],[0,2.75,-8.80,0],[3.855,2.62,-4.1,-Math.PI/2]].map(([x,y,z,yaw],j)=>
            <group key={j} position={[x,y,z]} rotation={[0,yaw,0]}><Suspense fallback={null}>
              <FramedWork work={pictures[(i*3+j)%pictures.length]} width={j===1?3.5:2.3} height={j===1?2.4:1.72}/>
            </Suspense></group>)}
        </group>)}
    </group>
    {walls.map((wall,i)=><group key={wall.id}>
      <Sign portal={doors[i]} entry={entries.get(wall.id)??{count:0}} arc={wall.radius} y={wall.base+archApex+.72}/>
      {wall.open&&<mesh name={'Door · '+wall.id} position={[wall.x,wall.base+archApex*.43,wall.z]}
        rotation={[0,wall.facing,0]} userData={{portal:wall.id}}>
        <planeGeometry args={[doors[i].width,archApex*.86]}/>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={T.DoubleSide}/>
      </mesh>}
    </group>)}
    {upper.map((wall,i)=>{
      const item=layout.placements.find(p=>p.slot===wall.id);
      const slot=slots[wall.id];
      if(!item&&!editing&&wall.place===0)return null;
      if(item&&collection[item.work]?.image)return <Suspense key={wall.id} fallback={null}><Painting item={item}/></Suspense>;
      if(editing)return <mesh key={wall.id} position={slot.center} rotation={[0,slot.yaw,0]} userData={{slot:wall.id}}>
        <planeGeometry args={[1.4,1.05]}/><meshStandardMaterial color="#dbc7ab"/></mesh>;
      if(!pictures.length)return null;
      return <group key={wall.id} position={slot.center} rotation={[0,slot.yaw,0]}><Suspense fallback={null}>
        <FramedWork work={pictures[i%pictures.length]} width={1.85} height={1.35}/>
      </Suspense></group>;
    })}
  </>;
}
