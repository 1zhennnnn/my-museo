'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useFrame,useLoader} from '@react-three/fiber';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from 'three';
import {solved,type Vec} from './rubik';
import type {Vec3,Work} from './collection';
import type {Opening} from './intro';

export const assembly={hold:.8,gather:1.4};
const directions:Vec[]=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

export function ArtCube({works,size,tilt,centre,opening}:{
  works:Work[];size:number;tilt:number;centre:Vec3;opening:Opening;
}){
  const pictures=useMemo(()=>works.filter(w=>w.image).slice(0,54),[works]);
  const images=useLoader(T.TextureLoader,pictures.map(w=>w.image!));
  const geometry=useMemo(()=>new RoundedBoxGeometry(size*.982/3,size*.982/3,size*.982/3,2,size*.008),[size]);
  const palette=useMemo(()=>{
    const inside=new T.MeshStandardMaterial({color:'#8c6e51',metalness:.68,roughness:.34});
    const tiles=pictures.map((work,i)=>{
      const map=images[i].clone();map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      const aspect=work.aspect||map.image.width/map.image.height;
      map.repeat.set(Math.min(1,1/aspect),Math.min(1,aspect));
      map.offset.set((1-map.repeat.x)/2,(1-map.repeat.y)/2);map.needsUpdate=true;
      const tile=new T.MeshStandardMaterial({map,roughness:.39,metalness:.035,emissiveMap:map,emissive:'#ffffff',emissiveIntensity:.32});
      tile.userData.work=work.id;return tile;
    });
    return {inside,tiles};
  },[pictures,images]);
  useEffect(()=>()=>{geometry.dispose();},[geometry]);
  useEffect(()=>()=>{palette.inside.dispose();palette.tiles.forEach(m=>{m.map?.dispose();m.dispose();});},[palette]);
  const cells=useMemo(()=>solved().map(({home:[x,down,z],key},i)=>{
    const y=-down, at=new T.Vector3(x,y,z).multiplyScalar(size/3);
    const from=at.clone().multiplyScalar(1.19+.07*Math.sin(i*5.4));
    const mats=directions.map(([dx,dy,dz],j)=>{
      if(x*dx+y*dy+z*dz!==1||!palette.tiles.length)return palette.inside;
      const row=dy?z+1:1-y, col=dx?z+1:x+1;
      return palette.tiles[(j*9+row*3+col)%palette.tiles.length];
    });
    return {key,at,from,mats};
  }),[size,palette]);
  const rig=useRef<T.Group>(null),near=useRef(false);
  const [still,setStill]=useState(false);
  useEffect(()=>{const q=matchMedia('(prefers-reduced-motion: reduce)');const change=()=>setStill(q.matches);change();q.addEventListener('change',change);return ()=>q.removeEventListener('change',change);},[]);
  useFrame((_,dt)=>{
    if(!rig.current)return;
    if(!still)rig.current.rotation.y+=Math.min(dt,.08)*(near.current?.028:.072);
    rig.current.children.forEach((obj,i)=>obj.position.lerpVectors(cells[i].from,cells[i].at,opening.cube));
  });
  return <group position={centre} rotation={[tilt,0,0]} onPointerOver={()=>{near.current=true;}} onPointerOut={()=>{near.current=false;}}>
    <group ref={rig} rotation={[0,.57,0]}>{cells.map(c=><mesh key={c.key} name={'Picture tile '+c.key}
      position={c.from} geometry={geometry} material={c.mats} castShadow receiveShadow/>)}</group>
  </group>;
}
