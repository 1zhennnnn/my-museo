'use client';
import {useMemo,useEffect,useRef} from 'react';
import {useFrame,useLoader} from '@react-three/fiber';
import * as T from 'three';
import {isFlat,type Vec3} from './collection';
import {portals,returnPortals,screens,space,type Building,type Hall,type Portal,type Screen} from './building';
import {openingHalf,screenFace,screenSegments} from './screen';
import {useRegistry} from './Registry';
import {entranceFacts,type Layout} from './exhibition';
import type {BoxSpec} from './room';

function Block({p,s,color='#eeeae0',metal=false}:{p:Vec3;s:Vec3;color?:string;metal?:boolean}){
  return <mesh position={p} receiveShadow castShadow><boxGeometry args={s}/><meshStandardMaterial color={color} roughness={metal?.37:.82} metalness={metal?.65:0}/></mesh>;
}
// A vertical gradient, used for the light in a doorway and for the mist that
// stands in for the walls this hall does not have.
function useGradient(top:string,bottom:string,glow?:[number,string]){
  const tex=useMemo(()=>{
    const c=document.createElement('canvas');c.width=4;c.height=256;
    const ctx=c.getContext('2d')!,g=ctx.createLinearGradient(0,0,0,256);
    g.addColorStop(0,top);
    if(glow)g.addColorStop(glow[0],glow[1]);
    g.addColorStop(1,bottom);
    ctx.fillStyle=g;ctx.fillRect(0,0,4,256);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
  },[top,bottom,glow?.[0],glow?.[1]]);
  useEffect(()=>()=>tex.dispose(),[tex]);
  return tex;
}

// The stone itself carries the light: bright where the visitor stands, going
// out towards the rim. Painted into the floor rather than left to the lamps,
// so the edge of the world dissolves from any distance instead of ending in a
// hard line against the mist.
function useFloorFade(){
  const tex=useMemo(()=>{
    const c=document.createElement('canvas');c.width=c.height=512;
    const ctx=c.getContext('2d')!;
    const g=ctx.createRadialGradient(256,256,0,256,256,256);
    g.addColorStop(0,'#f2efe7');g.addColorStop(.5,'#ddd9cf');
    g.addColorStop(.8,'#8e8a81');g.addColorStop(1,'#3a3833');
    ctx.fillStyle=g;ctx.fillRect(0,0,512,512);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  },[]);
  useEffect(()=>()=>tex.dispose(),[tex]);
  return tex;
}

// THE PLATFORM. A twelve-sided plate of pale stone with nothing under it and
// no wall around it: the rim is the edge of the walkable world, and the mist
// beyond it is what the visitor reads as distance. Drawn so that the inscribed
// circle is exactly the radius the walk test allows, which is why you can never
// step past the stone you can see.
function Platform({hall}:{hall:Hall}){
  const sides=12, reach=hall.radius/Math.cos(Math.PI/sides);
  const fade=useFloorFade();
  return <group position={[hall.cx,hall.base,hall.cz]}>
    <mesh position={[0,-.46,0]} receiveShadow>
      <cylinderGeometry args={[reach,reach*.955,.92,sides,1]}/>
      <meshStandardMaterial color="#1f1f1d" roughness={.78}/>
    </mesh>
    {/* The walking surface: matte, almost unreflective, so the light in the
        hall comes from the mist and the doorways rather than off the floor. */}
    <mesh position={[0,.004,0]} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <circleGeometry args={[reach,sides]}/>
      <meshStandardMaterial map={fade} roughness={.98} metalness={0}/>
    </mesh>
  </group>;
}

// The mist. A tall cylinder of gradient standing well outside the platform,
// unlit and unfogged, closing the view without ever being a wall. It is kept
// inside the camera's far plane from anywhere on the platform.
const mistRadius=(hall:Hall)=>hall.radius+22;
function Mist({hall}:{hall:Hall}){
  // Dark overhead, a band of light at the horizon, dark again below: the only
  // thing standing in for a wall is where the light stops. A sphere, not a
  // cylinder, so that looking up finds mist rather than the end of it.
  const sky=useGradient('#191817','#0b0b0a',[.52,'#6f6a60']);
  return <mesh position={[hall.cx,6,hall.cz]}>
    <sphereGeometry args={[mistRadius(hall),48,28]}/>
    <meshBasicMaterial map={sky} side={T.BackSide} fog={false} toneMapped={false}/>
  </mesh>;
}

// Fragments of the collection, adrift off the edge of the platform. Each is a
// crop of a work the visitor has actually hung, so the hall is made of their
// museum rather than of decoration.
function Shards({hall,images}:{hall:Hall;images:string[]}){
  const loaded=useLoader(T.TextureLoader,images) as T.Texture[];
  const group=useRef<T.Group>(null);
  const shards=useMemo(()=>{
    let seed=20261202;
    const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    return Array.from({length:14},(_,i)=>{
      const tex=loaded[i%loaded.length].clone();
      const crop=.26+rnd()*.24;
      tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
      tex.repeat.set(crop,crop);
      tex.offset.set(rnd()*(1-crop),rnd()*(1-crop));
      tex.needsUpdate=true;
      const w=1.3+rnd()*3.6;
      // Through the whole volume, well below the platform as well as above it,
      // and tipped out of true: a drift, not a hanging. Kept inside the mist,
      // since a shard behind it would simply be occluded.
      return {tex,angle:rnd()*Math.PI*2,
        reach:hall.radius+6+rnd()*(mistRadius(hall)-hall.radius-9),
        w,h:w*(.62+rnd()*.56),y:-5+rnd()*19,yaw:rnd()*Math.PI*2,
        tilt:(rnd()-.5)*.5,roll:(rnd()-.5)*.42,
        bob:.5+rnd()*1.5,phase:rnd()*6.283,spin:(rnd()-.5)*.05};
    });
  },[loaded,hall]);
  useEffect(()=>()=>{shards.forEach(s=>s.tex.dispose());},[shards]);
  useFrame(({clock})=>{
    const t=clock.elapsedTime, children=group.current?.children;
    if(!children)return;
    for(let i=0;i<children.length;i++){
      const s=shards[i];
      children[i].position.y=s.y+Math.sin(t*.21+s.phase)*s.bob;
      children[i].rotation.y=s.yaw+t*s.spin;
    }
  });
  return <group ref={group} position={[hall.cx,0,hall.cz]}>
    {shards.map((s,i)=><mesh key={i} raycast={()=>null}
      position={[Math.sin(s.angle)*s.reach,s.y,Math.cos(s.angle)*s.reach]} rotation={[s.tilt,s.yaw,s.roll]}>
      <planeGeometry args={[s.w,s.h]}/>
      <meshBasicMaterial map={s.tex} side={T.DoubleSide} transparent opacity={.82}/>
    </mesh>)}
  </group>;
}
function Fragments({hall}:{hall:Hall}){
  const {collection}=useRegistry();
  const images=useMemo(()=>Object.values(collection)
    .filter(w=>isFlat(w)&&w.image).map(w=>w.image!).slice(0,8),[collection]);
  return images.length?<Shards hall={hall} images={images}/>:null;
}

/** What an entrance tells the visitor before they walk through it. */
export interface Entry {count:number; cover?:string}

// The cover: the first work behind this doorway that has a picture, hung on
// the screen beside the opening at the size a real print would be.
function Cover({screen,url}:{screen:Screen;url:string}){
  const tex=useLoader(T.TextureLoader,url);
  const face=useMemo(()=>screenFace(screen,.16),[screen]);
  const image=tex.image as {width:number;height:number};
  const aspect=image?image.width/image.height:1.4;
  const h=Math.min(2.1,2.4/Math.max(aspect,.7)), w=h*aspect;
  useEffect(()=>{tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;},[tex]);
  return <group position={[face.x,screen.base+2.35,face.z]} rotation={[0,face.yaw,0]}>
    <mesh position={[0,0,-.03]}><planeGeometry args={[w+.14,h+.14]}/>
      <meshStandardMaterial color="#26261f" roughness={.8}/></mesh>
    <mesh><planeGeometry args={[w,h]}/><meshBasicMaterial map={tex} toneMapped={false}/></mesh>
  </group>;
}

// One entrance: a curved screen with a rectangular doorway cut through it. The
// facets stop where the opening starts, so the hole is cut in the geometry and
// not merely painted on a solid wall. An entrance that is not yet built has no
// opening at all — the screen stands closed, and says so.
function Entrance({screen,portal,entry}:{screen:Screen;portal:Portal;entry:Entry}){
  const half=screen.open?openingHalf(screen,portal.width):0;
  const glow=useGradient('#fdf8ea','#cdc5b2');
  const {solid,header}=useMemo(()=>({
    solid:screen.open
      ? [...screenSegments(screen,7,0,.5-half),...screenSegments(screen,7,.5+half,1)]
      : screenSegments(screen,14),
    header:screen.open?screenSegments(screen,3,.5-half,.5+half):[],
  }),[screen,half]);
  const cap=useMemo(()=>screenSegments(screen,14),[screen]);
  const lift=portal.height+(screen.height-portal.height)/2;
  const nx=Math.sin(portal.yaw), nz=Math.cos(portal.yaw);
  return <group>
    {solid.map((f,i)=><mesh key={i} position={f.center} rotation={[0,f.yaw,0]} castShadow receiveShadow>
      <boxGeometry args={f.size}/><meshStandardMaterial color={screen.open?'#f2efe8':'#cdc8bd'} roughness={.94}/>
    </mesh>)}
    {header.map((f,i)=><mesh key={'head'+i} position={[f.center[0],screen.base+lift,f.center[2]]} rotation={[0,f.yaw,0]} castShadow>
      <boxGeometry args={[f.size[0],screen.height-portal.height,f.size[2]]}/>
      <meshStandardMaterial color="#f2efe8" roughness={.94}/>
    </mesh>)}
    {cap.map((f,i)=><mesh key={'cap'+i} position={[f.center[0],screen.base+screen.height+.04,f.center[2]]} rotation={[0,f.yaw,0]}>
      <boxGeometry args={[f.size[0]+.09,.08,f.size[2]]}/>
      <meshStandardMaterial color={screen.open?'#2a2a27':'#55534d'} roughness={.6}/>
    </mesh>)}
    {entry.cover&&<Cover screen={screen} url={entry.cover}/>}
    {/* The doorway itself answers a tap, so a phone can visit the whole museum
        without ever touching the direction pad. The screen around it does not:
        tapping a wall should do nothing. */}
    {screen.open&&<group userData={{portal:portal.id}}>
      {/* Light standing in the doorway: the cue that it leads somewhere. */}
      <mesh position={[portal.x,portal.base+portal.height/2,portal.z]} rotation={[0,portal.yaw,0]}>
        <planeGeometry args={[portal.width,portal.height]}/>
        <meshBasicMaterial map={glow} toneMapped={false} fog={false}/>
      </mesh>
      <pointLight position={[portal.x+nx*1.9,portal.base+portal.height*.55,portal.z+nz*1.9]}
        intensity={34} distance={10} color="#fff4e2"/>
      <Sign portal={portal} entry={entry} arc={screen.radius} y={portal.base+portal.height+.78}/>
    </group>}
    {!screen.open&&<Sign portal={portal} entry={entry} arc={screen.radius} y={portal.base+portal.height+.78}/>}
  </group>;
}

// The name of the museum or exhibition, what is behind the doorway and how
// much of it, on a plate above the opening.
function Sign({portal,entry,y,arc}:{portal:Portal;entry:Entry;y:number;arc:number}){
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=1024;c.height=256;
    const ctx=c.getContext('2d')!;
    ctx.fillStyle=portal.open?'#26261f':'#4a4740';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=portal.open?'#f4efe1':'#cfc9bb';
    ctx.font='28px Georgia';ctx.fillText(portal.open?'ENTRANCE':'NOT YET BUILT',46,62);
    ctx.textAlign='right';
    ctx.font='30px "Fancy-FreeFont1",sans-serif';
    ctx.fillText(entry.count+' 件展品',978,62);
    ctx.textAlign='left';
    ctx.fillRect(46,84,932,2);
    ctx.font='74px "Fancy-FreeFont1",serif';ctx.fillText(portal.name,46,176,920);
    if(portal.blurb){ctx.font='30px "Fancy-FreeFont1",sans-serif';ctx.fillText(portal.blurb,48,226,916);}
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  },[portal.name,portal.blurb,portal.open,entry.count]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  // A flat plate on a curved wall has to stand clear of the arc's sagitta over
  // its own width, or its ends sink into the screen.
  const width=3.6, stand=.34+Math.max(0,arc-Math.sqrt(Math.max(0,arc*arc-width*width/4)));
  return <mesh position={[portal.x+Math.sin(portal.yaw)*stand,y,portal.z+Math.cos(portal.yaw)*stand]} rotation={[0,portal.yaw,0]}>
    <planeGeometry args={[width,.9]}/><meshBasicMaterial map={texture} toneMapped={false}/>
  </mesh>;
}

export function Timber({x,z,y=0,w,d}:{x:number;z:number;y?:number;w:number;d:number}){
  const originals=useLoader(T.TextureLoader,['/materials/oak.jpg','/materials/oak-normal.jpg']);
  const [map,normal]=useMemo(()=>originals.map((t,i)=>{
    const tex=t.clone();tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(w/3,d/3);tex.anisotropy=4;
    if(!i)tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;return tex;
  }),[originals,w,d]);
  useEffect(()=>()=>{map.dispose();normal.dispose();},[map,normal]);
  return <mesh position={[x,y,z]} rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[w,d]}/><meshStandardMaterial map={map} normalMap={normal} normalScale={new T.Vector2(.28,.28)} roughness={.68} color="#e2c9a8"/></mesh>;
}
function WallText({p,yaw=0,width,height,title,lines,dark=false}:{p:Vec3;yaw?:number;width:number;height:number;title:string;lines:string[];dark?:boolean}){
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=1200;c.height=Math.round(1200*height/width);
    const ctx=c.getContext('2d')!;ctx.fillStyle=dark?'#272723':'#ebe7de';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=dark?'#ebe2ce':'#352e25';ctx.font='42px Georgia';ctx.fillText('MY MUSEO',64,83);
    ctx.fillRect(64,111,1072,2);ctx.font='70px serif';ctx.fillText(title,64,216,1060);
    ctx.font='33px sans-serif';lines.forEach((line,i)=>ctx.fillText(line,68,302+i*62,1055));
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return tex;
  },[width,height,title,lines.join('|'),dark]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={p} rotation={[0,yaw,0]}><planeGeometry args={[width,height]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>;
}

// The way out of a detached gallery, back to the hall. It reads as a doorway in
// the gallery's own wall, which is the one thing in the room that is not a work.
function ReturnDoor({portal:p}:{portal:Portal}){
  const half=p.width/2, jamb=.34;
  return <group userData={{portal:'return-'+p.id}}>
    {[-1,1].map(edge=><mesh key={edge} position={[p.x-.16,p.base+p.height/2,p.z+edge*(half+jamb/2)]}>
      <boxGeometry args={[.5,p.height,jamb]}/><meshStandardMaterial color="#efece4" roughness={.9}/></mesh>)}
    <mesh position={[p.x-.16,p.base+p.height+.2,p.z]}>
      <boxGeometry args={[.5,.44,p.width+jamb*2]}/><meshStandardMaterial color="#efece4" roughness={.9}/></mesh>
    <mesh position={[p.x-.02,p.base+p.height/2,p.z]} rotation={[0,-Math.PI/2,0]}>
      <planeGeometry args={[p.width,p.height]}/>
      <meshBasicMaterial color="#fff6e4" toneMapped={false} transparent opacity={.93}/></mesh>
    <pointLight position={[p.x-1.5,p.base+p.height*.6,p.z]} intensity={26} distance={9} color="#fff1da"/>
    <WallText p={[p.x-.2,p.base+p.height+.95,p.z]} yaw={-Math.PI/2} width={p.width+.6} height={1.15}
      title={p.name} lines={['RETURN TO THE HALL']}/>
  </group>;
}

export function GrandHall({plan,layout}:{plan:Building;layout:Layout}){
  const rooms=layout.rooms, hall=plan.hall, doors=portals(rooms);
  const {collection}=useRegistry();
  // What each doorway says about itself is read off the exhibition, so hanging
  // a work counts it at its entrance without anything being wired by hand.
  const entries=useMemo(()=>new Map(rooms.map(room=>
    [room.id,entranceFacts(layout,collection,room)] as const)),[rooms,layout,collection]);
  const solid=(b:BoxSpec,i:number)=><Block key={i} p={b.center} s={b.size}/>;
  return <group>
    <Platform hall={hall}/>
    <Mist hall={hall}/>
    <Fragments hall={hall}/>
    {/* All the light in the hall hangs over the middle of the platform, so the
        stone is brightest underfoot and falls away to nothing at the rim.
        That gradient is what makes an edge without putting a wall there. */}
    <pointLight position={[hall.cx,11,hall.cz]} intensity={330} distance={48} color="#fff7ea"/>
    <spotLight position={[hall.cx,20,hall.cz]} angle={.64} penumbra={1} intensity={980} distance={44}
      color="#fffdf6" castShadow shadow-mapSize={[1024,1024]} shadow-bias={-.0006}/>
    {/* One screen, one doorway and one white box per museum or exhibition:
        everything here is derived from the room data, so a category added in
        the studio brings its own entrance with it. */}
    {screens(rooms).map(s=><Entrance key={s.id} screen={s} portal={doors.find(p=>p.id===s.id)!}
      entry={entries.get(s.id)??{count:0}}/>)}
    {plan.walls.map(solid)}
    {returnPortals(rooms).map(p=><ReturnDoor key={'back-'+p.id} portal={p}/>)}
    {plan.galleries.map(g=><group key={g.id}>
      <mesh position={[(g.minX+g.maxX)/2,g.base+.003,(g.minZ+g.maxZ)/2]} rotation={[-Math.PI/2,0,0]} receiveShadow>
        <planeGeometry args={[space.width,g.maxZ-g.minZ]}/>
        <meshStandardMaterial color="#e8e5de" roughness={.95}/></mesh>
      <Block p={[(g.minX+g.maxX)/2,g.base+space.height,(g.minZ+g.maxZ)/2]} s={[space.width,.16,g.maxZ-g.minZ]} color="#f6f4ef"/>
      <Block p={[(g.minX+g.maxX)/2,g.base+space.height-1.5,g.minZ+2.6]} s={[space.width*.78,.04,.055]} color="#484945"/>
      {[.28,.72].map(f=><mesh key={f} position={[g.minX+space.width*f,g.base+space.height-1.64,g.minZ+2.6]} rotation={[.66,0,0]}>
        <cylinderGeometry args={[.075,.095,.2,12]}/><meshStandardMaterial color="#41413b"/></mesh>)}
      <pointLight position={[(g.minX+g.maxX)/2,g.base+space.height-2,(g.minZ+g.maxZ)/2]} intensity={120} distance={34} color="#fff6ea"/>
      {/* Even fill so the white box reads flat and the works carry the contrast. */}
      {[-.26,.26].map(f=><pointLight key={f} position={[g.minX+space.width*(.5+f),g.base+space.height-2.4,(g.minZ+g.maxZ)/2]} intensity={70} distance={26} color="#fffaf2"/>)}
      <WallText p={[g.maxX+.115,g.base+1.59,g.minZ+2.2]} yaw={Math.PI/2} width={.84} height={.38} title={g.name} lines={[g.exhibition?'EXHIBITION':'MUSEUM']}/>
    </group>)}
  </group>;
}
