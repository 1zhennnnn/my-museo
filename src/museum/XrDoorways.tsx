'use client';
import {useEffect,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import * as T from 'three';
import type {VisitAction} from './VisitInteraction';

// Only navigation actions lead to a space the headset can already render.
// A desk or stamp opens the web editor and needs its own immersive surface.
export function XrDoorways({actions}:{actions:VisitAction[]}){
  const {gl,camera,scene}=useThree();
  const latest=useRef(actions);latest.current=actions;
  const animate=useRef<(()=>void)|null>(null);
  useFrame(()=>animate.current?.());
  useEffect(()=>{
    const rig=camera.parent;
    if(!rig)return;
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=220;
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const sign=new T.Mesh(new T.PlaneGeometry(.86,.296),new T.MeshBasicMaterial({map:texture,transparent:true,toneMapped:false}));
    sign.name='VR 拱口指引';sign.visible=false;scene.add(sign);
    const eye=new T.Vector3(),direction=new T.Vector3(),to=new T.Vector3(),ray=new T.Raycaster();
    let current:VisitAction|undefined,caption='';
    function draw(action:VisitAction){
      const ctx=canvas.getContext('2d')!;
      ctx.clearRect(0,0,640,220);
      ctx.fillStyle='rgba(46,31,40,.94)';ctx.beginPath();ctx.roundRect(8,8,624,204,36);ctx.fill();
      ctx.lineWidth=3;ctx.strokeStyle='#d1b47e';ctx.stroke();ctx.textAlign='center';
      ctx.fillStyle='#fff1d2';ctx.font='bold 58px serif';ctx.fillText(action.title,320,103,570);
      ctx.font='32px sans-serif';ctx.fillText('指向並按扳機 · '+action.label,320,171,565);
      texture.needsUpdate=true;
    }
    const inputs=[0,1].map(index=>{
      const pointer=gl.xr.getController(index),grip=gl.xr.getControllerGrip(index);
      const cursor=new T.Mesh(new T.RingGeometry(.008,.016,24),new T.MeshBasicMaterial({color:0xffdd93,toneMapped:false}));
      cursor.visible=false;scene.add(cursor);
      function hit(){
        if(!sign.visible||!pointer.visible||grip.userData.holdingArtwork)return;
        pointer.updateWorldMatrix(true,false);
        ray.ray.origin.setFromMatrixPosition(pointer.matrixWorld);
        ray.ray.direction.set(0,0,-1).transformDirection(pointer.matrixWorld);
        return ray.intersectObject(sign,false)[0];
      }
      function select(){
        const action=current;
        if(action&&latest.current.includes(action)&&hit()){
          current=undefined;sign.visible=false;action.activate();
        }
      }
      pointer.addEventListener('select',select);
      return {update(){
        const at=hit();cursor.visible=!!at;
        if(at){cursor.position.copy(at.point).addScaledVector(ray.ray.direction,-.007);cursor.quaternion.copy(sign.quaternion);}
      },dispose(){
        pointer.removeEventListener('select',select);
        cursor.removeFromParent();cursor.geometry.dispose();cursor.material.dispose();
      }};
    });
    animate.current=()=>{
      camera.getWorldPosition(eye);camera.getWorldDirection(direction);
      current=undefined;let best=-Infinity;
      for(const action of latest.current){
        if(!(action.id.startsWith('enter:')||action.id.startsWith('exit:')||action.id==='journal'||action.id==='journal-exit'))continue;
        to.fromArray(action.at).sub(eye);
        const distance=to.length(),alignment=to.normalize().dot(direction);
        if(distance>action.range||alignment<.55)continue;
        const score=alignment-distance/action.range*.35;
        if(score>best){best=score;current=action;}
      }
      sign.visible=!!current;
      if(current){
        const key=current.title+'\n'+current.label;
        if(caption!==key){draw(current);caption=key;}
        sign.position.fromArray(current.at);
        to.copy(eye).sub(sign.position);
        // Bring the label out of a recessed wall without crossing the eyes.
        sign.position.addScaledVector(to,.32/Math.max(1,to.length()));
        sign.lookAt(eye);sign.updateMatrixWorld();sign.userData.action=current.id;
      }
      for(const input of inputs)input.update();
    };
    return ()=>{animate.current=null;for(const input of inputs)input.dispose();
      sign.removeFromParent();sign.geometry.dispose();sign.material.dispose();texture.dispose();};
  },[camera,gl,scene]);
  return null;
}
