'use client';
import {useMemo,useEffect} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import type {Vec3} from './collection';
import {stairs,upperY,type Building} from './building';
import type {BoxSpec} from './room';

function Block({p,s,color='#eeeae0',metal=false}:{p:Vec3;s:Vec3;color?:string;metal?:boolean}){
  return <mesh position={p} receiveShadow castShadow><boxGeometry args={s}/><meshStandardMaterial color={color} roughness={metal?.37:.82} metalness={metal?.65:0}/></mesh>;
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
  const solid=(b:BoxSpec,i:number)=><Block key={i} p={b.center} s={b.size}/>;
  return <group>
    {plan.walls.map(solid)}
    <Timber x={-29} z={-.5} w={20} d={25}/>
    <Block p={[-29,upperY-.16,-8.75]} s={[20,.32,8.5]} color="#d8d2c4"/>
    <Timber x={-29} z={-8.75} y={upperY+.001} w={20} d={8.5}/>
    {Array.from({length:n},(_,i)=>{
      const h=(i+1)*rise,z=stairs.maxZ-(i+.5)*run;
      return <group key={i}><Block p={[midX,h/2,z]} s={[5,h,run+.005]} color="#c5bba8"/>
        <Block p={[midX,h-.016,z+.012]} s={[5.04,.034,run+.032]} color="#ded9ce"/></group>;
    })}
    {[stairs.minX,stairs.maxX].map(x=><Rail key={x} x1={x} x2={x} y1={.05} y2={upperY} z1={stairs.maxZ} z2={stairs.minZ}/>)}
    {plan.guards.map((g,i)=><Rail key={i} x1={g.center[0]-g.size[0]/2} x2={g.center[0]+g.size[0]/2} y1={upperY} y2={upperY} z1={stairs.minZ} z2={stairs.minZ}/>)}
    {/* A recessed daylight lantern breaks up the double-height ceiling. */}
    <Block p={[-29,9.32,-.5]} s={[20,.24,25]} color="#e5e1d8"/>
    {[-33,-25].map(x=><Block key={x} p={[x,9.04,-1]} s={[.16,.34,16]} color="#c7c3b7"/>)}
    <mesh position={[-29,9.18,-1]} rotation={[Math.PI/2,0,0]}><planeGeometry args={[8,16]}/><meshBasicMaterial color="#fff8e9" toneMapped={false}/></mesh>
    {[-8,-5,-2,1,4,7].map(z=><Block key={z} p={[-29,9.07,z]} s={[8.1,.19,.07]} color="#c8c3b6"/>)}
    {[-35.9,-30,-22.3].map(x=><group key={x}>
      <Block p={[x,4.04,-8.7]} s={[.37, .44,8.4]} color="#d6cfc2"/>
      <Block p={[x,2.08,-4.95]} s={[.36,4.16,.36]} color="#d9d1c2"/>
    </group>)}
    <WallText p={[-38.88,2.05,3]} yaw={Math.PI/2} width={7.8} height={3.5} title="光與形之間" lines={['BETWEEN LIGHT & FORM','1F　繪畫、雕塑與館藏','2F　版畫與特展','沿中央階梯前往樓上展廊。']} dark/>
    <WallText p={[-32.2,upperY-1,-4.32]} width={2.8} height={.96} title="二樓展廊" lines={['UPPER GALLERIES']}/>
    <pointLight position={[-30,7.7,2]} intensity={85} distance={23} color="#fff0da"/>
    {plan.galleries.map(g=><group key={g.id}>
      <Timber x={g.minX+5} z={-8.75} y={g.base+.003} w={10} d={8.5}/>
      <Block p={[g.minX+5,g.base+4.38,-8.75]} s={[10,.16,8.5]} color="#eeeae2"/>
      <Block p={[g.minX+5,g.base+4.22,-10.4]} s={[7.8,.04,.055]} color="#484945"/>
      {[2.55,7.45].map(x=><mesh key={x} position={[g.minX+x,g.base+4.08,-10.4]} rotation={[.66,0,0]}>
        <cylinderGeometry args={[.075,.095,.2,12]}/><meshStandardMaterial color="#41413b"/></mesh>)}
      <pointLight position={[g.minX+5,g.base+3.7,-9]} intensity={15} distance={9} color="#fff2dc"/>
      <WallText p={[g.maxX+.115,g.base+1.59,-10.96]} yaw={Math.PI/2} width={.84} height={.38} title={g.name} lines={[g.floor+'F  /  GALLERY']}/>
    </group>)}
  </group>;
}
