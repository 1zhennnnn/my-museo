'use client';
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import {Timber} from './GrandHall';
import type { Vec3 } from './collection';
import { courtWalls, moonCourt, passages, room, starGallery, starWalls, upperWalls, type BoxSpec } from './room';

function Stone({center,size,color}:{color:string}&BoxSpec) {
  return <mesh position={center} receiveShadow><boxGeometry args={size}/><meshStandardMaterial color={color} roughness={.74}/></mesh>;
}

// Solid spandrels above open doorways. The spring line is above a standing head.
function Vault({position,span,top,spring,rise,depth=.22,yaw=0,color}:{position:Vec3;span:number;top:number;spring:number;rise:number;depth?:number;yaw?:number;color:string}) {
  const shape=useMemo(()=>{
    const half=span/2, s=new T.Shape();
    s.moveTo(-half,top);s.lineTo(-half,spring);
    for(let i=0;i<=48;i++){
      const a=Math.PI*(1-i/48);
      s.lineTo(half*Math.cos(a),spring+rise*Math.sin(a));
    }
    s.lineTo(half,top);s.closePath();return s;
  },[span,top,spring,rise]);
  return <group position={position} rotation={[0,yaw,0]}><mesh position={[0,0,-depth/2]} receiveShadow>
    <extrudeGeometry args={[shape,{depth,bevelEnabled:false}]}/><meshStandardMaterial color={color} roughness={.78}/>
  </mesh></group>;
}

function Wayfinding({position,yaw=0,title,subtitle}:{position:Vec3;yaw?:number;title:string;subtitle:string}){
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=768;c.height=210;const ctx=c.getContext('2d')!;
    ctx.fillStyle='#242430';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#eee4d1';ctx.textAlign='center';ctx.font='52px serif';ctx.fillText(title,384,93);
    ctx.font='23px Georgia';ctx.fillText(subtitle,384,157);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
  },[title,subtitle]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={position} rotation={[0,yaw,0]}><planeGeometry args={[1.35,.37]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>;
}

export default function Wings(){
  const courtWidth=moonCourt.maxX-moonCourt.minX, starWidth=starGallery.maxX-starGallery.minX;
  const starDepth=starGallery.maxZ-starGallery.minZ, starMidZ=(starGallery.minZ+starGallery.maxZ)/2;
  const courtMidX=(moonCourt.minX+moonCourt.maxX)/2, starMidX=(starGallery.minX+starGallery.maxX)/2;
  const portal=passages.moonToStars;
  return <>
    {courtWalls.map((b,i)=><Stone key={'court'+i} {...b} color="#e9e5dd"/>)}
    {upperWalls.map((b,i)=><Stone key={'upper'+i} {...b} color="#e9e5dd"/>)}
    {starWalls.map((b,i)=><Stone key={'star'+i} {...b} color="#e9e5dd"/>)}
    <Timber x={courtMidX} z={0} w={courtWidth} d={moonCourt.maxZ-moonCourt.minZ}/>
    <Stone center={[courtMidX,moonCourt.height+.08,0]} size={[courtWidth,.16,moonCourt.maxZ-moonCourt.minZ]} color="#e9e5dd"/>
    <Timber x={starMidX} z={starMidZ} w={starWidth} d={starDepth}/>
    <Stone center={[starMidX,starGallery.height+.08,starMidZ]} size={[starWidth,.16,starDepth]} color="#e9e5dd"/>
    <Vault position={[room.minX,0,0]} yaw={Math.PI/2} span={passages.moonToArt.to-passages.moonToArt.from} top={room.height} spring={2.42} rise={1.55} color="#d6c6bd"/>
    <Vault position={[(portal.from+portal.to)/2,0,room.minZ]} span={portal.to-portal.from} top={moonCourt.height} spring={2.8} rise={1.75} color="#e9e5dd"/>
    <Vault position={[(passages.artToStars.from+passages.artToStars.to)/2,0,room.minZ]} span={passages.artToStars.to-passages.artToStars.from} top={room.height} spring={2.5} rise={1.5} color="#e6dbcd"/>
    {/* High relief on the north façade picks out the entrance to the long gallery. */}
    {[-29.2,-28.24,-27.28,-26.32,-25.36,-13.52,-12.56,-11.6,-10.64].map(x=>
      <Stone key={x} center={[x,(moonCourt.height-.2)/2,room.minZ+.16]} size={[.14,moonCourt.height-.2,.14]} color="#e9e5dd"/>)}


    {[-27.2,-21.12,-15.04,-8.96,-2.88,3.2].map(x=>
      <Vault key={x} position={[x,0,starMidZ]} yaw={Math.PI/2} span={starDepth} top={starGallery.height-.01} spring={2.95} rise={3.9} depth={.24} color="#e9e5dd"/>)}
    {[-22.32,-9.73].map(z=><mesh key={z} position={[starMidX,.008,z]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[starWidth-.32,.035]}/><meshBasicMaterial color="#c0bbef" toneMapped={false}/></mesh>)}
    <pointLight position={[-16.64,5.4,2.72]} intensity={90} distance={20} color="#fff0d9"/>
    <pointLight position={[-24,4.8,-14.4]} intensity={78} distance={19} color="#fcf1dc"/>
    <Wayfinding position={[-14.93,1.65,room.minZ-.14]} title="連拱畫廊" subtitle="ARCH GALLERY"/>
    <Wayfinding position={[room.minX-.29,1.65,4.16]} yaw={-Math.PI/2} title="畫作展廳" subtitle="PICTURE GALLERY"/>
    <Wayfinding position={[room.minX+.03,1.65,-3.39]} yaw={Math.PI/2} title="西展廳" subtitle="WEST GALLERY"/>
    <Wayfinding position={[-14.88,1.65,room.minZ-.42]} yaw={Math.PI} title="西展廳" subtitle="WEST GALLERY"/>
    <Wayfinding position={[1.6,1.65,room.minZ-.42]} yaw={Math.PI} title="畫作展廳" subtitle="PICTURE GALLERY"/>
  </>;
}
