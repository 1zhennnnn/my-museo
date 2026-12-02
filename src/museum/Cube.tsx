'use client';
// THE OPENING. A three-by-three cube whose six faces are the visitor's own
// works, cut into nine tiles each. It turns a layer every few seconds, a layer
// can be dragged round by hand, and entering the museum blows it apart and
// flies through the gap it leaves.
//
// Deliberately CSS, not WebGL: the landing page must paint immediately and the
// three.js bundle must not be fetched by someone who is only looking. The cube
// is 26 nested elements, which the compositor handles on a phone.
//
// The model — positions, orientations, turns and the reading of a drag — lives
// in ./cube, with no React and no DOM. This file is only the view.
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {axes,axisIndex,faces,matrix3d,outside,readDrag,solved,turned,
  type Axis,type Cubie,type Turn,type Vec} from './rubik';
import type {Work} from './collection';

export default function Cube({works,blown}:{works:Work[];blown:boolean}){
  const art=useMemo(()=>{
    const pictures=works.filter(w=>w.image).map(w=>w.image!);
    return pictures.length?Array.from({length:6},(_,i)=>pictures[i%pictures.length]):[];
  },[works]);
  const [cubies,setCubies]=useState(solved);
  const [view,setView]=useState({x:-24,y:-32});
  const slice=useRef<HTMLDivElement>(null);
  const [turn,setTurn]=useState<Turn|null>(null);
  const dragging=useRef(false);
  const still=useRef(false);
  // A gesture that began on a cubie turns that layer; one that began on empty
  // space orbits the whole cube. Which it is, is decided at pointerdown.
  const gesture=useRef<{x:number;y:number;pos:Vec|null;acted:boolean}|null>(null);
  const [beat,setBeat]=useState(0);

  useEffect(()=>{
    still.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },[]);

  // Turning is two steps: the layer swings as one group, and only when it has
  // landed are the cubies in it written back a quarter turn further on. Doing
  // it the other way round would snap the pictures before the motion finished.
  const commit=useCallback((t:Turn)=>{
    setCubies(list=>turned(list,t));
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
  // Being held re-arms the timer rather than cancelling it: setting state to
  // the value it already holds does not re-run this, which would have left the
  // cube still for good after the first drag.
  useEffect(()=>{
    if(blown||turn||still.current||!art.length)return;
    const timer=window.setTimeout(()=>{
      if(dragging.current){setBeat(b=>b+1);return;}
      setTurn({axis:axes[Math.floor(Math.random()*3)],
        layer:[-1,0,1][Math.floor(Math.random()*3)],
        dir:Math.random()<.5?1:-1});
    },2200);
    return ()=>clearTimeout(timer);
  },[turn,beat,blown,art.length]);

  function grab(e:React.PointerEvent){
    if(blown)return;
    const held=(e.target as HTMLElement).closest('.cubie') as HTMLElement|null;
    const at=held?.dataset.cubie;
    gesture.current={x:e.clientX,y:e.clientY,
      pos:at?at.split(',').map(Number) as Vec:null,acted:false};
    dragging.current=true;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function drag(e:React.PointerEvent){
    const g=gesture.current;
    if(!g)return;
    if(g.pos){
      if(g.acted||turn)return;
      const dx=e.clientX-g.x, dy=e.clientY-g.y;
      if(Math.hypot(dx,dy)>14){g.acted=true;setTurn(readDrag(g.pos,dx,dy,view));}
      return;
    }
    setView(v=>({x:Math.max(-82,Math.min(82,v.x-e.movementY*.42)),y:v.y+e.movementX*.42}));
  }
  const release=()=>{dragging.current=false;gesture.current=null;};

  if(!art.length)return null;
  const moving=turn?cubies.filter(c=>c.pos[axisIndex[turn.axis]]===turn.layer):[];
  const resting=turn?cubies.filter(c=>c.pos[axisIndex[turn.axis]]!==turn.layer):cubies;
  // Positions are in units of one cubie, left to the stylesheet to turn into
  // pixels, so the whole cube resizes with the viewport without JavaScript
  // having to know how big it is.
  const piece=(c:Cubie)=>{
    const reach=blown?2.9:1;
    const step=(n:number)=>`calc(var(--cubie) * ${(n*reach).toFixed(3)})`;
    return <div className="cubie" key={c.key} data-cubie={c.pos.join(',')}
      style={{transform:`translate3d(${step(c.pos[0])},${step(c.pos[1])},${step(c.pos[2])}) ${matrix3d(c.ori)}`}}>
      {faces.map((f,i)=>{
        if(!outside(c.home,f.outward))return <div className="cubie-face inner" key={i} style={{transform:f.css}}/>;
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
