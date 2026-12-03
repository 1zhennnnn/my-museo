'use client';
// A work, opened. After the reference: the piece stays on a gallery wall on
// the left and the writing about it arrives as a panel on the right. It is
// deliberately not a dark void with a floating caption any more — the point
// of the page is that the thing is still hanging in a room the visitor was
// just standing in.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import Icon from './Icon';
import { ribbon } from './ribbon';
import type { Work } from './collection';

const LONGEST_SIDE = 2.5;

/** A breath of movement, so the wall is not a photograph. */
function Drift({children}:{children:React.ReactNode}){
  const group=useRef<T.Group>(null);
  const still=useRef(false);
  useEffect(()=>{
    still.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },[]);
  useFrame(({clock})=>{
    const g=group.current; if(!g||still.current) return;
    const t=clock.elapsedTime;
    g.position.y=Math.sin(t*.5)*.014;
    g.rotation.y=Math.sin(t*.29)*.006;
  });
  return <group ref={group}>{children}</group>;
}

/** The wall it hangs on: cream plaster, a skirting, and the room falling away. */
function Wall(){
  return <group position={[0,0,-.9]}>
    <mesh receiveShadow><planeGeometry args={[26,14]}/>
      <meshStandardMaterial color="#f3e7da" roughness={.96}/></mesh>
    <mesh position={[0,-2.45,.06]} receiveShadow><boxGeometry args={[26,.5,.12]}/>
      <meshStandardMaterial color="#efe0cf" roughness={.9}/></mesh>
    {/* A doorway off to the left, as the reference has, to say the room goes on. */}
    <mesh position={[-4.6,-.75,.04]}><planeGeometry args={[1.5,3.4]}/>
      <meshBasicMaterial color="#e8d8e4"/></mesh>
  </group>;
}

function Painting({work}:{work:Work}){
  const texture=useLoader(T.TextureLoader, work.image!);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=8;
  const aspect=work.aspect??1;
  const [w,h]=aspect>=1?[LONGEST_SIDE,LONGEST_SIDE/aspect]:[LONGEST_SIDE*aspect,LONGEST_SIDE];
  return <Drift>
    {/* The same gilt frame as in the gallery, so this reads as the piece the
        visitor was just looking at rather than a reproduction of it. */}
    <mesh position={[0,0,-.03]} castShadow><boxGeometry args={[w+.3,h+.3,.12]}/>
      <meshStandardMaterial color="#b08b45" roughness={.34} metalness={.72} envMapIntensity={1.6}/></mesh>
    <mesh position={[0,0,.028]}><boxGeometry args={[w+.12,h+.12,.03]}/>
      <meshStandardMaterial color="#e2c589" roughness={.26} metalness={.8} envMapIntensity={2}/></mesh>
    <mesh position={[0,0,.06]}><planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={texture} toneMapped={false}/></mesh>
  </Drift>;
}

/**
 * Something for the gilding to reflect. Without an environment a metallic
 * material has no light source at all and renders near black, which is what
 * turned every frame on this page into dark brown wood.
 */
function Studio(){
  const gl=useThree(s=>s.gl), scene=useThree(s=>s.scene);
  const env=useMemo(()=>{
    const studio=new RoomEnvironment(), gen=new T.PMREMGenerator(gl);
    const target=gen.fromScene(studio,.04);studio.dispose();gen.dispose();return target;
  },[gl]);
  useEffect(()=>{
    scene.environment=env.texture;scene.environmentIntensity=1.05;
    return ()=>{scene.environment=null;env.dispose();};
  },[scene,env]);
  return null;
}

function Sculpture(){
  const geometry=useMemo(ribbon,[]);
  const mesh=useRef<T.Mesh>(null);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  useFrame((_,delta)=>{if(mesh.current)mesh.current.rotation.y+=delta*.18;});
  return <Drift>
    <mesh ref={mesh} geometry={geometry} scale={1.1} castShadow>
      <meshStandardMaterial color="#c08a4c" metalness={.56} roughness={.32}
        envMapIntensity={2.2} side={T.DoubleSide}/>
    </mesh>
  </Drift>;
}

/**
 * Asking about a work. There is no model behind this yet, and the panel says
 * so in as many words rather than leaving a button that does nothing: it
 * answers from what the record actually holds and labels itself a stand-in.
 */
function Ask({work,onClose}:{work:Work;onClose:()=>void}){
  const [asked,setAsked]=useState<string[]>([]);
  const [text,setText]=useState('');
  const facts=[work.artist&&`作者是${work.artist}`,work.date&&`年代為 ${work.date}`,
    work.medium,work.museum&&`收藏於${work.museum}`].filter(Boolean).join('、');
  return <div className="ask">
    <div className="ask-head"><strong>詢問這件作品</strong>
      <button onClick={onClose} aria-label="關閉問答"><Icon name="close" size={14}/></button></div>
    <p className="ask-demo">示範狀態：尚未串接 AI 服務。以下回覆只整理這筆資料已有的內容，不會產生新的說明。</p>
    <div className="ask-log">
      {asked.map((q,i)=><div key={i}>
        <p className="ask-q">{q}</p>
        <p className="ask-a">目前能告訴你的是：{facts || '這筆記錄還沒有填寫作品資料。'}
          {work.description?`　${work.description}`:''}</p>
      </div>)}
    </div>
    <form onSubmit={e=>{e.preventDefault();if(!text.trim())return;setAsked(a=>[...a,text.trim()]);setText('');}}>
      <input value={text} onChange={e=>setText(e.target.value)} placeholder="想問什麼？"
        aria-label="輸入問題"/>
      <button className="tour-start" type="submit">送出</button>
    </form>
  </div>;
}

/** Reading the label aloud, with the browser's own voice. */
function useNarration(work:Work){
  const [state,setState]=useState<'idle'|'speaking'|'unsupported'>('idle');
  useEffect(()=>{
    if(typeof window==='undefined'||!('speechSynthesis' in window))setState('unsupported');
    return ()=>{if('speechSynthesis' in window)window.speechSynthesis.cancel();};
  },[]);
  const speak=()=>{
    if(state==='unsupported')return;
    const synth=window.speechSynthesis;
    if(state==='speaking'){synth.cancel();setState('idle');return;}
    const lines=[work.title,work.artist,work.date,work.medium,work.description,
      work.note&&'個人筆記：'+work.note].filter(Boolean).join('。');
    const said=new SpeechSynthesisUtterance(lines);
    said.lang='zh-TW';said.rate=.95;
    said.onend=()=>setState('idle');said.onerror=()=>setState('idle');
    synth.cancel();synth.speak(said);setState('speaking');
  };
  return {state,speak};
}

export default function Focus({work,note,onClose}:{work:Work;note?:string;onClose:()=>void}){
  const close=useRef(onClose); close.current=onClose;
  const [asking,setAsking]=useState(false);
  const narration=useNarration(work);
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();close.current();}};
    window.addEventListener('keydown',escape,true);
    return ()=>window.removeEventListener('keydown',escape,true);
  },[]);
  const flat=Boolean(work.image)&&work.kind!=='sculpture';
  return <div className="focus" role="dialog" aria-modal="true" aria-label={work.title}>
    <div className="focus-stage">
      <Canvas shadows dpr={[1,1.7]} camera={{position:[0,0,3.4],fov:46,near:.1,far:40}}
        gl={{antialias:true}} onCreated={({gl})=>{gl.toneMappingExposure=1;}}
        fallback={<div className="fallback">此瀏覽器無法開啟 3D 檢視。</div>}>
        <color attach="background" args={['#f1e5d8']}/>
        <hemisphereLight args={['#fff6ea','#efdccd',1.9]}/>
        <ambientLight intensity={.3} color="#fff2e6"/>
        <directionalLight position={[2.6,3.4,4]} intensity={2.3} color="#fff4e4" castShadow
          shadow-mapSize={[1024,1024]}/>
        <directionalLight position={[-3.4,-1,3]} intensity={.5} color="#f2e2f2"/>
        <Studio/>
        <Suspense fallback={null}>
          <Wall/>
          {flat?<Painting work={work}/>:<Sculpture/>}
        </Suspense>
      </Canvas>
      <button className="focus-back" onClick={onClose}>
        <Icon name="back" size={16}/>返回展間
      </button>
    </div>

    <aside className="focus-panel">
      <div className="focus-scroll">
        <h2>{work.title}</h2>
        {work.english&&<p className="focus-en">{work.english}</p>}
        <p className="focus-artist">{work.artist}</p>
        <p className="focus-line">
          <span>{[work.date,work.medium].filter(Boolean).join('　/　')}</span>
          <em className="tag-ai"><Icon name="cube" size={12}/>AI 輔助</em>
        </p>
        {work.description&&<p className="focus-body">{work.description}</p>}

        <hr/>
        <h3>我的參觀</h3>
        <div className="focus-visit">
          <dl>
            <div><dt aria-hidden="true"><Icon name="guide" size={14}/></dt>
              <dd>{work.visited||<span className="focus-blank">尚未填寫參觀日期</span>}</dd></div>
            <div><dt aria-hidden="true"><Icon name="pin" size={14}/></dt>
              <dd>{work.place||work.museum||<span className="focus-blank">尚未填寫地點</span>}</dd></div>
          </dl>
          {/* The untouched upload is the photograph they took; there is no
              second copy of it to keep in step. */}
          {work.original
            ? <img src={work.original} alt="參觀時拍攝的照片"/>
            : <div className="focus-nophoto">尚未附上<br/>拍攝照片</div>}
        </div>

        <hr/>
        <h3>我的記憶</h3>
        {work.note
          ? <p className="focus-body own">{work.note}</p>
          : <p className="focus-blank">還沒有寫下這件作品的記憶。</p>}
        {note&&<><h3>本展說明</h3><p className="focus-body">{note}</p></>}
        {work.source&&<a className="focus-source" href={work.source} target="_blank" rel="noreferrer">
          查看館藏資料 ↗</a>}
      </div>

      {asking&&<Ask work={work} onClose={()=>setAsking(false)}/>}
      <div className="focus-actions">
        <button className="act-ai" onClick={()=>setAsking(a=>!a)}>
          <Icon name="cube" size={15}/>詢問這件作品
        </button>
        <button className="act-listen" onClick={narration.speak}
          disabled={narration.state==='unsupported'}
          title={narration.state==='unsupported'?'此瀏覽器不支援語音合成':undefined}>
          <Icon name="guide" size={15}/>
          {narration.state==='speaking'?'停止語音':narration.state==='unsupported'?'語音導覽（不支援）':'語音導覽'}
        </button>
      </div>
    </aside>
  </div>;
}
