'use client';
// THE DREAMSCAPE. A rotunda of pale marble standing in a pastel sky: a ring of
// round arches, one bay for every museum or exhibition the visitor keeps, on a
// floor polished enough to hold the whole room upside down. This file is the
// whole world — its own background, air, light and materials, shared with
// nothing — because the galleries it leads to are white boxes, and a white box
// and a rotunda want opposite everything.
import {useEffect,useMemo,useRef} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import type {Vec3} from './collection';
import {archRise,daisRadius,fillerKind,hallBench,hallPlinths,portalHeight,portalWidth,portals,screens,windowBays,type Bench,type Building,type Hall,type Plinth,type Portal,type Screen} from './building';
import {facets,openingHalf,screenFace,screenSegments,type ScreenSpec} from './screen';
import {useRegistry} from './Registry';
import {entranceFacts,type Layout} from './exhibition';
import {sharedSurface,sharedTexture,stoneGrain,type Surface} from './surfaces';
import {ArtCube} from './ArtCube';
import {Wisteria} from './Foliage';
import type {Opening} from './intro';
import {ribbon} from './ribbon';

/** What an entrance tells the visitor before they walk through it. */
export interface Entry {count:number; cover?:string}

const skyRadius=(hall:Hall)=>hall.radius+30;

// The tint of the room glimpsed through one arch. Taken off the bay's place in
// the ring rather than written down per gallery, so a category added in the
// studio arrives with a colour of its own.
const alcove=['#f0c3ca','#d5c6ec','#c7dccb','#f2d8bc','#c6d8ee','#e6c9e2'];

// ---------------------------------------------------------------- materials

/**
 * Painted textures, shared by name. These used to be memoised per component
 * instance, so every bay and every loggia baked its own copy of the same
 * plaster; the museum has perhaps four distinct surfaces and was making
 * twenty-five of them, each with a wrapped Sobel pass over every pixel.
 */
const texture=(key:string,draw:(ctx:CanvasRenderingContext2D,size:number)=>void,
  size=512,repeat=1)=>sharedTexture(key,draw,size,[repeat,repeat]);
const dice=(seed:number)=>{let n=seed>>>0;return ()=>((n=(n*1664525+1013904223)>>>0)/4294967296);};

/** Rose marble: a pale ground with a few soft veins wandering across it. */
function marble(ctx:CanvasRenderingContext2D,size:number){
  ctx.fillStyle='#dcb6c3';ctx.fillRect(0,0,size,size);
  const roll=dice(8821);
  for(let i=0;i<26;i++){
    ctx.beginPath();
    let x=roll()*size, y=roll()*size;
    ctx.moveTo(x,y);
    for(let step=0;step<22;step++){
      x+=(roll()-.35)*size/13;y+=(roll()-.5)*size/22;
      ctx.lineTo(x,y);
    }
    ctx.strokeStyle=i%3?'#ffffff6b':'#c9a7b85e';
    ctx.lineWidth=.5+roll()*2.3;ctx.stroke();
  }
  // A warm bloom through the stone, so the floor is never one flat colour.
  const g=ctx.createRadialGradient(size*.38,size*.3,0,size*.38,size*.3,size*.8);
  g.addColorStop(0,'#fff0e6a8');g.addColorStop(1,'#fff0e600');
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
}
/** Warm plaster for the piers and the vaults, barely textured. */
function plaster(ctx:CanvasRenderingContext2D,size:number){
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
function useGlass(){
  return texture('glass',(ctx,size)=>{
    const g=ctx.createLinearGradient(0,0,0,size);
    g.addColorStop(0,'#bcd3f0');g.addColorStop(.42,'#e7c8dd');
    g.addColorStop(.74,'#fbd5b8');g.addColorStop(1,'#fde8d6');
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  },128,1);
}

/** The sky beyond the windows: dawn colours with a few soft clouds in them. */
function useSky(){
  return texture('sky',(ctx,size)=>{
    const g=ctx.createLinearGradient(0,0,0,size);
    g.addColorStop(0,'#74a9e4');g.addColorStop(.28,'#aeaae6');
    g.addColorStop(.5,'#eea6c3');g.addColorStop(.68,'#fcc39f');
    g.addColorStop(.86,'#ffe0c4');g.addColorStop(1,'#fdeadd');
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
    const roll=dice(1777);
    for(let i=0;i<34;i++){
      const x=roll()*size, y=size*(.2+roll()*.46), r=size*(.045+roll()*.115);
      const c=ctx.createRadialGradient(x,y,0,x,y,r);
      c.addColorStop(0,roll()>.5?'#fff2e8c4':'#ffffffb0');
      c.addColorStop(1,'#ffffff00');
      ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,r*1.9,r*.6,0,0,6.3);ctx.fill();
    }
  },1024,1);
}

// -------------------------------------------------------------------- world

function Sky({hall}:{hall:Hall}){
  const sky=useSky();
  return <mesh position={[hall.cx,0,hall.cz]} raycast={()=>null}>
    <sphereGeometry args={[skyRadius(hall),48,32]}/>
    <meshBasicMaterial map={sky} side={T.BackSide} fog={false}/>
  </mesh>;
}

// THE FLOOR. The most important surface in the room: the reference it is drawn
// from is mostly reflection. Half-transparent and glossy, with the room's own
// masses mirrored underneath it — real mirroring would want a second render
// pass, and an arcade is simple enough to stand in for itself.
function Floor({hall}:{hall:Hall}){
  const sides=64, reach=hall.radius/Math.cos(Math.PI/sides);
  const stone=sharedSurface('hall-floor',()=>({draw:marble,size:512,repeat:[5,5],
    relief:.8,gloss:[.09,.26],height:stoneGrain}));
  return <group position={[hall.cx,hall.base,hall.cz]}>
    {/* The slab the floor is the top of, so the rim is an edge and not a hole. */}
    <mesh position={[0,-.9,0]} raycast={()=>null}>
      <cylinderGeometry args={[reach,reach*.97,1.8,sides,1,true]}/>
      <meshStandardMaterial color="#e7cdd4" roughness={.72} side={T.DoubleSide}/>
    </mesh>
    {/* Opaque, and polished rather than see-through. It used to be half
        transparent with flat stand-ins for the arcade mirrored beneath it,
        which read as pale slabs standing on the floor rather than as
        reflections — and let the sky through besides. A glossy surface with
        the room's own light on it is both more legible and more honest. */}
    <mesh position={[0,.003,0]} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <circleGeometry args={[reach,sides]}/>
      <meshStandardMaterial map={stone.map} normalMap={stone.normalMap}
        normalScale={new T.Vector2(.34,.34)} roughnessMap={stone.roughnessMap}
        metalness={.22} envMapIntensity={1.5}/>
    </mesh>
    {/* THE DAIS. A low disc of the same marble standing under whatever hangs
        over the middle of the room. 16 cm high, which is under the step the
        walk test allows, so it can be walked straight onto and needs no
        collision of its own. */}
    <mesh position={[0,.08,0]} receiveShadow castShadow>
      <cylinderGeometry args={[daisRadius,daisRadius+.12,.16,sides]}/>
      {/* Matte, unlike the floor around it. Polished, the sun burned a hole
          of pure white into the middle of it, right where the cube hangs. */}
      <meshStandardMaterial map={stone.map} color="#f6e4e6" normalMap={stone.normalMap}
        normalScale={new T.Vector2(.5,.5)} roughness={.66} metalness={.03}
        envMapIntensity={.7}/>
    </mesh>
    <mesh position={[0,.166,0]} rotation={[-Math.PI/2,0,0]} renderOrder={3} raycast={()=>null}>
      <ringGeometry args={[daisRadius-.3,daisRadius-.18,sides]}/>
      <meshBasicMaterial color="#e0b4c2" transparent opacity={.55}/>
    </mesh>
    {/* The ring scribed in the floor around it, as in the reference. */}
    <mesh position={[0,.012,0]} rotation={[-Math.PI/2,0,0]} renderOrder={3} raycast={()=>null}>
      <ringGeometry args={[daisRadius*1.63,daisRadius*1.63+.1,sides]}/>
      <meshBasicMaterial color="#d7a9b9" transparent opacity={.45}/>
    </mesh>
  </group>;
}

// ------------------------------------------------------------------- arcade

/** A round-arched opening: upright jambs to the springing, a half-round over. */
function archShape(half:number,spring:number){
  const s=new T.Shape();
  s.moveTo(-half,0);s.lineTo(-half,spring);
  for(let i=0;i<=40;i++){
    const a=Math.PI*(1-i/40);
    s.lineTo(half*Math.cos(a),spring+half*Math.sin(a));
  }
  s.lineTo(half,0);s.closePath();
  return s;
}
/** The tympanum: a flat panel over the opening with the arch cut out of it. */
function useTympanum(half:number,spring:number,width:number,height:number){
  const geo=useMemo(()=>{
    const panel=new T.Shape();
    panel.moveTo(-width/2,0);panel.lineTo(width/2,0);
    panel.lineTo(width/2,height);panel.lineTo(-width/2,height);panel.closePath();
    panel.holes.push(new T.Path(archShape(half,spring).getPoints(56)));
    return new T.ExtrudeGeometry(panel,{depth:1.1,bevelEnabled:false});
  },[half,spring,width,height]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return geo;
}
/** The architrave: the moulding that follows the arch around the opening. */
function useArchitrave(half:number,spring:number,band:number){
  const geo=useMemo(()=>{
    const outer=archShape(half+band,spring);
    outer.holes.push(new T.Path(archShape(half,spring).getPoints(56)));
    return new T.ExtrudeGeometry(outer,{depth:.34,bevelEnabled:false});
  },[half,spring,band]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  return geo;
}

const stoneColor='#f2e2da', trimColor='#fbf0e8';

/**
 * THE UPPER ORDER. A loggia standing on the cornice of the arcade: an
 * iridescent balustrade, a pair of small arches per bay behind it, and a
 * second cornice over the lot. It is all above standing height, so it adds
 * nothing to the walk test — it is there to give the rotunda a storey, which
 * is most of why the reference reads as a building and one ring of arches
 * reads as a fence.
 */
const loggiaHeight=3.7;
function Loggia({bay}:{bay:ScreenSpec}){
  const base=bay.base+bay.height+.15;
  const stone=texture('plaster-flat',plaster,256,2), glass=useGlass();
  const rail=useIridescence();
  const posts=useMemo(()=>screenSegments(bay,facets(bay,.9)),[bay]);
  const back=useMemo(()=>screenSegments(bay,facets(bay)),[bay]);
  const pair=useMemo(()=>[.28,.72].map(f=>screenFace(bay,f)),[bay]);
  const half=.86, spring=1.55;
  const open=useMemo(()=>new T.ShapeGeometry(archShape(half,spring),28),[]);
  const ring=useMemo(()=>{
    const outer=archShape(half+.2,spring);
    outer.holes.push(new T.Path(archShape(half,spring).getPoints(40)));
    return new T.ExtrudeGeometry(outer,{depth:.34,bevelEnabled:false});
  },[]);
  useEffect(()=>()=>{open.dispose();ring.dispose();},[open,ring]);
  return <group>
    {/* The back wall of the loggia, set behind the balustrade. */}
    {back.map((f,i)=><mesh key={'b'+i} rotation={[0,f.yaw,0]} receiveShadow
      position={[f.center[0],base+loggiaHeight/2,f.center[2]]}>
      <boxGeometry args={[f.size[0],loggiaHeight,f.size[2]*.7]}/>
      <meshStandardMaterial map={stone} color={stoneColor} roughness={.9}/></mesh>)}
    {/* Two small arched openings per bay, with the sky behind them. */}
    {pair.map((f,i)=><group key={'a'+i} position={[f.x,base+.9,f.z]} rotation={[0,f.yaw,0]}>
      <mesh geometry={open} position={[0,0,-.2]} raycast={()=>null}>
        <meshBasicMaterial map={glass}/></mesh>
      <mesh geometry={ring} position={[0,0,-.1]} castShadow>
        <meshStandardMaterial color={trimColor} roughness={.6}/></mesh>
    </group>)}
    {/* The balustrade. In the reference this is the one surface in the room
        that is not stone — a sheet of glass catching the dawn. */}
    {posts.map((f,i)=><mesh key={'r'+i} rotation={[0,f.yaw,0]} raycast={()=>null}
      position={[f.center[0],base+.56,f.center[2]]}>
      <boxGeometry args={[f.size[0],1.12,.1]}/>
      <meshStandardMaterial map={rail} transparent opacity={.5} roughness={.1}
        metalness={.25} envMapIntensity={2.2} side={T.DoubleSide}/></mesh>)}
    {posts.map((f,i)=><mesh key={'h'+i} rotation={[0,f.yaw,0]} castShadow
      position={[f.center[0],base+1.18,f.center[2]]}>
      <boxGeometry args={[f.size[0]+.12,.14,.3]}/>
      <meshStandardMaterial color={trimColor} roughness={.52}/></mesh>)}
    {/* The crowning cornice. */}
    {posts.map((f,i)=><group key={'c'+i}>
      <mesh position={[f.center[0],base+loggiaHeight-.26,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
        <boxGeometry args={[f.size[0]+.3,.3,f.size[2]]}/>
        <meshStandardMaterial color={trimColor} roughness={.64}/></mesh>
      <mesh position={[f.center[0],base+loggiaHeight,f.center[2]]} rotation={[0,f.yaw,0]}>
        <boxGeometry args={[f.size[0]+.52,.26,f.size[2]*1.1]}/>
        <meshStandardMaterial color="#fdf5ef" roughness={.58}/></mesh>
    </group>)}
  </group>;
}

/** Mother-of-pearl, for the balustrade: a few hues sliding into each other. */
function useIridescence(){
  return texture('iridescence',(ctx,size)=>{
    const g=ctx.createLinearGradient(0,0,size,size);
    g.addColorStop(0,'#cfe6f7');g.addColorStop(.24,'#e4d4f3');
    g.addColorStop(.46,'#fbd9e6');g.addColorStop(.68,'#fdeacb');
    g.addColorStop(.86,'#d6f0e4');g.addColorStop(1,'#cfe0f7');
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  },128,1);
}

/**
 * One bay of the arcade. The curved wall keeps the facets the collision test
 * is built from, so no part of it is a wall you cannot see; only the opening,
 * which carries no collision anyway, is faced with flat stonework.
 */
function Bay({screen,portal,entry,tint}:{screen:Screen;portal:Portal;entry:Entry;tint:string}){
  const half=screen.open?openingHalf(screen,portal.width):0;
  const openHalf=portal.width/2, spring=portal.height, archTop=spring+archRise;
  const {solid,header}=useMemo(()=>({
    solid:screen.open
      ? [...screenSegments(screen,facets(screen,1.3,0,.5-half),0,.5-half),
         ...screenSegments(screen,facets(screen,1.3,.5+half,1),.5+half,1)]
      : screenSegments(screen,facets(screen)),
    header:screen.open?screenSegments(screen,facets(screen,1.6,.5-half,.5+half),.5-half,.5+half):[],
  }),[screen,half]);
  const cap=useMemo(()=>screenSegments(screen,facets(screen,.9)),[screen]);
  // A flat plate on a curved wall stands off the arc by its own sagitta, or
  // its ends sink into the stone.
  const sagitta=(width:number)=>Math.max(0,screen.radius-Math.sqrt(Math.max(0,screen.radius**2-width*width/4)));
  const plate=sagitta(openHalf*2+2.2);
  const tympanum=useTympanum(openHalf,spring,openHalf*2+2.2,archTop+.1);
  const architrave=useArchitrave(openHalf,spring,.3);
  const nx=Math.sin(portal.yaw), nz=Math.cos(portal.yaw);
  const at=(out:number):Vec3=>[portal.x+nx*out,portal.base,portal.z+nz*out];
  const stone=sharedSurface('plaster',()=>({draw:plaster,size:256,repeat:[3,3],
    relief:.55,gloss:[.78,.95]}));
  const wall=(key:string|number)=>
    <meshStandardMaterial key={key} map={stone.map} color={stoneColor}
      normalMap={stone.normalMap} normalScale={new T.Vector2(.42,.42)}
      roughnessMap={stone.roughnessMap}/>;
  return <group>
    {solid.map((f,i)=><mesh key={i} position={f.center} rotation={[0,f.yaw,0]} receiveShadow castShadow>
      <boxGeometry args={f.size}/>{wall('w')}
    </mesh>)}
    {/* Above the arch, up to the cornice. */}
    {header.map((f,i)=><mesh key={'h'+i} rotation={[0,f.yaw,0]} castShadow receiveShadow
      position={[f.center[0],portal.base+archTop+(screen.height-archTop)/2,f.center[2]]}>
      <boxGeometry args={[f.size[0],screen.height-archTop,f.size[2]]}/>{wall('h')}
    </mesh>)}
    {screen.open&&<>
      {/* The stonework around the opening, standing proud of the curve. */}
      <group position={at(plate+.02)} rotation={[0,portal.yaw,0]}>
        <mesh geometry={tympanum} position={[0,0,-.55]} castShadow receiveShadow>{wall('t')}</mesh>
        <mesh geometry={architrave} position={[0,0,.1]} castShadow>
          <meshStandardMaterial color={trimColor} roughness={.62}/>
        </mesh>
        {/* Impost blocks where the arch springs from the jambs. */}
        {[-1,1].map(e=><mesh key={e} position={[e*(openHalf+.16),spring,.14]} castShadow>
          <boxGeometry args={[.92,.2,.56]}/>
          <meshStandardMaterial color={trimColor} roughness={.58}/></mesh>)}
      </group>
      {/* What a click lands on. An arch is an opening, not a surface, so it
          needs something in it to be hit: a pane across the doorway that is
          drawn as nothing and raycast as the portal. */}
      <mesh userData={{portal:portal.id}} rotation={[0,portal.yaw,0]}
        position={[portal.x,portal.base+archTop*.45,portal.z]}>
        <planeGeometry args={[portal.width,archTop*.9]}/>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={T.DoubleSide}/>
      </mesh>
      {/* The room beyond. Not a tinted plane any more but a real recess with
          a floor, two returns and a far wall: through an arch you see the
          corner of somewhere, and it moves as you move. Nothing in it has
          collision, because walking into the arch travels you to the gallery
          long before you could reach the back of it. */}
      <Recess portal={portal} tint={tint} height={archTop+2.2} entry={entry}/>
    </>}
    {/* A blind arch where a category is listed but not yet built: the same
        stonework, but the opening is filled a little way back rather than
        open, so it reads as a niche waiting for a door. */}
    {!screen.open&&<group position={at(plate+.02)} rotation={[0,portal.yaw,0]}>
      <mesh geometry={architrave} position={[0,0,.1]}>
        <meshStandardMaterial color="#f8ece6" roughness={.74}/></mesh>
      <mesh geometry={tympanum} position={[0,0,-.55]} receiveShadow>{wall('b')}</mesh>
      <mesh position={[0,archTop*.5,-.7]} raycast={()=>null} receiveShadow>
        <planeGeometry args={[openHalf*2,archTop]}/>
        <meshStandardMaterial color="#e6d6d4" roughness={.96}/></mesh>
    </group>}
    {/* The cornice that runs round the whole rotunda. */}
    {cap.map((f,i)=><group key={'c'+i}>
      <mesh position={[f.center[0],screen.base+screen.height-.3,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
        <boxGeometry args={[f.size[0]+.26,.34,f.size[2]]}/>
        <meshStandardMaterial color={trimColor} roughness={.66}/></mesh>
      <mesh position={[f.center[0],screen.base+screen.height,f.center[2]]} rotation={[0,f.yaw,0]}>
        <boxGeometry args={[f.size[0]+.44,.3,f.size[2]]}/>
        <meshStandardMaterial color="#fdf5ef" roughness={.6}/></mesh>
    </group>)}
    {/* Mouldings that run the whole way round: a skirting at the floor and a
        string course on the springing line of the arches. Without them the
        bays are flat slabs of colour however well they are lit. */}
    {cap.map((f,i)=><group key={'m'+i}>
      <mesh position={[f.center[0],screen.base+.3,f.center[2]]} rotation={[0,f.yaw,0]} receiveShadow>
        <boxGeometry args={[f.size[0]+.2,.6,f.size[2]]}/>
        <meshStandardMaterial color="#f6e6e1" roughness={.8}/></mesh>
      <mesh position={[f.center[0],screen.base+spring+.34,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
        <boxGeometry args={[f.size[0]+.14,.17,f.size[2]]}/>
        <meshStandardMaterial color={trimColor} roughness={.62}/></mesh>
    </group>)}
    {entry.cover&&<Cover screen={screen} url={entry.cover}/>}
    <Sign portal={portal} entry={entry} arc={screen.radius} y={portal.base+archTop+.62}/>
  </group>;
}

/**
 * A bay of the arcade with nothing behind it, carrying an arched niche rather
 * than a window. Most of the ring is these: a continuous run of arches is
 * what the reference's rotunda is, and filling every spare place with glass
 * turned the room into a ring of windows with three doors in it.
 */
function BlindBay({bay}:{bay:ScreenSpec}){
  const stone=texture('plaster-flat',plaster,256,2);
  const wall=useMemo(()=>screenSegments(bay,facets(bay)),[bay]);
  const cap=useMemo(()=>screenSegments(bay,facets(bay,.9)),[bay]);
  const half=portalWidth/2, spring=portalHeight, inward=bay.facing;
  const nx=Math.sin(inward), nz=Math.cos(inward);
  const niche=useMemo(()=>new T.ShapeGeometry(archShape(half,spring),30),[half,spring]);
  const band=useMemo(()=>{
    const outer=archShape(half+.3,spring);
    outer.holes.push(new T.Path(archShape(half,spring).getPoints(44)));
    return new T.ExtrudeGeometry(outer,{depth:.3,bevelEnabled:false});
  },[half,spring]);
  useEffect(()=>()=>{niche.dispose();band.dispose();},[niche,band]);
  const mid=useMemo(()=>screenSegments(bay,1)[0],[bay]);
  const stand=Math.max(0,bay.radius-Math.sqrt(Math.max(0,bay.radius**2-(half+.3)**2)))+.3;
  return <group>
    {wall.map((f,i)=><mesh key={i} position={f.center} rotation={[0,f.yaw,0]} receiveShadow castShadow>
      <boxGeometry args={f.size}/>
      <meshStandardMaterial map={stone} color={stoneColor} roughness={.88}/></mesh>)}
    <group position={[mid.center[0]+nx*stand,bay.base,mid.center[2]+nz*stand]} rotation={[0,inward,0]}>
      {/* Set back, so the arch is a depth in the wall and not a drawing. */}
      <mesh geometry={niche} position={[0,0,-1.1]} raycast={()=>null} receiveShadow>
        <meshStandardMaterial color="#e3d0ce" roughness={.96}/></mesh>
      <mesh geometry={band} position={[0,0,-.12]} castShadow>
        <meshStandardMaterial color={trimColor} roughness={.64}/></mesh>
      <pointLight position={[0,spring*.78,-.8]} intensity={6} distance={4.6}
        decay={1.8} color="#f4e4e2"/>
    </group>
    {cap.map((f,i)=><group key={'t'+i}>
      <mesh position={[f.center[0],bay.base+.3,f.center[2]]} rotation={[0,f.yaw,0]} receiveShadow>
        <boxGeometry args={[f.size[0]+.2,.6,f.size[2]]}/>
        <meshStandardMaterial color="#f6e6e1" roughness={.8}/></mesh>
      <mesh position={[f.center[0],bay.base+portalHeight+.34,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
        <boxGeometry args={[f.size[0]+.14,.17,f.size[2]]}/>
        <meshStandardMaterial color={trimColor} roughness={.62}/></mesh>
      <mesh position={[f.center[0],bay.base+bay.height-.3,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
        <boxGeometry args={[f.size[0]+.26,.34,f.size[2]]}/>
        <meshStandardMaterial color={trimColor} roughness={.66}/></mesh>
      <mesh position={[f.center[0],bay.base+bay.height,f.center[2]]} rotation={[0,f.yaw,0]}>
        <boxGeometry args={[f.size[0]+.44,.3,f.size[2]]}/>
        <meshStandardMaterial color="#fdf5ef" roughness={.6}/></mesh>
    </group>)}
  </group>;
}

/**
 * A bay of the arcade with no gallery behind it: solid wall carrying one tall
 * arched window, which is what encloses the rotunda and lets the sky in.
 */
function WindowBay({bay}:{bay:ScreenSpec}){
  const stone=texture('plaster-flat',plaster,256,2), glass=useGlass();
  const wall=useMemo(()=>screenSegments(bay,facets(bay)),[bay]);
  const half=1.18, spring=portalHeight-.1, inward=bay.facing;
  const nx=Math.sin(inward), nz=Math.cos(inward);
  const light=useMemo(()=>new T.ShapeGeometry(archShape(half,spring),36),[spring]);
  const reveal=useMemo(()=>{
    const outer=archShape(half+.32,spring);
    outer.holes.push(new T.Path(archShape(half,spring).getPoints(48)));
    return new T.ExtrudeGeometry(outer,{depth:.5,bevelEnabled:false});
  },[spring]);
  useEffect(()=>()=>{light.dispose();reveal.dispose();},[light,reveal]);
  const stand=Math.max(0,bay.radius-Math.sqrt(Math.max(0,bay.radius**2-(half+.4)**2)))+.3;
  const mid=useMemo(()=>screenSegments(bay,1)[0],[bay]);
  const cap=useMemo(()=>screenSegments(bay,facets(bay,.9)),[bay]);
  return <group>
    {wall.map((f,i)=><mesh key={i} position={f.center} rotation={[0,f.yaw,0]} receiveShadow castShadow>
      <boxGeometry args={f.size}/>
      <meshStandardMaterial map={stone} color={stoneColor} roughness={.88}/></mesh>)}
    <group position={[mid.center[0]+nx*stand,bay.base+1.5,mid.center[2]+nz*stand]} rotation={[0,inward,0]}>
      {/* Daylight, unlit and unfogged: it is the brightest thing in the room
          and everything else is read against it. */}
      <mesh geometry={light} position={[0,0,-.22]} raycast={()=>null}>
        <meshBasicMaterial map={glass}/></mesh>
      <mesh geometry={reveal} position={[0,0,-.18]} castShadow>
        <meshStandardMaterial color={trimColor} roughness={.6}/></mesh>
      {/* Glazing bars. */}
      <mesh position={[0,spring*.5,0]}><boxGeometry args={[.08,spring,.12]}/>
        <meshStandardMaterial color={trimColor} roughness={.6}/></mesh>
      {[.34,.68].map(f=><mesh key={f} position={[0,spring*f,0]}>
        <boxGeometry args={[half*2,.07,.12]}/>
        <meshStandardMaterial color={trimColor} roughness={.6}/></mesh>)}
      {/* The sill. */}
      <mesh position={[0,-.14,.06]} castShadow><boxGeometry args={[half*2+1,.28,.64]}/>
        <meshStandardMaterial color={trimColor} roughness={.62}/></mesh>
      <pointLight position={[0,spring*.5,2.6]} intensity={24} distance={16} decay={1.6} color="#fff2e0"/>
    </group>
    {/* The same skirting, string course and cornice as every other bay. */}
    {cap.map((f,i)=><group key={'t'+i}>
      <mesh position={[f.center[0],bay.base+.3,f.center[2]]} rotation={[0,f.yaw,0]} receiveShadow>
        <boxGeometry args={[f.size[0]+.2,.6,f.size[2]]}/>
        <meshStandardMaterial color="#f6e6e1" roughness={.8}/></mesh>
      <mesh position={[f.center[0],bay.base+portalHeight+.34,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
        <boxGeometry args={[f.size[0]+.14,.17,f.size[2]]}/>
        <meshStandardMaterial color={trimColor} roughness={.62}/></mesh>
      <mesh position={[f.center[0],bay.base+bay.height-.3,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
        <boxGeometry args={[f.size[0]+.26,.34,f.size[2]]}/>
        <meshStandardMaterial color={trimColor} roughness={.66}/></mesh>
      <mesh position={[f.center[0],bay.base+bay.height,f.center[2]]} rotation={[0,f.yaw,0]}>
        <boxGeometry args={[f.size[0]+.44,.3,f.size[2]]}/>
        <meshStandardMaterial color="#fdf5ef" roughness={.6}/></mesh>
    </group>)}
  </group>;
}

/**
 * The recess behind an open arch: a short room in its own colour, lit from
 * above, with a picture on the far wall. It is what gives the arch a depth to
 * look into, which a flat tinted plane never had.
 */
function Recess({portal,tint,height,entry}:{portal:Portal;tint:string;height:number;entry:Entry}){
  const deep=5.4, wide=portal.width+2.4;
  const nx=Math.sin(portal.yaw), nz=Math.cos(portal.yaw);
  // Local axes: -n goes into the recess, and the cross axis runs along the wall.
  const into=(d:number,across=0):Vec3=>[
    portal.x-nx*d+nz*across, 0, portal.z-nz*d-nx*across];
  const wall=(key:string,p:Vec3,y:number,size:[number,number],yaw:number)=>
    <mesh key={key} position={[p[0],y,p[2]]} rotation={[0,yaw,0]} raycast={()=>null} receiveShadow>
      <planeGeometry args={size}/>
      <meshStandardMaterial color={tint} roughness={.94} side={T.DoubleSide}/></mesh>;
  return <group>
    {/* Floor, continuing the marble of the rotunda in shadow. */}
    <mesh position={[into(deep/2)[0],portal.base+.02,into(deep/2)[2]]}
      rotation={[-Math.PI/2,0,0]} raycast={()=>null} receiveShadow>
      <planeGeometry args={[wide,deep]}/>
      {/* Deep enough to take the sun that comes through the arch without
          clipping: a pale floor here read as two white holes at the foot of
          every opening. */}
      <meshStandardMaterial color="#b9929f" roughness={.88} metalness={0} envMapIntensity={.25}/>
    </mesh>
    {wall('back',into(deep),portal.base+height/2,[wide,height],portal.yaw)}
    {[-1,1].map(e=>wall('side'+e,into(deep/2,e*wide/2),portal.base+height/2,[deep,height],portal.yaw+Math.PI/2))}
    <mesh position={[into(deep/2)[0],portal.base+height,into(deep/2)[2]]}
      rotation={[Math.PI/2,0,0]} raycast={()=>null}>
      <planeGeometry args={[wide,deep]}/>
      <meshStandardMaterial color="#efdcdd" roughness={.96} side={T.DoubleSide}/></mesh>
    {/* A picture on the far wall, in the colour of the room it belongs to. */}
    {entry.cover&&<FarPicture url={entry.cover} at={into(deep-.12)} yaw={portal.yaw} y={portal.base+2.3}/>}
    {/* Daylight from above, falling down the far wall. A spot light here
        aimed itself at the scene's origin — which is three hundred metres
        away, so its beam swept across the rotunda floor and burned a white
        hole in the middle of the room. A point light needs no target. */}
    <pointLight position={[into(deep-1.3)[0],portal.base+height-.7,into(deep-1.3)[2]]}
      intensity={34} distance={11} decay={1.7} color="#fff3e4"/>
    <pointLight position={[into(1.8)[0],portal.base+2.9,into(1.8)[2]]}
      intensity={20} distance={10} decay={1.8} color={tint}/>
  </group>;
}
function FarPicture({url,at,yaw,y}:{url:string;at:Vec3;yaw:number;y:number}){
  const tex=useLoader(T.TextureLoader,url);
  const image=tex.image as {width:number;height:number};
  const aspect=image?image.width/image.height:1.4;
  const h=Math.min(1.9,2.2/Math.max(aspect,.7)), w=h*aspect;
  useEffect(()=>{tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;},[tex]);
  return <group position={[at[0],y,at[2]]} rotation={[0,yaw,0]}>
    <mesh position={[0,0,.03]}><boxGeometry args={[w+.2,h+.2,.07]}/>
      <meshStandardMaterial color="#c9a46a" roughness={.42} metalness={.5}/></mesh>
    <mesh position={[0,0,.075]}><planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={tex} toneMapped={false}/></mesh>
  </group>;
}

// The cover: the first work behind this arch that has a picture, hung in a
// gilt frame on the pier beside the opening.
function Cover({screen,url}:{screen:Screen;url:string}){
  const tex=useLoader(T.TextureLoader,url);
  const face=useMemo(()=>screenFace(screen,.5-openingHalf(screen,portalWidth)-.055),[screen]);
  const image=tex.image as {width:number;height:number};
  const aspect=image?image.width/image.height:1.4;
  const h=Math.min(2.2,2.5/Math.max(aspect,.7)), w=h*aspect;
  useEffect(()=>{tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;},[tex]);
  return <group position={[face.x,screen.base+2.6,face.z]} rotation={[0,face.yaw,0]}>
    <mesh position={[0,0,-.04]} castShadow><boxGeometry args={[w+.26,h+.26,.09]}/>
      <meshStandardMaterial color="#c9a46a" roughness={.36} metalness={.78}
        envMapIntensity={1.6}/></mesh>
    <mesh position={[0,0,.02]}><planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={tex} toneMapped={false}/></mesh>
  </group>;
}

// The name of the museum or exhibition, what is behind the arch and how much
// of it, on a plate over the keystone.
function Sign({portal,entry,y,arc}:{portal:Portal;entry:Entry;y:number;arc:number}){
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=1024;c.height=250;
    const ctx=c.getContext('2d')!;
    ctx.fillStyle=portal.open?'#fbf1ea':'#efe3dd';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=portal.open?'#a8737f':'#b3a49e';
    ctx.font='27px Georgia';ctx.fillText(portal.open?'ENTRANCE':'NOT YET BUILT',46,60);
    ctx.textAlign='right';
    ctx.font='29px "Fancy-FreeFont1",sans-serif';
    ctx.fillText(entry.count+' 件展品',978,60);
    ctx.textAlign='left';ctx.fillRect(46,82,932,1.6);
    ctx.fillStyle=portal.open?'#4a3038':'#8d7f79';
    ctx.font='72px "Fancy-FreeFont1",serif';ctx.fillText(portal.name,46,172,920);
    if(portal.blurb){
      ctx.fillStyle=portal.open?'#8d6671':'#a2938d';
      ctx.font='29px "Fancy-FreeFont1",sans-serif';ctx.fillText(portal.blurb,48,222,916);
    }
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  },[portal.name,portal.blurb,portal.open,entry.count]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  const width=3.8, stand=.42+Math.max(0,arc-Math.sqrt(Math.max(0,arc*arc-width*width/4)));
  return <mesh raycast={()=>null}
    position={[portal.x+Math.sin(portal.yaw)*stand,y,portal.z+Math.cos(portal.yaw)*stand]}
    rotation={[0,portal.yaw,0]}>
    <planeGeometry args={[width,.93]}/>
    <meshBasicMaterial map={texture} toneMapped={false} side={T.DoubleSide}/>
  </mesh>;
}


// A sculpture on a plinth, standing in the gap between two arches. Pale stone
// rather than bronze: in this room the dark metal of the galleries would be
// the only black thing in sight.
function Standing({plinth,seed,figure}:{plinth:Plinth;seed:number;figure:boolean}){
  const geo=useMemo(ribbon,[]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  const stone=texture('marble-flat',marble,256,1);
  const {x,z,base,radius,height,turn}=plinth;
  return <group position={[x,base,z]} rotation={[0,turn+seed,0]}>
    <mesh position={[0,.07,0]} receiveShadow castShadow>
      <cylinderGeometry args={[radius+.1,radius+.14,.14,28]}/>
      <meshStandardMaterial color="#f3e2dd" roughness={.7}/></mesh>
    <mesh position={[0,height/2,0]} receiveShadow castShadow>
      <cylinderGeometry args={[radius,radius,height,28]}/>
      <meshStandardMaterial map={stone} color="#fbeeea" roughness={.52} envMapIntensity={1.2}/></mesh>
    <mesh position={[0,height+.06,0]} castShadow>
      <cylinderGeometry args={[radius+.1,radius+.06,.12,28]}/>
      <meshStandardMaterial color="#fdf5f1" roughness={.6}/></mesh>
    {/* The nearest piece is the largest: it is the one the eye lands on
        first and the one the frame crops. */}
    <mesh geometry={geo} position={[0,height+(figure?1.34:1.02),0]}
      rotation={[0,-.3+seed,figure?.1:-.12]} scale={figure?1.26:.8}
      castShadow receiveShadow>
      <meshStandardMaterial color="#fbf2ee" roughness={.34} metalness={.04}
        envMapIntensity={1.7} side={T.DoubleSide}/></mesh>
  </group>;
}

/** The curved bench: a flattened arc of bouclé standing on a brass foot. */
function CurvedBench({bench}:{bench:Bench}){
  const seat=useMemo(()=>new T.TorusGeometry(bench.radius,bench.width/2,14,48,2.2),[bench]);
  const foot=useMemo(()=>new T.TorusGeometry(bench.radius,.1,10,48,2.2),[bench]);
  useEffect(()=>()=>{seat.dispose();foot.dispose();},[seat,foot]);
  return <group position={[bench.x,bench.base,bench.z]} rotation={[0,bench.turn,0]}>
    <group rotation={[-Math.PI/2,0,0]}>
      <mesh geometry={seat} position={[0,0,bench.seat]} scale={[1,1,.52]} castShadow receiveShadow>
        <meshStandardMaterial color="#fbf1ea" roughness={.96}/></mesh>
      <mesh geometry={foot} position={[0,0,.06]} scale={[1,1,.6]} castShadow>
        <meshStandardMaterial color="#c9a46a" roughness={.34} metalness={.72}
          envMapIntensity={1.6}/></mesh>
    </group>
  </group>;
}

/**
 * The sun. A directional light aims at its `target`, and an unset target is
 * the scene's origin — which is three hundred metres from this room, so the
 * shadow camera framed empty space and the rotunda cast no shadows at all:
 * the sun went straight through the arcade and lit the insides of rooms it
 * should never have reached. The target has to be the room.
 */
function Sun({hall}:{hall:Hall}){
  const aim=useMemo(()=>{
    const o=new T.Object3D();o.position.set(hall.cx,1.2,hall.cz);return o;
  },[hall]);
  const light=useRef<T.DirectionalLight>(null);
  useEffect(()=>{if(light.current)light.current.target=aim;},[aim]);
  const reach=hall.radius+6;
  return <>
    <primitive object={aim}/>
    <directionalLight ref={light} position={[hall.cx+16,24,hall.cz+11]}
      intensity={1.5} color="#fff6ea" castShadow shadow-mapSize={[2048,2048]}
      shadow-camera-left={-reach} shadow-camera-right={reach}
      shadow-camera-top={reach} shadow-camera-bottom={-reach}
      shadow-camera-near={1} shadow-camera-far={70}
      shadow-normalBias={.04} shadow-bias={-.0004}/>
  </>;
}


export function Dreamscape({plan,layout,opening}:{plan:Building;layout:Layout;opening:Opening}){
  const rooms=layout.rooms, hall=plan.hall, doors=portals(rooms);
  const {collection}=useRegistry();
  // What each arch says about itself is read off the exhibition, so hanging a
  // work counts it at its entrance without anything being wired by hand.
  const entries=useMemo(()=>new Map(rooms.map(room=>
    [room.id,entranceFacts(layout,collection,room)] as const)),[rooms,layout,collection]);
  const bays=screens(rooms).map((s,i)=>({screen:s,portal:doors.find(p=>p.id===s.id)!,
    entry:entries.get(s.id)??{count:0}, tint:alcove[i%alcove.length]}));
  const stands=hallPlinths(rooms), walls=windowBays(rooms), bench=hallBench(rooms);
  return <>
    {/* Dawn in a marble room: bright, warm, and almost without shadow, which
        is the opposite of everything a gallery wants and the reason the two
        are never mounted at the same time. */}
    <color attach="background" args={['#eed3da']}/>
    <fogExp2 attach="fog" args={['#f0dade',.0040]}/>
    {/* Dawn, not noon. The first pass lit the stone as brightly as the sky and
        the whole rotunda clipped to one flat pink; the range has to be left
        for the arches to be read by. */}
    <hemisphereLight args={['#fdeee8','#f0d4cf',1.0]}/>
    <ambientLight intensity={.12} color="#fde8e0"/>
    {/* A second, weaker sun from the other side. With one the far half of the
        rotunda was lit only by the floor's bounce and went grey. */}
    {/* A weak fill from the far side so the shaded half is not dead. It casts
        nothing, so it needs no target. */}
    <directionalLight position={[hall.cx-18,20,hall.cz-14]} intensity={.34} color="#f6e4ee"/>
    <Sun hall={hall}/>
    <Sky hall={hall}/>
    <Floor hall={hall}/>
    {walls.map((w,i)=>fillerKind(i)==='window'
      ? <WindowBay key={'fill'+i} bay={w}/>
      : <BlindBay key={'fill'+i} bay={w}/>)}
    {bays.map(b=><Bay key={b.screen.id} {...b}/>)}
    {[...bays.map(b=>b.screen as ScreenSpec),...walls].map((b,i)=>
      <Loggia key={'loggia'+i} bay={b}/>)}
    {stands.map((p,i)=><Standing key={p.id} plinth={p} seed={i*1.4} figure={i===0}/>)}
    {/* Wisteria over the cornice of the two bays furthest to either side of
        the arrival view, which is where the reference hangs it: framing what
        you are looking at, not behind it and not behind you. */}
    {[...walls].sort((a,b)=>Math.abs(Math.abs(b.facing)-Math.PI*.5)
        -Math.abs(Math.abs(a.facing)-Math.PI*.5))
      .slice(0,2).map((w,i)=>({screen:w}))
      .map((b,i)=><Wisteria key={'vine'+i} seed={7+i*5}
      width={6} drop={4.2} strands={22}
      at={[b.screen.x+Math.sin(b.screen.facing)*1.2,
           b.screen.base+b.screen.height+.5,
           b.screen.z+Math.cos(b.screen.facing)*1.2]}/>)}
    <CurvedBench bench={bench}/>
    {/* What the visitor sees first: the collection itself, hanging over the
        dais in the middle of the room. Clicking a face opens that work. */}
    <ArtCube works={Object.values(collection)} opening={opening}
      centre={[hall.cx,hall.base+4.95,hall.cz]}/>
  </>;
}
