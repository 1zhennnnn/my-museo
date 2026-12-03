import {footprint,eyeHeight,type Bounds,type BoxSpec} from './room.ts';
import type { Vec3 } from './collection.ts';
import {facets,openingHalf,screenFootprints,type ScreenSpec} from './screen.ts';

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
// The arcade stands at `hallReach` and the floor stops just past its outer
// face. Two earlier values were wrong for different reasons: 7.5 m was left
// from when the hall was a platform with screens standing on it, and put the
// opening shot's viewpoint outside the ring; 1.8 m still left a lip of
// polished floor showing through every arch, which at a grazing angle
// mirrored the sky and burned out the foot of each opening.
/**
 * One bay of the arcade, in metres of wall. Fixed, so that every bay is the
 * same object: that is what lets a single piece of stonework be modelled
 * once and repeated, and what makes the reference's row of narrow arches
 * possible at all. The radius follows from how many bays there are.
 *
 * It used to be the other way round — a fixed radius with the circle divided
 * by the number of galleries — which at five galleries made each bay twenty-
 * two metres wide. That is not an arcade, it is five walls.
 */
const bayWidth=8.6, apron=.4;
/** The disc inlaid in the middle of the floor, which the cube hangs over. */
export const daisRadius=4.3;

/**
 * How many places the ring is divided into. Galleries take the first ones and
 * windows fill the rest, so every bay is the same width and they tile the
 * circle exactly. This was computed separately in three places; if the three
 * ever disagreed the bays would stop meeting, so there is one of it now.
 */
export function ringPlaces(rooms:GalleryRoom[]){
  const used=rooms.length||1;
  // Eleven is the smallest ring that still reads as a rotunda at this bay
  // width. Fourteen was tried and made the room forty metres across: the far
  // wall ended up thirty-five metres from the visitor and every arch on it
  // was a postage stamp.
  const places=Math.max(used,11);
  return {used,places,step:2*Math.PI/places};
}
/**
 * The ring the entrances stand on. It opens out as categories are added, so
 * two bays never crowd each other however many museums the visitor keeps —
 * and the floor is that ring plus a short skirt.
 */
export function hallReach(rooms:GalleryRoom[]){
  const {step}=ringPlaces(rooms);
  return bayWidth/step;
}
export function hallOf(rooms:GalleryRoom[]){
  return {...hall,radius:hallReach(rooms)+apron};
}
export type Hall=ReturnType<typeof hallOf>;
/** Where a visit begins: on the platform, looking across it at the entrances. */
export function hallEntry(rooms:GalleryRoom[]):Vec3{
  const h=hallOf(rooms);return [h.cx,eyeHeight,h.cz+h.radius*.68];
}
/**
 * Which way the visitor faces on arrival: across the dais at the middle of the
 * room, where the cube hangs, with the arcade standing behind it. That is the
 * reference's view, and it is why `fan` seats a built gallery in the middle
 * place — the arch the cube is seen against should lead somewhere.
 */
/**
 * Where the opening shot begins: back near the rim and a little higher, so
 * the first frame holds the whole rotunda — the dais, the cube over it and
 * the arcade behind — before the camera comes down the axis to standing
 * height. Same bearing as the standing point, so the move is a straight
 * approach and never a swing.
 */
export function hallOverview(rooms:GalleryRoom[]){
  const h=hallOf(rooms), [x,,z]=hallEntry(rooms);
  const here=Math.max(.001,Math.hypot(x-h.cx,z-h.cz));
  // Back along the same bearing and higher, but never past the arcade: the
  // shot has to begin inside the room it is showing.
  const back=Math.min(hallReach(rooms)-2.4,here+5.2)/here;
  return {at:[h.cx+(x-h.cx)*back,4.2,h.cz+(z-h.cz)*back] as Vec3,
    yaw:hallFacing(rooms), pitch:-.17};
}
export function hallFacing(rooms:GalleryRoom[]):number{
  const h=hallOf(rooms), [x,,z]=hallEntry(rooms);
  return Math.atan2(x-h.cx,z-h.cz);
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
  const {used:n,step}=ringPlaces(rooms);
  // Built galleries take the middle places of the fan, which are the ones
  // facing the visitor across the dais; the ones only listed so far fall to
  // the sides. Otherwise a museum with one gallery between two placeholders
  // opens looking straight at a wall marked NOT YET BUILT.
  const middle=[...Array(n).keys()]
    .sort((a,b)=>Math.abs(a-(n-1)/2)-Math.abs(b-(n-1)/2));
  const seated:GalleryRoom[]=[];
  [...rooms.filter(r=>!r.placeholder),...rooms.filter(r=>r.placeholder)]
    .forEach((room,k)=>{seated[middle[k]]=room;});
  return seated.map((room,i)=>({room,angle:Math.PI+(i-(n-1)/2)*step,step}));
}
// The arcade. Each museum or exhibition is one bay of it: a round-arched
// opening between two piers, with a spandrel and a clerestory window above.
// `screenHeight` is the wall up to the cornice, `portalHeight` the springing
// line of the arch, and the arch itself is a half-round on the opening.
// The arcade is sized so that a visitor standing where a visit begins has the
// whole building inside their view: at the arrival point the far arch is about
// 22 m off, and a 56° lens reaches roughly 13.5 m up at that distance. An
// earlier, taller order put the second storey entirely above the frame.
export const portalWidth=4.8, portalHeight=5.0, screenHeight=9.4;
export const archRise=portalWidth/2;

// Curved screens standing on the platform, one per museum or exhibition. The
// concave face looks back at the visitor, and the one that leads somewhere has
// a doorway cut through its middle.
export type Screen=ScreenSpec&{id:string;name:string;floor:Floor;open:boolean;blurb?:string};
/**
 * Each bay is a segment of the rotunda's own wall: its arc is struck from the
 * centre of the hall and spans exactly one place in the ring, so the bays
 * tile the circle and the room is closed. They used to be free-standing
 * curved screens of a tighter radius, left from when the hall was a platform
 * — five of them covered two fifths of the circumference and the other three
 * fifths were open sky, which is why the room read as haze however it was lit.
 */
export function screens(rooms:GalleryRoom[]):Screen[]{
  const h=hallOf(rooms), reach=hallReach(rooms);
  return fan(rooms).map(({room,angle,step})=>({
    id:room.id,name:room.name,floor:room.floor,blurb:room.blurb,
    open:!room.placeholder,
    x:h.cx+Math.sin(angle)*reach, z:h.cz+Math.cos(angle)*reach, base:h.base,
    facing:angle+Math.PI, radius:reach, span:step,
    height:screenHeight, thickness:.56,
  }));
}

/**
 * The rest of the ring. Galleries take the first places; the ones left over
 * are bays of the same arcade. Most are blind — a continuous run of arches
 * is what the reference's rotunda is — and every third carries a tall window
 * instead, which is where the light comes from. Filling them all with glass
 * turned the room into a ring of windows with three doors in it.
 */
export function fillerKind(index:number):'window'|'blind'{
  return index%3===1?'window':'blind';
}
export function windowBays(rooms:GalleryRoom[]):ScreenSpec[]{
  const h=hallOf(rooms), reach=hallReach(rooms);
  const {used:n,places:slots,step}=ringPlaces(rooms);
  return Array.from({length:slots-n},(_,k)=>{
    const angle=Math.PI+(n+k-(n-1)/2)*step;
    return {x:h.cx+Math.sin(angle)*reach, z:h.cz+Math.cos(angle)*reach, base:h.base,
      facing:angle+Math.PI, radius:reach, span:step,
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
 * WHAT STANDS ON THE FLOOR, and where.
 *
 * Furniture is composed, not derived. Galleries are data — how many there are
 * decides how many arches there are — but a sculpture is scenery, and scenery
 * is placed by eye. The reference's hall is deliberately asymmetric: a figure
 * close to the camera on the left, cropped by the frame; a second piece much
 * further back on the right; a bench in the middle distance. An earlier
 * version put one plinth between every pair of arches, which produced a ring
 * of identical objects at identical distances — tidy, and completely flat.
 *
 * So these are laid out in the frame of the arrival view: `ahead` is toward
 * the middle of the room, `aside` is to the visitor's right.
 */
function arrivalFrame(rooms:GalleryRoom[]){
  const h=hallOf(rooms), [ex,,ez]=hallEntry(rooms);
  const dx=h.cx-ex, dz=h.cz-ez, span=Math.max(.001,Math.hypot(dx,dz));
  const ahead={x:dx/span,z:dz/span};
  // Right-hand perpendicular, in the same handedness as the slot normals.
  const aside={x:-ahead.z,z:ahead.x};
  /**
   * Nothing stands on the dais. Rather than hand-tune a distance that breaks
   * the next time the rotunda changes size — which it did, twice, and the
   * plan's own test caught both — a spot that lands too near the middle is
   * pushed straight out until it clears. The bearing barely moves; the
   * constraint is guaranteed.
   */
  const clear=(x:number,z:number,bulk:number)=>{
    const dx=x-h.cx, dz=z-h.cz, out=Math.hypot(dx,dz);
    const least=daisRadius+bulk+.4;
    if(out>=least||out<1e-6)return {x,z};
    const push=least/out;
    return {x:h.cx+dx*push,z:h.cz+dz*push};
  };
  return {h,ex,ez,ahead,aside,clear,
    at:(forward:number,side:number,bulk=0)=>clear(
      ex+ahead.x*forward+aside.x*side,
      ez+ahead.z*forward+aside.z*side,bulk)};
}

export function hallPlinths(rooms:GalleryRoom[]){
  const {h,at}=arrivalFrame(rooms);
  const reach=hallReach(rooms);
  // Near-left and cropped; mid-right; far-left. Distances are fractions of
  // the room so the arrangement survives the rotunda changing size.
  // The frame's edge is about 40° off the view axis at this lens and aspect,
  // so `aside/forward` has to stay under ~0.8 for a thing to be in shot at
  // all. The first placement sits just inside that: large, near, and cropped.
  const places:[number,number,number,number][]=[
    [.30,-.22,1.46,.70],   // forward, aside, height, radius — near left, cropped
    [.80, .52,1.02,.56],   // far right, clear of the bench in front of it
    [.82,-.28,1.18,.60],   // far, left of centre — clear of both the near one and the dais
  ];
  return places.map(([forward,side,height,radius],i)=>{
    const spot=at(forward*reach,side*reach,radius);
    return {id:'plinth-'+i,x:spot.x,z:spot.z,base:h.base,radius,height,
      turn:Math.atan2(h.cx-spot.x,h.cz-spot.z)+(i-1)*.4};
  });
}
export type Plinth=ReturnType<typeof hallPlinths>[number];

/**
 * The curved bench. One piece of furniture, off to the right of the arrival
 * view as it is in the reference, far enough from the dais to leave the walk
 * to the arches clear. Listed here so the block you bump into is the one you
 * can see.
 */
export function hallBench(rooms:GalleryRoom[]){
  const {h,at}=arrivalFrame(rooms);
  const reach=hallReach(rooms);
  // Middle distance on the right, inside the frame. Placed by a fixed bearing
  // from the hall's centre it sat at 58° off the view axis — well outside a
  // 40° frame edge — which is why it was never once in shot.
  // Beyond the dais, not beside it. Nearer in, a two-metre arc of bench
  // overlaps the disc the cube hangs over — which it did, and which the
  // plan's own test caught the moment the rotunda was made smaller.
  const spot=at(reach*.80,reach*.42,2.1);
  return {x:spot.x,z:spot.z,base:h.base,radius:2.1,
    turn:Math.atan2(h.cx-spot.x,h.cz-spot.z)+2.3,seat:.44,width:1.05};
}
export type Bench=ReturnType<typeof hallBench>;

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
  const screenBoxes=[...windowBays(rooms).flatMap(s=>screenFootprints(s,facets(s,.8))),
    ...screens(rooms).flatMap(s=>{
    if(!s.open)return screenFootprints(s,facets(s,.8));
    const half=openingHalf(s,portalWidth);
    return [...screenFootprints(s,facets(s,.8,0,.5-half),0,.5-half),
      ...screenFootprints(s,facets(s,.8,.5+half,1),.5+half,1)];
  })];
  const stands=hallPlinths(rooms).map(p=>
    box(p.x,p.base+p.height/2,p.z,p.radius*1.8,p.height,p.radius*1.8));
  const seat=hallBench(rooms);
  stands.push(box(seat.x,seat.base+seat.seat/2,seat.z,
    seat.radius*1.5,seat.seat,seat.radius*1.5));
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
