'use client';
// THE DREAMSCAPE. A rotunda of pale marble standing in a pastel sky: a ring of
// round arches, one bay for every museum or exhibition the visitor keeps, on a
// floor polished enough to hold the whole room upside down. This file is the
// whole world — its own background, air, light and materials, shared with
// nothing — because the galleries it leads to are white boxes, and a white box
// and a rotunda want opposite everything.
import {Suspense,useEffect,useMemo,useRef} from 'react';
import {useFrame,useLoader} from '@react-three/fiber';
import * as T from 'three';
import type {Vec3} from './collection';
import {apron,archApex,daisHeight,daisRadius,fillers,hallBench,hallCube,hallFacing,hallPlinths,hallReach,portalHeight,hallStair,portalWidth,portals,screenHeight,screens,stairClimb,storeyHeight,wallThickness,windowBays,type Bench,type Building,type Hall,type GalleryRoom,type Portal,type Screen} from './building';
import type {ScreenSpec} from './screen';
import {balustradeSection,benchSection,handrailSection,stairSection,sweptArc,type Section} from './sweep';
import {frameGeometry,gilt} from './frame';
import {useRegistry} from './Registry';
import {entranceFacts,type Layout} from './exhibition';
import {sharedSurface,sharedTexture,stoneGrain} from './surfaces';
import {Arcade,hallStone,stoneColor,useIridescence,type BayKind} from './Arcade';
import {ArtCube} from './ArtCube';
import {BlossomJar} from './Foliage';
import {ribbon} from './ribbon';
import {outline} from './plan';
import type {Opening} from './intro';

/** What an entrance tells the visitor before they walk through it. */
export interface Entry {count:number; cover?:string}

/** How far beyond the arch the land sits, and how big a piece of it. */
export const vistaDepth=34, vistaPlate:[number,number]=[44,30];
/**
 * The sky has to be outside everything, including the land seen through the
 * way out. It was `hall.radius + 30`, and on a racetrack `radius` is the
 * half-WIDTH: 44 m, while the land plate stands 56 m from the middle of the
 * room. The brightest thing in the building was behind the sky dome, which
 * is why the long view ended on a grey rectangle.
 */
const skyRadius=(hall:Hall)=>
  Math.hypot(hall.straight/2+hall.half+vistaDepth,vistaPlate[0]/2)+12;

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

/**
 * The floor: lilac marble in large slabs, as the design has it.
 *
 * It used to be a saturated rose with white veins scribbled across it at two
 * dozen per tile, which at this scale drew each vein six metres long and read
 * as scratches. The design's floor is paler, cooler and nearly plain — what
 * carries it is the polish and the light lying on it, not the stone's figure.
 */
function marble(ctx:CanvasRenderingContext2D,size:number){
  ctx.fillStyle='#d9cfe0';ctx.fillRect(0,0,size,size);
  const roll=dice(8821);
  for(let i=0;i<7;i++){
    ctx.beginPath();
    let x=roll()*size, y=roll()*size;
    ctx.moveTo(x,y);
    for(let step=0;step<26;step++){
      x+=(roll()-.35)*size/16;y+=(roll()-.5)*size/26;
      ctx.lineTo(x,y);
    }
    ctx.strokeStyle=i%3?'#f6eef444':'#cdbccb33';
    ctx.lineWidth=.6+roll()*1.6;ctx.stroke();
  }
  // The joints between slabs: one tile of this texture is one slab.
  ctx.strokeStyle='#cbb8c7aa';ctx.lineWidth=1.2;
  ctx.strokeRect(.6,.6,size-1.2,size-1.2);
  const g=ctx.createRadialGradient(size*.4,size*.32,0,size*.4,size*.32,size*.85);
  g.addColorStop(0,'#fff2ea70');g.addColorStop(1,'#fff2ea00');
  ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
}

/** Travertine, for the dais: warm cream, faintly bedded, no figure. */
function travertine(ctx:CanvasRenderingContext2D,size:number){
  ctx.fillStyle='#efe5d4';ctx.fillRect(0,0,size,size);
  const roll=dice(3307);
  for(let i=0;i<120;i++){
    const y=roll()*size, w=size*(.05+roll()*.3), x=roll()*size;
    ctx.fillStyle=roll()<.5?'#e6d9c4aa':'#f7efe0aa';
    ctx.fillRect(x,y,w,.6+roll()*1.4);
  }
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
/** The slab, about two metres, so one texture tile is one stone. */
const slabSize=2.1;
/**
 * The floor, cut to the room's own outline.
 *
 * It was a disc of `hall.radius` — which on a racetrack is the HALF-WIDTH.
 * It stopped eight metres short of each end, so a visit began with the
 * visitor standing past the edge of the stone they were walking on and the
 * ceremonial steps hanging over nothing. `inside()` knew the shape all
 * along; only the thing that drew it did not.
 */
function Floor({hall}:{hall:Hall}){
  // The slab and the skirt below it, both from `outline` so they cannot
  // disagree with each other or with the floor the walk stands on.
  const {face,skirt}=useMemo(()=>{
    const shape=new T.Shape();
    // Shape y maps to world -z under the -90 degree turn these take below,
    // which puts the face's normal up and the extrusion's depth upward too.
    outline(hall,apron).forEach(({x,z}:{x:number;z:number},i:number)=>
      i?shape.lineTo(x-hall.cx,-(z-hall.cz)):shape.moveTo(x-hall.cx,-(z-hall.cz)));
    shape.closePath();
    const face=new T.ShapeGeometry(shape);
    // ShapeGeometry's UVs are the shape's own coordinates, in metres, so
    // the slab size is a scale rather than a repeat count.
    const uv=face.attributes.uv as T.BufferAttribute;
    for(let i=0;i<uv.count;i++)
      uv.setXY(i,uv.getX(i)/slabSize,uv.getY(i)/slabSize);
    const skirt=new T.ExtrudeGeometry(shape,{depth:1.8,bevelEnabled:false});
    return {face,skirt};
  },[hall]);
  useEffect(()=>()=>{face.dispose();skirt.dispose();},[face,skirt]);
  const stone=sharedSurface('hall-floor',()=>({draw:marble,size:512,
    repeat:[1,1],relief:.5,gloss:[.05,.16],height:stoneGrain}));
  const cream=sharedSurface('travertine',()=>({draw:travertine,size:512,
    repeat:[6,6],relief:.5,gloss:[.5,.68]}));
  return <group position={[hall.cx,hall.base,hall.cz]}>
    {/* The slab the floor is the top of, so the rim is an edge and not a hole. */}
    <mesh geometry={skirt} position={[0,-1.8,0]} rotation={[-Math.PI/2,0,0]}
      raycast={()=>null}>
      <meshStandardMaterial color="#e7cdd4" roughness={.72} side={T.DoubleSide}/>
    </mesh>
    {/* Opaque, and polished rather than see-through. It used to be half
        transparent with flat stand-ins for the arcade mirrored beneath it,
        which read as pale slabs standing on the floor rather than as
        reflections — and let the sky through besides. A glossy surface with
        the room's own light on it is both more legible and more honest. */}
    <mesh geometry={face} position={[0,.003,0]} rotation={[-Math.PI/2,0,0]}
      receiveShadow>
      <meshStandardMaterial map={stone.map} normalMap={stone.normalMap}
        normalScale={new T.Vector2(.34,.34)} roughnessMap={stone.roughnessMap}
        metalness={.22} envMapIntensity={1.5}/>
    </mesh>
    {/* THE DAIS. A low disc of the same marble standing under whatever hangs
        over the middle of the room. 16 cm high, which is under the step the
        walk test allows, so it can be walked straight onto and needs no
        collision of its own. */}
    {/* No inlay. The earlier design had a band of cream stone round the
        dais; in all five views of this one the floor is a single quiet
        sheet of lavender, and the band read as a halo under the cube. */}
    {/* THE DAIS. One low drum of cream travertine, as the design has it:
        plain stone, no steps and no rings scribed on it. It is taller than
        the step the walk will take, and nothing is meant to stand on it, so
        it is solid — `daisHeight` is the one number both this and the thing
        the visitor bumps into are built from. */}
    <mesh position={[0,daisHeight/2,0]} receiveShadow castShadow>
      <cylinderGeometry args={[daisRadius,daisRadius+.05,daisHeight,64]}/>
      <meshStandardMaterial map={cream.map} normalMap={cream.normalMap}
        normalScale={new T.Vector2(.4,.4)} roughnessMap={cream.roughnessMap}
        metalness={.02} envMapIntensity={.85}/>
    </mesh>
  </group>;
}

// ------------------------------------------------------------------- arcade

/**
 * The fittings of one gallery bay. The stonework is no longer here — the
 * arcade is one modelled module repeated round the ring by `Arcade` — so what
 * is left is everything that differs from bay to bay: what a click lands on,
 * the room glimpsed through the arch, the cover picture and the sign.
 */
function Bay({screen,portal,entry,tint,art}:{
  screen:Screen;portal:Portal;entry:Entry;tint:string;art:string[];
}){
  // The point of the arch. There is no springing line to add a rise to any
  // more: the design's arch is one curve from the floor to its apex.
  const archTop=archApex;
  return <group>
    {screen.open&&<>
      {/* What a click lands on. An arch is an opening, not a surface, so it
          needs something in it to be hit: a pane across the doorway that is
          drawn as nothing and raycast as the portal. */}
      <mesh userData={{portal:portal.id}} rotation={[0,portal.yaw,0]}
        position={[portal.x,portal.base+archTop*.45,portal.z]}>
        <planeGeometry args={[portal.width,archTop*.9]}/>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={T.DoubleSide}/>
      </mesh>
      {/* The room beyond. Not a tinted plane but a real recess with a floor,
          two returns and a far wall: through an arch you see the corner of
          somewhere, and it moves as you move. Nothing in it has collision,
          because walking into the arch travels you to the gallery long before
          you could reach the back of it. */}
      <Recess portal={portal} tint={tint} entry={entry} art={art}/>
    </>}
    <Sign portal={portal} entry={entry} arc={screen.radius} y={portal.base+archTop+.56}/>
  </group>;
}

/** Which way the room is, from the middle of a bay's face. */
function inward(bay:ScreenSpec){
  return [Math.sin(bay.facing),Math.cos(bay.facing)] as const;
}

// A blind arch needs nothing here: the module carries the recess cut into
// the stone, and with the room closed the light inside it is the room's own
// bounce. It used to want a lamp of its own because the hall was open to the
// sky and the niche was the only place with no light in it at all.

/** Beyond a vista arch: dawn over distant hills, as in the design's one
    opening to the outside. Painted rather than modelled — it is forty metres
    away and nothing is ever walked to. */
function useOutside(){
  return sharedTexture('outside',(ctx,size)=>{
    const g=ctx.createLinearGradient(0,0,0,size);
    g.addColorStop(0,'#b9cdf0');g.addColorStop(.3,'#d8cdee');
    g.addColorStop(.56,'#f3cfdc');g.addColorStop(.74,'#fadcc8');
    g.addColorStop(1,'#f7e6d8');
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
    const roll=dice(5501);
    // Clouds, then three ranges of hills fading into the haze.
    for(let i=0;i<22;i++){
      const x=roll()*size, y=roll()*size*.42, r=size*(.03+roll()*.07);
      const c=ctx.createRadialGradient(x,y,0,x,y,r);
      c.addColorStop(0,'#fff6ef88');c.addColorStop(1,'#fff6ef00');
      ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    }
    const ridge=['#c3b6dc','#a99cc8','#8f85b4'];
    for(let band=0;band<3;band++){
      ctx.fillStyle=ridge[band];
      ctx.beginPath();
      const base=size*(.62+band*.09);
      ctx.moveTo(0,size);
      for(let x=0;x<=size;x+=size/48){
        const h=Math.sin(x/size*5.1+band*2.3)*size*.055
          +Math.sin(x/size*13+band)*size*.022;
        ctx.lineTo(x,base-h);
      }
      ctx.lineTo(size,size);ctx.closePath();ctx.fill();
    }
  },512,[1,1]);
}

/**
 * The one arch in the design that opens to the outside, with a flight of
 * shallow steps in it and the hills beyond. It is the strongest depth cue in
 * the reference and the only daylight the ground floor gets.
 */
function Vista({bay}:{bay:ScreenSpec}){
  const far=useOutside();
  const [nx,nz]=inward(bay);
  const out=(d:number):Vec3=>[bay.x-nx*d,bay.base,bay.z-nz*d];
  // The ceremonial flight. This is the one thing in the hall with forty-five
  // metres of room behind it — the far end's apex, dead ahead from the
  // moment a visit begins — and it was three boxes a metre deep. A flight
  // that short reads as a kerb; what makes steps ceremonial is that they are
  // wider than the door they serve and they splay as they come down, so the
  // bottom one is the widest thing in the picture.
  const treads=7, rise=.21, tread=.82;
  return <group>
    {[...Array(treads).keys()].map(i=>{
      const out=1.3+i*tread, top=(i+1)*rise;
      return <mesh key={i} position={[bay.x-nx*out,bay.base+top/2,bay.z-nz*out]}
        rotation={[0,bay.facing,0]} receiveShadow castShadow>
        {/* Widest at the foot, narrowing to the width of the opening. */}
        <boxGeometry args={[portalWidth+5.6-i*.62,top,tread]}/>
        <meshStandardMaterial color="#efe3d6" roughness={.82}/></mesh>;
    })}
    {/* The terrace they climb to, and the two piers that frame it. The land
        beyond is a flat plate thirty metres back; without something solid
        between the arch and it, the view out has no depth, only brightness. */}
    <mesh position={[bay.x-nx*(1.3+treads*tread+3.2),bay.base+treads*rise-.1,
      bay.z-nz*(1.3+treads*tread+3.2)]} rotation={[0,bay.facing,0]} receiveShadow>
      <boxGeometry args={[portalWidth+7.4,.2,6.6]}/>
      <meshStandardMaterial color="#eadfd0" roughness={.84}/></mesh>
    {[-1,1].map(side=>{
      const across=(portalWidth/2+1.9)*side, out=1.3+treads*tread+1.4;
      return <mesh key={side} castShadow receiveShadow
        position={[bay.x-nx*out-nz*across,bay.base+treads*rise+1.9,
          bay.z-nz*out+nx*across]}>
        <cylinderGeometry args={[.52,.58,3.8,20]}/>
        <meshStandardMaterial color="#f1e6d9" roughness={.76}/></mesh>;
    })}
    {/* The land, well back and unlit: it is the brightest thing in the room
        and everything in the arch is read against it. */}
    <mesh position={out(vistaDepth)} rotation={[0,bay.facing,0]} raycast={()=>null}>
      <planeGeometry args={vistaPlate}/>
      <meshBasicMaterial map={far}/></mesh>
    <pointLight position={[bay.x-nx*2.2,bay.base+portalHeight*.8,bay.z-nz*2.2]}
      intensity={26} distance={20} decay={1.6} color="#fff0dd"/>
  </group>;
}

/**
 * What is behind an arch: a barrel-vaulted gallery running away from the
 * room, in its own colour, with pictures down both walls and another arch at
 * the far end.
 *
 * It used to be a five-metre box of flat planes, which from the hall read as
 * a coloured card stood behind the opening. In all three of the design's
 * views the arches are the deepest thing in the picture — you see a vault,
 * then frames in perspective, then a further opening — and that recession is
 * most of what makes the rotunda feel like a building rather than a drum.
 *
 * Nothing in here has collision: walking into the arch travels the visitor
 * to the gallery long before they could reach the back of it.
 */
function Recess({portal,tint,entry,figure,art=[]}:{
  portal:{x:number;z:number;base:number;yaw:number;width:number};
  tint:string;entry?:Entry;
  /** A piece standing in the middle of it, as the design has in one room. */
  figure?:boolean;
  /** Pictures for its walls — the visitor's own, not blue rectangles. */
  art?:string[];
}){
  const deep=13, wide=portal.width+1.8, spring=portalHeight;
  const nx=Math.sin(portal.yaw), nz=Math.cos(portal.yaw);
  // Local axes: -n goes into the recess, and the cross axis runs along the wall.
  const into=(d:number,across=0):Vec3=>[
    portal.x-nx*d+nz*across, 0, portal.z-nz*d-nx*across];
  // The recess lights itself. Eleven of these rooms once carried a point
  // light each, and in a forward renderer every one of them is added to the
  // shader of every lit surface in the hall — eleven lights to brighten
  // eleven small rooms made the whole scene cost several times more to draw.
  // A faint emission on their own walls says the same thing for nothing.
  const beyond=useMemo(()=>new T.ShapeGeometry(archShape(wide*.19,2.3),20),[wide]);
  useEffect(()=>()=>beyond.dispose(),[beyond]);
  const plaster=(dim=1,glow=0)=>
    <meshStandardMaterial color={tint} roughness={.95} side={T.DoubleSide}
      envMapIntensity={dim} emissive={tint} emissiveIntensity={glow}/>;

  return <group>
    {/* Floor: the hall's marble, in shadow. */}
    <mesh position={[into(deep/2)[0],portal.base+.02,into(deep/2)[2]]}
      rotation={[-Math.PI/2,0,0]} raycast={()=>null} receiveShadow>
      <planeGeometry args={[wide,deep]}/>
      <meshStandardMaterial color="#c7a6b1" roughness={.5} metalness={.16}
        envMapIntensity={.5}/>
    </mesh>
    {/* The two side walls, up to the springing of the vault. */}
    {[-1,1].map(e=>
      <mesh key={'w'+e} position={[into(deep/2,e*wide/2)[0],portal.base+spring/2,
        into(deep/2,e*wide/2)[2]]} rotation={[0,portal.yaw+Math.PI/2,0]}
        raycast={()=>null} receiveShadow>
        <planeGeometry args={[deep,spring]}/>{plaster(.8,.1)}
      </mesh>)}
    {/* The barrel vault over it, which is the shape the eye reads first. */}
    <mesh position={[into(deep/2)[0],portal.base+spring,into(deep/2)[2]]}
      rotation={[0,portal.yaw,Math.PI/2]} raycast={()=>null} receiveShadow>
      <cylinderGeometry args={[wide/2,wide/2,deep,24,1,true,0,Math.PI]}/>
      {plaster(.6,.16)}
    </mesh>
    {/* The far end: a wall with a further arch cut into it, so the room is
        not a dead end but a corner of somewhere larger. */}
    <mesh position={[into(deep)[0],portal.base+(spring+wide/2)/2,into(deep)[2]]}
      rotation={[0,portal.yaw,0]} raycast={()=>null} receiveShadow>
      <planeGeometry args={[wide,spring+wide/2]}/>{plaster(.5,.22)}
    </mesh>
    {/* …and an arch cut in it, with daylight in whatever is past that. A
        plain white rectangle here read as a sheet of paper taped to the
        back wall; the design's rooms always open into another one. */}
    <mesh geometry={beyond}
      position={[into(deep-.06)[0],portal.base,into(deep-.06)[2]]}
      rotation={[0,portal.yaw,0]} raycast={()=>null}>
      <meshBasicMaterial color="#f7ece9"/>
    </mesh>
    <mesh position={[into(deep+2.6)[0],portal.base+2.4,into(deep+2.6)[2]]}
      rotation={[0,portal.yaw,0]} raycast={()=>null}>
      <planeGeometry args={[wide,6]}/>
      <meshBasicMaterial color="#efdfe0"/>
    </mesh>

    {/* Pictures down both walls, receding. Gilt frames at this distance are
        two boxes; what matters is the rhythm, not the moulding. */}
    {[-1,1].flatMap((e,side)=>[[.34,1.9,1.35],[.64,1.3,1.6]].map(([f,pw,ph],k)=>{
      const at=into(deep*f,e*(wide/2-.08));
      return <group key={'p'+e+f} position={[at[0],portal.base+2.5,at[2]]}
        rotation={[0,portal.yaw+(e>0?-Math.PI/2:Math.PI/2),0]}>
        <mesh geometry={frameGeometry(pw,ph)} castShadow>
          <meshStandardMaterial {...gilt}/></mesh>
        <Hung url={art[(side*2+k)%Math.max(1,art.length)]} w={pw} h={ph}/>
      </group>;
    }))}

    {/* A piece standing in the room, as the design has through one of its
        three arches. It is the only thing in these recesses that moves, and
        it is what stops them reading as painted backdrops. */}
    {figure&&<Standing at={into(deep*.62)} base={portal.base}/>}

    {/* The work this entrance is advertising, hung where the arch frames it. */}
    {entry?.cover&&<FarPicture url={entry.cover} at={into(deep*.5,wide/2-.12)}
      yaw={portal.yaw-Math.PI/2} y={portal.base+2.6}/>}

    {/* Daylight from a clerestory the visitor never sees, falling down the
        length of the vault. A spot light here aimed itself at the scene's
        origin — three hundred metres away — and swept its beam across the
        rotunda floor; a point light needs no target. */}

  </group>;
}

function FarPicture({url,at,yaw,y}:{url:string;at:Vec3;yaw:number;y:number}){
  const tex=useLoader(T.TextureLoader,url);
  const image=tex.image as {width:number;height:number};
  const aspect=image?image.width/image.height:1.4;
  const h=Math.min(1.9,2.2/Math.max(aspect,.7)), w=h*aspect;
  useEffect(()=>{tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;},[tex]);
  return <group position={[at[0],y,at[2]]} rotation={[0,yaw,0]}>
    <mesh geometry={frameGeometry(w,h,.13,.1)} castShadow>
      <meshStandardMaterial {...gilt}/></mesh>
    <mesh position={[0,0,.008]}><planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={tex}/></mesh>
  </group>;
}

// The cover: the first work behind this arch that has a picture, hung in a
// gilt frame on the pier beside the opening.
function Sign({portal,entry,y,arc}:{portal:Portal;entry:Entry;y:number;arc:number}){
  const texture=useMemo(()=>{
    // Lettering on the plaster, not a card hung on it. There are no signs
    // anywhere in the design; a white panel over every arch was the one
    // thing in the room that looked printed. Leaving the ground transparent
    // and cutting the text into the wall's own colour keeps the wayfinding
    // without putting a notice board in a marble rotunda. Traditional
    // Chinese throughout, as the rest of the interface is.
    const c=document.createElement('canvas');c.width=1400;c.height=320;
    const ctx=c.getContext('2d')!;
    ctx.textAlign='center';
    ctx.fillStyle=portal.open?'#7f4d5c':'#9b8a85';
    ctx.font='38px "Fancy-FreeFont1",sans-serif';
    ctx.fillText(portal.open?'入口':'尚未建置',700,54);
    ctx.fillStyle=portal.open?'#3a1f28':'#746762';
    ctx.font='138px "Fancy-FreeFont1",serif';ctx.fillText(portal.name,700,190,1280);
    ctx.fillStyle=portal.open?'#7f4d5c':'#9b8a85';
    ctx.font='38px "Fancy-FreeFont1",sans-serif';
    ctx.fillText(portal.blurb
      ? portal.blurb+'　·　'+entry.count+' 件展品'
      : entry.count+' 件展品',700,262,1280);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  },[portal.name,portal.blurb,portal.open,entry.count]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  const width=4.6, stand=.06+Math.max(0,arc-Math.sqrt(Math.max(0,arc*arc-width*width/4)));
  return <mesh raycast={()=>null}
    position={[portal.x+Math.sin(portal.yaw)*stand,y,portal.z+Math.cos(portal.yaw)*stand]}
    rotation={[0,portal.yaw,0]}>
    <planeGeometry args={[width,width*320/1400]}/>
    <meshBasicMaterial map={texture} transparent depthWrite={false}
      toneMapped={false} side={T.DoubleSide}/>
  </mesh>;
}


/** A round-arched opening: upright jambs to the springing, a half-round over. */
function archShape(half:number,spring:number){
  const s=new T.Shape();
  s.moveTo(-half,0);s.lineTo(-half,spring);
  s.absarc(0,spring,half,Math.PI,0,true);
  s.lineTo(half,0);s.closePath();
  return s;
}

/** What is inside a frame: one of the visitor's works, or bare canvas. */
function Hung({url,w,h}:{url?:string;w:number;h:number}){
  if(!url)return <mesh><planeGeometry args={[w,h]}/>
    <meshStandardMaterial color="#e8ddd2" roughness={.95}/></mesh>;
  return <Suspense fallback={null}><Canvas2D url={url} w={w} h={h}/></Suspense>;
}
function Canvas2D({url,w,h}:{url:string;w:number;h:number}){
  const tex=useLoader(T.TextureLoader,url);
  useEffect(()=>{tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;},[tex]);
  // Tone mapped, unlike the same picture hung in a gallery. Up close a work
  // should show its own colour whatever the exposure; thirteen metres down a
  // dim recess it must sit in the room's light with everything else. Left
  // unmapped, one small canvas stayed at full brightness while the room
  // around it was pulled down, and the bloom turned it into a white blot in
  // the middle of the hall.
  return <mesh><planeGeometry args={[w,h]}/>
    <meshBasicMaterial map={tex}/></mesh>;
}

/**
 * The flight up to the balcony: the design's sweeping curve, with the
 * iridescent balustrade and its brass rail following the same arc.
 *
 * All three come out of one `sweptArc` with different sections, so they
 * cannot drift apart. The sweep puts the middle of the arc on its own
 * origin, so the group is stood at the middle of the hall, turned to the
 * bearing of the flight's midpoint, and pushed back out by the radius.
 */
function stairPart(stair:ReturnType<typeof hallStair>,section:Section){
  const {position,index}=sweptArc(stair.radius,stair.span,section,
    {steps:72,round:0,rise:stair.rise,climb:t=>stairClimb(t,stair.foot)});
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(position,3));
  g.setIndex(new T.BufferAttribute(index,1));
  g.computeVertexNormals();
  return g;
}
function Stair({stair}:{stair:ReturnType<typeof hallStair>}){
  const parts=useMemo(()=>({
    flight:stairPart(stair,stairSection),
    rail:stairPart(stair,balustradeSection),
    grip:stairPart(stair,handrailSection),
  }),[stair]);
  // The landing is a ring segment. three draws one anticlockwise from its
  // zero angle, which in this scene's convention — bearings measured as
  // atan2(x, z) — puts zero at +z and runs the other way, hence the turn.
  const landing=useMemo(()=>new T.RingGeometry(stair.landing.inner,
    stair.landing.outer,24,1,
    Math.PI/2-stair.landing.from-stair.landing.span,stair.landing.span),[stair]);
  useEffect(()=>()=>{
    Object.values(parts).forEach(g=>g.dispose());landing.dispose();
  },[parts,landing]);
  const stone=hallStone(), pearl=useIridescence();
  const plaster=(scale=.3)=>
    <meshStandardMaterial map={stone.map} color={stoneColor}
      normalMap={stone.normalMap} normalScale={new T.Vector2(scale,scale)}
      roughnessMap={stone.roughnessMap} side={T.DoubleSide}/>;

  return <group position={[stair.cx,stair.base,stair.cz]}>
    {/* The flight. `sweptArc` puts the middle of the arc on its own origin,
        so this is turned to that bearing and pushed back out by the radius. */}
    <group rotation={[0,stair.from+stair.span/2,0]}>
      <group position={[0,0,stair.radius]}>
        <mesh geometry={parts.flight} castShadow receiveShadow>{plaster()}</mesh>
        <mesh geometry={parts.rail} castShadow>
          <meshStandardMaterial map={pearl} transparent opacity={.5} roughness={.1}
            metalness={.25} envMapIntensity={2.2} side={T.DoubleSide}/>
        </mesh>
        <mesh geometry={parts.grip} castShadow>
          <meshStandardMaterial color="#c6a059" roughness={.28} metalness={.85}
            envMapIntensity={1.8} side={T.DoubleSide}/>
        </mesh>
      </group>
    </group>
    {/* The landing it arrives on, drawn from the same numbers `ground()`
        stands the visitor on. */}
    <mesh geometry={landing} position={[0,stair.rise,0]}
      rotation={[-Math.PI/2,0,0]} receiveShadow>{plaster(.2)}</mesh>
  </group>;
}

/** A piece on a plinth, seen through an arch. */
function Standing({at,base}:{at:Vec3;base:number}){
  const geometry=useMemo(ribbon,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const spin=useRef<T.Mesh>(null);
  useFrame((_,delta)=>{if(spin.current)spin.current.rotation.y+=delta*.12;});
  return <group position={[at[0],base,at[2]]}>
    <mesh position={[0,.52,0]} castShadow receiveShadow>
      <cylinderGeometry args={[.46,.5,1.04,24]}/>
      <meshStandardMaterial color="#f2e7dc" roughness={.72} envMapIntensity={.9}/>
    </mesh>
    <mesh ref={spin} geometry={geometry} position={[0,1.9,0]} scale={.95} castShadow>
      <meshStandardMaterial color="#f6efe6" roughness={.38} metalness={.05}
        envMapIntensity={1.4} side={T.DoubleSide}/>
    </mesh>
  </group>;
}

/** Bouclé: a close loop pile, which is a fabric made of its own bumps. */
function boucle(ctx:CanvasRenderingContext2D,size:number){
  ctx.fillStyle='#f8efe4';ctx.fillRect(0,0,size,size);
  const roll=dice(2281);
  for(let i=0;i<size*14;i++){
    const x=roll()*size, y=roll()*size, r=.8+roll()*1.9;
    const g=ctx.createRadialGradient(x-r*.3,y-r*.3,0,x,y,r);
    const light=roll()<.5;
    g.addColorStop(0,light?'#fffaf3':'#e3d3c4');
    g.addColorStop(1,light?'#f3e8dd00':'#d9c8b800');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
}

/**
 * The curved bench. The seat is `benchSection` swept along its arc — see
 * `sweep.ts`, which is where the geometry and its tests live.
 */
function CurvedBench({bench}:{bench:Bench}){
  const seat=useMemo(()=>{
    const {position,index}=sweptArc(bench.radius,2.2,benchSection);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(position,3));
    g.setIndex(new T.BufferAttribute(index,1));
    g.computeVertexNormals();
    return g;
  },[bench]);
  useEffect(()=>()=>seat.dispose(),[seat]);
  // Relief at 1.5 over a field of close bumps scattered almost everything
  // the bench was given, and at .9–.98 roughness it caught no reflection to
  // make up for it: cream upholstery came out the colour of wet cardboard.
  // Bouclé is matte, not black.
  const cloth=sharedSurface('boucle',()=>({draw:boucle,size:256,repeat:[1,1],
    relief:.55,gloss:[.70,.84]}));
  return <group position={[bench.x,bench.base,bench.z]} rotation={[0,bench.turn,0]}>
    <mesh name="bench" geometry={seat} castShadow receiveShadow>
      <meshStandardMaterial map={cloth.map} normalMap={cloth.normalMap}
        normalScale={new T.Vector2(.4,.4)} roughnessMap={cloth.roughnessMap}
        envMapIntensity={1.15} side={T.DoubleSide}/>
    </mesh>
  </group>;
}

/**
 * The sun. A directional light aims at its `target`, and an unset target is
 * the scene's origin — which is three hundred metres from this room, so the
 * shadow camera framed empty space and the rotunda cast no shadows at all:
 * the sun went straight through the arcade and lit the insides of rooms it
 * should never have reached. The target has to be the room.
 */
function Sun({hall,rooms}:{hall:Hall;rooms:GalleryRoom[]}){
  // Low, and from outside: the room is closed now, so the only way in is the
  // clerestory, and that is the whole point — the long bars of window light
  // lying across the floor and up the far wall are the first thing the eye
  // finds in all three of the design's views. A sun overhead is blocked by
  // the dome and lights nothing.
  // Where the sun stands is derived from where the visit begins, not written
  // down: it comes over the visitor's right shoulder-forward, so its light
  // rakes across the arrival view and the shadows run toward the camera. A
  // sun behind the viewer throws every shadow away from them, where the thing
  // casting it hides it — which is why the floor read as evenly lit.
  const face=hallFacing(rooms);
  const from=face+2.3, out=hall.radius+20;
  const aim=useMemo(()=>{
    const o=new T.Object3D();
    o.position.set(hall.cx+Math.sin(face)*2.5,0,hall.cz+Math.cos(face)*2.5);
    return o;
  },[hall,face]);
  const light=useRef<T.DirectionalLight>(null);
  useEffect(()=>{if(light.current)light.current.target=aim;},[aim]);
  // Tight to the building, because the thing this light is here to draw is
  // the clerestory's glazing bars lying across the floor — and they are
  // 8.5 cm wide. A frustum 79 m across spends 3.9 cm of wall on each of its
  // 2048 texels, so a bar is two texels, and a 5 cm normal bias then erases
  // it. From a 22° sun the rotunda's silhouette is about 32 m each way, so
  // this is as wide as it needs to be and no wider.
  const reach=hall.radius+2;
  return <>
    <primitive object={aim}/>
    <directionalLight ref={light}
      position={[hall.cx+Math.sin(from)*out,19,hall.cz+Math.cos(from)*out]}
      intensity={2.3} color="#fff2e2" castShadow shadow-mapSize={[2048,2048]}
      shadow-camera-left={-reach} shadow-camera-right={reach}
      shadow-camera-top={reach} shadow-camera-bottom={-reach}
      shadow-camera-near={1} shadow-camera-far={110}
      shadow-normalBias={.018} shadow-bias={-.00025}/>
  </>;
}


export function Dreamscape({plan,layout,opening}:{plan:Building;layout:Layout;opening:Opening}){
  const rooms=layout.rooms, hall=plan.hall, doors=portals(rooms);
  const cube=hallCube(rooms);
  const {collection}=useRegistry();
  // What each arch says about itself is read off the exhibition, so hanging a
  // work counts it at its entrance without anything being wired by hand.
  const entries=useMemo(()=>new Map(rooms.map(room=>
    [room.id,entranceFacts(layout,collection,room)] as const)),[rooms,layout,collection]);
  const bays=screens(rooms).map((s,i)=>({screen:s,portal:doors.find(p=>p.id===s.id)!,
    entry:entries.get(s.id)??{count:0}, tint:alcove[i%alcove.length]}));
  const stands=hallPlinths(rooms), bench=hallBench(rooms);
  // What hangs on the walls of the rooms glimpsed through the arches: the
  // visitor's own collection, a different handful per bay. Derived rather
  // than chosen, so a museum of two works and one of two hundred both look
  // inhabited through every arch.
  const pictures=useMemo(()=>Object.values(collection)
    .map(w=>w.image).filter((u):u is string=>!!u),[collection]);
  const artFor=(i:number)=>pictures.length
    ? [0,1,2,3].map(k=>pictures[(i*3+k)%pictures.length]) : [];
  // The whole ring as one list, so the stonework, the lights inside the
  // niches and the glazing are all placed from the same places rather than
  // from three separate loops that could disagree about what stands where.
  // A place in the ring is a module and a role: the stonework only knows
  // whether the arch goes through, and what is behind it is fittings.
  type Role='gallery'|'niche'|'vista'|'alcove'|'window'|'blind';
  const ring=useMemo(()=>[
    ...screens(rooms).map(s=>({role:(s.open?'gallery':'niche') as Role,
      bay:s as ScreenSpec})),
    // What stands in every bay a gallery did not take, decided in one place
    // so the arcade and the balcony cannot disagree about which flank is
    // glass — and so the way out lands on the axis rather than wherever the
    // arithmetic put it.
    ...fillers(rooms).map(f=>({role:f.role as Role, bay:f.bay})),
  ],[rooms]);
  const reach=hallReach(rooms);
  return <>
    {/* Dawn in a marble room: bright, warm, and almost without shadow, which
        is the opposite of everything a gallery wants and the reason the two
        are never mounted at the same time. */}
    <color attach="background" args={['#eed3da']}/>
    <fogExp2 attach="fog" args={['#f0dade',.0040]}/>
    {/* Dawn, not noon. The first pass lit the stone as brightly as the sky and
        the whole rotunda clipped to one flat pink; the range has to be left
        for the arches to be read by. */}
    {/* A closed room keeps everything it is given: the same lights that were
        a dawn sky over an open rotunda blew the whole hall to white once the
        dome went on. */}
    {/* Mostly indirect, because the design's renders are: the light in them
        has bounced before it arrives, which is what puts soft shade in every
        corner. It is also the only way the baked occlusion can be seen at
        all — three's `aoMap` modulates ambient, hemisphere and environment
        and leaves direct light alone, so under a strong sun a perfect bake
        changes nothing. */}
    {/* The design's hall is BRIGHT. Its depth comes from light that has
        bounced, not from an absence of fill — and that is now baked into
        every module as occlusion and indirect, so the fill can go back up
        where it belongs. Cutting it to a thirtieth to make the window bars
        read was paying for one feature with the whole room. */}
    <hemisphereLight args={['#fff2e6','#f2d8d0',.85]}/>
    <ambientLight intensity={.11} color="#fde8e0"/>
    {/* A second, weaker sun from the other side. With one the far half of the
        rotunda was lit only by the floor's bounce and went grey. */}
    {/* A weak fill from the far side so the shaded half is not dead. It casts
        nothing, so it needs no target. */}
    <directionalLight position={[hall.cx-18,20,hall.cz-14]} intensity={.3} color="#f6e4ee"/>
    <Sun hall={hall} rooms={rooms}/>
    {/* The oculus. With the dome closed this is the room's only light from
        above, and it is what keeps the middle of the floor brighter than
        the edges — which is how a rotunda reads. */}
    <pointLight position={[hall.cx,hall.base+screenHeight+storeyHeight+6.4,hall.cz]}
      intensity={105} distance={70} decay={1.3} color="#fff4e4"/>
    <Sky hall={hall}/>
    <Floor hall={hall}/>
    {/* The arcade. Each bay carries its own place and curvature rather
        than a bearing: the hall is a racetrack, and the bays on its straight
        flanks are not on any circle. */}
    <Arcade at={[0,hall.base,0]} thickness={wallThickness}
      storey={screenHeight} crown={screenHeight+storeyHeight}
      places={ring.map(({role,bay})=>({
        // `niche` is a gallery that exists but is not built yet; `blind` is
        // a bay with nothing behind it at all, which is what the bays the
        // stair climbs across have to be. Both are drawn as solid wall.
        kind:(role==='niche'||role==='blind'?'blind'
          :role==='window'?'glazed':'open') as BayKind,
        x:bay.x,z:bay.z,facing:bay.facing,curve:bay.radius}))}/>
    {ring.map(({role,bay},i)=>role==='vista'
      ? <Vista key={'v'+i} bay={bay}/>
      : role==='alcove'
      ? <Recess key={'a'+i} tint={alcove[(i+2)%alcove.length]} figure={i%4===2}
          art={artFor(i+5)}
          portal={{x:bay.x,z:bay.z,base:bay.base,yaw:bay.facing,width:portalWidth}}/>
      : null)}
    {bays.map((b,i)=><Bay key={b.screen.id} {...b} art={artFor(i)}/>)}
    {/* Jars of blossom, where the plinths used to stand. Three drums of
        marble each carrying the same abstract piece is not in any of the
        design's three views — the hall floor there holds the dais, a curved
        bench and two jars, and nothing else. The sculptures also stood
        exactly where the arcade needed to be seen. */}
    {stands.slice(0,2).map((p,i)=>
      <BlossomJar key={p.id} seed={5+i*4} height={i===0?3.5:2.5}
        at={[p.x,p.base,p.z]}/>)}
    {/* No wisteria. It framed the view nicely, but it is not in the design:
        what hangs over these arches in all three views is nothing, and the
        blossom is outside the clerestory and in jars on the floor. */}
    <Stair stair={hallStair(rooms)}/>
    <CurvedBench bench={bench}/>
    {/* What the visitor sees first: the collection itself, hanging over the
        dais in the middle of the room. Clicking a face opens that work. */}
    <ArtCube works={Object.values(collection)} opening={opening}
      size={cube.size} tilt={cube.tilt} centre={[cube.x,cube.y,cube.z]}/>
  </>;
}
