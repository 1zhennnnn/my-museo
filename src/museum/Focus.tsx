'use client';
// Selecting a work lifts it out of the gallery into a dark drifting void, where
// nothing competes with it. The piece hangs square to the camera and is offset
// to the left so the floating caption on the right never crosses it.
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import Icon from './Icon';
import { ribbon } from './ribbon';
import type { Work } from './collection';

const LONGEST_SIDE = 2.45;

function Starfield(){
  const points=useRef<T.Points>(null);
  const geometry=useMemo(()=>{
    const count=1600, position=new Float32Array(count*3);
    let seed=9;
    const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<count;i++){
      const radius=11+random()*30, theta=random()*Math.PI*2, phi=Math.acos(2*random()-1);
      position[i*3]=radius*Math.sin(phi)*Math.cos(theta);
      position[i*3+1]=radius*Math.cos(phi);
      position[i*3+2]=radius*Math.sin(phi)*Math.sin(theta);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    return g;
  },[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  useFrame((_,delta)=>{if(points.current)points.current.rotation.y+=delta*.0135;});
  return <points ref={points} geometry={geometry}>
    <pointsMaterial size={.075} sizeAttenuation color="#c9d2ec" transparent opacity={.72} depthWrite={false}/>
  </points>;
}

// A slow, shallow drift. Enough to feel weightless, small enough that the work
// still reads as square to the viewer.
function Drift({children}:{children:React.ReactNode}){
  const group=useRef<T.Group>(null);
  useFrame(({clock})=>{
    const g=group.current; if(!g) return;
    const t=clock.elapsedTime;
    g.position.y=Math.sin(t*.54)*.052;
    g.rotation.x=Math.sin(t*.41)*.012;
    g.rotation.y=Math.sin(t*.31)*.021;
  });
  return <group ref={group}>{children}</group>;
}

function Painting({work}:{work:Work}){
  const texture=useLoader(T.TextureLoader, work.image!);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=8;
  const aspect=work.aspect??1;
  const [w,h]=aspect>=1?[LONGEST_SIDE,LONGEST_SIDE/aspect]:[LONGEST_SIDE*aspect,LONGEST_SIDE];
  return <Drift>
    <mesh position={[0,0,-.016]}>
      <planeGeometry args={[w+.07,h+.07]}/>
      <meshBasicMaterial color="#0d1120" toneMapped={false}/>
    </mesh>
    <mesh>
      <planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={texture} toneMapped={false}/>
    </mesh>
  </Drift>;
}

function Sculpture(){
  const gl=useThree(s=>s.gl);
  const geometry=useMemo(ribbon,[]);
  const environment=useMemo(()=>{
    const studio=new RoomEnvironment(), generator=new T.PMREMGenerator(gl);
    const target=generator.fromScene(studio,.04); studio.dispose(); generator.dispose();
    return target;
  },[gl]);
  const mesh=useRef<T.Mesh>(null);
  useEffect(()=>()=>{geometry.dispose();environment.dispose();},[geometry,environment]);
  useFrame((_,delta)=>{if(mesh.current)mesh.current.rotation.y+=delta*.22;});
  return <Drift>
    <mesh ref={mesh} geometry={geometry} scale={1.05}>
      <meshStandardMaterial color="#a9763f" metalness={.52} roughness={.34}
        envMap={environment.texture} envMapIntensity={2.9} side={T.DoubleSide}/>
    </mesh>
  </Drift>;
}

export default function Focus({work,note,onClose}:{work:Work;note?:string;onClose:()=>void}){
  const close=useRef(onClose); close.current=onClose;
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();close.current();}};
    window.addEventListener('keydown',escape,true);
    return ()=>window.removeEventListener('keydown',escape,true);
  },[]);
  return <div className="focus" role="dialog" aria-modal="true" aria-label={work.title}>
    <Canvas dpr={[1,1.7]} camera={{position:[0,0,3.5],fov:50,near:.1,far:70}} gl={{antialias:true}}
      fallback={<div className="fallback">此瀏覽器無法開啟 3D 檢視。</div>}>
      <color attach="background" args={['#05060d']}/>
      <fog attach="fog" args={['#05060d',9,38]}/>
      <ambientLight intensity={.55}/>
      <directionalLight position={[2.4,3,4]} intensity={2.1} color="#fff3e2"/>
      <directionalLight position={[-3.2,-1.4,2]} intensity={.85} color="#8ea6e8"/>
      <Starfield/>
      <group position={[-.92,0,0]}>
        <Suspense fallback={null}>{work.image?<Painting work={work}/>:<Sculpture/>}</Suspense>
      </group>
    </Canvas>

    <article className="focus-card">
      <div className="eyebrow">{work.kind==='sculpture'||!work.image?'SCULPTURE':'PAINTING'} · {work.original?'個人收藏':'示範收藏'}</div>
      <h2>{work.title}</h2>
      <em>{work.english}</em>
      <p className="work-by">{[work.artist,work.date].filter(Boolean).join(' · ')}</p>
      <p>{work.medium}</p>{work.museum&&<p>{work.museum}</p>}{work.kind==='sculpture'&&work.image&&<p>雕塑照片展示</p>}
      <p>{work.description}</p>
      {note && <section><strong>本展說明</strong><p className="display-note">{note}</p></section>}
      {work.note && <section><strong>個人筆記</strong><p className="display-note own">{work.note}</p></section>}
      {work.source && <a href={work.source} target="_blank" rel="noreferrer">查看芝加哥藝術博物館館藏資料 ↗</a>}
    </article>

    <button className="focus-close" aria-label="返回展廳" autoFocus onClick={onClose}>
      <Icon name="close" size={18}/>
    </button>
    <div className="focus-hint">按 Esc 返回展廳</div>
  </div>;
}
