'use client';
import {useMemo,useEffect} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import type {Vec3} from './collection';
import {atrium,portals,returnPortals,roofY,screens,space,stairs,upperY,type Building,type Portal} from './building';
import {screenSegments} from './screen';
import type {BoxSpec} from './room';

function Block({p,s,color='#eeeae0',metal=false}:{p:Vec3;s:Vec3;color?:string;metal?:boolean}){
  return <mesh position={p} receiveShadow castShadow><boxGeometry args={s}/><meshStandardMaterial color={color} roughness={metal?.37:.82} metalness={metal?.65:0}/></mesh>;
}
// A curved screen, drawn from the same facets that form its collision boxes
// so nothing blocks the visitor where there is no wall to see.
function CurvedScreen({spec}:{spec:ReturnType<typeof screens>[number]}){
  const facets=useMemo(()=>screenSegments(spec,16),[spec]);
  return <group>
    {facets.map((f,i)=><mesh key={i} position={f.center} rotation={[0,f.yaw,0]} castShadow receiveShadow>
      <boxGeometry args={f.size}/><meshStandardMaterial color="#f2efe8" roughness={.93}/>
    </mesh>)}
    {facets.map((f,i)=><mesh key={'cap'+i} position={[f.center[0],spec.base+spec.height+.03,f.center[2]]} rotation={[0,f.yaw,0]}>
      <boxGeometry args={[f.size[0]+.07,.06,f.size[2]]}/><meshStandardMaterial color="#e3dfd4" roughness={.85}/>
    </mesh>)}
  </group>;
}

// A portal into one museum or exhibition. The glow is the cue that it leads
// somewhere; walking into it carries the visitor through.
function Doorway({portal:p,mirrored=false}:{portal:Portal;mirrored?:boolean}){
  const half=p.width/2, jamb=.34, side=mirrored?-1:1;
  // The wall runs along z here, so the opening spans z and faces +x.
  return <group>
    {[-1,1].map(edge=><mesh key={edge} position={[p.x+side*.16,p.base+p.height/2,p.z+edge*(half+jamb/2)]}>
      <boxGeometry args={[.5,p.height,jamb]}/><meshStandardMaterial color="#efece4" roughness={.9}/></mesh>)}
    <mesh position={[p.x+side*.16,p.base+p.height+.2,p.z]}>
      <boxGeometry args={[.5,.44,p.width+jamb*2]}/><meshStandardMaterial color="#efece4" roughness={.9}/></mesh>
    <mesh position={[p.x+side*.02,p.base+p.height/2,p.z]} rotation={[0,Math.PI/2,0]}>
      <planeGeometry args={[p.width,p.height]}/>
      <meshBasicMaterial color="#fff6e4" toneMapped={false} transparent opacity={.93}/></mesh>
    <pointLight position={[p.x+side*1.5,p.base+p.height*.6,p.z]} intensity={26} distance={9} color="#fff1da"/>
    <WallText p={[p.x+side*.2,p.base+p.height+.95,p.z]} yaw={side>0?Math.PI/2:-Math.PI/2} width={p.width+.6} height={1.15}
      title={p.name} lines={[p.floor+'F  /  GALLERY']}/>
  </group>;
}

export function Timber({x,z,y=0,w,d}:{x:number;z:number;y?:number;w:number;d:number}){
  const originals=useLoader(T.TextureLoader,['/materials/oak.jpg','/materials/oak-normal.jpg']);
  const [map,normal]=useMemo(()=>originals.map((t,i)=>{
    const tex=t.clone();tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(w/3,d/3);tex.anisotropy=4;
    if(!i)tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;return tex;
  }),[originals,w,d]);
  useEffect(()=>()=>{map.dispose();normal.dispose();},[map,normal]);
  return <mesh position={[x,y,z]} rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[w,d]}/><meshStandardMaterial map={map} normalMap={normal} normalScale={new T.Vector2(.28,.28)} roughness={.68} color="#e2c9a8"/></mesh>;
}
function Rail({x1,y1,z1,x2,y2,z2}:{x1:number;y1:number;z1:number;x2:number;y2:number;z2:number}){
  const a=new T.Vector3(x1,y1,z1),b=new T.Vector3(x2,y2,z2),v=b.clone().sub(a);
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize());
  const length=v.length(),count=Math.ceil(length/1.15);
  return <group>
    {[.46,1.02].map(h=><mesh key={h} position={[(x1+x2)/2,(y1+y2)/2+h,(z1+z2)/2]} quaternion={q}>
      <cylinderGeometry args={[h>.5?.037:.017,h>.5?.037:.017,length,10]}/><meshStandardMaterial color={h>.5?'#7f684d':'#323432'} roughness={.4} metalness={.65}/></mesh>)}
    {Array.from({length:count+1},(_,i)=>{const p=a.clone().lerp(b,i/count);return <Block key={i} p={[p.x,p.y+.51,p.z]} s={[.032,1.02,.032]} color="#373532" metal/>;})}
  </group>;
}
function WallText({p,yaw=0,width,height,title,lines,dark=false}:{p:Vec3;yaw?:number;width:number;height:number;title:string;lines:string[];dark?:boolean}){
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=1200;c.height=Math.round(1200*height/width);
    const ctx=c.getContext('2d')!;ctx.fillStyle=dark?'#272723':'#ebe7de';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=dark?'#ebe2ce':'#352e25';ctx.font='42px Georgia';ctx.fillText('MY MUSEO',64,83);
    ctx.fillRect(64,111,1072,2);ctx.font='70px serif';ctx.fillText(title,64,216,1060);
    ctx.font='33px sans-serif';lines.forEach((line,i)=>ctx.fillText(line,68,302+i*62,1055));
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex;
  },[width,height,title,lines.join('|'),dark]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={p} rotation={[0,yaw,0]}><planeGeometry args={[width,height]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>;
}
export function GrandHall({plan}:{plan:Building}){
  const n=stairs.count,rise=upperY/n,run=(stairs.maxZ-stairs.minZ)/n,midX=(stairs.minX+stairs.maxX)/2;
  const hallX=(atrium.minX+atrium.maxX)/2, hallW=atrium.maxX-atrium.minX;
  const hallZ=(atrium.minZ+atrium.maxZ)/2, hallD=atrium.maxZ-atrium.minZ;
  // The upper floor plate spans the atrium behind the stair head.
  const deckZ=(atrium.minZ+stairs.minZ)/2, deckD=stairs.minZ-atrium.minZ;
  const solid=(b:BoxSpec,i:number)=><Block key={i} p={b.center} s={b.size}/>;
  return <group>
    {plan.walls.map(solid)}
    <Timber x={hallX} z={hallZ} w={hallW} d={hallD}/>
    <Block p={[hallX,upperY-.16,deckZ]} s={[hallW,.32,deckD]} color="#d8d2c4"/>
    <Timber x={hallX} z={deckZ} y={upperY+.001} w={hallW} d={deckD}/>
    {Array.from({length:n},(_,i)=>{
      const h=(i+1)*rise,z=stairs.maxZ-(i+.5)*run;
      return <group key={i}><Block p={[midX,h/2,z]} s={[5,h,run+.005]} color="#c5bba8"/>
        <Block p={[midX,h-.016,z+.012]} s={[5.04,.034,run+.032]} color="#ded9ce"/></group>;
    })}
    {[stairs.minX,stairs.maxX].map(x=><Rail key={x} x1={x} x2={x} y1={.05} y2={upperY} z1={stairs.maxZ} z2={stairs.minZ}/>)}
    {plan.guards.map((g,i)=><Rail key={i} x1={g.center[0]-g.size[0]/2} x2={g.center[0]+g.size[0]/2} y1={upperY} y2={upperY} z1={stairs.minZ} z2={stairs.minZ}/>)}
    {/* A recessed daylight lantern breaks up the double-height ceiling. */}
    <Block p={[hallX,roofY-.08,hallZ]} s={[hallW,.24,hallD]} color="#e5e1d8"/>
    {[hallX-hallW*.21,hallX+hallW*.21].map(x=><Block key={x} p={[x,roofY-.28,hallZ]} s={[.16,.34,hallD*.62]} color="#c7c3b7"/>)}
    <mesh position={[hallX,roofY-.22,hallZ]} rotation={[Math.PI/2,0,0]}><planeGeometry args={[hallW*.42,hallD*.6]}/><meshBasicMaterial color="#fff8e9" toneMapped={false}/></mesh>
    {[-9,-5.4,-1.8,1.8,5.4,9].map(z=><Block key={z} p={[hallX,roofY-.33,hallZ+z]} s={[hallW*.43,.19,.07]} color="#c8c3b6"/>)}
    {[.14,.5,.86].map(f=><group key={f}>
      <Block p={[atrium.minX+hallW*f,upperY-1.96,deckZ]} s={[.37,.44,deckD*.96]} color="#d6cfc2"/>
      <Block p={[atrium.minX+hallW*f,2.08,stairs.minZ-.45]} s={[.36,4.16,.36]} color="#d9d1c2"/>
    </group>)}
    <WallText p={[atrium.minX+.12,2.05,atrium.maxZ-9]} yaw={Math.PI/2} width={7.8} height={3.5} title="光與形之間" lines={['BETWEEN LIGHT & FORM','1F　繪畫、雕塑與館藏','2F　版畫與特展','沿中央階梯前往樓上展廊。']} dark/>
    <WallText p={[hallX-3,upperY-1,stairs.minZ+.18]} width={2.8} height={.96} title="二樓展廊" lines={['UPPER GALLERIES']}/>
    <pointLight position={[hallX,roofY-5,hallZ+4]} intensity={190} distance={42} color="#fff0da"/>
    {screens(plan.galleries).map(s=><CurvedScreen key={s.id} spec={s}/>)}
    {portals(plan.galleries).map(p=><Doorway key={p.id} portal={p}/>)}
    {returnPortals(plan.galleries).map(p=><Doorway key={'back-'+p.id} portal={p} mirrored/>)}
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
      <WallText p={[g.maxX+.115,g.base+1.59,g.minZ+2.2]} yaw={Math.PI/2} width={.84} height={.38} title={g.name} lines={[g.floor+'F  /  GALLERY']}/>
    </group>)}
  </group>;
}
