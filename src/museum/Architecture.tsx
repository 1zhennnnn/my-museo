'use client';
// Which world is standing. The museum is two kinds of place that have nothing
// in common — a dark void with a lit platform in it, and a bright white box —
// and three.js settings like the background, the fog and the global lights are
// scene-wide, so the two cannot be eased between while both are mounted. They
// are not mounted at the same time: one is built and the other is torn down.
//
// The swap always happens behind the travel curtain, because the spaces are
// detached and a portal is the only way between them. Nothing walks from one
// into the other, so there is nothing to blend.
import {useEffect,useMemo} from 'react';
import {useThree} from '@react-three/fiber';
import * as T from 'three';
import {bakeEnvironment,type Air} from './surfaces';
import type {Layout} from './exhibition';
import type {Building} from './building';
import {Dreamscape} from './Dreamscape';
import {Gallery} from './Gallery';
import type {Opening} from './intro';

export type Where='hall'|'gallery';

/**
 * What the room reflects. three's own RoomEnvironment is a white studio box,
 * and reflecting a grey wall is why the gilding came out brown and the
 * polished marble came out flat. Each world gets one coloured as it actually
 * is, which costs nothing and is the single largest change to how the metal
 * and the stone read.
 */
const air:Record<Where,Air&{strength:number}>={
  // The hall is roofed, so what is overhead is the warm underside of its own
  // dome and not the sky. Reflecting a blue sky in a closed room was the last
  // thing keeping the marble cold.
  hall:{sky:'#f7e6db',horizon:'#f0dcd6',ground:'#e0bfcb',window:'#fff0da',strength:1.0},
  // A white box reflects a great deal more of its own environment than a
  // marble rotunda does; at the hall's strength it blew out completely once
  // the surfaces became physically based.
  gallery:{sky:'#eadff2',horizon:'#f6ead9',ground:'#e9d3dc',window:'#fff6e8',strength:.4},
};
function useMuseumEnvironment(where:Where){
  const gl=useThree(s=>s.gl), scene=useThree(s=>s.scene);
  const here=air[where];
  const env=useMemo(()=>bakeEnvironment(gl,here),[gl,here]);
  useEffect(()=>()=>{env.dispose();},[env]);
  useEffect(()=>{
    scene.environment=env.texture;scene.environmentIntensity=here.strength;
    return ()=>{scene.environment=null;};
  },[scene,env,here.strength]);
}

export function Architecture({layout,editing,plan,where,opening}:{
  layout:Layout; editing:boolean; plan:Building; where:Where; opening:Opening;
}){
  useMuseumEnvironment(where);
  return where==='hall'
    ? <Dreamscape plan={plan} layout={layout} opening={opening}/>
    : <Gallery plan={plan} layout={layout} editing={editing}/>;
}
