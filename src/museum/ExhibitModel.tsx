'use client';
import {useEffect,useMemo,useState,Suspense} from 'react';
import {useLoader,useThree} from '@react-three/fiber';
import {Box3,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {displayScale} from './exhibition';
import type {Vec3} from './collection';

import {SceneBoundary} from './SceneBoundary';

let decoder:DRACOLoader|undefined;
function enableCompression(loader:GLTFLoader){
  decoder??=new DRACOLoader().setDecoderPath('/decoders/draco/');
  loader.setDRACOLoader(decoder);
}

function Mesh({src,size,yaw,scale}:{src:string;size:Vec3;yaw:number;scale:number}){
  const asset=useLoader(GLTFLoader,src,enableCompression);
  const model=useMemo(()=>{
    const scene=asset.scene.clone(true),bounds=new Box3().setFromObject(scene,true);
    const center=bounds.getCenter(new Vector3()),dimensions=bounds.getSize(new Vector3()).toArray() as Vec3;
    if(!dimensions.every(Number.isFinite)||bounds.isEmpty())throw Error('模型沒有可展示的網格');
    return {scene,dimensions,origin:[-center.x,-bounds.min.y,-center.z] as Vec3};
  },[asset]);
  return <group scale={displayScale(model.dimensions,size,yaw,scale)}><group position={model.origin}><primitive object={model.scene}/></group></group>;
}
export function ExhibitModel(props:{src:string;size:Vec3;yaw:number;scale:number;onFailure?:()=>void;fallback?:React.ReactNode}){
  const [failed,setFailed]=useState(false);
  return failed?<>{props.fallback}</>:<SceneBoundary onError={()=>{setFailed(true);props.onFailure?.();}}><Suspense fallback={null}><Mesh {...props}/></Suspense></SceneBoundary>;
}
export function InspectOrbit(){
  const {gl,camera,invalidate}=useThree();
  useEffect(()=>{const c=new OrbitControls(camera,gl.domElement);c.target.set(0,0,0);c.minDistance=1;c.maxDistance=8;c.addEventListener('change',()=>invalidate());c.update();return ()=>c.dispose();},[gl,camera,invalidate]);
  return null;
}
