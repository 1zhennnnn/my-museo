'use client';
import { Suspense, useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame,useLoader,useThree } from '@react-three/fiber';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { atriumCubeMixer,atriumDetailUrls,atriumSurfaces,atriumMetalReflections,atriumMaterial,atriumMirror,atriumModel,atriumSky } from './atriumAssets';
import { AtriumWalk, balconySlots, portals,type HallPortal } from './petalHall';
import {PostcardDesk} from './PostcardDesk';
import {DoorSign} from './DoorSign';
import { hall } from './building';
import { Painting } from './Gallery';
import { useRegistry } from './Registry';
import type { Layout } from './exhibition';
import type { Opening } from './intro';

function HallDoor({door:d}:{door:HallPortal}){
  return <group name={'Entrance-'+d.id} userData={{portal:d.id}}>
    <group position={[d.backX,d.base,d.backZ]} rotation={[0,d.yaw,0]}>
      <DoorSign text={d.name} position={[0,1.82,d.floor===2?.019:.008]} width={2.10}/>
    </group>
    <mesh position={[d.x,d.base+d.height/2,d.z]} rotation={[0,d.yaw,0]}>
      <planeGeometry args={[d.width,d.height]}/>
      <meshBasicMaterial transparent opacity={0} depthWrite={false} side={T.DoubleSide}/>
    </mesh>
  </group>;
}

export function PetalAtrium({layout,opening,editing}:{layout:Layout;opening:Opening;editing:boolean}){
  const {gl,scene}=useThree();
  const {collection,slots}=useRegistry();
  const file=useLoader(GLTFLoader,atriumModel,l=>l.setMeshoptDecoder(MeshoptDecoder));
  const sky=useLoader(T.TextureLoader,atriumSky);
  const data=useLoader(T.FileLoader,'/atrium/walk.bin',l=>l.setResponseType('arraybuffer'));
  const floor=useMemo(()=>new AtriumWalk(data as ArrayBuffer),[data]);
  const detailMaps=useLoader(T.TextureLoader,atriumDetailUrls);
  const surfaces=useMemo(()=>atriumSurfaces(detailMaps,gl.capabilities.getMaxAnisotropy()),[detailMaps,gl]);
  const mirror=useMemo(atriumMirror,[]);
  const model=useMemo(()=>{
    const root=file.scene.clone(true),cache=new Map<T.Material,T.Material>();
    const pieces:T.Object3D[]=[];
    root.traverse(o=>{
      if(o.parent===root && /^Picture[ _]block/.test(o.name))pieces.push(o);
      if(!(o instanceof T.Mesh))return;
      function adapt(m:T.MeshStandardMaterial){
        const old=cache.get(m);if(old)return old;
        const mat=atriumMaterial(m,gl.capabilities.getMaxAnisotropy(),surfaces);
        cache.set(m,mat);return mat;
      }
      o.material=Array.isArray(o.material)?o.material.map(adapt):adapt(o.material);
      const work=o.material.name?.split(' / ')[1];
      if(work&&collection[work])o.userData.work=work;
    });
    const center=pieces.reduce((v,p)=>v.add(p.position),new T.Vector3()).divideScalar(pieces.length||1);
    const cells=pieces.map(p=>({p,at:p.position.clone(),from:p.position.clone().sub(center).multiplyScalar(1.25).add(center)}));
    return {root,cache,cells,mixer:atriumCubeMixer(root,file.animations)};
  },[file,gl,collection,surfaces]);
  useLayoutEffect(()=>{
    const reflections=atriumMetalReflections(gl,model.cache.values());
    return ()=>reflections.dispose();
  },[gl,model]);
  const motion=useMemo(()=>window.matchMedia('(prefers-reduced-motion: reduce)'),[]);
  useFrame((_,delta)=>{
    if(opening.cube<1){
      for(const cell of model.cells)cell.p.position.lerpVectors(cell.from,cell.at,opening.cube);
    }else if(model.mixer){
      model.mixer.update(motion.matches?0:Math.min(delta,.1));
    }else{
      for(const cell of model.cells)cell.p.position.copy(cell.at);
    }
  });
  useLayoutEffect(()=>{
    const previous={sky:scene.background,background:scene.backgroundIntensity,env:scene.environment,intensity:scene.environmentIntensity,exposure:gl.toneMappingExposure};
    sky.mapping=T.EquirectangularReflectionMapping;sky.colorSpace=T.SRGBColorSpace;
    scene.background=sky;scene.backgroundIntensity=.8;scene.environment=sky;scene.environmentIntensity=.72;gl.toneMappingExposure=1;
    scene.userData.atriumWalk=floor;
    return ()=>{scene.background=previous.sky;scene.backgroundIntensity=previous.background;scene.environment=previous.env;scene.environmentIntensity=previous.intensity;gl.toneMappingExposure=previous.exposure;delete scene.userData.atriumWalk;};
  },[sky,scene,gl,floor]);
  useEffect(()=>()=>{for(const m of model.cache.values())m.dispose();},[model]);
  useEffect(()=>()=>{mirror.geometry.dispose();mirror.dispose();},[mirror]);
  const doors=useMemo(()=>portals(layout.rooms),[layout.rooms]);
  return <>
    <hemisphereLight args={[0xffeadc,0xcfaabd,1.50]}/>
    <directionalLight color={0xffdfaf} intensity={2} position={[10,8,3]}/>
    <directionalLight color={0xcac7ff} intensity={.72} position={[-6,5,-10]}/>
    <group position={[hall.cx,hall.base,hall.cz]}>
      <primitive object={model.root} dispose={null}/>
      <primitive object={mirror}/>
    </group>
    <PostcardDesk/>
    {doors.filter(d=>d.open).map(d=><HallDoor key={d.id} door={d}/>)}
    {balconySlots(layout.rooms,layout.placements).map(b=>{
      const item=layout.placements.find(p=>p.slot===b.id);
      if(item&&collection[item.work]?.image)return <Suspense key={b.id} fallback={null}><Painting item={item}/></Suspense>;
      if(!editing)return null;
      return <mesh key={b.id} position={slots[b.id].center} rotation={[0,b.facing,0]} userData={{slot:b.id}}>
        <planeGeometry args={[1.15,.8]}/><meshStandardMaterial color="#dbc7ab"/>
      </mesh>;
    })}
  </>;
}
