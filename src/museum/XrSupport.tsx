'use client';
// THE HEADSET, first round (VR plan, step 1): the museum's own scene, entered
// as it is, with nothing re-built for VR yet. Two pieces live in the canvas:
//
//  XrEntry  hands the page a function that asks the browser for an immersive
//           session (only ever on a click, as WebXR requires) and gives it to
//           the renderer. React Three Fiber takes over the frame loop itself.
//  XrStats  while in the headset, a small panel low in view with the frame
//           rate, the slowest frame, draw calls and triangles, and — while
//           developing — the same numbers sent to /api/dev/xr every two
//           seconds, so a session in the headset can be read off afterwards.
import {useEffect,useMemo,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import * as T from 'three';
import {journalRoom} from './petalHall';
import {eyeHeight} from './room';

/** Does this browser offer immersive VR at all? Resolves false off a headset. */
export async function vrSupported(){
  if(typeof navigator==='undefined'||!('xr' in navigator)||!window.isSecureContext)return false;
  try{return await (navigator as Navigator&{xr:XRSystem}).xr.isSessionSupported('immersive-vr');}
  catch{return false;}
}

const log=(kind:string,data:object)=>{
  if(process.env.NODE_ENV==='production')return;
  fetch('/api/dev/xr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,...data}),keepalive:true}).catch(()=>{});
};

function describe(session:XRSession){
  return {
    sources:[...session.inputSources].map(s=>({hand:s.handedness,mode:s.targetRayMode,profiles:s.profiles,
      joints:s.hand?s.hand.size:0,gamepad:s.gamepad?{axes:s.gamepad.axes.length,buttons:s.gamepad.buttons.length}:null})),
  };
}

export function XrEntry({enter,onPresenting}:{
  enter:React.RefObject<(()=>Promise<string|null>)|null>;onPresenting:(on:boolean)=>void;
}){
  const gl=useThree(s=>s.gl), camera=useThree(s=>s.camera) as T.PerspectiveCamera;
  useEffect(()=>{
    enter.current=async()=>{
      const xr=(navigator as Navigator&{xr?:XRSystem}).xr;
      if(!xr)return '這個瀏覽器沒有 WebXR。';
      try{
        const session=await xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
        // Floor-relative, so the visitor's real head height is the eye height
        // and the desktop's 1.68 m is not added on top of it.
        gl.xr.setReferenceSpaceType('local-floor');
        await gl.xr.setSession(session);
        const s=session as XRSession&{enabledFeatures?:string[];frameRate?:number;supportedFrameRates?:Float32Array};
        const layer=session.renderState.baseLayer;
        log('start',{agent:navigator.userAgent,features:s.enabledFeatures??null,frameRate:s.frameRate??null,
          rates:s.supportedFrameRates?[...s.supportedFrameRates]:null,blend:session.environmentBlendMode,
          framebuffer:layer?[layer.framebufferWidth,layer.framebufferHeight]:null,...describe(session)});
        session.addEventListener('inputsourceschange',()=>log('inputs',describe(session)));
        return null;
      }catch(e){
        log('refused',{agent:navigator.userAgent,error:String(e)});
        return '頭盔沒有開啟沉浸模式：'+(e instanceof Error?e.message:String(e));
      }
    };
    return ()=>{enter.current=null;};
  },[gl,enter]);
  useEffect(()=>{
    const rig=camera.parent;
    const pointers=[gl.xr.getController(0),gl.xr.getController(1)];
    if(rig)for(const pointer of pointers)rig.add(pointer);
    const start=()=>onPresenting(true);
    // The headset wrote its own pose, field of view and aspect into the
    // camera; give the page's camera back the way the desktop walk expects it.
    const end=()=>{
      const rig=camera.parent;
      if(rig){
        const head=camera.getWorldPosition(new T.Vector3()),look=camera.getWorldDirection(new T.Vector3());
        rig.position.x=head.x;rig.position.z=head.z;
        if(Math.hypot(look.x,look.z)>.001)rig.rotation.y=Math.atan2(-look.x,-look.z);
      }
      camera.position.set(0,eyeHeight,0);camera.rotation.set(.018,0,0,'YXZ');
      camera.fov=56;const c=gl.domElement;camera.aspect=c.clientWidth/Math.max(1,c.clientHeight);
      camera.updateProjectionMatrix();onPresenting(false);log('end',{});
    };
    gl.xr.addEventListener('sessionstart',start);gl.xr.addEventListener('sessionend',end);
    return ()=>{for(const p of pointers)p.removeFromParent();gl.xr.removeEventListener('sessionstart',start);gl.xr.removeEventListener('sessionend',end);};
  },[gl,camera,onPresenting]);
  return null;
}

export function XrStats({where}:{where:string|null}){
  const gl=useThree(s=>s.gl), camera=useThree(s=>s.camera);
  const {canvas,texture,panel}=useMemo(()=>{
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const panel=new T.Mesh(new T.PlaneGeometry(.32,.1),new T.MeshBasicMaterial({map:texture,transparent:true,depthTest:false,toneMapped:false}));
    panel.position.set(-.12,-.2,-.6);panel.rotation.x=-.3;panel.renderOrder=999;panel.visible=false;
    return {canvas,texture,panel};
  },[]);
  useEffect(()=>{camera.add(panel);return ()=>{camera.remove(panel);};},[camera,panel]);
  useEffect(()=>()=>{texture.dispose();panel.geometry.dispose();(panel.material as T.Material).dispose();},[texture,panel]);
  const win=useRef({frames:0,slowest:0,last:0,started:0,sent:0});
  const whereRef=useRef(where);whereRef.current=where;
  useFrame(()=>{
    const on=gl.xr.isPresenting;panel.visible=on&&where!==journalRoom.id;
    if(!on){win.current.last=0;return;}
    const now=performance.now(), w=win.current;
    if(w.last){w.frames++;w.slowest=Math.max(w.slowest,now-w.last);}else w.started=now;
    w.last=now;
    if(now-w.started<1000)return;
    const fps=w.frames*1000/(now-w.started), {calls,triangles}=gl.info.render;
    const c=canvas.getContext('2d')!;
    // quill-check: allow raw-color — drawn into a canvas texture inside the headset, where CSS tokens do not reach
    c.clearRect(0,0,512,160);c.fillStyle='rgba(20,18,16,.72)';c.fillRect(0,0,512,160);
    // quill-check: allow raw-color — drawn into a canvas texture inside the headset, where CSS tokens do not reach
    c.fillStyle=fps>=85?'#cfe8c8':fps>=60?'#f0dca0':'#f2b0a0';c.font='600 44px sans-serif';
    c.fillText(`${fps.toFixed(0)} fps · 最慢 ${w.slowest.toFixed(0)} ms`,20,62);
    // quill-check: allow raw-color — drawn into a canvas texture inside the headset, where CSS tokens do not reach
    c.fillStyle='#efe6da';c.font='32px sans-serif';
    c.fillText(`${calls} 次繪製 · ${(triangles/1000).toFixed(0)}k 三角面`,20,124);
    texture.needsUpdate=true;
    if(now-w.sent>2000){w.sent=now;log('frame',{where:whereRef.current,fps:+fps.toFixed(1),slowest:+w.slowest.toFixed(1),calls,triangles});}
    w.frames=0;w.slowest=0;w.started=now;
  });
  return null;
}
