'use client';
import {useMemo} from 'react';
import {useLoader} from '@react-three/fiber';
import {Mesh,Object3D} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {journalRoom} from './petalHall';

export function JournalRoom(){
  const gltf=useLoader(GLTFLoader,'/models/journal-atelier.glb?v=aa5149965a');
  const atelier=useMemo(()=>{
    const model=gltf.scene.clone(true);
    model.traverse(node=>{
      if(node instanceof Mesh){
        node.receiveShadow=true;
        node.castShadow=!node.material.transparent&&node.material.name!=='Evening sky';
      }
    });
    return model;
  },[gltf]);
  const sunTarget=useMemo(()=>new Object3D(),[]);
  return <>
    <color attach="background" args={['#e6d3d1']}/>
    <hemisphereLight args={['#fff5e8','#ead4d7',1.72]}/>
    <group name="手帳亭室內" position={[journalRoom.cx,0,journalRoom.cz]}>
      <primitive object={atelier}/>
      <primitive object={sunTarget} position={[.8,.05,.55]}/>
      <directionalLight target={sunTarget} position={[5.9,4.9,-2.25]} color="#ffe0bc" intensity={2.6} castShadow
        shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-5} shadow-camera-right={5}
        shadow-camera-top={5} shadow-camera-bottom={-5} shadow-camera-far={17} shadow-normalBias={.012} shadow-bias={-.00016}/>
      <pointLight position={[-1.7,2.85,1.75]} intensity={18} distance={9} color="#fff0e6"/>
      {[-2.48,0,2.48].map(x=><pointLight key={x} position={[x,2.35,-2.7]} color="#ffdaa8" intensity={1.9} distance={3.8}/>)}
    </group>
  </>;
}
