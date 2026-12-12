'use client';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas,useFrame,useThree } from '@react-three/fiber';
import * as T from 'three';
import {VisitTracker,type VisitTracking} from './VisitInteraction';
import {Architecture,type Where} from './Architecture';
import {hitHanging,type Hanging} from './freeBuild';
import {cushionPoints,museumSeats,onSeat,seatDistance,seatHitDistance,seatedEyeHeight,sitReach,type Seat} from './seating';
import {eyeHeight,studioSpawn} from './room';
import type {Layout, SlotId, Stop} from './exhibition';
import {advanceWalk,contains,galleryAt,museumPlan,space,walkStep,type Building} from './building';
import type {Frame} from './postmarks';
import {journalRoom,withinActivityBay,moveInJournal,destinations,portals,hallEntry,hallOverview} from './petalHall';
import {getSlots} from './exhibition';
import {Registry} from './Registry';
import type {Catalog,Vec3,WorkId} from './collection';
import {advance,easeBoth,finish,newOpening,type Opening} from './intro';
import {SNAP,placeHead,snapTurn,stepAlong,turnAbout} from './xr';
import {XrHands} from './XrHands';
import {XrLandings} from './XrLandings';
import {XrDoorways} from './XrDoorways';
import {XrEntry,XrStats,vrSupported} from './XrSupport';
import {Button} from '@/components/ui/button';

const XrJournal=lazy(()=>import('./XrJournal'));

export type Movement='forward'|'back'|'left'|'right';
// `n` rises on every request so jumping twice to the same gallery still fires.
export interface Jump {at:[number,number,number];yaw:number;n:number}
export interface Pose {x:number;y:number;z:number;yaw:number}
interface Controls {
  previewOnly?:boolean;
  projection?:Record<string,HTMLVideoElement>;
  selectedPiece?:string;
  interaction?:VisitTracking;
  onWallPick?:(room:string,hit:Omit<Hanging,'id'>,sourceSlot?:string)=>void;
  onPickFurniture?:(id:string)=>void;
  onPickSlot?:(slot:string)=>void;
  collection:Catalog; layout:Layout; onSlot?:(slot:SlotId)=>void; paused:boolean; station:Stop|null; reset:number;
  pad:React.RefObject<Set<Movement>>; jump?:Jump|null;
  onWork:(id:WorkId)=>void; onPose:(pose:Pose)=>void; onReady:()=>void;
  /** Tapping a doorway goes through it, so a visit needs no walking at all. */
  onPortal?:(id:string)=>void;
  onPostcard?:(stamp?:Frame)=>void;
  /** Play the opening shot. False once it has run, or for a curation session. */
  intro?:boolean;
  /** Rises when the visitor asks to skip the opening. */
  skip?:number;
  /** Called on the frame the opening hands control over. */
  onOpened?:()=>void;
  onEnterVr?:()=>void;
  /** Walk the camera up to an entrance and through it. `n` rises per request. */
  approach?:{id:string;n:number}|null;
  /** Called on the frame the camera reaches the doorway. */
  onApproached?:(id:string)=>void;
}
const keyMap: Record<string,Movement> = {
  ArrowUp:'forward', KeyW:'forward', ArrowDown:'back', KeyS:'back',
  ArrowLeft:'left', KeyA:'left', KeyQ:'left', ArrowRight:'right', KeyD:'right', KeyE:'right',
};
type SeatAction='sit'|'stand'|null;
function Navigator(props:Controls & {inVr:boolean;where:Where;plan:Building;opening:Opening;seatAction:(a:SeatAction)=>void;seatCommand:React.RefObject<(()=>void)|null>}){
  const {gl,camera,scene}=useThree(), current=useRef(props);
  current.current=props;
  const rig=useMemo(()=>new T.Group(),[]);
  /**
   * Stand the visitor at (x, y, z) facing `yaw`. On the desk that is the rig;
   * in a headset the head sits wherever they stand in their play area, so the
   * rig is moved until the head, not the rig's origin, is on the spot.
   */
  const standAt=useCallback((x:number,y:number,z:number,yaw:number)=>{
    rig.rotation.y=yaw;
    if(!gl.xr.isPresenting){rig.position.set(x,y,z);return;}
    const at=placeHead({x,z},yaw,{x:camera.position.x,z:camera.position.z});
    rig.position.set(at.x,y,at.z);
  },[gl,rig,camera]);
  const saved=useRef<{position:T.Vector3;yaw:number;pitch:number}|null>(null);
  const keys=useRef(new Set<string>()), elapsed=useRef(1);
  const motion=useRef({forward:0,turn:0});
  const seats=useMemo(()=>museumSeats(props.plan.galleries),[props.layout.rooms,props.plan.galleries]);
  const seatsRef=useRef(seats);seatsRef.current=seats;
  const seated=useRef<{seat:Seat;from:T.Vector3;headFrom?:T.Vector3}|null>(null);
  const candidate=useRef<Seat|null>(null);
  const lastSeatCheck=useRef<{x:number;y:number;z:number;yaw:number;seats:Seat[];time:number}|null>(null);
  const seatMode=!props.onSlot||props.previewOnly===true;
  const stand=useCallback(()=>{
    motion.current={forward:0,turn:0};
    const previous=seated.current;
    if(previous){
      if(gl.xr.isPresenting&&previous.headFrom){
        standAt(previous.headFrom.x,previous.from.y,previous.headFrom.z,rig.rotation.y);
      }else{
        rig.position.copy(previous.from);
        if(previous.headFrom){rig.position.x=previous.headFrom.x;rig.position.z=previous.headFrom.z;}
        if(!gl.xr.isPresenting)camera.position.y=eyeHeight;
      }
    }
    seated.current=null;candidate.current=null;lastSeatCheck.current=null;
    current.current.seatAction(null);
  },[camera,gl,rig,standAt]);
  const maySit=()=>!current.current.paused&&!current.current.station&&current.current.opening.live&&
    (!current.current.onSlot||current.current.previewOnly)&&!flight.current&&!drift.current;
  function inReach(seat:Seat){
    const p=gl.xr.isPresenting?camera.getWorldPosition(new T.Vector3()):rig.position;
    return Math.abs(rig.position.y-seat.base)<.6&&seatDistance(seat,p.x,p.z)<=sitReach;
  }
  function seatAt(hit:T.Intersection){
    let surface:Seat['source']|undefined, furniture:string|undefined;
    for(let o:T.Object3D|null=hit.object;o;o=o.parent){
      if(o.userData.templatePiece){surface='template';furniture=o.userData.furniture;break;}
      if(o.userData.furniture){surface='custom';furniture=o.userData.furniture;break;}
      if(o.userData.seatSurface){surface=o.userData.seatSurface;break;}
    }
    if(!surface)return;
    return seatsRef.current.find(s=>s.source===surface&&(!furniture||s.id.endsWith('.'+furniture))&&onSeat(s,hit.point));
  }
  function sit(seat:Seat){
    if(seated.current||!maySit()||!inReach(seat))return;
    const from=rig.position.clone();
    // The crescent and upholstered seats have curved edges. Land on a real
    // upward-facing cushion surface even when approached diagonally.
    const probe=new T.Raycaster(),down=new T.Vector3(0,-1,0);
    probe.far=seat.height+.2;
    let to:T.Vector3|undefined;
    const approach=gl.xr.isPresenting?camera.getWorldPosition(new T.Vector3()):from;
    for(const point of cushionPoints(seat,approach.x,approach.z)){
      probe.set(new T.Vector3(point.x,point.y+.17,point.z),down);
      const contact=probe.intersectObjects(scene.children,true).find(h=>h.face&&
        h.face.normal.clone().transformDirection(h.object.matrixWorld).y>.5&&seatAt(h)?.id===seat.id);
      if(contact){to=contact.point;break;}
    }
    if(!to)return;
    motion.current={forward:0,turn:0};
    seated.current={seat,from,headFrom:gl.xr.isPresenting?approach:undefined};candidate.current=null;
    // Yaw belongs to the visitor. Furniture rotation only determines the cushion footprint.
    if(gl.xr.isPresenting){
      standAt(to.x,to.y+seatedEyeHeight-camera.position.y,to.z,rig.rotation.y);
    }else{rig.position.set(to.x,seat.base,to.z);camera.position.y=to.y-seat.base+seatedEyeHeight;camera.rotation.x=0;}
    keys.current.clear();current.current.pad.current.clear();current.current.seatAction('stand');
    gl.domElement.focus({preventScroll:true});
  }
  useEffect(()=>{
    props.seatCommand.current=()=>{
      if(current.current.paused||current.current.station)return;
      if(seated.current)stand();else if(candidate.current)sit(candidate.current);
    };
    return ()=>{props.seatCommand.current=null;};
  });
  useEffect(()=>{
    if(!props.inVr)return;
    const ray=new T.Raycaster();
    const inputs=[0,1].map(i=>{
      const controller=gl.xr.getController(i);
      const select=()=>{
        if(!maySit()||gl.xr.getControllerGrip(i).userData.holdingArtwork)return;
        if(seated.current){stand();return;}
        ray.setFromXRController(controller);ray.far=sitReach+1;
        if(!seatsRef.current.some(s=>inReach(s)&&seatHitDistance(s,ray.ray)<=ray.far))return;
        const first=ray.intersectObjects(scene.children,true).find(h=>{
          const m=h.object as T.Mesh;
          return m.isMesh&&m.visible&&!(m.material instanceof T.Material&&m.material.transparent&&m.material.opacity===0)
            && !rig.getObjectById(m.id);
        });
        const seat=first&&seatAt(first);if(seat)sit(seat);
      };
      controller.addEventListener('select',select);
      return ()=>controller.removeEventListener('select',select);
    });
    gl.xr.addEventListener('sessionend',stand);
    return ()=>{inputs.forEach(dispose=>dispose());gl.xr.removeEventListener('sessionend',stand);};
  },[props.inVr,gl,scene,rig,stand]);
  useEffect(()=>{if(!seatMode)stand();},[seatMode,stand]);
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
      span:hall?1.3:1.15, back:hall?.6:2.2, lift:hall?.26:.55,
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
      const at=hallEntry;
      return {at:[at[0],0,at[2]] as Vec3,yaw:0};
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
    stand();const from=startRef.current;
    rig.position.set(from.at[0],from.at[1],from.at[2]);rig.rotation.y=from.yaw;
    camera.position.set(0,eyeHeight,0);camera.rotation.set(.018,0,0,'YXZ');
    saved.current=null;elapsed.current=1;
    // This boundary suspends until the scene has actually loaded, so the first
    // arrival plays when there is something to see rather than behind the
    // loading notice. The opening shot is a move of its own and does its own
    // seating, so the generic drift stands aside for it.
    if(props.opening.live){arrive();settle(0);}
  },[camera,rig,props.reset,arrive,settle,props.opening,stand]);
  useEffect(()=>{
    const stop=props.station;
    if(stop){
      stand();
      // A tour station places the camera exactly, so an arrival still easing
      // into place has to be dropped — but only when there is a station to go
      // to. This effect also runs once on mount, where cancelling would kill
      // the opening move a layout effect had just armed.
      drift.current=null;
      saved.current??={position:rig.position.clone(),yaw:rig.rotation.y,pitch:camera.rotation.x};
      const [x,y,z]=stop.position,[tx,ty,tz]=stop.target;
      standAt(x,y-eyeHeight,z,Math.atan2(x-tx,z-tz));
      camera.position.y=eyeHeight;camera.rotation.x=Math.atan2(ty-y,Math.hypot(tx-x,tz-z));
    } else if(saved.current){
      drift.current=null;
      rig.position.copy(saved.current.position);rig.rotation.y=saved.current.yaw;
      camera.position.y=eyeHeight;camera.rotation.x=saved.current.pitch;saved.current=null;
    }
    elapsed.current=1;
  },[camera,rig,props.station,stand,standAt]);
  // Travelling to a gallery is a move, not a peek: unlike a tour station it
  // does not stash a position to come back to.
  const jumpTo=props.jump?.n;
  useEffect(()=>{
    const j=current.current.jump; if(!j)return;
    stand();
    standAt(j.at[0],j.at[1],j.at[2],j.yaw);
    if(!gl.xr.isPresenting){camera.position.set(0,eyeHeight,0);camera.rotation.set(.018,0,0,'YXZ');}
    saved.current=null;keys.current.clear();elapsed.current=1;
    flight.current=null;
    if(gl.xr.isPresenting){
      drift.current=null;
      // Contact detection resumes when the transition ends, even if the XR
      // renderer hasn't produced another head pose for the new room yet.
      current.current.onPose({x:j.at[0],y:j.at[1],z:j.at[2],yaw:j.yaw});
    }else{arrive();settle(0);}
  },[camera,rig,jumpTo,arrive,settle,stand,standAt,gl]);
  useEffect(()=>{
    motion.current={forward:0,turn:0};
    keys.current.clear();props.pad.current.clear();elapsed.current=1;
  },[props.paused,props.station,props.pad]);
  useEffect(()=>{
    const el=gl.domElement, ray=new T.Raycaster();
    let press:{id:number;x:number;y:number;lastX:number;lastY:number;dragged:boolean;slot?:string}|null=null;
    let cursor:T.Mesh<T.RingGeometry,T.MeshBasicMaterial>|undefined;
    function mark(hit:T.Intersection|undefined){
      if(!hit?.face){if(cursor)cursor.visible=false;return;}
      if(!cursor){
        cursor=new T.Mesh(new T.RingGeometry(.09,.12,28),new T.MeshBasicMaterial({color:'#a66643',side:T.DoubleSide}));
        cursor.raycast=()=>{};scene.add(cursor);
      }
      const n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      cursor.position.copy(hit.point).addScaledVector(n,.018);
      cursor.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),n);cursor.visible=true;
    }
    function slotAt(object:T.Object3D|null){
      for(let o=object;o;o=o.parent)if(typeof o.userData.slot==='string')return o.userData.slot as string;
    }
    function pick(e:PointerEvent,ignoreSlot?:string){
      const r=el.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
      return ray.intersectObjects(scene.children,true).find(h=>{
        const host=slotAt(h.object);
        if(ignoreSlot&&host===ignoreSlot)return false;
        const material=(h.object as T.Mesh).material as T.Material|undefined;
        return !(host&&material?.transparent&&current.current.layout.rooms.some(r=>r.presentations?.some(g=>g.host===host)));
      });
    }
    function wallTarget(hit:T.Intersection|undefined){
      if(!hit?.face||!hit.object.userData.wallId||Math.abs(hit.face.normal.z)<.9)return;
      const g=current.current.plan.galleries.find(g=>g.blueprint&&contains(g,rig.position.x,rig.position.z));
      const w=g?.blueprint?.walls.find(w=>w.id===hit.object.userData.wallId);
      if(!g||!w)return;
      const h=hitHanging(w,[hit.point.x-g.minX,hit.point.z-g.minZ],hit.point.y-g.base,hit.face.normal.z>0?1:-1,'');
      return {room:g.id,h};
    }
    function cancel(){motion.current={forward:0,turn:0};press=null;mark(undefined);keys.current.clear();current.current.pad.current.clear();}
    function down(e:PointerEvent){
      if(current.current.paused||e.button!==0||press)return;
      // Taking hold of the view ends the arrival on the spot. A camera move
      // that fights the visitor's own drag is worse than no camera move.
      if(drift.current){settle(1);drift.current=null;}
      el.focus({preventScroll:true});
      // Capture keeps a drag alive outside the canvas, but losing it must not
      // lose the press itself — a tap still has to register without it.
      try{el.setPointerCapture(e.pointerId);}catch{}
      const hit=current.current.onWallPick?pick(e):undefined;
      const slot=hit?slotAt(hit.object):undefined;
      const gallery=slot?current.current.plan.galleries.find(g=>g.blueprint&&slot.startsWith(g.id+'.')):undefined;
      press={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,dragged:false,
        slot:gallery?.blueprint?.hangings.some(h=>slot===gallery.id+'.'+h.id)?slot:undefined};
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
      if(press.slot&&current.current.onWallPick){
        if(press.dragged){const hit=pick(e,press.slot);mark(wallTarget(hit)?hit:undefined);}
        return;
      }
      rig.rotation.y-=dx*.0065;
      camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-dy*.0055,-1.02,.92);
    }
    function up(e:PointerEvent){
      if(press?.id!==e.pointerId)return;
      const tap=!press.dragged && Math.hypot(e.clientX-press.x,e.clientY-press.y)<=5;
      const source=press.slot;press=null;mark(undefined);
      if(current.current.paused||(!tap&&!source))return;
      const hit=pick(e,tap?undefined:source);
      if(current.current.onWallPick){
        const slot=tap&&hit?slotAt(hit.object):undefined;
        if(slot&&current.current.onPickSlot){current.current.onPickSlot(slot);return;}
        if(tap&&current.current.onPickFurniture){
          for(let o:T.Object3D|null=hit?.object??null;o;o=o.parent){
            if(o.userData.furniture){current.current.onPickFurniture(o.userData.furniture);return;}
          }
        }
        const target=wallTarget(hit);
        if(target)current.current.onWallPick(target.room,target.h,tap?undefined:source);
        return;
      }
      if(tap&&maySit()&&!seated.current){
        let seat=hit&&seatAt(hit);
        if(!seat){
          let nearest=(hit?.distance??Infinity)+.015;
          for(const other of seatsRef.current){
            if(!inReach(other))continue;
            const d=seatHitDistance(other,ray.ray);
            if(d<nearest){seat=other;nearest=d;}
          }
        }
        if(seat&&inReach(seat)){sit(seat);return;}
      }
      if(!tap||current.current.previewOnly)return;
      if(current.current.interaction&&hit&&hit.distance>4.25)return;
      if(hit&&hit.point.y>.02&&hit.point.y<3.92&&withinActivityBay(hit.point.x,hit.point.z,-.64,.14)){
        current.current.onPortal?.(journalRoom.id);return;
      }
      if(hit?.object instanceof T.Mesh && Array.isArray(hit.object.material)&&hit.face){
        const work=hit.object.material[hit.face.materialIndex]?.userData.work;
        if(work){current.current.onWork(work);return;}
      }
      let obj:T.Object3D|null=hit?.object??null;
      while(obj){
        if(obj.userData.postcard && current.current.onPostcard){current.current.onPostcard(obj.userData.stampFrame);break;}
        if(obj.userData.portal && current.current.onPortal){current.current.onPortal(obj.userData.portal);break;}
        if(obj.userData.slot && current.current.onSlot){current.current.onSlot(obj.userData.slot);break;}
        if(obj.userData.work){current.current.onWork(obj.userData.work);break;}
        obj=obj.parent;
      }
    }
    function keyDown(e:KeyboardEvent){
      if(e.code==='KeyF'||e.code==='Space'){
        if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||
          !maySit()||!(seated.current||candidate.current))return;
        if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="menu"],dialog,[role="dialog"],[role="alertdialog"]'))return;
        if(e.code==='Space'&&e.target!==el&&e.target!==document.body)return;
        e.preventDefault();
        if(!e.repeat)current.current.seatCommand.current?.();
        return;
      }
      if(!keyMap[e.code]||current.current.paused||current.current.station||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable="true"]'))return;
      e.preventDefault();
      if(drift.current){settle(1);drift.current=null;}
      keys.current.add(e.code);
    }
    const keyUp=(e:KeyboardEvent)=>{keys.current.delete(e.code);};
    el.tabIndex=0;el.setAttribute('aria-label','3D 博物館，上下鍵前進後退，左右鍵轉向，F 坐下或起身，點選展品可查看作品');
    el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);
    el.addEventListener('pointerup',up);el.addEventListener('pointercancel',cancel);
    window.addEventListener('blur',cancel);window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);
    return ()=>{
      if(cursor){scene.remove(cursor);cursor.geometry.dispose();cursor.material.dispose();}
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
    const from={at:hallOverview,yaw:0,pitch:.08};
    const at=hallEntry;
    return {from, to:{at:[at[0],0,at[2]] as Vec3,yaw:0,pitch:.090}};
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
    stand();flightFor.current=ask.n;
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
  const sight=useMemo(()=>new T.Raycaster(),[]);
  const eye=useMemo(()=>new T.Vector3(),[]),aim=useMemo(()=>new T.Vector3(),[]);
  function nearbySeat():Seat|null{
    const p=rig.position,yaw=rig.rotation.y,time=performance.now(),last=lastSeatCheck.current;
    // The baked hall is one detailed mesh. A stationary observer needs just
    // one sightline test until the pose changes or the scene has had time to load.
    if(last&&last.seats===seatsRef.current&&last.x===p.x&&last.y===p.y&&last.z===p.z&&
      last.yaw===yaw&&time-last.time<1000)return candidate.current;
    lastSeatCheck.current={x:p.x,y:p.y,z:p.z,yaw,seats:seatsRef.current,time};
    camera.getWorldPosition(eye);
    let best:Seat|null=null,distance=sitReach+.001;
    for(const seat of seatsRef.current){
      if(Math.abs(p.y-seat.base)>.6||Math.abs(p.x-seat.x)>seat.width+seat.depth+sitReach||!inReach(seat))continue;
      const d=seatDistance(seat,p.x,p.z);
      if(d>=distance)continue;
      for(const q of cushionPoints(seat,p.x,p.z)){
        const dx=q.x-p.x,dz=q.z-p.z;
        if(-dx*Math.sin(yaw)-dz*Math.cos(yaw)<0)continue;
        aim.set(q.x,q.y-.055,q.z).sub(eye);
        sight.set(eye,aim.normalize());
        const entry=seatHitDistance(seat,sight.ray);
        if(!Number.isFinite(entry))continue;
        sight.far=entry+.02;
        const blocker=sight.intersectObjects(scene.children,true)[0];
        if(blocker&&blocker.distance<entry-.02&&seatAt(blocker)?.id!==seat.id)continue;
        best=seat;distance=d;break;
      }
    }
    return best;
  }
  // IN THE HEADSET. The head is the headset's; the rig is still ours. Moves
  // the desktop eases (the opening, the walk up to a doorway, the arrival
  // drift) are finished at once, because a camera gliding on its own is what
  // makes people ill in VR. The left stick walks the way the head faces, the
  // right stick snaps 30° about the head, and the head's place is reported as
  // the pose, so walking into an archway still opens it.
  const xrState=useRef({armed:true,elapsed:0});
  const head=useMemo(()=>new T.Vector3(),[]), look=useMemo(()=>new T.Vector3(),[]);
  function xrFrame(dt:number){
    const open=current.current.opening;
    if(!open.live){
      // Cut to where the opening shot ends, not merely mark it done: entered
      // mid-shot, the rig would otherwise stay wherever the camera had got to,
      // up in the air of the entrance corridor, off any floor it may walk on.
      finish(open);advance(open,0);
      const {to}=shotRef.current;
      standAt(to.at[0],to.at[1],to.at[2],to.yaw);
      current.current.onPose({x:to.at[0],y:to.at[1],z:to.at[2],yaw:to.yaw});
      current.current.onOpened?.();
      return;
    }
    const going=flight.current;
    if(going){
      flight.current=null;
      standAt(going.to.x,going.to.y,going.to.z,going.to.yaw);
      current.current.onPose({x:going.to.x,y:going.to.y,z:going.to.z,yaw:going.to.yaw});
      current.current.onApproached?.(going.id);
      return;
    }
    if(drift.current){settle(1);drift.current=null;}
    if(current.current.paused||current.current.station)return;
    const session=gl.xr.getSession();
    let walk=0,turn=0;
    for(const source of session?.inputSources??[]){
      const axes=source.gamepad?.axes;
      if(!axes||axes.length<4)continue;
      if(source.handedness==='left')walk=axes[3];
      else if(source.handedness==='right')turn=axes[2];
    }
    camera.getWorldPosition(head);
    const snap=snapTurn(turn,xrState.current.armed);xrState.current.armed=snap.armed;
    if(snap.turn){
      const next=turnAbout({x:rig.position.x,z:rig.position.z,yaw:rig.rotation.y},head,snap.turn*SNAP);
      rig.position.x=next.x;rig.position.z=next.z;rig.rotation.y=next.yaw;
    }
    camera.getWorldDirection(look);
    const {dx,dz}=stepAlong({x:look.x,z:look.z},walk,dt);
    if(dx||dz){
      if(seated.current){stand();return;}
      const floor={x:head.x,y:rig.position.y,z:head.z};
      if(contains(journalRoom,floor.x,floor.z))moveInJournal(floor,dx,dz);
      else if(scene.userData.atriumWalk)scene.userData.atriumWalk.move(floor,dx,dz);
      else walkStep(floor,dx,dz,current.current.plan);
      rig.position.x+=floor.x-head.x;rig.position.z+=floor.z-head.z;rig.position.y=floor.y;
    }
    xrState.current.elapsed+=dt;
    if(xrState.current.elapsed>.1){
      xrState.current.elapsed=0;
      camera.getWorldPosition(head);
      current.current.onPose({x:head.x,y:rig.position.y,z:head.z,yaw:Math.atan2(-look.x,-look.z)});
    }
  }
  useFrame((_,delta)=>{
    if(gl.xr.isPresenting){xrFrame(Math.min(delta,.05));return;}
    const dt=Math.min(delta,.05), {paused,station,pad}=current.current;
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
    if(!moving&&!paused&&!station&&(keys.current.size||pad.current.size||motion.current.forward||motion.current.turn)){
      const held=new Set(pad.current);
      keys.current.forEach(code=>held.add(keyMap[code]));
      const forward=Number(held.has('forward'))-Number(held.has('back'));
      const turn=Number(held.has('left'))-Number(held.has('right'));
      if(forward&&seated.current){stand();keys.current.clear();pad.current.clear();}
      else{
        rig.rotation.y=advanceWalk(motion.current,forward,turn,rig.rotation.y,delta,(dx,dz)=>{
          if(contains(journalRoom,rig.position.x,rig.position.z))moveInJournal(rig.position,dx,dz);
          else if(scene.userData.atriumWalk)scene.userData.atriumWalk.move(rig.position,dx,dz);
          else walkStep(rig.position,dx,dz,current.current.plan);
        });
      }
    }
    elapsed.current+=delta;
    if(elapsed.current>.1){
      elapsed.current=0;
      // Where the visitor has arrived, not where the camera has got to on its
      // way there. Reporting the moving position would walk the rig past a
      // doorway it is only drifting through, and fire that portal.
      if(!seated.current){
        const next=maySit()?nearbySeat():null;
        if(next?.id!==candidate.current?.id)current.current.seatAction(next?'sit':null);
        candidate.current=next;
      }
      const at=drift.current?.to;
      current.current.onPose(at
        ? {x:at.x,y:at.y,z:at.z,yaw:at.yaw}
        : {x:rig.position.x,y:rig.position.y,z:rig.position.z,yaw:rig.rotation.y});
    }
  });
  if(props.inVr&&props.where===null)return <XrLandings travel={(at,yaw)=>{
    if(!maySit())return;
    stand();
    camera.getWorldDirection(look);
    const localYaw=Math.atan2(-look.x,-look.z)-rig.rotation.y;
    standAt(at[0],at[1],at[2],yaw-localYaw);
    current.current.onPose({x:at[0],y:at[1],z:at[2],yaw});
  }}/>;
  return null;
}
// Which world the camera is standing in. The hall and the galleries are
// hundreds of metres apart with no floor between them, so this only ever
// changes when a portal moves the rig — which happens behind the curtain.
function Locale({plan,onChange}:{plan:Building;onChange:(w:Where)=>void}){
  const here=useMemo(()=>new T.Vector3(),[]);
  const last=useRef<Where|undefined>(undefined);
  useFrame(({camera})=>{
    camera.getWorldPosition(here);
    const now=contains(journalRoom,here.x,here.z)?journalRoom.id:galleryAt(plan,here.x,here.z)?.id??null;
    if(last.current!==now){last.current=now;onChange(now);}
  });
  return null;
}

export default function Viewer(props:Controls){
  const plan=useMemo(()=>museumPlan(props.layout.rooms,new Set([...props.layout.rooms.filter(r=>props.onSlot||props.layout.placements.some(p=>p.slot===r.id+'-stand')).map(r=>r.id),...props.layout.placements.map(p=>p.slot)])),[props.layout,props.onSlot]);
  const registry=useMemo(()=>({projection:props.projection,slots:getSlots(props.layout.rooms,props.layout.placements),collection:props.collection}),[props.layout.rooms,props.layout.placements,props.collection,props.projection]);
  // The curation studio opens inside a gallery; a visit opens in the hall.
  // Starting from the right one avoids building the wrong world for a frame.
  const [where,setWhere]=useState<Where>(props.onSlot?(plan.galleries[0]?.id??null):null);
  // One clock for the opening, shared by the camera and the cube. Built once:
  // a second one would restart the shot on any re-render.
  const opening=useMemo(()=>newOpening(props.intro===true),[props.intro]);
  const [seatAction,setSeatAction]=useState<SeatAction>(null);
  const seatCommand=useRef<(()=>void)|null>(null);
  // VR, offered only where the browser has it (a headset), and only on a visit.
  const visiting=!props.onSlot||props.previewOnly===true;
  const cards=useRef(new Map<string,string>());
  const [vr,setVr]=useState(false),[inVr,setInVr]=useState(false),[vrNote,setVrNote]=useState('');
  const onPresenting=useCallback((on:boolean)=>{setInVr(on);if(on)props.onEnterVr?.();},[props.onEnterVr]);
  const enterVr=useRef<(()=>Promise<string|null>)|null>(null);
  useEffect(()=>{if(visiting)vrSupported().then(setVr);},[visiting]);
  return <><Canvas shadows dpr={[1,1.65]} camera={{fov:56,near:.055,far:112}} gl={{antialias:true,alpha:false}}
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
      <Architecture selectedPiece={props.selectedPiece} layout={props.layout} plan={plan} where={where} opening={opening} editing={Boolean(props.onSlot)&&!props.previewOnly}/>
      <Navigator {...props} inVr={inVr} where={where} seatAction={setSeatAction} seatCommand={seatCommand} plan={plan} opening={opening}/>
      {props.interaction&&<VisitTracker {...props.interaction}/>}
      <Locale plan={plan} onChange={setWhere}/>
      {vr&&<><XrEntry enter={enterVr} onPresenting={onPresenting}/><XrStats where={where}/><XrHands cards={cards.current} place={where} collection={props.collection} enabled={!props.paused&&!props.station}/></>}
      {inVr&&where===journalRoom.id&&<Suspense fallback={null}><XrJournal cards={cards.current} collection={props.collection}/></Suspense>}
      {inVr&&props.interaction&&<XrDoorways actions={props.interaction.actions}/>}
    </Registry.Provider></Suspense>
  </Canvas>
    {vr&&!inVr&&<div className="quill absolute top-20 right-4 z-raised flex max-w-card-sm flex-col items-end gap-2">
      <Button onClick={async()=>setVrNote(await enterVr.current?.()??'')}>進入 VR</Button>
      <p className="m-0 rounded-lg bg-background/90 px-3 py-2 text-sm text-foreground">側鍵取作品，扳機讀介紹，再按收圖卡。指向椅面按扳機坐下，再按起身。</p>
      {vrNote&&<p className="m-0 rounded-lg bg-background/90 px-3 py-2 text-sm text-foreground" role="status">{vrNote}</p>}
    </div>}
    {seatAction&&!props.paused&&!props.station&&(!props.onSlot||props.previewOnly)&&
      <button type="button" className="museum-seat-action" aria-keyshortcuts="F Space" title="F 或空白鍵" onClick={()=>seatCommand.current?.()}>
        {seatAction==='stand'?'起身':'坐下'}<kbd aria-hidden="true">F</kbd>
      </button>}
  </>;
}
