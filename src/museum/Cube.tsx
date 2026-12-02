'use client';
// THE OPENING. A three-by-three cube whose six faces are the visitor's own
// works, cut into nine tiles each. It turns a layer every few seconds, it can
// be spun by hand, and entering the museum blows it apart and flies through
// the gap it leaves.
//
// Deliberately CSS, not WebGL: the landing page must paint immediately and the
// three.js bundle must not be fetched by someone who is only looking. The cube
// is 26 nested elements, which the compositor handles on a phone.
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {Work} from './collection';

// CSS transform space throughout: x right, y DOWN, z toward the viewer. Using
// the same handedness as the stylesheet is what keeps the rotation matrices
// below and the `rotateX/Y/Z` on the layer wrapper in agreement.
type Vec=[number,number,number];
/** An orientation, held as the images of the three basis vectors. */
type Mat=[Vec,Vec,Vec];
const IDENTITY:Mat=[[1,0,0],[0,1,0],[0,0,1]];
const quarter={
  x:(v:Vec):Vec=>[v[0],-v[2],v[1]],
  y:(v:Vec):Vec=>[v[2],v[1],-v[0]],
  z:(v:Vec):Vec=>[-v[1],v[0],v[2]],
};
export type Axis=keyof typeof quarter;
/** A quarter turn, or three of them for the other direction. */
function spin(axis:Axis,dir:1|-1,v:Vec):Vec{
  let out=v;
  for(let i=0;i<(dir===1?1:3);i++)out=quarter[axis](out);
  return out;
}
const index={x:0,y:1,z:2} as const;

interface Cubie {key:string; home:Vec; pos:Vec; ori:Mat}
function solved():Cubie[]{
  const out:Cubie[]=[];
  for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
    if(!x&&!y&&!z)continue;              // the hidden core
    const home:Vec=[x,y,z];
    out.push({key:x+','+y+','+z,home,pos:home,ori:IDENTITY});
  }
  return out;
}

// Which tile of which face a given sticker shows. Fixed at build time from the
// cubie's home square, so turning the cube scrambles the pictures exactly the
// way a real one scrambles its colours.
const faces:{css:string;outward:Vec;tile:(home:Vec)=>[number,number]}[]=[
  {outward:[0,0,1], css:'translateZ(var(--half))',                tile:h=>[h[0]+1,h[1]+1]},
  {outward:[0,0,-1],css:'rotateY(180deg) translateZ(var(--half))',tile:h=>[1-h[0],h[1]+1]},
  {outward:[1,0,0], css:'rotateY(90deg) translateZ(var(--half))', tile:h=>[1-h[2],h[1]+1]},
  {outward:[-1,0,0],css:'rotateY(-90deg) translateZ(var(--half))',tile:h=>[h[2]+1,h[1]+1]},
  {outward:[0,-1,0],css:'rotateX(90deg) translateZ(var(--half))', tile:h=>[h[0]+1,h[2]+1]},
  {outward:[0,1,0], css:'rotateX(-90deg) translateZ(var(--half))',tile:h=>[h[0]+1,1-h[2]]},
];
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const matrix3d=(m:Mat)=>`matrix3d(${m[0]},0,${m[1]},0,${m[2]},0,0,0,0,1)`;

export default function Cube({works,blown}:{works:Work[];blown:boolean}){
  const art=useMemo(()=>{
    const pictures=works.filter(w=>w.image).map(w=>w.image!);
    return pictures.length?Array.from({length:6},(_,i)=>pictures[i%pictures.length]):[];
  },[works]);
  const [cubies,setCubies]=useState(solved);
  const [view,setView]=useState({x:-24,y:-32});
  const slice=useRef<HTMLDivElement>(null);
  const [turn,setTurn]=useState<{axis:Axis;layer:number;dir:1|-1}|null>(null);
  const dragging=useRef(false);
  const still=useRef(false);

  useEffect(()=>{
    still.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },[]);

  // Turning is two steps: the layer swings as one group, and only when it has
  // landed are the cubies in it written back a quarter turn further on. Doing
  // it the other way round would snap the pictures before the motion finished.
  const commit=useCallback((t:{axis:Axis;layer:number;dir:1|-1})=>{
    setCubies(list=>list.map(c=>c.pos[index[t.axis]]!==t.layer?c:{
      ...c,
      pos:spin(t.axis,t.dir,c.pos),
      ori:c.ori.map(column=>spin(t.axis,t.dir,column)) as Mat,
    }));
    setTurn(null);
  },[]);

  useEffect(()=>{
    if(!turn||!slice.current)return;
    const degrees=turn.dir*90;
    const spinning=slice.current.animate(
      [{transform:'none'},{transform:`rotate${turn.axis.toUpperCase()}(${degrees}deg)`}],
      {duration:620,easing:'cubic-bezier(.33,1,.68,1)'});
    let live=true;
    spinning.finished.then(()=>{if(live)commit(turn);},()=>{});
    return ()=>{live=false;spinning.cancel();};
  },[turn,commit]);

  // It turns itself, so the cube is alive before anyone touches it — unless the
  // visitor has asked for less motion, or is holding it, or is on their way in.
  useEffect(()=>{
    if(blown||turn||still.current||!art.length)return;
    const axes:Axis[]=['x','y','z'];
    const timer=window.setTimeout(()=>{
      if(dragging.current)return setTurn(null);
      setTurn({axis:axes[Math.floor(Math.random()*3)],
        layer:[-1,0,1][Math.floor(Math.random()*3)],
        dir:Math.random()<.5?1:-1});
    },turn===null?2200:0);
    return ()=>clearTimeout(timer);
  },[turn,blown,art.length]);

  function grab(e:React.PointerEvent){
    if(blown)return;
    dragging.current=true;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function drag(e:React.PointerEvent){
    if(!dragging.current)return;
    setView(v=>({x:Math.max(-82,Math.min(82,v.x-e.movementY*.42)),y:v.y+e.movementX*.42}));
  }
  const release=()=>{dragging.current=false;};

  if(!art.length)return null;
  const moving=turn?cubies.filter(c=>c.pos[index[turn.axis]]===turn.layer):[];
  const resting=turn?cubies.filter(c=>c.pos[index[turn.axis]]!==turn.layer):cubies;
  // Positions are in units of one cubie, left to the stylesheet to turn into
  // pixels, so the whole cube resizes with the viewport without JavaScript
  // having to know how big it is.
  const piece=(c:Cubie)=>{
    const reach=blown?2.9:1;
    const step=(n:number)=>`calc(var(--cubie) * ${(n*reach).toFixed(3)})`;
    return <div className="cubie" key={c.key}
      style={{transform:`translate3d(${step(c.pos[0])},${step(c.pos[1])},${step(c.pos[2])}) ${matrix3d(c.ori)}`}}>
      {faces.map((f,i)=>{
        const outside=dot(c.home,f.outward)===1;
        if(!outside)return <div className="cubie-face inner" key={i} style={{transform:f.css}}/>;
        const [col,row]=f.tile(c.home);
        return <div className="cubie-face" key={i} style={{transform:f.css,
          backgroundImage:`url(${art[i]})`,
          backgroundPosition:`${col*50}% ${row*50}%`}}/>;
      })}
    </div>;
  };
  return <div className={'cube-stage'+(blown?' blown':'')} aria-hidden="true"
    onPointerDown={grab} onPointerMove={drag} onPointerUp={release} onPointerCancel={release}>
    <div className="cube-rig" style={{transform:`rotateX(${view.x}deg) rotateY(${view.y}deg)`}}>
      {turn&&<div className="cube-slice" ref={slice}>{moving.map(piece)}</div>}
      {resting.map(piece)}
    </div>
  </div>;
}
