'use client';
import {useLayoutEffect,useMemo,useRef,type RefObject} from 'react';
import {useFrame} from '@react-three/fiber';
import {Vector3} from 'three';
import {ParticleTitle} from './ParticleTitle';
import type {Vec3} from './collection';

export interface VisitAction {
  id:string;
  title:string;
  label:string;
  at:Vec3;
  range:number;
  activate:()=>void;
}
export interface VisitTracking {
  actions:VisitAction[];
  anchor:RefObject<HTMLDivElement|null>;
  onTarget:(id:string|null)=>void;
}

// Project the actual interaction point so the lettering stays with its exhibit
// while the visitor pans. Only target changes need a React render.
export function VisitTracker({actions,anchor,onTarget}:VisitTracking){
  const eye=useMemo(()=>new Vector3(),[]),p=useMemo(()=>new Vector3(),[]);
  const last=useRef<string|null>(null);
  useFrame(({camera})=>{
    camera.updateWorldMatrix(true,false);
    camera.getWorldPosition(eye);
    let target:VisitAction|undefined,best=Infinity,x=0,y=0;
    for(const action of actions){
      p.fromArray(action.at);
      const distance=p.distanceTo(eye);
      if(distance>action.range||Math.abs(eye.y-p.y)>2.25)continue;
      p.project(camera);
      if(p.z< -1||p.z>1||Math.abs(p.x)>.91||Math.abs(p.y)>.87)continue;
      const score=Math.hypot(p.x,p.y)*.75+distance/action.range*.45-(action.id===last.current? .035:0);
      if(score<best){target=action;best=score;x=p.x;y=p.y;}
    }
    const id=target?.id??null;
    if(id!==last.current){last.current=id;onTarget(id);}
    if(anchor.current&&target){
      anchor.current.style.left='clamp(var(--title-inset, 3vw), '+(50+50*x)+'%, calc(100% - var(--title-inset, 3vw)))';
      anchor.current.style.top='clamp(5rem, '+(50-50*y)+'%, calc(100% - 5rem))';
    }
  });
  return null;
}

export function VisitPrompt({action}:{action:VisitAction}){
  const prompt=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const element=prompt.current!,anchor=element.parentElement!;
    const fit=()=>anchor.style.setProperty('--title-inset',(element.offsetWidth/2+4)+'px');
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(element);
    return ()=>{observer.disconnect();anchor.style.removeProperty('--title-inset');};
  },[]);
  return <div className="visit-spell" ref={prompt}>
    <ParticleTitle text={action.title}/>
    <button onClick={action.activate}>{action.label}<span aria-hidden="true"> ›</span></button>
  </div>;
}
