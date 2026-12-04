'use client';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas,useFrame,useThree } from '@react-three/fiber';
import * as T from 'three';
import {Architecture,type Where} from './Architecture';
import {eyeHeight,studioSpawn} from './room';
import type {Layout, SlotId, Stop} from './exhibition';
import {destinations,museumPlan,portals,space,walkSlice,walkSpeed,walkStep,hallEntry,hallFacing,hallOverview,type Building} from './building';
import {getSlots} from './exhibition';
import {Registry} from './Registry';
import {Bloom,BrightnessContrast,EffectComposer,HueSaturation,SSAO,Vignette} from '@react-three/postprocessing';
import {BlendFunction} from 'postprocessing';
import type {Catalog,Vec3,WorkId} from './collection';
import {advance,easeBoth,finish,newOpening,type Opening} from './intro';

export type Movement='forward'|'back'|'left'|'right';
// `n` rises on every request so jumping twice to the same gallery still fires.
export interface Jump {at:[number,number,number];yaw:number;n:number}
export interface Pose {x:number;y:number;z:number;yaw:number}
interface Controls {
  collection:Catalog; layout:Layout; onSlot?:(slot:SlotId)=>void; paused:boolean; station:Stop|null; reset:number;
  pad:React.RefObject<Set<Movement>>; jump?:Jump|null;
  onWork:(id:WorkId)=>void; onPose:(pose:Pose)=>void; onReady:()=>void;
  /** Tapping a doorway goes through it, so a visit needs no walking at all. */
  onPortal?:(id:string)=>void;
  /** Play the opening shot. False once it has run, or for a curation session. */
  intro?:boolean;
  /** Rises when the visitor asks to skip the opening. */
  skip?:number;
  /** Called on the frame the opening hands control over. */
  onOpened?:()=>void;
  /** Walk the camera up to an entrance and through it. `n` rises per request. */
  approach?:{id:string;n:number}|null;
  /** Called on the frame the camera reaches the doorway. */
  onApproached?:(id:string)=>void;
}
const keyMap: Record<string,Movement> = {
  ArrowUp:'forward', KeyW:'forward', ArrowDown:'back', KeyS:'back',
  ArrowLeft:'left', KeyA:'left', KeyQ:'left', ArrowRight:'right', KeyD:'right', KeyE:'right',
};
function Navigator(props:Controls & {plan:Building;opening:Opening}){
  const {gl,camera,scene}=useThree(), current=useRef(props);
  current.current=props;
  const rig=useMemo(()=>new T.Group(),[]);
  const saved=useRef<{position:T.Vector3;yaw:number;pitch:number}|null>(null);
  const keys=useRef(new Set<string>()), elapsed=useRef(1);
  // ARRIVING. Every arrival is a short move rather than a cut: the rig is
  // seated at its destination as before, then pulled back, lifted and turned
  // slightly off true, and eased home over a couple of seconds. The first
  // stretch of it plays under the travel curtain, so what the visitor sees is
  // the last of a drift settling as the fade clears.
  //
  // Held, not computed per frame, because the destination is wherever the rig
  // already is when the move is armed — the arrival logic does not change.
  const drift=useRef<{
    t:number;span:number;back:number;lift:number;turn:number;dip:number;
    to:{x:number;y:number;z:number;yaw:number;pitch:number};
  }|null>(null);
  const arrive=useCallback(()=>{
    const to={x:rig.position.x,y:rig.position.y,z:rig.position.z,
      yaw:rig.rotation.y,pitch:camera.rotation.x};
    // A void wants a long descent; a room wants barely more than a step, or
    // the walls slide past fast enough to read as a stumble.
    const h=current.current.plan.hall;
    const hall=Math.hypot(to.x-h.cx,to.z-h.cz)<space.gap;
    drift.current={t:0,
      span:hall?2.5:1.15, back:hall?6:2.2, lift:hall?2.5:.55,
      turn:hall?.17:.05, dip:hall?-.2:-.05, to};
  },[camera,rig]);
  // Placing the rig somewhere along the move, where 0 is the start of it and 1
  // is the destination.
  const settle=useCallback((at:number)=>{
    const d=drift.current; if(!d)return;
    const away=1-at;
    rig.position.set(d.to.x+Math.sin(d.to.yaw)*d.back*away,
      d.to.y+d.lift*away, d.to.z+Math.cos(d.to.yaw)*d.back*away);
    rig.rotation.y=d.to.yaw+d.turn*away;
    camera.rotation.x=d.to.pitch+d.dip*away;
  },[camera,rig]);
  // Where a session begins. A visit starts on the hall platform; the curation
  // studio starts inside the first gallery it can edit, since the spaces are
  // detached and the old wing it used to open in has no slots worth placing a
  // work on. Memoised because a new array each render would re-seat the camera
  // on every frame.
  const start=useMemo(()=>{
    if(!props.onSlot){
      const at=hallEntry(props.layout.rooms);
      return {at:[at[0],0,at[2]] as Vec3,yaw:hallFacing(props.layout.rooms)};
    }
    const room=destinations(props.layout.rooms).find(d=>d.id!=='hall'&&d.ready!==false);
    return room?{at:room.at,yaw:room.yaw}:{at:[studioSpawn[0],0,studioSpawn[2]] as Vec3,yaw:0};
  },[props.onSlot,props.layout.rooms]);

  // The rig is a floor-level tracking origin. Desktop eye height and look pitch
  // are local camera transforms; future tracked head poses can replace them.
  useLayoutEffect(()=>{
    scene.add(rig);rig.add(camera);
    return ()=>{rig.remove(camera);scene.remove(rig);};
  },[camera,rig,scene]);
  // Seat the camera on arrival and on an explicit reset, never because the
  // start point was recomputed: in the studio the room list changes as rooms
  // are added, and that must not teleport whoever is working in one.
  const startRef=useRef(start); startRef.current=start;
  useLayoutEffect(()=>{
    const from=startRef.current;
    rig.position.set(from.at[0],from.at[1],from.at[2]);rig.rotation.y=from.yaw;
    camera.position.set(0,eyeHeight,0);camera.rotation.set(.018,0,0,'YXZ');
    saved.current=null;elapsed.current=1;
    // This boundary suspends until the scene has actually loaded, so the first
    // arrival plays when there is something to see rather than behind the
    // loading notice. The opening shot is a move of its own and does its own
    // seating, so the generic drift stands aside for it.
    if(props.opening.live){arrive();settle(0);}
  },[camera,rig,props.reset,arrive,settle,props.opening]);
  useEffect(()=>{
    const stop=props.station;
    if(stop){
      // A tour station places the camera exactly, so an arrival still easing
      // into place has to be dropped — but only when there is a station to go
      // to. This effect also runs once on mount, where cancelling would kill
      // the opening move a layout effect had just armed.
      drift.current=null;
      saved.current??={position:rig.position.clone(),yaw:rig.rotation.y,pitch:camera.rotation.x};
      const [x,y,z]=stop.position,[tx,ty,tz]=stop.target;
      rig.position.set(x,y-eyeHeight,z);rig.rotation.y=Math.atan2(x-tx,z-tz);
      camera.position.y=eyeHeight;camera.rotation.x=Math.atan2(ty-y,Math.hypot(tx-x,tz-z));
    } else if(saved.current){
      drift.current=null;
      rig.position.copy(saved.current.position);rig.rotation.y=saved.current.yaw;
      camera.position.y=eyeHeight;camera.rotation.x=saved.current.pitch;saved.current=null;
    }
    elapsed.current=1;
  },[camera,rig,props.station]);
  // Travelling to a gallery is a move, not a peek: unlike a tour station it
  // does not stash a position to come back to.
  const jumpTo=props.jump?.n;
  useEffect(()=>{
    const j=current.current.jump; if(!j)return;
    rig.position.set(j.at[0],j.at[1],j.at[2]);rig.rotation.y=j.yaw;
    camera.position.set(0,eyeHeight,0);camera.rotation.set(.018,0,0,'YXZ');
    saved.current=null;keys.current.clear();elapsed.current=1;
    flight.current=null;
    arrive();settle(0);
  },[camera,rig,jumpTo,arrive,settle]);
  useEffect(()=>{
    keys.current.clear();props.pad.current.clear();elapsed.current=1;
  },[props.paused,props.station,props.pad]);
  useEffect(()=>{
    const el=gl.domElement, ray=new T.Raycaster();
    let press:{id:number;x:number;y:number;lastX:number;lastY:number;dragged:boolean}|null=null;
    function cancel(){press=null;keys.current.clear();current.current.pad.current.clear();}
    function down(e:PointerEvent){
      if(current.current.paused||e.button!==0||press)return;
      // Taking hold of the view ends the arrival on the spot. A camera move
      // that fights the visitor's own drag is worse than no camera move.
      if(drift.current){settle(1);drift.current=null;}
      el.focus({preventScroll:true});
      // Capture keeps a drag alive outside the canvas, but losing it must not
      // lose the press itself — a tap still has to register without it.
      try{el.setPointerCapture(e.pointerId);}catch{}
      press={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,dragged:false};
    }
    // Dragging looks around: yaw on the rig, pitch on the camera, which is the
    // same split the walk keys use and the one a tracked headset would replace.
    // A press that moves more than a few pixels is a look, not a tap on a work.
    function move(e:PointerEvent){
      if(press?.id!==e.pointerId)return;
      if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>5)press.dragged=true;
      const dx=e.clientX-press.lastX, dy=e.clientY-press.lastY;
      press.lastX=e.clientX;press.lastY=e.clientY;
      if(current.current.paused||current.current.station)return;
      rig.rotation.y-=dx*.0065;
      camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-dy*.0055,-1.02,.92);
    }
    function up(e:PointerEvent){
      if(press?.id!==e.pointerId)return;
      const tap=!press.dragged && Math.hypot(e.clientX-press.x,e.clientY-press.y)<=5;
      press=null;
      if(!tap||current.current.paused)return;
      const r=el.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
      let obj:T.Object3D|null=ray.intersectObjects(scene.children,true)[0]?.object??null;
      while(obj){
        if(obj.userData.portal && current.current.onPortal){current.current.onPortal(obj.userData.portal);break;}
        if(obj.userData.slot && current.current.onSlot){current.current.onSlot(obj.userData.slot);break;}
        if(obj.userData.work){current.current.onWork(obj.userData.work);break;}
        obj=obj.parent;
      }
    }
    function keyDown(e:KeyboardEvent){
      if(!keyMap[e.code]||current.current.paused||current.current.station||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable="true"]'))return;
      e.preventDefault();
      if(drift.current){settle(1);drift.current=null;}
      keys.current.add(e.code);
    }
    const keyUp=(e:KeyboardEvent)=>{keys.current.delete(e.code);};
    el.tabIndex=0;el.setAttribute('aria-label','3D 博物館，上下鍵前進後退，左右鍵轉向，點選展品可查看作品');
    el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);
    el.addEventListener('pointerup',up);el.addEventListener('pointercancel',cancel);
    window.addEventListener('blur',cancel);window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);
    return ()=>{
      el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);
      el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',cancel);
      window.removeEventListener('blur',cancel);window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);
    };
  },[camera,gl,scene,rig,settle]);
  useEffect(()=>{current.current.onReady();},[]);
  // THE OPENING SHOT. Stages one and two hold the far viewpoint while the
  // cube gathers; stage three brings the camera down the axis of the hall to
  // standing height. It runs whatever else is happening, because until it
  // finishes nothing else can happen.
  const shot=useMemo(()=>{
    const from=hallOverview(props.layout.rooms);
    const at=hallEntry(props.layout.rooms);
    return {from, to:{at:[at[0],0,at[2]] as Vec3,yaw:hallFacing(props.layout.rooms),pitch:.018}};
  },[props.layout.rooms]);
  const shotRef=useRef(shot); shotRef.current=shot;
  const skipped=useRef(props.skip??0);
  // THE APPROACH. Choosing an entrance does not cut to it: the camera turns
  // to face the arch, crosses the floor and arrives in the opening, and only
  // then does the travel curtain take over for the step through the wall.
  // Driven on the same clock discipline as the opening — a mutable ref and
  // one callback at the end — for the same reason.
  const flight=useRef<{t:number;span:number;id:string;
    from:{x:number;y:number;z:number;yaw:number;pitch:number};
    to:{x:number;y:number;z:number;yaw:number;pitch:number}}|null>(null);
  const flightFor=useRef(0);
  useEffect(()=>{
    const ask=props.approach;
    if(!ask||ask.n===flightFor.current)return;
    flightFor.current=ask.n;
    const door=portals(props.layout.rooms).find(p=>p.id===ask.id);
    if(!door){props.onApproached?.(ask.id);return;}
    // The portal's normal points back into the hall, so stepping the other
    // way along it puts the camera in the opening rather than short of it.
    const nx=Math.sin(door.yaw), nz=Math.cos(door.yaw);
    flight.current={t:0,span:1.05,id:ask.id,
      from:{x:rig.position.x,y:rig.position.y,z:rig.position.z,
        yaw:rig.rotation.y,pitch:camera.rotation.x},
      to:{x:door.x-nx*.5,y:door.base,z:door.z-nz*.5,
        yaw:door.yaw+Math.PI,pitch:0}};
  },[props.approach,props.layout.rooms,rig,camera,props]);
  useFrame((_,delta)=>{
    if(gl.xr.isPresenting)return;
    const dt=Math.min(delta,walkSlice), {paused,station,pad}=current.current;
    const open=current.current.opening;
    if(!open.live){
      if((current.current.skip??0)!==skipped.current){
        skipped.current=current.current.skip??0;finish(open);
      }
      // Real elapsed time, not the step the walk is clamped to: on a slow
      // renderer that clamp stretched a four-second shot into half a minute.
      const done=advance(open,Math.min(delta,.25)*1000);
      const {from,to}=shotRef.current, u=open.camera;
      rig.position.set(
        from.at[0]+(to.at[0]-from.at[0])*u,
        from.at[1]+(to.at[1]-from.at[1])*u,
        from.at[2]+(to.at[2]-from.at[2])*u);
      rig.rotation.y=from.yaw+(to.yaw-from.yaw)*u;
      camera.position.set(0,eyeHeight,0);
      camera.rotation.set(from.pitch+(to.pitch-from.pitch)*u,0,0,'YXZ');
      // The pose reported is the one the visit starts from, so nothing in the
      // page reacts to the camera passing over the floor on its way in.
      current.current.onPose({x:to.at[0],y:to.at[1],z:to.at[2],yaw:to.yaw});
      if(done)current.current.onOpened?.();
      return;
    }
    const going=flight.current;
    if(going){
      going.t+=Math.min(delta,.25);
      const u=Math.min(1,going.t/going.span), e=easeBoth(u);
      const {from,to}=going;
      rig.position.set(from.x+(to.x-from.x)*e,from.y+(to.y-from.y)*e,from.z+(to.z-from.z)*e);
      // Turn the short way round, so an entrance behind the visitor is not
      // reached by swinging the whole room past them.
      let turn=to.yaw-from.yaw;
      while(turn>Math.PI)turn-=Math.PI*2;
      while(turn<-Math.PI)turn+=Math.PI*2;
      rig.rotation.y=from.yaw+turn*e;
      camera.position.set(0,eyeHeight,0);
      camera.rotation.set(from.pitch+(to.pitch-from.pitch)*e,0,0,'YXZ');
      // Report the doorway, not the path: the pose test that opens portals
      // must not fire again while the camera is on its way to one.
      current.current.onPose({x:to.x,y:to.y,z:to.z,yaw:to.yaw});
      if(u>=1){const {id}=going;flight.current=null;current.current.onApproached?.(id);}
      return;
    }
    // The arrival plays through the travel curtain, so it is not gated on
    // `paused` the way walking is — it is the camera's own move, not input.
    const moving=drift.current;
    if(moving){
      if(pad.current.size){settle(1);drift.current=null;}
      else{
        moving.t+=dt;
        const u=Math.min(1,moving.t/moving.span);
        // Ease out on a cube: most of the distance early, then a long settle.
        settle(1-Math.pow(1-u,3));
        if(u>=1)drift.current=null;
      }
    }
    if(!moving&&!paused&&!station && (keys.current.size || pad.current.size)){
      const held=new Set(pad.current);
      keys.current.forEach(code=>held.add(keyMap[code]));
      const turn=Number(held.has('left'))-Number(held.has('right'));
      const stride=(Number(held.has('forward'))-Number(held.has('back')))*walkSpeed*dt;
      rig.rotation.y+=turn*1.55*dt;
      if(stride){
        walkStep(rig.position,-Math.sin(rig.rotation.y)*stride,-Math.cos(rig.rotation.y)*stride,current.current.plan);
      }
    }
    elapsed.current+=dt;
    if(elapsed.current>.1){
      elapsed.current=0;
      // Where the visitor has arrived, not where the camera has got to on its
      // way there. Reporting the moving position would walk the rig past a
      // doorway it is only drifting through, and fire that portal.
      const at=drift.current?.to;
      current.current.onPose(at
        ? {x:at.x,y:at.y,z:at.z,yaw:at.yaw}
        : {x:rig.position.x,y:rig.position.y,z:rig.position.z,yaw:rig.rotation.y});
    }
  });
  return null;
}
// Which world the camera is standing in. The hall and the galleries are
// hundreds of metres apart with no floor between them, so this only ever
// changes when a portal moves the rig — which happens behind the curtain.
function Locale({plan,onChange}:{plan:Building;onChange:(w:Where)=>void}){
  const here=useMemo(()=>new T.Vector3(),[]);
  const last=useRef<Where|null>(null);
  useFrame(({camera})=>{
    camera.getWorldPosition(here);
    const h=plan.hall;
    const now:Where=Math.hypot(here.x-h.cx,here.z-h.cz)<space.gap?'hall':'gallery';
    if(last.current!==now){last.current=now;onChange(now);}
  });
  return null;
}

export default function Viewer(props:Controls){
  const plan=useMemo(()=>museumPlan(props.layout.rooms),[props.layout.rooms]);
  const registry=useMemo(()=>({slots:getSlots(props.layout.rooms),collection:props.collection}),[props.layout.rooms,props.collection]);
  // The curation studio opens inside a gallery; a visit opens in the hall.
  // Starting from the right one avoids building the wrong world for a frame.
  const [where,setWhere]=useState<Where>(props.onSlot?'gallery':'hall');
  // One clock for the opening, shared by the camera and the cube. Built once:
  // a second one would restart the shot on any re-render.
  const opening=useMemo(()=>newOpening(props.intro===true),[props.intro]);
  return <Canvas shadows dpr={[1,1.65]} camera={{fov:56,near:.055,far:112}} gl={{antialias:true,alpha:false}}
    onCreated={({gl,scene,camera})=>{
      gl.toneMappingExposure=.72;
      // A handle on the renderer while developing, so the cost of a change to
      // the scene can be read off rather than guessed at. Stripped from a
      // production build, where nothing should be hanging off window.
      // A handle on the renderer, the scene and the camera while developing,
      // so "is that thing actually in shot?" can be answered by arithmetic
      // instead of by squinting at a five-minute software render.
      if(process.env.NODE_ENV!=='production')
        (window as unknown as {museo?:unknown}).museo={gl,scene,camera};
    }}
    fallback={<div className="fallback">此瀏覽器無法開啟 WebGL。可從「展品目錄」查看本展作品。</div>}>
    <Suspense fallback={null}><Registry.Provider value={registry}>
      <Architecture layout={props.layout} plan={plan} where={where} opening={opening} editing={Boolean(props.onSlot)}/>
      <Navigator {...props} plan={plan} opening={opening}/>
      <Locale plan={plan} onChange={setWhere}/>
    </Registry.Provider></Suspense>
    {/* Both worlds want ambient occlusion in place of the baked lighting a
        building generated from the visitor's own data cannot have — but at
        very different strengths. A white box is flat and bright and wants the
        creases found for it; a marble rotunda is already full of arches and
        wants only enough to seat them, plus a soft bloom off the stone.
        Keyed, so the composer is rebuilt rather than reconfigured. */}
    {where==='gallery'
      ? <EffectComposer key="gallery" enableNormalPass multisampling={4}>
          <SSAO blendFunction={BlendFunction.MULTIPLY} samples={16} rings={4}
            radius={.18} intensity={2.2} luminanceInfluence={.65} bias={.035}/>
          <BrightnessContrast brightness={.02} contrast={.08}/>
          <HueSaturation hue={0} saturation={.07}/>
        </EffectComposer>
      : <EffectComposer key="hall" enableNormalPass multisampling={4}>
          {/* The hall is one closed room of pale stone, so contact shadow is
              most of what tells an arch from a painting of an arch. */}
          <SSAO blendFunction={BlendFunction.MULTIPLY} samples={16} rings={4}
            radius={.26} intensity={2.9} luminanceInfluence={.7} bias={.035}/>
          <Bloom mipmapBlur intensity={.22} luminanceThreshold={.88} luminanceSmoothing={.3} radius={.65}/>
          {/* The grade. The design's renders are not neutral: the shadows go
              pink, the highlights go warm, and nothing in them is grey. Lit
              straight, the same room comes out beige. */}
          <BrightnessContrast brightness={.004} contrast={.19}/>
          <HueSaturation hue={0} saturation={.17}/>
          <Vignette offset={.38} darkness={.3} eskil={false} blendFunction={BlendFunction.NORMAL}/>
        </EffectComposer>}
  </Canvas>;
}
