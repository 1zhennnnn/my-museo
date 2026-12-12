'use client';
import {useEffect,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import * as T from 'three';
import {glide,heldScale,REACH,RETURN_TIME} from './xr';
import {workThumbnail} from './partThumbs';
import type {Catalog,Work} from './collection';

interface Pose {p:T.Vector3;q:T.Quaternion;s:T.Vector3}
const poseOf=(o:T.Object3D):Pose=>({p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()});
function restore(o:T.Object3D,pose:Pose){
  o.position.copy(pose.p);o.quaternion.copy(pose.q);o.scale.copy(pose.s);
}
interface Carry {
  object:T.Object3D;home:Pose;offset:T.Matrix4;scale:number;
  autoUpdate:boolean;
  owner:number|null;released:Pose|null;elapsed:number;
}
function putBack(c:Carry){
  restore(c.object,c.home);
  c.object.updateMatrix();
  c.object.matrixAutoUpdate=c.autoUpdate;
}

// Render once per new work. The label travels with the free side of the grip.
function drawCard(canvas:HTMLCanvasElement,work:Work,footer:string){
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#30272c';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#d8bb88';ctx.fillRect(0,0,6,canvas.height);
  ctx.fillStyle='#fff2df';ctx.font='bold 32px serif';
  ctx.fillText(work.title,24,44,canvas.width-48);
  ctx.font='23px sans-serif';ctx.fillText([work.artist,work.date].filter(Boolean).join(' · '),24,84,canvas.width-48);
  ctx.font='22px sans-serif';
  let y=121,line='';
  for(const ch of work.description??''){
    if(ctx.measureText(line+ch).width>canvas.width-48){
      ctx.fillText(line,24,y);line='';y+=30;
      if(y>canvas.height-58)break;
    }
    line+=ch;
  }
  if(line&&y<=canvas.height-58)ctx.fillText(line,24,y);
  ctx.fillStyle='#e5c692';ctx.fillText(footer,24,canvas.height-16);
}

export function XrHands({collection,enabled,place,cards}:{cards:Map<string,string>;collection:Catalog;enabled:boolean;place:string|null}){
  const {gl,scene,camera}=useThree();
  const props=useRef({collection,enabled});props.current={collection,enabled};
  const tick=useRef<((dt:number)=>void)|null>(null);
  useFrame((_,dt)=>tick.current?.(dt));
  useEffect(()=>{
    const rig=camera.parent;
    if(!rig)return;
    const carries=new Map<T.Object3D,Carry>();
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=256;
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const card=new T.Mesh(new T.PlaneGeometry(.4,.16),new T.MeshBasicMaterial({map:texture,toneMapped:false,side:T.DoubleSide}));
    card.name='VR 作品資料卡';card.visible=false;scene.add(card);
    let cardOwner:number|null=null;
    const point=new T.Vector3(),size=new T.Vector3(),closest=new T.Vector3(),local=new T.Vector3();
    const box=new T.Box3(),world=new T.Matrix4(),inverse=new T.Matrix4(),scaleMatrix=new T.Matrix4();
    const candidates=new Map<T.Object3D,T.Box3>();
    let scanIn=0;
    function scan(){
      candidates.clear();
      scene.traverseVisible(o=>{
        if(typeof o.userData.grab==='string')candidates.set(o,new T.Box3().setFromObject(o));
      });
      scanIn=1;
    }
    function near(grip:T.Object3D){
      grip.getWorldPosition(point);
      let best:T.Object3D|null=null,distance=REACH;
      for(const [o,bounds] of candidates){
        if(!o.parent)continue;
        if(carries.has(o))bounds.setFromObject(o);
        if(bounds.isEmpty()||bounds.distanceToPoint(point)>distance)continue;
        o.updateWorldMatrix(true,true);
        // Check each mesh in its own axes so an angled frame's empty corners
        // cannot take the grip before the visitor touches the picture.
        o.traverseVisible(child=>{
          if(!(child instanceof T.Mesh))return;
          const geo=child.geometry;
          if(!geo.boundingBox)geo.computeBoundingBox();
          local.copy(point).applyMatrix4(inverse.copy(child.matrixWorld).invert());
          geo.boundingBox.clampPoint(local,closest).applyMatrix4(child.matrixWorld);
          const d=closest.distanceTo(point);
          if(d<=distance){distance=d;best=o;}
        });
      }
      return best as T.Object3D|null;
    }
    function reset(){
      for(const c of carries.values())putBack(c);
      for(const hand of hands)delete hand.grip.userData.holdingArtwork;
      carries.clear();card.visible=false;cardOwner=null;scanIn=0;
    }
    const hands=[0,1].map(index=>{
      const grip=gl.xr.getControllerGrip(index);
      const marker=new T.Mesh(new T.SphereGeometry(.024,12,8),new T.MeshBasicMaterial({color:0xd5c5bf}));
      marker.name='VR 握把接觸點';
      rig.add(grip);grip.add(marker);
      let collected=false;
      let source:XRInputSource|undefined,hover:T.Object3D|null=null;
      function release(){
        delete grip.userData.holdingArtwork;
        for(const c of carries.values())if(c.owner===index){
          c.released=poseOf(c.object);c.elapsed=0;c.owner=null;
        }
        if(cardOwner===index){card.visible=false;cardOwner=null;}
      }
      function start(event:{data:XRInputSource}){
        if(!props.current.enabled||!grip.visible||!gl.xr.isPresenting)return;
        source=event.data;
        if([...carries.values()].some(c=>c.owner===index))return;
        scan();
        const o=near(grip);
        if(!o)return;
        const old=carries.get(o);
        if(old?.owner!=null)delete gl.xr.getControllerGrip(old.owner).userData.holdingArtwork;
        grip.userData.holdingArtwork=true;
        // A handoff keeps the current world pose and the original wall anchor.
        const c:Carry={object:o,home:old?.home??poseOf(o),offset:inverse.copy(grip.matrixWorld).invert().clone().multiply(o.matrixWorld),
          scale:heldScale(box.setFromObject(o).getSize(size).toArray()),autoUpdate:old?.autoUpdate??o.matrixAutoUpdate,owner:index,released:null,elapsed:0};
        o.matrixAutoUpdate=false;
        carries.set(o,c);
        if(cardOwner===old?.owner){card.visible=false;cardOwner=null;}
      }
      function select(){
        const held=[...carries.values()].find(c=>c.owner===index);
        if(!held)return;
        const work=props.current.collection[held.object.userData.grab];
        if(!work)return;
        if(cardOwner===index&&collected){cardOwner=null;card.visible=false;return;}
        let footer='再按扳機 · 收進手帳';
        if(cardOwner===index){
          try{
            const src=work.image??workThumbnail(held.object);
            if(src)cards.set(work.id,src);
          }catch{/* A renderer may refuse a cross-origin texture. */}
          collected=cards.has(work.id);footer=collected?'已收進手帳 · 再按關閉':'圖卡未能建立 · 再按重試';
        }else{
          collected=cards.has(work.id);if(collected)footer='已收進手帳 · 再按關閉';
        }
        drawCard(canvas,work,footer);texture.needsUpdate=true;cardOwner=index;card.visible=true;
      }
      const connect=(event:{data:XRInputSource})=>{source=event.data;};
      const disconnect=()=>{release();source=undefined;hover=null;};
      grip.addEventListener('connected',connect);grip.addEventListener('disconnected',disconnect);
      grip.addEventListener('squeezestart',start);grip.addEventListener('squeezeend',release);
      grip.addEventListener('select',select);
      return {grip,update(){
        if(!grip.visible){release();hover=null;return;}
        const next=near(grip);
        if(next!==hover&&next){const pulse=source?.gamepad?.hapticActuators?.[0];pulse?.pulse?.(.2,30)?.catch(()=>{});}
        hover=next;marker.material.color.setHex(next?0xffcb78:0xd5c5bf);
        if(cardOwner===index){
          card.position.set(index===0?-.21:.21,.18,0);grip.localToWorld(card.position);
          camera.getWorldPosition(point);card.lookAt(point);
        }
      },dispose(){
        delete grip.userData.holdingArtwork;
        grip.removeEventListener('connected',connect);grip.removeEventListener('disconnected',disconnect);
        grip.removeEventListener('squeezestart',start);grip.removeEventListener('squeezeend',release);grip.removeEventListener('select',select);
        marker.removeFromParent();marker.material.dispose();marker.geometry.dispose();grip.removeFromParent();
      }};
    });
    tick.current=dt=>{
      if(!gl.xr.isPresenting||!props.current.enabled){if(carries.size)reset();return;}
      scanIn-=dt;if(scanIn<=0)scan();
      for(const hand of hands)hand.update();
      for(const [o,c] of carries){
        if(!o.parent||!candidates.has(o)){putBack(c);carries.delete(o);continue;}
        c.elapsed+=dt;
        if(c.owner!==null){
          const k=T.MathUtils.lerp(1,c.scale,glide(c.elapsed/.18));
          const grip=hands[c.owner].grip;
          world.copy(grip.matrixWorld).multiply(scaleMatrix.makeScale(k,k,k)).multiply(c.offset);
          o.parent.updateWorldMatrix(true,false);
          o.matrix.copy(world.premultiply(inverse.copy(o.parent.matrixWorld).invert()));
          o.matrix.decompose(o.position,o.quaternion,o.scale);
          o.matrixWorldNeedsUpdate=true;
        }else if(c.released){
          const t=glide(c.elapsed/RETURN_TIME);
          o.position.lerpVectors(c.released.p,c.home.p,t);o.scale.lerpVectors(c.released.s,c.home.s,t);
          o.quaternion.slerpQuaternions(c.released.q,c.home.q,t);
          o.updateMatrix();
          if(t===1){putBack(c);carries.delete(o);candidates.get(o)?.setFromObject(o);}
        }
      }
    };
    gl.xr.addEventListener('sessionend',reset);
    return ()=>{reset();tick.current=null;gl.xr.removeEventListener('sessionend',reset);
      hands.forEach(h=>h.dispose());card.removeFromParent();card.geometry.dispose();card.material.dispose();texture.dispose();};
  },[camera,gl,scene,place,cards]);
  return null;
}
