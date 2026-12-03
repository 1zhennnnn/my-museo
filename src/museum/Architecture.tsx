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
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {Layout} from './exhibition';
import type {Building} from './building';
import {Dreamscape} from './Dreamscape';
import {Gallery} from './Gallery';
import type {Opening} from './intro';

export type Where='hall'|'gallery';

// A soft studio box as an image-based light. In the galleries it supplies the
// diffuse bounce a real room gets off its own white walls; in the hall it is
// what the polished marble floor has to reflect, so it runs higher there than
// anywhere else.
function useStudioEnvironment(intensity:number){
  const gl=useThree(s=>s.gl), scene=useThree(s=>s.scene);
  const env=useMemo(()=>{
    const studio=new RoomEnvironment(), gen=new T.PMREMGenerator(gl);
    const target=gen.fromScene(studio,.04);studio.dispose();gen.dispose();return target;
  },[gl]);
  useEffect(()=>()=>{env.dispose();},[env]);
  useEffect(()=>{
    scene.environment=env.texture;scene.environmentIntensity=intensity;
    return ()=>{scene.environment=null;};
  },[scene,env,intensity]);
}

export function Architecture({layout,editing,plan,where,opening}:{
  layout:Layout; editing:boolean; plan:Building; where:Where; opening:Opening;
}){
  useStudioEnvironment(where==='hall'?.85:.64);
  return where==='hall'
    ? <Dreamscape plan={plan} layout={layout} opening={opening}/>
    : <Gallery plan={plan} layout={layout} editing={editing}/>;
}
