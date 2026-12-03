'use client';
// THE DREAMSCAPE. The hall is its own world and this file is all of it: its own
// background, its own air, its own light and its own materials. Nothing here is
// shared with the galleries, which is the point — a white box and a void want
// opposite everything, and the previous version failed because the hall was a
// child of the old stone wing and inherited its cream sky, its brown fog and
// its daylight. There is no daylight here. The only light in the hall comes out
// of the doorways, and the floor is dark enough to carry their reflection.
import {useMemo,useEffect,useRef} from 'react';
import {useFrame,useLoader} from '@react-three/fiber';
import * as T from 'three';
import {isFlat,type Vec3} from './collection';
import {portals,screens,type Building,type Hall,type Portal,type Screen} from './building';
import {openingHalf,screenFace,screenSegments} from './screen';
import {useRegistry} from './Registry';
import {entranceFacts,type Layout} from './exhibition';

/** What an entrance tells the visitor before they walk through it. */
export interface Entry {count:number; cover?:string}

// How far out the void closes. Inside the camera's far plane from any point on
// the deck, so the horizon is never clipped into a hard circle.
const voidRadius=(hall:Hall)=>hall.radius+26;

function useGradient(stops:[number,string][]){
  const key=stops.map(s=>s.join(':')).join('|');
  const tex=useMemo(()=>{
    const c=document.createElement('canvas');c.width=4;c.height=512;
    const ctx=c.getContext('2d')!,g=ctx.createLinearGradient(0,0,0,512);
    for(const [at,color] of stops)g.addColorStop(at,color);
    ctx.fillStyle=g;ctx.fillRect(0,0,4,512);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[key]);
  useEffect(()=>()=>tex.dispose(),[tex]);
  return tex;
}

// The sky, such as it is: cold and almost black overhead, a thin cool band
// where a horizon would be, and black again below. Unlit and unfogged, so it
// is the one thing in the hall that never dissolves — everything else fades
// into it. This band is what gives the deck an edge without a wall.
function Void({hall}:{hall:Hall}){
  const sky=useGradient([[0,'#01020a'],[.34,'#070b1b'],[.5,'#2d3c5c'],[.58,'#0a0d19'],[1,'#000003']]);
  return <mesh position={[hall.cx,5,hall.cz]} raycast={()=>null}>
    <sphereGeometry args={[voidRadius(hall),56,32]}/>
    <meshBasicMaterial map={sky} side={T.BackSide} fog={false} toneMapped={false}/>
  </mesh>;
}

// Motes hanging in the air over the deck and well above it, turning slowly as
// one body. Nothing in a void reads as distance until something small is
// floating in front of it.
function Dust({hall}:{hall:Hall}){
  const group=useRef<T.Points>(null);
  const geometry=useMemo(()=>{
    let seed=70119;
    const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const count=900, pos=new Float32Array(count*3), reach=voidRadius(hall)*.86;
    for(let i=0;i<count;i++){
      // Cube root keeps the density even through the volume instead of
      // crowding everything into the middle.
      const r=reach*Math.cbrt(rnd()), a=rnd()*Math.PI*2;
      pos.set([Math.sin(a)*r,-9+rnd()*34,Math.cos(a)*r],i*3);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(pos,3));
    return g;
  },[hall]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  useFrame((_,delta)=>{if(group.current)group.current.rotation.y+=delta*.012;});
  return <points ref={group} geometry={geometry} position={[hall.cx,0,hall.cz]} raycast={()=>null}>
    <pointsMaterial size={.085} color="#9fb6e4" transparent opacity={.5}
      sizeAttenuation depthWrite={false} fog={false}/>
  </points>;
}

// The light the deck carries in itself. A lamp cannot do this job: the hall is
// almost black and anything bright enough to show the whole floor would turn it
// back into a room. Painted in instead, cold and falling to nothing at the rim,
// so the ground is legible from the middle and dissolves at the edge.
function useDeckWash(){
  const tex=useMemo(()=>{
    const c=document.createElement('canvas');c.width=c.height=512;
    const ctx=c.getContext('2d')!;
    const g=ctx.createRadialGradient(256,256,0,256,256,256);
    g.addColorStop(0,'#44506e');g.addColorStop(.42,'#1f2739');
    g.addColorStop(.74,'#0a0d17');g.addColorStop(1,'#020307');
    ctx.fillStyle=g;ctx.fillRect(0,0,512,512);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  },[]);
  useEffect(()=>()=>tex.dispose(),[tex]);
  return tex;
}

// THE DECK. A dark polished plate with nothing under it: the rim is the edge of
// the walkable world and it is drawn as a line of cold light, because in a void
// an edge has to be lit to exist. Glossy rather than matte — the whole look of
// the hall rests on the floor being able to hold the doorways' reflection.
function Deck({hall}:{hall:Hall}){
  const sides=48, reach=hall.radius/Math.cos(Math.PI/sides);
  const wash=useDeckWash();
  return <group position={[hall.cx,hall.base,hall.cz]}>
    {/* Depth below the rim, so the deck reads as a slab standing in nothing
        rather than as a hole cut in a dark floor. */}
    <mesh position={[0,-1.55,0]} raycast={()=>null}>
      <cylinderGeometry args={[reach,reach*.94,3.1,sides,1,true]}/>
      <meshStandardMaterial color="#05060b" roughness={.6} metalness={.2} side={T.DoubleSide}/>
    </mesh>
    <mesh position={[0,.002,0]} rotation={[-Math.PI/2,0,0]} receiveShadow renderOrder={1}>
      <circleGeometry args={[reach,sides]}/>
      {/* Transparent, and drawn after the mirrored copies below it, so what
          shows through is the reflection and not the void. Its own wash is
          emissive as well as diffuse: in a hall with no sky and no lamp over
          the floor, a surface that only reflects would simply be black. */}
      {/* Deliberately not metallic. A polished floor here gave the doorway
          lamps a hard round highlight that read as a puddle of light rather
          than as a reflection; the reflection is the mirrored copy showing
          through, so what this surface has to be is see-through, not shiny. */}
      <meshStandardMaterial map={wash} emissiveMap={wash} emissive="#ffffff"
        emissiveIntensity={.5} roughness={.62} metalness={.08}
        envMapIntensity={.8} transparent opacity={.73}/>
    </mesh>
    {/* The lit rim. Two rings: a bright hairline on the stone and a wider,
        softer one just outside it for the bloom to catch. */}
    <mesh position={[0,.02,0]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
      <ringGeometry args={[reach-.09,reach-.015,sides*2]}/>
      <meshBasicMaterial color="#cddcff" toneMapped={false} fog={false}/>
    </mesh>
    <mesh position={[0,.014,0]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
      <ringGeometry args={[reach-.62,reach-.09,sides*2]}/>
      <meshBasicMaterial color="#38507e" toneMapped={false} transparent opacity={.5} fog={false}/>
    </mesh>
  </group>;
}

// Fragments of the collection adrift in the void. Each is a crop of a work the
// visitor has actually hung, so the hall is made out of their museum rather
// than out of decoration.
function Shards({hall,images}:{hall:Hall;images:string[]}){
  const loaded=useLoader(T.TextureLoader,images) as T.Texture[];
  const group=useRef<T.Group>(null);
  const shards=useMemo(()=>{
    let seed=20261203;
    const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    return Array.from({length:16},(_,i)=>{
      const tex=loaded[i%loaded.length].clone();
      const crop=.24+rnd()*.26;
      tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
      tex.repeat.set(crop,crop);
      tex.offset.set(rnd()*(1-crop),rnd()*(1-crop));
      tex.needsUpdate=true;
      const w=1.6+rnd()*4.2;
      return {tex,angle:rnd()*Math.PI*2,
        reach:hall.radius+4+rnd()*(voidRadius(hall)-hall.radius-8),
        w,h:w*(.6+rnd()*.58),y:-6+rnd()*22,yaw:rnd()*Math.PI*2,
        tilt:(rnd()-.5)*.55,roll:(rnd()-.5)*.45,
        bob:.6+rnd()*1.7,phase:rnd()*6.283,spin:(rnd()-.5)*.045};
    });
  },[loaded,hall]);
  useEffect(()=>()=>{shards.forEach(s=>s.tex.dispose());},[shards]);
  useFrame(({clock})=>{
    const t=clock.elapsedTime, children=group.current?.children;
    if(!children)return;
    for(let i=0;i<children.length;i++){
      const s=shards[i];
      children[i].position.y=s.y+Math.sin(t*.19+s.phase)*s.bob;
      children[i].rotation.y=s.yaw+t*s.spin;
    }
  });
  return <group ref={group} position={[hall.cx,0,hall.cz]}>
    {shards.map((s,i)=><mesh key={i} raycast={()=>null}
      position={[Math.sin(s.angle)*s.reach,s.y,Math.cos(s.angle)*s.reach]} rotation={[s.tilt,s.yaw,s.roll]}>
      <planeGeometry args={[s.w,s.h]}/>
      {/* Unlit and slightly transparent: in a dark hall a lit plane would go
          black, and these have to stay readable as pictures. */}
      <meshBasicMaterial map={s.tex} side={T.DoubleSide} transparent opacity={.6} toneMapped={false}/>
    </mesh>)}
  </group>;
}
function Fragments({hall}:{hall:Hall}){
  const {collection}=useRegistry();
  const images=useMemo(()=>Object.values(collection)
    .filter(w=>isFlat(w)&&w.image).map(w=>w.image!).slice(0,8),[collection]);
  return images.length?<Shards hall={hall} images={images}/>:null;
}

// The cover: the first work behind this doorway that has a picture, hung on the
// screen beside the opening at the size a real print would be.
function Cover({screen,url,dim}:{screen:Screen;url:string;dim:string}){
  const tex=useLoader(T.TextureLoader,url);
  const face=useMemo(()=>screenFace(screen,.16),[screen]);
  const image=tex.image as {width:number;height:number};
  const aspect=image?image.width/image.height:1.4;
  const h=Math.min(2.1,2.4/Math.max(aspect,.7)), w=h*aspect;
  useEffect(()=>{tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;},[tex]);
  return <group position={[face.x,screen.base+2.35,face.z]} rotation={[0,face.yaw,0]}>
    {/* A thin lit edge rather than a frame: the picture should look lit from
        within, since there is no lamp in this hall to light it from without. */}
    <mesh position={[0,0,-.02]} raycast={()=>null}><planeGeometry args={[w+.1,h+.1]}/>
      <meshBasicMaterial color={dim==='#ffffff'?'#8ea6d6':'#2b3450'} toneMapped={false} side={T.DoubleSide}/></mesh>
    <mesh raycast={()=>null}><planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={tex} color={dim} toneMapped={false} side={T.DoubleSide}/></mesh>
  </group>;
}

// The name of the museum or exhibition, what is behind the doorway and how much
// of it, on a plate above the opening. Self-lit, like every sign in this hall.
function Sign({portal,entry,y,arc,dim}:{portal:Portal;entry:Entry;y:number;arc:number;dim:string}){
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=1024;c.height=256;
    const ctx=c.getContext('2d')!;
    ctx.fillStyle=portal.open?'#080a12':'#0b0c11';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=portal.open?'#9fb6e4':'#4b5163';
    ctx.font='28px Georgia';ctx.fillText(portal.open?'ENTRANCE':'NOT YET BUILT',46,62);
    ctx.textAlign='right';
    ctx.font='30px "Fancy-FreeFont1",sans-serif';
    ctx.fillText(entry.count+' 件展品',978,62);
    ctx.textAlign='left';
    ctx.fillRect(46,84,932,2);
    ctx.fillStyle=portal.open?'#f2f5ff':'#6a7183';
    ctx.font='74px "Fancy-FreeFont1",serif';ctx.fillText(portal.name,46,176,920);
    if(portal.blurb){
      ctx.fillStyle=portal.open?'#90a3cb':'#555b6b';
      ctx.font='30px "Fancy-FreeFont1",sans-serif';ctx.fillText(portal.blurb,48,226,916);
    }
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  },[portal.name,portal.blurb,portal.open,entry.count]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  // A flat plate on a curved wall has to stand clear of the arc's sagitta over
  // its own width, or its ends sink into the screen.
  const width=3.6, stand=.34+Math.max(0,arc-Math.sqrt(Math.max(0,arc*arc-width*width/4)));
  return <mesh raycast={()=>null}
    position={[portal.x+Math.sin(portal.yaw)*stand,y,portal.z+Math.cos(portal.yaw)*stand]}
    rotation={[0,portal.yaw,0]}>
    <planeGeometry args={[width,.9]}/>
    <meshBasicMaterial map={texture} color={dim} toneMapped={false} side={T.DoubleSide}/>
  </mesh>;
}

// Everything about an entrance that emits light. Drawn twice: once standing on
// the deck, and once flipped below it, which is the hall's reflection — real
// mirroring would need a second render pass, and there is nothing in this hall
// worth reflecting except the light.
function Lit({screen,portal,entry,echo=false}:{screen:Screen;portal:Portal;entry:Entry;echo?:boolean}){
  // Warm but not white: the doorway is a lit room seen from a dark one, and
  // bloom will carry it the rest of the way. The reflected copy is mirrored
  // about the floor, which turns the gradient upside down with it — so it
  // carries its own, reversed, and fades away from the floor line as a
  // reflection on stone does.
  const glow=useGradient(echo
    ?[[0,'#1a1a18'],[.5,'#6b6252'],[1,'#b9a98c']]
    :[[0,'#ffeed2'],[.5,'#f0d8a9'],[1,'#ae8d5d']]);
  const dim=echo?'#8d9bbb':'#ffffff';
  return <group>
    {screen.open&&<mesh raycast={()=>null}
      position={[portal.x,portal.base+portal.height/2,portal.z]} rotation={[0,portal.yaw,0]}>
      <planeGeometry args={[portal.width,portal.height]}/>
      <meshBasicMaterial map={glow} color={dim} toneMapped={false} fog={false} side={T.DoubleSide}/>
    </mesh>}
    {/* A picture reflects far less than a lit opening does, so its echo is
        dimmer than the doorway's rather than sharing one setting. */}
    {entry.cover&&<Cover screen={screen} url={entry.cover} dim={echo?'#4b5468':dim}/>}
    {/* The sign is not reflected: its mirror would hang below the deck's own
        depth and be seen from across the hall, upside down in mid-air. */}
    {!echo&&<Sign portal={portal} entry={entry} arc={screen.radius} dim={dim}
      y={portal.base+portal.height+.78}/>}
  </group>;
}

// The screen itself: a dark slab, with a doorway cut out of the geometry rather
// than painted on it, and a lit line along the top edge. The only part of this
// hall that is lit by a lamp is the floor immediately in front of a doorway.
function Slab({screen,portal}:{screen:Screen;portal:Portal}){
  const half=screen.open?openingHalf(screen,portal.width):0;
  const {solid,header}=useMemo(()=>({
    solid:screen.open
      ? [...screenSegments(screen,7,0,.5-half),...screenSegments(screen,7,.5+half,1)]
      : screenSegments(screen,14),
    header:screen.open?screenSegments(screen,3,.5-half,.5+half):[],
  }),[screen,half]);
  const cap=useMemo(()=>screenSegments(screen,14),[screen]);
  const lift=portal.height+(screen.height-portal.height)/2;
  const stone=screen.open?'#14161f':'#0e0f15';
  return <group>
    {solid.map((f,i)=><mesh key={i} position={f.center} rotation={[0,f.yaw,0]} receiveShadow castShadow>
      <boxGeometry args={f.size}/>
      <meshStandardMaterial color={stone} roughness={.42} metalness={.3} envMapIntensity={.9}/>
    </mesh>)}
    {header.map((f,i)=><mesh key={'head'+i} rotation={[0,f.yaw,0]} castShadow
      position={[f.center[0],screen.base+lift,f.center[2]]}>
      <boxGeometry args={[f.size[0],screen.height-portal.height,f.size[2]]}/>
      <meshStandardMaterial color={stone} roughness={.42} metalness={.3} envMapIntensity={.9}/>
    </mesh>)}
    {/* The lit top edge. An open entrance glows cold-white; one that is not
        built yet is capped in dead grey and says so on its sign. */}
    {cap.map((f,i)=><mesh key={'cap'+i} rotation={[0,f.yaw,0]} raycast={()=>null}
      position={[f.center[0],screen.base+screen.height+.05,f.center[2]]}>
      <boxGeometry args={[f.size[0]+.07,.055,f.size[2]]}/>
      {screen.open
        ? <meshBasicMaterial color="#b9ccf5" toneMapped={false} fog={false}/>
        : <meshStandardMaterial color="#1b1d24" roughness={.8}/>}
    </mesh>)}
  </group>;
}

function Entrance({screen,portal,entry}:{screen:Screen;portal:Portal;entry:Entry}){
  const nx=Math.sin(portal.yaw), nz=Math.cos(portal.yaw);
  return <group>
    <Slab screen={screen} portal={portal}/>
    {/* The doorway answers a tap, so a phone can visit the whole museum without
        ever touching the direction pad. The screen around it does not. */}
    {screen.open
      ? <group userData={{portal:portal.id}}>
          <Lit screen={screen} portal={portal} entry={entry}/>
          {/* Warm light spilling out onto the cold deck. This is the only lamp
              in the hall, and it is what tells the visitor a doorway leads
              somewhere brighter than where they are standing. */}
          {/* Both lamps are kept well off the deck: a light close to a glossy
              floor burns a hard round highlight into it instead of a spill. */}
          <pointLight position={[portal.x+nx*2.6,portal.base+portal.height*.62,portal.z+nz*2.6]}
            intensity={46} distance={14} decay={1.8} color="#ffeccd"/>
          <pointLight position={[portal.x+nx*1.1,portal.base+1.5,portal.z+nz*1.1]}
            intensity={11} distance={8} decay={2} color="#ffe2b0"/>
        </group>
      : <Lit screen={screen} portal={portal} entry={entry}/>}
  </group>;
}

export function Dreamscape({plan,layout}:{plan:Building;layout:Layout}){
  const rooms=layout.rooms, hall=plan.hall, doors=portals(rooms);
  const {collection}=useRegistry();
  // What each doorway says about itself is read off the exhibition, so hanging
  // a work counts it at its entrance without anything being wired by hand.
  const entries=useMemo(()=>new Map(rooms.map(room=>
    [room.id,entranceFacts(layout,collection,room)] as const)),[rooms,layout,collection]);
  const lit=screens(rooms).map(s=>({screen:s,portal:doors.find(p=>p.id===s.id)!,
    entry:entries.get(s.id)??{count:0}}));
  return <>
    {/* The hall's own air. Near-black and cold, and dense enough that the far
        side of the deck is already dissolving — it is a dreamscape, so distance
        is suggested rather than drawn. */}
    <color attach="background" args={['#01020a']}/>
    <fogExp2 attach="fog" args={['#050811',.021]}/>
    {/* No sun and no sky. A trace of cold ambient keeps the slabs from reading
        as pure black silhouettes, and everything else is doorway light. */}
    <ambientLight intensity={.19} color="#6d84b8"/>
    {/* One cold source high over the middle, so the deck has a sheen to it and
        the visitor can see the floor they are standing on. */}
    <spotLight position={[hall.cx,24,hall.cz]} angle={.92} penumbra={1} intensity={2600}
      distance={62} decay={1.35} color="#b8caf0" castShadow
      shadow-mapSize={[1024,1024]} shadow-bias={-.0006}/>
    <Void hall={hall}/>
    <Deck hall={hall}/>
    <Dust hall={hall}/>
    <Fragments hall={hall}/>
    {/* The reflection, under the deck and dimmed, drawn before the deck's own
        transparent surface so it shows through it. */}
    <group scale={[1,-1,1]}>
      {lit.map(e=><Lit key={'echo-'+e.screen.id} {...e} echo/>)}
    </group>
    {/* One screen and one doorway per museum or exhibition: everything here is
        derived from the room data, so a category added in the studio brings its
        own entrance with it. */}
    {lit.map(e=><Entrance key={e.screen.id} {...e}/>)}
  </>;
}
