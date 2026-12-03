import {footprint,eyeHeight,type Bounds,type BoxSpec} from './room';
import type { Vec3 } from './collection';
import {openingHalf,screenFootprints,type ScreenSpec} from './screen';

export type Floor = 1|2;
// A gallery presents one museum, or one exhibition within it — the division
// the visitor collected by. `name` is what the signage shows.
export interface GalleryRoom {
  id:string; name:string; floor:Floor; museum?:string; exhibition?:string;
  /** Shown at the hall but not yet built, and so not enterable. */
  placeholder?:boolean;
  /** One line beside the entrance. */
  blurb?:string;
}
// One built gallery holding the real demonstration collection, plus two
// entrances that are openly marked as not yet built. The names below are
// examples of how a visitor might divide their own collection — they do not
// claim that such a collection exists here.
export const openingRooms:GalleryRoom[]=[
  {id:'paintings',name:'芝加哥藝術博物館',museum:'芝加哥藝術博物館',floor:1,
   blurb:'示範收藏 · 公共領域畫作'},
  {id:'impressionists',name:'印象派收藏',exhibition:'印象派收藏',floor:1,
   placeholder:true,blurb:'示範分類 · 尚未建置'},
  {id:'sculpture',name:'我的雕塑展',exhibition:'我的雕塑展',floor:1,
   placeholder:true,blurb:'示範分類 · 尚未建置'},
];

// THE HALL. A rotunda of pale marble: a ring of arches standing on a polished
// floor, one bay for every museum or exhibition. The floor's edge is the edge
// of the space, and everything on it is either an arch or a way out of it.
export const hall={cx:0,cz:-300,base:0};
/** The chord a screen takes up, and the clear space wanted between two. */
const screenArc=8.2, screenChord=2*screenArc*Math.sin(.78), apron=7.5;
/**
 * The ring the entrances stand on. It opens out as categories are added, so
 * two screens never crowd each other however many museums the visitor keeps —
 * and the platform is always that ring plus an apron of open floor, which is
 * what lets the edge of the stone be seen against the mist.
 */
export function hallReach(rooms:GalleryRoom[]){
  const n=rooms.length||1, step=2*Math.PI/Math.max(n,5);
  return Math.max(14,screenChord*1.35/step);
}
export function hallOf(rooms:GalleryRoom[]){
  return {...hall,radius:hallReach(rooms)+apron};
}
export type Hall=ReturnType<typeof hallOf>;
/** Where a visit begins: on the platform, looking across it at the entrances. */
export function hallEntry(rooms:GalleryRoom[]):Vec3{
  const h=hallOf(rooms);return [h.cx,eyeHeight,h.cz+h.radius*.62];
}
/**
 * Which way the visitor faces on arrival: at the first entrance that actually
 * leads somewhere. The fan is centred on the far side of the platform, so
 * looking straight across it lands on whichever category happens to sit in the
 * middle — which, with one built gallery between two placeholders, meant
 * opening the museum on a wall that says NOT YET BUILT. Derived rather than
 * fixed, so it keeps pointing at something real as categories are added.
 */
export function hallFacing(rooms:GalleryRoom[]):number{
  const [x,,z]=hallEntry(rooms);
  const open=portals(rooms).find(p=>p.open);
  return open?Math.atan2(x-open.x,z-open.z):0;
}
export function contains(b:Bounds,x:number,z:number){return x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ;}

// Each museum or exhibition is its own detached space. Nothing connects them:
// they are parked far apart and reached only through the hall's portals. That
// is what lets a category be added without finding room for it in a master
// plan, and why two galleries can never share a wall or a corridor.
export const space={width:26,depth:20,height:7.4,gap:120};
export function suites(rooms:GalleryRoom[]){
  return rooms.map((room,index)=>{
    const originX=space.gap*(index+2), originZ=space.gap*(index%3);
    return {...room,base:0,
      minX:originX,maxX:originX+space.width,
      minZ:originZ,maxZ:originZ+space.depth};
  });
}
export type Suite=ReturnType<typeof suites>[number];

// The entrances fan out around the platform, each one its own screen. The fan
// is centred on the far side from the arrival point, and closes into a full
// ring as categories are added — which is the whole point of the hub: a new
// museum or exhibition takes a place in the ring, not a place in a floor plan.
function fan(rooms:GalleryRoom[]){
  const n=rooms.length||1, step=2*Math.PI/Math.max(n,5);
  return rooms.map((room,i)=>({room,angle:Math.PI+(i-(n-1)/2)*step,step}));
}
// The arcade. Each museum or exhibition is one bay of it: a round-arched
// opening between two piers, with a spandrel and a clerestory window above.
// `screenHeight` is the wall up to the cornice, `portalHeight` the springing
// line of the arch, and the arch itself is a half-round on the opening.
// The arcade is sized so that a visitor standing where a visit begins has the
// whole building inside their view: at the arrival point the far arch is about
// 22 m off, and a 56° lens reaches roughly 13.5 m up at that distance. An
// earlier, taller order put the second storey entirely above the frame.
export const portalWidth=4.2, portalHeight=4.4, screenHeight=9.6;
export const archRise=portalWidth/2;

// Curved screens standing on the platform, one per museum or exhibition. The
// concave face looks back at the visitor, and the one that leads somewhere has
// a doorway cut through its middle.
export type Screen=ScreenSpec&{id:string;name:string;floor:Floor;open:boolean;blurb?:string};
export function screens(rooms:GalleryRoom[]):Screen[]{
  const h=hallOf(rooms), reach=hallReach(rooms);
  return fan(rooms).map(({room,angle,step})=>{
    // Wide enough to stand in front of, never wide enough to touch its neighbour.
    const chord=Math.min(screenChord,step*reach*.78);
    return {id:room.id,name:room.name,floor:room.floor,blurb:room.blurb,
      open:!room.placeholder,
      x:h.cx+Math.sin(angle)*reach, z:h.cz+Math.cos(angle)*reach, base:h.base,
      facing:angle+Math.PI, radius:screenArc,
      span:2*Math.asin(Math.min(.96,chord/(2*screenArc))),
      height:screenHeight, thickness:.56};
  });
}

/**
 * The rest of the ring. The fan lays the galleries out over `max(n,5)` places
 * and uses the first n of them; the places left over are not gaps in the open
 * air but bays of the same arcade, carrying a tall window instead of a door.
 * Without them the rotunda was three walls standing apart in mist, which is
 * why it read as haze rather than as a room.
 */
export function windowBays(rooms:GalleryRoom[]):ScreenSpec[]{
  const h=hallOf(rooms), reach=hallReach(rooms);
  const n=rooms.length||1, slots=Math.max(n,5), step=2*Math.PI/slots;
  const chord=Math.min(screenChord,step*reach*.78);
  return Array.from({length:slots-n},(_,k)=>{
    const angle=Math.PI+(n+k-(n-1)/2)*step;
    return {x:h.cx+Math.sin(angle)*reach, z:h.cz+Math.cos(angle)*reach, base:h.base,
      facing:angle+Math.PI, radius:screenArc,
      span:2*Math.asin(Math.min(.96,chord/(2*screenArc))),
      height:screenHeight, thickness:.56};
  });
}

// A portal is the doorway in one screen. Walking into it carries the visitor
// into that museum or exhibition; the hall is the index, so adding a category
// adds a doorway rather than a new building.
export interface Portal {
  id:string; name:string; floor:Floor;
  x:number; z:number; base:number; yaw:number; width:number; height:number;
  /** False for an entrance that is shown but not yet built. */
  open:boolean;
  blurb?:string;
}
export function portals(rooms:GalleryRoom[]):Portal[]{
  return screens(rooms).map(s=>({
    id:s.id,name:s.name,floor:s.floor,blurb:s.blurb,open:s.open,base:s.base,
    x:s.x, z:s.z, yaw:s.facing, width:portalWidth, height:portalHeight,
  }));
}

/** The way back. Every detached space has one on its entry wall. */
export function returnPortals(rooms:GalleryRoom[]):Portal[]{
  return suites(rooms).map(g=>({
    id:g.id,name:'返回幻境大廳',floor:1,base:g.base,open:true,
    x:g.maxX-.22, z:(g.minZ+g.maxZ)/2, yaw:-Math.PI/2,
    width:4.2, height:4.4,
  }));
}

// Jump destinations. The hall is listed once; galleries are derived from the
// room data, so a gallery added in the studio appears here with no further
// wiring. `at` is a floor-level rig position, matching walkStep's y convention.
export interface Destination {id:string;name:string;floor:Floor;at:Vec3;yaw:number;ready?:boolean;blurb?:string}
export function destinations(rooms:GalleryRoom[]):Destination[]{
  const h=hallOf(rooms), entry=hallEntry(rooms);
  const hub:Destination={id:'hall',name:'幻境大廳',floor:1,ready:true,
    at:[entry[0],h.base,entry[2]],yaw:hallFacing(rooms),blurb:'所有展間的入口'};
  // Unbuilt galleries stay listed so the visitor can see what is coming, but
  // they carry ready:false and cannot be travelled to.
  const rows:Destination[]=suites(rooms).map(g=>({
    id:g.id,name:g.name,floor:g.floor,blurb:g.blurb,ready:!g.placeholder,
    at:[g.maxX-6,g.base,(g.minZ+g.maxZ)/2] as Vec3,yaw:Math.PI/2,
  }));
  return [hub,...rows];
}

/**
 * Coming back out of a gallery, the visitor steps out of the same doorway they
 * went in by, a few metres clear of it and facing across the platform — so the
 * hall is re-entered where it was left, and the portal cannot re-trigger.
 */
export function hallReturn(rooms:GalleryRoom[],id:string):Destination{
  const h=hallOf(rooms), p=portals(rooms).find(q=>q.id===id);
  const hub=destinations(rooms)[0];
  if(!p)return hub;
  const inward=Math.atan2(h.cx-p.x,h.cz-p.z), step=4.8;
  return {...hub,
    at:[p.x+Math.sin(inward)*step,h.base,p.z+Math.cos(inward)*step],
    yaw:inward+Math.PI};
}

/**
 * What stands on the rotunda floor: one plinth in the gap between each pair of
 * neighbouring arches. Derived from the same fan the arcade is, so the room
 * furnishes itself as categories are added, and listed here rather than in the
 * scene so the block you walk into is the block you can see.
 */
export function hallPlinths(rooms:GalleryRoom[]){
  const h=hallOf(rooms), reach=hallReach(rooms), bays=fan(rooms);
  return bays.slice(0,-1).map(({angle,step},i)=>{
    const a=angle+step/2, r=reach-3.6;
    return {id:'plinth-'+i, x:h.cx+Math.sin(a)*r, z:h.cz+Math.cos(a)*r, base:h.base,
      radius:.62, height:1.18, turn:a};
  });
}
export type Plinth=ReturnType<typeof hallPlinths>[number];

export function box(x:number,y:number,z:number,w:number,h:number,d:number):BoxSpec{
  return {center:[x,y,z],size:[w,h,d]};
}
function wallX(x:number,start:number,end:number,base:number,top:number){
  return box(x,(base+top)/2,(start+end)/2,.2,top-base,end-start);
}
function wallZ(z:number,start:number,end:number,base:number,top:number){
  return box((start+end)/2,(base+top)/2,z,end-start,top-base,.2);
}
export function museumPlan(rooms:GalleryRoom[]){
  const hall=hallOf(rooms), galleries=suites(rooms).filter(g=>!g.placeholder);
  const walls:BoxSpec[]=[];
  for(const g of galleries){
    const top=g.base+space.height, gap=returnPortals(rooms).find(p=>p.id===g.id)!;
    walls.push(
      wallZ(g.minZ,g.minX,g.maxX,g.base,top),
      wallZ(g.maxZ,g.minX,g.maxX,g.base,top),
      wallX(g.minX,g.minZ,g.maxZ,g.base,top),
      wallX(g.maxX,g.minZ,gap.z-gap.width/2,g.base,top),
      wallX(g.maxX,gap.z+gap.width/2,g.maxZ,g.base,top),
      wallX(g.maxX,gap.z-gap.width/2,gap.z+gap.width/2,g.base+gap.height,top));
  }
  // The plinth stands where the stand slot puts the sculpture, so the block you
  // bump into is the block you can see.
  const pedestals=galleries.map(g=>box(g.minX+space.width*.5,g.base+.465,(g.minZ+g.maxZ)/2,1.48,.93,1.48));
  // A screen collides over the arc it is drawn over, and the doorway is left
  // out of both. The header above the doorway is above a standing head, so it
  // never enters the walk test.
  const screenBoxes=[...windowBays(rooms).flatMap(s=>screenFootprints(s,24)),
    ...screens(rooms).flatMap(s=>{
    if(!s.open)return screenFootprints(s,24);
    const half=openingHalf(s,portalWidth);
    return [...screenFootprints(s,14,0,.5-half),...screenFootprints(s,14,.5+half,1)];
  })];
  const stands=hallPlinths(rooms).map(p=>
    box(p.x,p.base+p.height/2,p.z,p.radius*1.8,p.height,p.radius*1.8));
  const obstacles=[...[...walls,...pedestals,...stands].map(b=>({
    ...footprint(b),bottom:b.center[1]-b.size[1]/2,top:b.center[1]+b.size[1]/2,
  })),...screenBoxes];
  return {hall,galleries,walls,obstacles};
}
export type Building=ReturnType<typeof museumPlan>;

/**
 * The height of the floor under a point, or null where there is no floor. The
 * hall is a disc with nothing but void beyond it, so the platform edge is a
 * real edge: steps off it are refused rather than dropping the visitor into the
 * dark. Outside the hall and outside a gallery there is no floor at all.
 */
export function ground(x:number,z:number,plan:Building):number|null{
  const g=plan.galleries.find(r=>contains(r,x,z));
  if(g)return g.base;
  const h=plan.hall, reach=Math.hypot(x-h.cx,z-h.cz);
  return reach<=h.radius-.55?h.base:null;
}
export function walkStep(p:{x:number;y:number;z:number},dx:number,dz:number,plan:Building){
  // Separate axis steps allow sliding along a wall, and along the rim of the
  // platform rather than stopping dead at it.
  for(const axis of ['x','z'] as const){
    const step=axis==='x'?dx:dz;
    if(!step)continue;
    const x=p.x+(axis==='x'?step:0),z=p.z+(axis==='z'?step:0);
    const y=ground(x,z,plan);
    if(y===null||Math.abs(p.y-y)>.20)continue;
    if(plan.obstacles.some(b=>b.top>y+.12&&b.bottom<y+1.8&&x>b.minX-.26&&x<b.maxX+.26&&z>b.minZ-.26&&z<b.maxZ+.26))continue;
    p.x=x;p.y=y;p.z=z;
  }
}
