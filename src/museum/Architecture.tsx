'use client';
import {Suspense,useEffect,useLayoutEffect,useMemo} from 'react';
import {useThree} from '@react-three/fiber';
import {bakeEnvironment} from './surfaces';
import type {Layout} from './exhibition';
import type {Building} from './building';
import {PetalAtrium} from './PetalAtrium';
import {JournalRoom} from './JournalRoom';
import {journalRoom} from './petalHall';
import {Gallery} from './Gallery';
import type {Opening} from './intro';

export type Where=string|null;

export function GalleryEnvironment(){
  const {gl,scene}=useThree();
  const env=useMemo(()=>bakeEnvironment(gl,{
    sky:'#eadff2',horizon:'#f6ead9',ground:'#e9d3dc',window:'#fff6e8',
  }),[gl]);
  useLayoutEffect(()=>{
    const previous=scene.environment, intensity=scene.environmentIntensity;
    scene.environment=env.texture;scene.environmentIntensity=.4;
    return ()=>{scene.environment=previous;scene.environmentIntensity=intensity;};
  },[scene,env]);
  useEffect(()=>()=>env.dispose(),[env]);
  return null;
}

export function Architecture({layout,editing,plan,where,opening,selectedPiece}:{
  layout:Layout; editing:boolean; selectedPiece?:string; plan:Building; where:Where; opening:Opening;
}){
  const room=plan.galleries.find(g=>g.id===where);
  if(where===journalRoom.id)return <><GalleryEnvironment/><Suspense fallback={null}><JournalRoom/></Suspense></>;
  if(!room)return <PetalAtrium layout={layout} opening={opening} editing={editing}/>;
  return <><GalleryEnvironment/><Suspense fallback={null}>
    <Gallery selectedPiece={selectedPiece} key={room.id} room={room} layout={layout} editing={editing}/>
  </Suspense></>;
}
