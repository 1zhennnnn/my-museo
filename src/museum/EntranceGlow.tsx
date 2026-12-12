'use client';
import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import {CanvasTexture,MeshBasicMaterial,SRGBColorSpace} from 'three';

// A translucent wash on the recess and a pool on the threshold, both with
// feathered edges. These meshes never intercept a tap on the original opening.
export function EntranceGlow({color}:{color:string}){
  const material=useRef<MeshBasicMaterial>(null);
  const reduced=useMemo(()=>window.matchMedia('(prefers-reduced-motion: reduce)'),[]);
  const texture=useMemo(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d')!;
    const bloom=ctx.createRadialGradient(128,128,0,128,128,126);
    bloom.addColorStop(0,'#fffbec');bloom.addColorStop(.24,color+'ed');bloom.addColorStop(.64,color+'75');bloom.addColorStop(1,color+'00');
    ctx.fillStyle=bloom;ctx.fillRect(0,0,256,256);
    const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;return map;
  },[color]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  useFrame(({clock})=>{if(material.current)material.current.opacity=reduced.matches ? .64 : .64 + .09*Math.sin(clock.elapsedTime*1.35);});
  return <group name="入口光暈">
    <mesh position={[0,1.48,.095]} raycast={()=>null}>
      <planeGeometry args={[2.95,3.25]}/><meshBasicMaterial ref={material} map={texture} transparent opacity={.64} depthWrite={false} toneMapped={false}/>
    </mesh>
    <mesh position={[0,.036,.90]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
      <planeGeometry args={[2.60,1.65]}/><meshBasicMaterial map={texture} transparent opacity={.55} depthWrite={false} toneMapped={false}/>
    </mesh>
  </group>;
}
