'use client';
// THE CUBE, in the room rather than on a page. Twenty-six solid cubies with a
// gap between them, each face carrying one ninth of one of the visitor's works
// — so it is a cube with thickness whose pictures are on its surfaces, not a
// handful of planes crossing in mid-air.
//
// The CSS cube on the old front door stays in ./Cube for nothing: this one has
// to sit in the hall, catch the hall's light and be clicked on in the same
// raycast as everything else. The square layout is shared with it through
// ./rubik, which knows nothing of either renderer.
import {useEffect,useMemo,useRef,useState} from 'react';
import {useFrame,useLoader} from '@react-three/fiber';
import * as T from 'three';
import {faces,outside,solved,type Vec as Square} from './rubik';
import type {Vec3,Work} from './collection';
import type {Opening} from './intro';

/** Seconds the whole cube takes to come together, and the hold before it. */
export const assembly={hold:.8, gather:1.4};

// BoxGeometry takes its materials in the order +x, -x, +y, -y, +z, -z. The
// square model lists its faces in its own order and in CSS space, where y
// points down; this is the one place the two have to be reconciled.
const slots:{outward:Square;index:number}[]=[
  {outward:[1,0,0],index:0},{outward:[-1,0,0],index:1},
  {outward:[0,-1,0],index:2},{outward:[0,1,0],index:3},
  {outward:[0,0,1],index:4},{outward:[0,0,-1],index:5},
];
/** CSS space has y down; the room has y up. */
const up=(v:Square):Vec3=>[v[0],-v[1],v[2]];

interface Cell {key:string; home:Square; at:Vec3; from:Vec3; work:string|null;
  tiles:(T.Texture|null)[]}

export function ArtCube({works,size=3.4,tilt=0,centre,opening}:{
  works:Work[]; size?:number; tilt?:number; centre:Vec3;
  /** The shared opening clock; its `cube` runs 0 to 1 as the pieces gather. */
  opening:Opening;
}){
  // Slower while the pointer is over it, so a tile can be aimed at. Held here
  // rather than passed in: nothing outside the cube needs to know.
  const [near,setNear]=useState(false);
  const pictures=useMemo(()=>works.filter(w=>w.image),[works]);
  const urls=useMemo(()=>Array.from({length:6},(_,i)=>
    pictures.length?pictures[i%pictures.length]:null),[pictures]);
  const loaded=useLoader(T.TextureLoader,urls.map(w=>w?.image??'/materials/oak.jpg'));
  const rig=useRef<T.Group>(null);
  const swarm=useRef<T.Group>(null);
  const still=useRef(false);
  useEffect(()=>{
    still.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },[]);

  // One texture per face per tile: the same image nine times over, each clone
  // showing a third of it. Cloning rather than redrawing keeps one decode.
  const sheets=useMemo(()=>loaded.map(source=>{
    const grid:T.Texture[]=[];
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      const t=source.clone();
      t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.needsUpdate=true;
      t.repeat.set(1/3,1/3);
      // Canvas rows run down, texture v runs up.
      t.offset.set(col/3,(2-row)/3);
      grid.push(t);
    }
    return grid;
  }),[loaded]);
  useEffect(()=>()=>{sheets.forEach(g=>g.forEach(t=>t.dispose()));},[sheets]);

  const step=size/3;
  const cells=useMemo<Cell[]>(()=>{
    let seed=5513;
    const roll=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    return solved().map(c=>{
      const home=c.home;
      const at=up(home).map(v=>v*step) as Vec3;
      // Where each cubie waits before it gathers: a short way out along its
      // own diagonal, turned slightly. Close enough that the cube is legible
      // from the first frame, far enough that its coming together reads.
      const out=1.26+roll()*.5;
      const from:Vec3=[at[0]*out+(roll()-.5)*.3,at[1]*out+(roll()-.5)*.3,at[2]*out+(roll()-.5)*.3];
      // Which work this cubie's outward face belongs to, so a click opens the
      // right piece through the same userData the rest of the scene uses.
      const shown=faces.findIndex(f=>outside(home,f.outward));
      const work=shown<0||!pictures.length?null:pictures[shown%pictures.length].id;
      const tiles=slots.map(({outward})=>{
        if(!outside(home,outward))return null;
        const face=faces.findIndex(f=>
          f.outward[0]===outward[0]&&f.outward[1]===outward[1]&&f.outward[2]===outward[2]);
        if(face<0||!sheets[face])return null;
        const [col,row]=faces[face].tile(home);
        return sheets[face][row*3+col]??null;
      });
      return {key:c.key,home,at,from,work,tiles};
    });
  },[sheets,step,pictures]);

  // The gather runs on the shared clock and is written straight onto the
  // meshes: twenty-six positions a frame is not something to re-render React
  // for. Rotation stops entirely for anyone who has asked for less motion.
  useFrame((_,delta)=>{
    if(rig.current&&!still.current)rig.current.rotation.y+=delta*(near?.05:.16);
    const kids=swarm.current?.children;
    if(!kids)return;
    const ease=opening.cube;
    for(let i=0;i<kids.length;i++){
      const c=cells[i]; if(!c)continue;
      kids[i].position.set(
        c.from[0]+(c.at[0]-c.from[0])*ease,
        c.from[1]+(c.at[1]-c.from[1])*ease,
        c.from[2]+(c.at[2]-c.from[2])*ease);
    }
  });
  return <group position={centre}
    onPointerOver={()=>setNear(true)} onPointerOut={()=>setNear(false)}>
    {/* A few degrees of tip, so the top face always shows and the cube never
        goes perfectly flat-on — which is the one angle at which nine
        pictures in a grid stop reading as a solid. It used to be 26 degrees
        about two axes, which stood the cube on a corner and tilted every row
        of pictures with it; in the design the rows are level and it is the
        slow turn about the vertical that keeps three faces in view. */}
    <group rotation={[tilt,0,0]}>
    <group ref={rig} rotation={[0,-.5,0]}>
      <group ref={swarm}>
      {cells.map(c=><mesh key={c.key} castShadow receiveShadow
        userData={c.work?{work:c.work}:undefined}
        position={[
          c.from[0]+(c.at[0]-c.from[0])*opening.cube,
          c.from[1]+(c.at[1]-c.from[1])*opening.cube,
          c.from[2]+(c.at[2]-c.from[2])*opening.cube]}>
        {/* A real gap between the cubies, which is what reads as a cube made
            of parts rather than a textured block. */}
        {/* A real gap, and the picture inset a little inside the cubie, so
            the brass shows as an edge round every tile. */}
        <boxGeometry args={[step*.93,step*.93,step*.93]}/>
        {slots.map((s,i)=>{
          const tile=c.tiles[i];
          return tile
            ? <meshStandardMaterial key={i} attach={`material-${i}`} map={tile}
                roughness={.52} envMapIntensity={.7}/>
            // Brass where a cubie has no picture, which is every inward
            // face and the gaps between them. The design's cube is bound in
            // gold; a dark interior drew the same grid in black lines.
            : <meshStandardMaterial key={i} attach={`material-${i}`} color="#c0a063"
                roughness={.3} metalness={.85} envMapIntensity={1.6}/>;
        })}
      </mesh>)}
      </group>
    </group>
    </group>
  </group>;
}
