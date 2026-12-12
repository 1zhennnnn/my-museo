'use client';
import {useEffect,useMemo} from 'react';
import {useFrame,useLoader} from '@react-three/fiber';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {TemplatePart} from './templateParts';
import {shelfSamples,partSlot} from './templateParts';

export type Runs=Record<string,[string,number,number,number][]>;
export type Chunk={geometry:T.BufferGeometry;material:T.Material;matrix:T.Matrix4};
export function unpack(root:T.Object3D,runs:Runs){
  root.updateMatrixWorld(true);
  const all=new Map<string,Chunk[]>(),materials=new Map<T.Material,T.MeshStandardMaterial|T.MeshBasicMaterial>();
  let projection:T.Texture|undefined;
  for(const [id,ranges] of Object.entries(runs)){
    const indices=new Map<T.Mesh,number[]>();
    for(const [node,primitive,first,count] of ranges){
      const group=root.getObjectByName(node)!;
      const mesh=(group instanceof T.Mesh?group:group.children[primitive]) as T.Mesh;
      const list=indices.get(mesh)??[];
      for(let i=first;i<first+count;i++)list.push(mesh.geometry.index!.getX(i));
      indices.set(mesh,list);
    }
    const chunks:Chunk[]=[];
    for(const [mesh,index] of indices){
      const g=new T.BufferGeometry();
      for(const [key,attribute] of Object.entries(mesh.geometry.attributes))g.setAttribute(key,attribute);
      g.setIndex(index);
      const m=mesh.material as T.MeshStandardMaterial;
      let mat=materials.get(m);
      if(!mat){
        if(m.name.startsWith('Gallery bake')||m.name.startsWith('Print ')||m.name==='Projected light'){
          let map=m.map;
          if(map&&m.name==='Projected light'){projection=map.clone();projection.wrapS=T.RepeatWrapping;projection.needsUpdate=true;map=projection;}
          mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false});
        }else{mat=m.clone();mat.side=T.DoubleSide;if(m.name.startsWith('Glass'))mat.depthWrite=false;}
        materials.set(m,mat);
      }
      chunks.push({geometry:g,material:mat,matrix:mesh.matrixWorld.clone()});
    }
    all.set(id,chunks);
  }
  return {all,materials,projection};
}
function ChunkMesh({chunk,color}:{chunk:Chunk;color?:string}){
  const material=useMemo(()=>{
    if(!color)return chunk.material;
    const m=chunk.material.clone() as T.MeshStandardMaterial;m.color.set(color);return m;
  },[chunk.material,color]);
  useEffect(()=>()=>{if(material!==chunk.material)material.dispose();},[material,chunk]);
  return <mesh geometry={chunk.geometry} material={material} matrix={chunk.matrix} matrixAutoUpdate={false} dispose={null}/>;
}
function LibraryModel({roomId,model,parts,occupied}:{roomId:string;model:string;parts:TemplatePart[];occupied:Map<string,string>}){
  const gltf=useLoader(GLTFLoader,'/galleries/'+model+'.glb');
  const raw=useLoader(T.FileLoader,'/galleries/parts/'+model+'.json');
  // useLoader shares one FileLoader between callers, and the hall sets it to
  // read binary (PetalAtrium's walk.bin), so this file can arrive as bytes.
  const pack=useMemo(()=>unpack(gltf.scene,JSON.parse(typeof raw==='string'?raw:new TextDecoder().decode(raw as ArrayBuffer))),[gltf,raw]);
  useEffect(()=>()=>{for(const chunks of pack.all.values())for(const c of chunks)c.geometry.dispose();for(const m of pack.materials.values())m.dispose();pack.projection?.dispose();},[pack]);
  const motion=useMemo(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches,[]);
  useFrame((_,dt)=>{if(motion&&pack.projection)pack.projection.offset.x+=Math.min(dt,.12)*.014;});
  return parts.map(p=><group key={p.id+':'+p.asset} userData={{furniture:p.id,seatSurface:'template',templatePiece:true,slot:partSlot(roomId,p),work:occupied.get(partSlot(roomId,p)??''),portal:p.definition.door?'return-'+roomId:undefined}} position={p.p} scale={p.scale} rotation-y={p.angle*Math.PI/180}>
    <group position={[-p.definition.p[0],-p.definition.p[1],-p.definition.p[2]]}>
      {pack.all.get(p.asset)?.map((chunk,i)=><ChunkMesh key={i} chunk={chunk} color={p.color}/>)}
    </group></group>);
}
export function TemplateMeshes({roomId,parts,models,occupied}:{roomId:string;parts:TemplatePart[];models:TemplatePart[];occupied:Map<string,string>}){
  const packs=new Map<string,TemplatePart[]>();
  const replacedSamples=new Set(parts.flatMap(p=>
    p.displayAsset!==undefined||occupied.has(partSlot(roomId,p)??'')?shelfSamples[p.id]??[]:[]));
  for(const part of [...parts,...models]){
    if(part.definition.virtual||(part.definition.slot&&occupied.has(partSlot(roomId,part)??'')))continue;
    if(replacedSamples.has(part.id)&&part.id===part.asset&&part.p.every((n,i)=>n===part.definition.p[i]))continue;
    const list=packs.get(part.model)??[];list.push(part);packs.set(part.model,list);
  }
  return [...packs].map(([model,parts])=><LibraryModel roomId={roomId} key={model} model={model} parts={parts} occupied={occupied}/>);
}
