'use client';
import {useMemo,useEffect} from 'react';
import * as T from 'three';
import type {Vec3} from './collection';

// Transparent lettering follows the masonry or door surface. A light cut
// below each stroke and a bronze face keep the inscription legible at a rake.
export function DoorSign({text,position,width=1.9,light=false,prominent=false}:{text:string;position:Vec3;width?:number;light?:boolean;prominent?:boolean}){
  const {texture,height}=useMemo(()=>{
    const chars=Array.from(text);
    const lines=Math.max(1,Math.ceil(chars.length/14));
    const cols=Math.ceil(chars.length/lines);
    const canvas=document.createElement('canvas');
    canvas.width=prominent?640:1024;canvas.height=150+lines*134;
    const ctx=canvas.getContext('2d')!;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.translate(canvas.width/2,0);
    ctx.font=(prominent?'700 ':'500 ')+Math.min(prominent?148:104,Math.floor((canvas.width-68)/Math.max(1,cols)))+'px "Songti TC","Noto Serif CJK TC","PMingLiU",serif';
    for(let i=0;i<lines;i++){
      const line=chars.slice(i*cols,(i+1)*cols).join('');
      const y=132+i*134;
      ctx.fillStyle=prominent?'#eedcca':light?'#694b3d':'#f4d9a7';ctx.fillText(line,0,y+2,966);
      ctx.fillStyle=prominent?'#382333':light?'#f0d5a0':'#63472f';ctx.fillText(line,0,y,966);
    }
    const y=canvas.height-65;
    ctx.strokeStyle=prominent?'#64414d':light?'#d9bd89':'#9a784d';ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=2.7;
    ctx.translate(-512,0);
    ctx.beginPath();ctx.moveTo(363,y);ctx.lineTo(481,y);ctx.moveTo(543,y);ctx.lineTo(661,y);ctx.stroke();
    ctx.beginPath();ctx.moveTo(512,y-12);ctx.quadraticCurveTo(515,y-3,527,y);
    ctx.quadraticCurveTo(515,y+3,512,y+12);ctx.quadraticCurveTo(509,y+3,497,y);ctx.quadraticCurveTo(509,y-3,512,y-12);ctx.fill();
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
    return {texture,height:width*canvas.height/canvas.width};
  },[text,width,light,prominent]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={position} renderOrder={2}><planeGeometry args={[width,height]}/>
    <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-2}/></mesh>;
}
