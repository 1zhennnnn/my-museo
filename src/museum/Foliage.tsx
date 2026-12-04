'use client';
// Wisteria. It hangs over the top corner of both reference images and is most
// of what stops those rooms being only architecture — so it is here, built the
// only way a few hundred blossoms can be afforded: one instanced mesh for all
// of them and one for the leaves, two draw calls for the whole cascade.
import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Vec3} from './collection';

interface Bud {x:number;y:number;z:number;s:number;c:T.Color}

const dice=(seed:number)=>{let n=seed>>>0;return ()=>((n=(n*1664525+1013904223)>>>0)/4294967296);};

/**
 * One cascade. `at` is where it is fixed — a cornice, the head of an arch —
 * and it falls from there. Strands are denser and fatter at the top and
 * thin to single buds, which is what reads as wisteria rather than as grapes.
 */
export function Wisteria({at,width=4.4,drop=3.4,strands=18,seed=11,
  tone=['#b38fd6','#caa9e4','#e0cdef','#f1e6f7']}:{
  at:Vec3; width?:number; drop?:number; strands?:number; seed?:number; tone?:string[];
}){
  const sway=useRef<T.Group>(null);
  const still=useRef(false);
  useEffect(()=>{
    still.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },[]);

  const {buds,leaves}=useMemo(()=>{
    const roll=dice(seed);
    const buds:Bud[]=[], leaves:Bud[]=[];
    const green=['#8fae76','#7a9b63','#a3bf8b'];
    for(let s=0;s<strands;s++){
      const x=(roll()-.5)*width, z=(roll()-.5)*width*.5;
      const length=drop*(.3+roll()*.7);
      const lean=(roll()-.5)*.5;
      const count=Math.max(4,Math.round(length*7));
      for(let i=0;i<count;i++){
        const t=i/(count-1);
        // Fat at the top of the strand, a single bud at the tip.
        const spread=(1-t)*.16+.02;
        buds.push({
          x:x+lean*t+(roll()-.5)*spread,
          y:-t*length+(roll()-.5)*.04,
          z:z+(roll()-.5)*spread,
          s:(.12-t*.07)*(.7+roll()*.6),
          c:new T.Color(tone[Math.min(tone.length-1,Math.floor(t*tone.length+roll()*.8))]),
        });
      }
      // A few leaves where the strand is fixed, never down its length.
      for(let i=0;i<3;i++)leaves.push({
        x:x+(roll()-.5)*.6, y:(roll()-.4)*.4, z:z+(roll()-.5)*.6,
        s:.12+roll()*.1, c:new T.Color(green[Math.floor(roll()*green.length)]),
      });
    }
    return {buds,leaves};
  },[width,drop,strands,seed,tone]);

  const blossom=useRef<T.InstancedMesh>(null);
  const leaf=useRef<T.InstancedMesh>(null);
  useEffect(()=>{
    const put=(mesh:T.InstancedMesh|null,items:Bud[],flat:boolean)=>{
      if(!mesh)return;
      const pose=new T.Object3D();
      items.forEach((b,i)=>{
        pose.position.set(b.x,b.y,b.z);
        pose.rotation.set(flat?Math.PI/2:0,i*.7,flat?i*.9:0);
        pose.scale.setScalar(b.s);
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
        mesh.setColorAt(i,b.c);
      });
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    };
    put(blossom.current,buds,false);
    put(leaf.current,leaves,true);
  },[buds,leaves]);

  // A breath of air through it, which is the whole reason it is here.
  useFrame(({clock})=>{
    const g=sway.current; if(!g||still.current)return;
    const t=clock.elapsedTime;
    g.rotation.z=Math.sin(t*.42+seed)*.022;
    g.rotation.x=Math.sin(t*.31+seed)*.014;
  });

  return <group position={at}>
    <group ref={sway}>
      <instancedMesh ref={blossom} args={[undefined,undefined,buds.length]} castShadow raycast={()=>null}>
        <sphereGeometry args={[1,7,5]}/>
        <meshStandardMaterial roughness={.86} envMapIntensity={.6}/>
      </instancedMesh>
      <instancedMesh ref={leaf} args={[undefined,undefined,leaves.length]} raycast={()=>null}>
        <planeGeometry args={[1,.55]}/>
        <meshStandardMaterial roughness={.9} side={T.DoubleSide}/>
      </instancedMesh>
    </group>
  </group>;
}

/**
 * A jar of blossom, which is what the design puts on the floor of the hall
 * beside its arches — tall cream stoneware with bare branches rising out of
 * it, the only living thing inside the room.
 *
 * Built the same way as the wisteria: the branches are a handful of thin
 * boxes and every flower is one instance, so the whole thing is three draw
 * calls however many blossoms it carries.
 */
export function BlossomJar({at,height=2.9,seed=3,
  tone=['#f6cdd8','#fadfe6','#efb9ca','#fdeef2']}:{
  at:Vec3; height?:number; seed?:number; tone?:string[];
}){
  const {twigs,buds}=useMemo(()=>{
    const roll=dice(seed);
    const twigs:{at:Vec3;len:number;tilt:number;turn:number}[]=[];
    const buds:Bud[]=[];
    const jar=.95;                     // where the branches leave the jar
    for(let i=0;i<11;i++){
      const turn=i/11*Math.PI*2+roll()*.6;
      const tilt=.18+roll()*.42;
      const len=(height-jar)*(.55+roll()*.45);
      twigs.push({at:[0,jar,0],len,tilt,turn});
      // Blossom along the upper two thirds of each branch.
      const count=Math.round(len*26);
      for(let k=0;k<count;k++){
        const t=.3+.7*(k/Math.max(1,count-1));
        const r=Math.sin(tilt)*len*t, y=jar+Math.cos(tilt)*len*t;
        buds.push({
          x:Math.sin(turn)*r+(roll()-.5)*.3,
          y:y+(roll()-.5)*.18,
          z:Math.cos(turn)*r+(roll()-.5)*.3,
          s:.026+roll()*.022,
          c:new T.Color(tone[Math.floor(roll()*tone.length)]),
        });
      }
    }
    return {twigs,buds};
  },[height,seed,tone]);

  const flower=useRef<T.InstancedMesh>(null);
  useEffect(()=>{
    const mesh=flower.current; if(!mesh)return;
    const pose=new T.Object3D();
    buds.forEach((b,i)=>{
      pose.position.set(b.x,b.y,b.z);
      pose.rotation.set(i*.9,i*.7,0);
      pose.scale.setScalar(b.s);
      pose.updateMatrix();
      mesh.setMatrixAt(i,pose.matrix);
      mesh.setColorAt(i,b.c);
    });
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  },[buds]);

  return <group position={at}>
    {/* The jar: a swelling shoulder and a narrow mouth, turned as a lathe,
        which is the one shape a lathe is honestly good for. */}
    <mesh castShadow receiveShadow>
      <latheGeometry args={[[
        // Foot, shoulder, a neck drawn well in, and a lip that turns back
        // down inside. The first jar was as wide at the mouth as at the
        // waist, which reads as a bucket.
        new T.Vector2(.001,0),new T.Vector2(.19,0),new T.Vector2(.23,.035),
        new T.Vector2(.30,.13),new T.Vector2(.375,.33),new T.Vector2(.395,.50),
        new T.Vector2(.355,.72),new T.Vector2(.282,.92),new T.Vector2(.236,1.06),
        new T.Vector2(.232,1.12),new T.Vector2(.252,1.16),new T.Vector2(.228,1.165),
        new T.Vector2(.212,1.11),new T.Vector2(.001,1.07),
      ],36]}/>
      <meshStandardMaterial color="#f5ece0" roughness={.5} metalness={.04}
        envMapIntensity={1.6}/>
    </mesh>
    {twigs.map((t,i)=>
      <mesh key={i} castShadow
        position={[Math.sin(t.turn)*Math.sin(t.tilt)*t.len/2,
                   t.at[1]+Math.cos(t.tilt)*t.len/2,
                   Math.cos(t.turn)*Math.sin(t.tilt)*t.len/2]}
        rotation={[Math.cos(t.turn)*t.tilt,0,-Math.sin(t.turn)*t.tilt]}>
        <cylinderGeometry args={[.012,.022,t.len,5]}/>
        <meshStandardMaterial color="#6b5750" roughness={.9}/>
      </mesh>)}
    <instancedMesh ref={flower} args={[undefined,undefined,buds.length]}
      castShadow raycast={()=>null}>
      <sphereGeometry args={[1,6,4]}/>
      <meshStandardMaterial roughness={.84} envMapIntensity={.7}/>
    </instancedMesh>
  </group>;
}

// A figurative sculpture — the design's Venus — is not here. Everything in
// this museum is generated, and a lathe is rotationally symmetric: the torso
// tried from one read as a bowling pin, which is worse than the abstract
// piece already standing on the plinth. It wants a model file.
