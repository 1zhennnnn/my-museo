'use client';
// THE ARCADE, as stonework. Every bay in the ring is geometrically the same
// piece — the rotunda is a circle, and a circle has no special place in it —
// so the whole ring is four modelled modules repeated: an arch with a gallery
// behind it, a blind arch, a window, and the upper loggia that stands on all
// of them.
//
// That is why this is instanced. The ring used to be about fourteen hundred
// boxes and as many draw calls; it is now a handful, and the same sameness is
// what will let the light be baked once in Blender and shared by every bay.
import {useEffect,useMemo} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {bend,parts} from './kit';
import {sharedSurface,sharedTexture} from './surfaces';

// Cooler than the first reference set: this one's plaster is cream with a
// grey-pink cast, not pink.
// One step cooler than it was, as the reference's plaster is. #f0e6dc had
// twenty points more red than blue and went orange under a warm sky, which
// is what made the room read as sandstone rather than as lime plaster. The
// luminance is unchanged — this takes the yellow out, not the light.
export const stoneColor='#ece7e3', trimColor='#f7f3ef';
/** How much of the baked bounce to add back. */
// The baked bounce ADDS to the ambient and hemisphere terms rather than
// replacing them, and only the four arcade modules carry it — the floor, the
// dais and the recesses still live on the room lights. So the hemisphere
// stays up and this stays modest; cranked to 1 with the old hemisphere the
// arcade floated clear of everything standing in front of it.
const BOUNCE=.55;

const dice=(seed:number)=>{let n=seed>>>0;return ()=>((n=(n*1664525+1013904223)>>>0)/4294967296);};

/** Warm plaster for the piers and the vaults, barely textured. */
export function plaster(ctx:CanvasRenderingContext2D,size:number){
  const roll=dice(4409);
  const img=ctx.createImageData(size,size);
  for(let i=0;i<size*size;i++){
    const n=(roll()-.5)*9;
    img.data.set([250+n,244+n,241+n,255],i*4);
  }
  ctx.putImageData(img,0,0);
}

/** What is behind a pane of glass: the same dawn, in the little of it a
    window shows. */
export function useGlass(){
  return sharedTexture('glass',(ctx,size)=>{
    const g=ctx.createLinearGradient(0,0,0,size);
    g.addColorStop(0,'#bcd3f0');g.addColorStop(.42,'#e7c8dd');
    g.addColorStop(.74,'#fbd5b8');g.addColorStop(1,'#fde8d6');
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  },128,[1,1]);
}

/** Mother-of-pearl, for the balustrade: a few hues sliding into each other. */
export function useIridescence(){
  return sharedTexture('iridescence',(ctx,size)=>{
    const g=ctx.createLinearGradient(0,0,size,size);
    g.addColorStop(0,'#cfe6f7');g.addColorStop(.24,'#e4d4f3');
    g.addColorStop(.46,'#fbd9e6');g.addColorStop(.68,'#fdeacb');
    g.addColorStop(.86,'#d6f0e4');g.addColorStop(1,'#cfe0f7');
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  },128,[1,1]);
}

/**
 * The hall's wall surface, baked once for the whole museum.
 *
 * The repeat is tied to the modules' texel density: Blender lays them out at
 * 100 texture pixels per metre on a 2048 map, so one UV unit is 20.48 m of
 * wall and a plaster tile wants to be about a metre of it.
 */
export const metresPerUV=2048/100;
export function hallStone(){
  const tile=metresPerUV;      // roughly one tile per metre of wall
  return sharedSurface('plaster',()=>({draw:plaster,size:256,
    repeat:[tile,tile],relief:.55,gloss:[.78,.95]}));
}

// Two modules carry the whole ground floor: an arch right through, and the
// same arch left as a deep niche. What is behind it — a gallery, a view out,
// nothing yet — is a matter of fittings, not of stonework.
export type BayKind='open'|'blind'|'glazed';
const kinds:BayKind[]=['open','blind','glazed'];
/** Ground ring, then the storey over it, then the dome. */
const modules=[...kinds,'upper','vault'] as const;
const files=modules.map(kind=>`/models/bay-${kind}.glb`);
const baked=[...modules.map(kind=>`/models/ao-${kind}.png`),
  ...modules.map(kind=>`/models/bounce-${kind}.png`)];

/**
 * Where one bay stands. Not a bearing any more: the hall is a racetrack, so
 * its bays sit on two straight flanks and two half-round ends and there is
 * no single centre to measure an angle from. Each carries its own place,
 * the way its face looks, and the curvature it is bent to — zero on a
 * flank.
 */
export interface Placement {kind:BayKind; x:number; z:number; facing:number; curve:number}

/**
 * One module, bent to the rotunda and stood at a list of bearings.
 *
 * Each of Blender's materials becomes one instanced mesh, which is how the
 * stone can carry this project's painted surface and the balustrade a sheet
 * of glass without either costing a draw call of its own.
 */
function Repeat({pieces,at,lift=0,ao,bounce}:{
  pieces:{material:string;geometry:T.BufferGeometry}[];
  at:Placement[]; lift?:number; ao?:T.Texture; bounce?:T.Texture;
}){
  const stone=hallStone(), glass=useGlass(), pearl=useIridescence();
  const matrices=useMemo(()=>at.map(p=>{
    const pose=new T.Object3D();
    if(p.curve){
      // `bend` strikes the arc about the module's own origin, so a curved
      // bay is stood at its centre of curvature — the middle of the end it
      // belongs to — and turned to face back out at itself.
      pose.position.set(p.x+Math.sin(p.facing)*p.curve,lift,
        p.z+Math.cos(p.facing)*p.curve);
      pose.rotation.y=p.facing+Math.PI;
    }else{
      pose.position.set(p.x,lift,p.z);
      pose.rotation.y=p.facing;
    }
    pose.updateMatrix();
    return pose.matrix;
  }),[at,lift]);
  if(!matrices.length)return null;
  return <>{pieces.map((piece,i)=>
    <instancedMesh key={i} args={[piece.geometry,undefined,matrices.length]}
      castShadow={piece.material!=='sky'} receiveShadow frustumCulled={false}
      raycast={piece.material==='sky'?()=>null:undefined}
      ref={mesh=>{
        if(!mesh)return;
        matrices.forEach((m,j)=>mesh.setMatrixAt(j,m));
        mesh.instanceMatrix.needsUpdate=true;
        mesh.count=matrices.length;
      }}>
      {piece.material==='sky'
        ? <meshBasicMaterial map={glass}/>
        : piece.material==='brass'
        ? <meshStandardMaterial color="#c6a059" roughness={.28} metalness={.85}
            envMapIntensity={1.8} aoMap={ao}/>
        : piece.material==='rail'
        ? <meshStandardMaterial map={pearl} transparent opacity={.5} roughness={.1}
            metalness={.25} envMapIntensity={2.2} side={T.DoubleSide}/>
        : piece.material==='trim'
        ? <meshStandardMaterial color={trimColor} roughness={.52}
            aoMap={ao} aoMapIntensity={1.2}
            lightMap={bounce} lightMapIntensity={BOUNCE}/>
        : <meshStandardMaterial map={stone.map} color={stoneColor}
            normalMap={stone.normalMap} normalScale={new T.Vector2(.42,.42)}
            roughnessMap={stone.roughnessMap} side={T.DoubleSide}
            aoMap={ao} aoMapIntensity={1.2}
            lightMap={bounce} lightMapIntensity={BOUNCE}/>}
    </instancedMesh>)}</>;
}

/**
 * The ring. `radius` is measured to the face the visitor sees and `thickness`
 * is the wall — both the same numbers the collision boxes are struck from, so
 * the stone you can see is the stone you cannot walk through. `storey` is how
 * far above the floor the loggia's own floor sits.
 */
export function Arcade({at,thickness,storey,crown,places}:{
  at:[number,number,number]; thickness:number; storey:number;
  crown:number; places:Placement[];
}){
  const loaded=useLoader(GLTFLoader,files);
  // The baked occlusion: one map per module, traced in Cycles against the
  // whole assembled rotunda (`tools/blender/bake.py`, `npm run bake`). It is
  // what gives the arch reveals, the niches and the underside of the balcony
  // the depth that no real-time light in this scene can produce.
  //
  // flipY is off because these read the glTF's own UVs, whose origin is the
  // top-left; left on, every baked shadow lands upside down on its wall.
  // Eight maps: occlusion for each module, then the light that has bounced
  // at least once before reaching it — the sun through the clerestory, off
  // the floor, and round the vault. Cycles traced both against the whole
  // assembled rotunda, which is the only way to get them.
  const maps=useLoader(T.TextureLoader,baked);
  useMemo(()=>maps.forEach(t=>{
    t.flipY=false; t.colorSpace=T.NoColorSpace; t.anisotropy=4;
    t.needsUpdate=true;
  }),[maps]);
  const shade=maps.slice(0,modules.length);
  const bounced=maps.slice(modules.length);

  // Two of each module: one left flat for the straight flanks, one bent for
  // the half-round ends. That is the whole reason the plan is a racetrack
  // and not an ellipse — an ellipse would need a different bend for every
  // bay, and with it a different bake.
  const curves=useMemo(()=>
    [...new Set(places.map(p=>p.curve))].sort((a,b)=>a-b),[places]);
  const shells=useMemo(()=>loaded.map(file=>{
    const flat=parts(file.scene);
    return new Map(curves.map(curve=>[curve,flat.map(piece=>({
      material:piece.material,
      geometry:bend(piece.geometry,curve,thickness),
    }))]));
  }),[loaded,curves,thickness]);
  useEffect(()=>()=>{
    for(const m of shells)for(const set of m.values())
      for(const p of set)p.geometry.dispose();
  },[shells]);

  /** The bays of one kind, split by the curvature they are bent to. */
  const byCurve=(of:(p:Placement)=>boolean)=>curves
    .map(curve=>({curve,at:places.filter(p=>p.curve===curve&&of(p))}))
    .filter(g=>g.at.length);
  const arcade=(p:Placement)=>p.kind!=='glazed';

  return <group position={at}>
    {kinds.flatMap((kind,i)=>byCurve(p=>p.kind===kind).map(g=>
      <Repeat key={kind+g.curve} pieces={shells[i].get(g.curve)!} at={g.at}
        ao={shade[i]} bounce={bounced[i]}/>))}
    {/* The upper storey stands on the arcade, not on the window wall: in
        the design the glass runs the full height of that flank. */}
    {byCurve(arcade).map(g=>
      <Repeat key={'up'+g.curve} pieces={shells[3].get(g.curve)!} at={g.at}
        lift={storey} ao={shade[3]} bounce={bounced[3]}/>)}
    {/* And the vault over all of it. */}
    {byCurve(()=>true).map(g=>
      <Repeat key={'vault'+g.curve} pieces={shells[4].get(g.curve)!} at={g.at}
        lift={crown} ao={shade[4]} bounce={bounced[4]}/>)}
  </group>;
}
