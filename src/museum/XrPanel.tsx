'use client';
import {useEffect,useMemo,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import * as T from 'three';
import type {Vec3} from './collection';

// A teleport can put a second station under the ray inside the same event.
const consumed=new WeakSet<object>();
export type PanelPoint={x:number;y:number};
export function panelCanvas(w:number,h:number){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export function painted(canvas:HTMLCanvasElement){canvas.dispatchEvent(new Event('paint'));}
export function XrPanel({name,canvas,position,yaw=0,tilt=0,width,reach=4,press,move,release}:{
  name:string;canvas:HTMLCanvasElement;position:Vec3;yaw?:number;tilt?:number;width:number;reach?:number;
  press:(p:PanelPoint)=>void;move?:(p:PanelPoint)=>void;release?:()=>void;
}){
  const {gl,camera}=useThree(),mesh=useRef<T.Mesh>(null);
  const cursor=useRef<T.Mesh>(null),callbacks=useRef({press,move,release});callbacks.current={press,move,release};
  const texture=useMemo(()=>{const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;return t;},[canvas]);
  const tick=useRef<()=>void>(()=>{});
  useFrame(()=>tick.current());
  useEffect(()=>{
    const update=()=>{texture.needsUpdate=true;};
    canvas.addEventListener('paint',update);update();
    return ()=>{canvas.removeEventListener('paint',update);texture.dispose();};
  },[canvas,texture]);
  useEffect(()=>{
    const ray=new T.Raycaster(),eye=new T.Vector3(),world=new T.Vector3();
    let owner:number|null=null;
    const inputs=[0,1].map(i=>{
      const controller=gl.xr.getController(i);
      function hit(){
        const m=mesh.current;
        if(!m||!gl.xr.isPresenting||!controller.visible||gl.xr.getControllerGrip(i).userData.holdingArtwork)return;
        if(m.getWorldPosition(world).distanceTo(camera.getWorldPosition(eye))>reach)return;
        controller.updateWorldMatrix(true,false);ray.setFromXRController(controller);ray.far=reach;
        return ray.intersectObject(m,false)[0];
      }
      const pixel=(uv:T.Vector2)=>({x:uv.x*canvas.width,y:(1-uv.y)*canvas.height});
      function down(event:object){
        if(owner!==null||consumed.has(event))return;
        const h=hit();if(h?.uv){consumed.add(event);owner=i;callbacks.current.press(pixel(h.uv));}
      }
      function up(){if(owner===i){owner=null;callbacks.current.release?.();}}
      controller.addEventListener('selectstart',down);controller.addEventListener('selectend',up);
      controller.addEventListener('disconnected',up);
      return {show(){
        if(owner!==null&&owner!==i)return false;
        const h=hit();if(!h?.uv||!mesh.current||!cursor.current)return false;
        cursor.current.position.copy(mesh.current.worldToLocal(h.point));cursor.current.position.z=.004;
        if(owner===i)callbacks.current.move?.(pixel(h.uv));
        return true;
      },dispose(){
        up();controller.removeEventListener('selectstart',down);controller.removeEventListener('selectend',up);controller.removeEventListener('disconnected',up);
      }};
    });
    tick.current=()=>{if(cursor.current)cursor.current.visible=inputs.some(input=>input.show());};
    return ()=>{tick.current=()=>{};inputs.forEach(input=>input.dispose());};
  },[gl,camera,canvas,reach]);
  return <group position={position} rotation={[tilt,yaw,0,'YXZ']}>
    <mesh name={name} ref={mesh}><planeGeometry args={[width,width*canvas.height/canvas.width]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>
    <mesh ref={cursor} visible={false} raycast={()=>{}}><ringGeometry args={[.007,.012,20]}/><meshBasicMaterial color="#fff2a6" toneMapped={false}/></mesh>
  </group>;
}
