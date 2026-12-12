import {closedRoomDoors,templateParts,transformPartPoint,type PartEdit} from './templateParts.ts';
import {blocked,entryPose,plot,type Point,type Blueprint,type RoomMusic} from './freeBuild.ts';
import {galleryDesign,type GalleryTemplate} from './galleryDesign.ts';
import {footprint,eyeHeight,type Bounds,type BoxSpec} from './room.ts';
import {arcReach,benchSection} from './sweep.ts';
import {inside,layout,type Bay} from './plan.ts';
import type { Vec3 } from './collection.ts';
import {facets,openingHalf,screenFootprints,type ScreenSpec} from './screen.ts';

export type Floor = 1|2;
// A gallery presents one museum, or one exhibition within it — the division
// the visitor collected by. `name` is what the signage shows.
export interface GalleryRoom {
  presentations?:import('./presentations.ts').Presentation[];
  id:string; name:string; floor:Floor; template?:GalleryTemplate; museum?:string; exhibition?:string;
  /** Shown at the hall but not yet built, and so not enterable. */
  placeholder?:boolean;
  blueprint?:Blueprint;
  arrangement?:PartEdit[];
  music?:RoomMusic;
  /** One line beside the entrance. */
  blurb?:string;
}
export const openingRooms:GalleryRoom[]=[];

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
export const bayWidth=8.6;
/** How far the floor runs past the wall, so the rim is never the wall's foot. */
export const apron=.4;
/** The disc inlaid in the middle of the floor, which the cube hangs over. */
export const daisRadius=4.3;
/**
 * And how tall it is. It was written down once in `building.ts` as "16 cm,
 * under the step the walk allows, so it can be walked straight onto" and
 * again in the mesh as 36 cm — which the walk cannot step onto, and which
 * `ground()` had never heard of. So the visitor walked through the dais at
 * floor level, knee-deep in it. Nothing stands on it in the design; it is
 * the plinth the cube hangs over. It is solid now.
 */
export const daisHeight=.36;

/**
 * How many places the ring is divided into. Galleries take the first ones and
 * windows fill the rest, so every bay is the same width and they tile the
 * circle exactly. This was computed separately in three places; if the three
 * ever disagreed the bays would stop meeting, so there is one of it now.
 */
/** The smallest room: five bays to each end, two to each flank. */
export const endBays=5, flankBays=2;
/** How long a hall may be against its width before it stops being a room. */
export const longest=1.95;
/**
 * How the racetrack is divided.
 *
 * Three things want the same places and only so many exist. Every gallery
 * needs an arch. The far end's apex is the view out, and nothing else may
 * stand on it. And one whole side is glass, because that is what the design
 * has — not a window every third bay.
 *
 * So the galleries get the far end less the vista, and ONE flank. When they
 * outgrow that the room grows, and it grows in whichever direction keeps it
 * a room: lengthen until it is nearly twice as long as it is wide, then
 * widen. Growing only lengthwise made a hundred-and-thirteen-metre corridor
 * at nine galleries; fixing the ends and letting galleries have both flanks
 * fixed that and took the glass away instead, which is the same mistake
 * spent on a different wall.
 */
export function ringPlaces(rooms:GalleryRoom[]){
  const used=rooms.length||1;
  // Eleven is the smallest ring that still reads as a rotunda at this bay
  // width. Fourteen was tried and made the room forty metres across: the far
  // wall ended up thirty-five metres from the visitor and every arch on it
  // was a postage stamp.
  // Four bays are always kept clear of galleries: the ring has to hold the
  // view out, and a staircase that crosses neither an entrance nor the spot
  // the visitor arrives on. With nine galleries in an eleven-place ring the
  // flight was squeezed to fifty-nine degrees and ran straight through the
  // arrival point — the visit began halfway up it, in mid-air.
  // Each flank holds the galleries that fall to it plus room to spare; the
  // ends carry the stair and the ceremonial steps, so no gallery is ever
  // asked to share a flank with a staircase.
  // Galleries take both flanks and the far end — everything except the end
  // the stair climbs — so the room only has to lengthen once they outgrow
  // all of that. Confined to one flank it grew a bay per gallery and turned
  // into a corridor: a hundred and thirteen metres long at nine galleries,
  // against the design's half-again-as-long-as-wide.
  let ends=endBays, sides=flankBays;
  const width=()=>2*ends*bayWidth/Math.PI;
  // `ends - 1` because the apex is the vista's, and one flank because the
  // other is glass.
  while(ends-1+sides<used){
    if(sides*bayWidth+width()>width()*longest)ends++; else sides++;
  }
  const places=2*ends+2*sides;
  return {used,places,sides,ends,step:2*Math.PI/places};
}
/** The hall's outline: two straight flanks closed by two half-round ends. */
export function hallPlan(rooms:GalleryRoom[]){
  const {sides,ends}=ringPlaces(rooms);
  return layout(bayWidth,ends,sides,hall);
}
/**
 * The ring the entrances stand on. It opens out as categories are added, so
 * two bays never crowd each other however many museums the visitor keeps —
 * and the floor is that ring plus a short skirt.
 */
/** Half the hall's width — the radius each half-round end is struck on. */
export function hallReach(rooms:GalleryRoom[]){
  return hallPlan(rooms).half;
}
export function hallOf(rooms:GalleryRoom[]){
  const p=hallPlan(rooms);
  return {...hall,...p,radius:p.half+apron};
}
export type Hall=ReturnType<typeof hallOf>;
/** Where a visit begins: on the platform, looking across it at the entrances. */
export function hallEntry(rooms:GalleryRoom[]):Vec3{
  // On the axis at the near end, looking the length of the hall. A drum had
  // no "away" to look down; this one does, and the whole point of the shape
  // is that the first view is the long one.
  //
  // But not pushed into the apse. At 45% out into the half-round the
  // visitor stood 6.2 m from that end's centre and the flight sweeps round
  // it at 11.1 — three and a half metres behind them, eight metres high at
  // that bearing. Turning round on arrival was a wall. A quarter of the way
  // out they are nearly eight metres clear of it and the same flight reads
  // as a staircase: an arc rising away across the end of the room.
  const h=hallOf(rooms);
  return [h.cx+h.half*.185,eyeHeight,h.cz-h.straight/2-h.half*.47];
}
/**
 * Which way the visitor faces on arrival: across the dais at the middle of the
 * room, where the cube hangs, with the arcade standing behind it. That is the
 * reference's view, and it is why `fan` seats a built gallery in the middle
 * place — the arch the cube is seen against should lead somewhere.
 */
/**
 * Where the opening shot begins: further back down the length of the hall and
 * a little higher, so the first frame holds the whole room — the dais, the
 * cube over it and the long run of arches either side — before the camera
 * comes down the axis to standing height.
 *
 * A drum could be backed out of by some fraction of its radius. This room has
 * an axis, so "back" means along it, and the limit is the near end's own wall
 * rather than any radius: scaled by `hallReach` the camera moved FORWARD,
 * because the reach of a racetrack is nothing like the distance from its
 * middle to its end.
 */
export function hallOverview(rooms:GalleryRoom[]){
  const h=hallOf(rooms), [x,,z]=hallEntry(rooms);
  const wall=h.cz-h.straight/2-h.half+1.2;
  return {at:[x,1.06,Math.max(wall,z-1.65)] as Vec3,
    yaw:hallFacing(rooms), pitch:.065};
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
    const template=galleryDesign(room.template);
    const design=room.blueprint?{...template,...plot,model:"custom",fixtures:[]}:template;
    return {...room,design,base:0,
      minX:originX,maxX:originX+design.width,
      minZ:originZ,maxZ:originZ+design.depth};
  });
}
export type Suite=ReturnType<typeof suites>[number];

// The entrances fan out around the platform, each one its own screen. The fan
// is centred on the far side from the arrival point, and closes into a full
// ring as categories are added — which is the whole point of the hub: a new
// museum or exhibition takes a place in the ring, not a place in a floor plan.
/**
 * Which bay each thing stands in. The galleries take the middle of one long
 * flank — the one the visitor faces down the length of the room — built ones
 * first so a museum does not open looking at NOT YET BUILT. The opposite
 * flank is glass, and the two ends carry the stair and the steps.
 */
export function places(rooms:GalleryRoom[]){
  const p=hallPlan(rooms), {ends,sides}=ringPlaces(rooms);
  // The walk starts on the far end's apex and runs toward -x: that end's
  // second half, the whole -x flank, the near end, the +x flank, and back
  // over the first half of the far end. So the far end is split across the
  // two ends of the list, and bay 0 is the axis.
  const n=p.bays.length, back=Math.ceil(ends/2);
  const farEnd=[...[...Array(back).keys()],
    ...[...Array(ends-back).keys()].map(i=>n-(ends-back)+i)];
  const nearEnd=[...Array(ends).keys()].map(i=>back+sides+i);
  // The two long sides, each in walk order: -x runs away from the far end,
  // +x runs back toward it.
  const flanks:[number[],number[]]=[
    [...Array(sides).keys()].map(i=>back+i),
    [...Array(sides).keys()].map(i=>back+sides+ends+i)];
  // The middle of the far end: the one place on the outline that stands on
  // the room's axis, forty-five metres from where the visit begins and
  // dead ahead the whole way. In a drum "straight ahead" was an arbitrary
  // bearing and a gallery door was as good a thing to put there as any. In
  // a long room it is THE view, and the reference spends it on the way out
  // — steps up, an arch, and the land beyond, which is the brightest thing
  // in the building. Everything else in the hall is read against it.
  const vista=0;
  // Two places galleries may not have: the end the stair climbs, because a
  // solid rising to nine metres stands in the doorway, and the vista.
  const spoken=new Set([...nearEnd,vista]);

  // The far end first, outward from the vista on both sides at once: that
  // is the wall the visit opens facing, down the length of the room, and it
  // should fill evenly rather than lean.
  const order:number[]=[], far=new Set(farEnd);
  for(let k=1;k<=n;k++)
    for(const i of [vista+k,vista-k]){
      const at=((i%n)+n)%n;
      if(far.has(at)&&!spoken.has(at)&&!order.includes(at))order.push(at);
    }
  // Then one whole flank, and only then the other. Spreading outward round
  // the whole perimeter took a bay from each side at a time, so by nine
  // galleries neither flank was free and the glass — which is a SIDE of
  // this room, not a quota of bays — had been nibbled down to one light.
  for(const flank of flanks)for(const i of flank)
    if(!spoken.has(i)&&!order.includes(i))order.push(i);
  return {plan:p,galleryFlank:order,farEnd,nearEnd,vista,flanks,
    windowFlank:[...Array(n).keys()].filter(i=>!spoken.has(i))};
}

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
// opening between two piers, with a shallow spandrel over it and the balcony
// of the upper storey standing on that. `screenHeight` is the wall up to the
// balcony floor, `portalHeight` the springing line of the arch, and the arch
// itself is a half-round on the opening.
//
// The proportions are read off the design: the arch is the building, not a
// hole in a wall. Its opening is nearly three times the pier beside it and a
// little taller than it is wide. The first pass had a 4.8 m opening in an
// 8.6 m bay — pier and opening the same width, which reads as a wall with
// windows in it however well the stonework is modelled.
// The opening takes about two thirds of the bay and the piers the rest.
// A round head carries its width only at the springing, so it can be wider
// than a point of the same span before the piers start to read as slivers.
export const portalWidth=6.2, screenHeight=9.4;
/**
 * A round head on upright jambs: the arch springs at `portalHeight` and the
 * half-round over it is as wide as the opening. The design sheet reads as a
 * two-centred point, and this was built that way for a while — but a round
 * arch is what this museum is, and that is a decision about the building
 * rather than about the drawing.
 */
/** Where the arch springs, and what every fitting round it hangs from. */
export const portalHeight=4.4;
export const archRise=portalWidth/2;
export const archApex=portalHeight+archRise;

/**
 * The arch, solved once here and written into dimensions.json so Blender
 * and the browser cannot disagree about the shape of an opening. One per
 * opening: the window is wider and taller than a doorway, and its head is
 * its own半-round, not a scaled copy of the doorway's.
 */
export function archCurve(half=portalWidth/2,apex=archApex){
  return {spring:apex-half,radius:half};
}
/** The upper storey: balcony floor to the springing of its vault. */
export const storeyHeight=5.2;
/**
 * How far the balcony steps out over the arcade. Blender held this as its own
 * `BALCONY = 1.75` and `ground()` held it again as a band 1.6 m wide: two
 * statements of one dimension, which is the shape of every drawn-against-
 * walkable bug this scene has had. It is emitted into `dimensions.json` now,
 * so the slab that is modelled and the floor that is walked are the same.
 */
export const balconyWidth=1.75;
/**
 * The window bay: one flank of the design is glass from the floor to the
 * springing of the vault, in a single light rather than an arcade with a
 * clerestory over it.
 */
/**
 * THE CUBE, over the dais.
 *
 * In the reference it is the room: six metres on a side, its underside a
 * little over head height, rising past the arch crowns to the balcony. It
 * was 3.4 m hung at 4.95 and tipped 26 degrees onto a corner, which made it
 * a mobile rather than the thing the building is built around.
 *
 * Upright, as the design has it — a grid of pictures reads as a grid only
 * while its rows are level. It turns about the vertical instead, which is
 * the rig's own slow spin, with a few degrees of tip so the top face always
 * shows and it never goes perfectly flat-on.
 */
export const cubeSize=6.2;
/** Tipped about one axis only. More than this and the rows stop being rows. */
export const cubeTilt=.13;
/**
 * How far its underside floats over the DAIS — not over the floor.
 *
 * It was held at 2.3 m so a visitor could walk beneath it. They cannot: the
 * dais is solid now and it is wider than the cube, so the cube hangs
 * entirely over stone nobody can stand on. Holding it clear of a floor
 * nobody can reach only pushed it out of the top of the frame on arrival.
 * In the design it rests just above the dais, and so does this.
 */
export const cubeFloat=.7;
/** Half its height once tipped — a cube on a tilt is taller than its side. */
export function cubeReach(size=cubeSize,tilt=cubeTilt){
  return size/2*(Math.cos(tilt)+Math.sin(tilt));
}
export function hallCube(rooms:GalleryRoom[]){
  const h=hallOf(rooms);
  return {x:h.cx,z:h.cz,size:cubeSize,tilt:cubeTilt,
    y:h.base+daisHeight+cubeFloat+cubeReach()};
}

/**
 * The clerestory light over the balcony. Its head was being cut with the
 * DOORWAY's construction, because `arch_outline` quietly fell back to it
 * when no curve was passed: a radius of 3.1 m struck across jambs 2.8 m
 * apart, springing at 4.4 m in a storey 5.2 m tall. The cutter crossed
 * itself and took the top off the wall, and the only sign was 48 faces
 * falling outside the UV tile.
 */
export const clerestoryWidth=5.6, clerestoryApex=4.8, clerestorySill=.30;
export const glazeWidth=6.6;
export const glazeHeight=screenHeight+storeyHeight;
export const glazeApex=glazeHeight-1.0;
/**
 * The arcade wall. Thick, because in the design the arches are the structure
 * and you see the depth of every reveal as you walk past it; a thin wall
 * makes the arches read as holes cut in card.
 */
export const wallThickness=.9;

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
/** One bay of the outline, as a wall the rest of the code can read. */
function wall(bay:Bay,base:number):ScreenSpec{
  return {place:bay.index,x:bay.x,z:bay.z,base,facing:bay.facing,
    // A straight flank has no curvature, and its span is its length in
    // metres rather than an angle. `screen.ts` knows both forms.
    radius:bay.curve,span:bay.curve?bayWidth/bay.curve:bayWidth,
    height:screenHeight,thickness:wallThickness};
}

export function screens(rooms:GalleryRoom[]):Screen[]{
  const h=hallOf(rooms), {plan,galleryFlank}=places(rooms);
  return fan(rooms).map(({room},i)=>({
    id:room.id,name:room.name,floor:room.floor,blurb:room.blurb,
    open:!room.placeholder,
    ...wall(plan.bays[galleryFlank[i]],h.base),
  }));
}

/**
 * The rest of the ring. Galleries take the first places; the ones left over
 * are bays of the same arcade, and in the design every arch leads somewhere:
 * what you see through them is a ring of small coloured rooms. One opens to
 * the outside instead, with steps and the hills beyond, and that one view out
 * is the strongest depth cue in all three of the design's images.
 *
 * Earlier passes made most of these blind and every third a tall window. Both
 * were wrong: a blind arch at this size reads as no arch at all, and a ring
 * of windows with three doors in it is not an arcade.
 */
export type Filler='window'|'vista'|'alcove'|'blind';
/**
 * The places the flight climbs across.
 *
 * A stair that rises against a wall crosses whatever is in that wall —
 * there is no placing it that avoids this, only a choice about what it
 * crosses. It was crossing three decorated recesses at 8.1 m, 4.7 m and
 * 1.3 m: a solid ramp standing in front of three niches with pictures in
 * them. The test that was meant to catch this only looked at gallery
 * doorways, so it never saw a thing.
 *
 * So the bays it crosses carry no opening. Derived from the flight itself
 * rather than named, because moving the stair must move this with it.
 */
export function stairBays(rooms:GalleryRoom[]){
  const s=hallStair(rooms), p=hallPlan(rooms), crossed=new Set<number>();
  for(const bay of p.bays){
    // Both edges of the bay, not just its middle: a flight that clips the
    // last half-metre of an arch has still clipped it.
    const tx=Math.cos(bay.facing), tz=-Math.sin(bay.facing);
    for(const d of [-bayWidth/2,0,bayWidth/2]){
      const x=bay.x+tx*d, z=bay.z+tz*d;
      const out=Math.hypot(x-s.cx,z-s.cz);
      const along=since(Math.atan2(x-s.cx,z-s.cz),s.from);
      if(along<=s.span&&out>s.radius-s.width/2){crossed.add(bay.index);break;}
    }
  }
  return crossed;
}
/**
 * Every bay a gallery did not take, and what stands in it.
 *
 * The vista used to be whichever filler happened to come second in the list.
 * It is the way out to the light and the only thing in the hall with real
 * distance behind it, and it was landing wherever the arithmetic put it —
 * once in the side of the room, with the long axis ending on a blind niche.
 * It goes on the axis now, and `places` keeps that bay free for it.
 *
 * The rest: one continuous run of glass rather than a window every third
 * bay, because a ring of windows with three doors in it is not an arcade;
 * and coloured recesses for what is left.
 */
export function fillers(rooms:GalleryRoom[]):{bay:ScreenSpec;role:Filler}[]{
  const {vista,flanks}=places(rooms);
  const rest=windowBays(rooms), behindStair=stairBays(rooms);
  const free=new Set(rest.map(b=>b.place));
  // One whole SIDE in glass, which is what the design has. Taken as "the
  // last 45% of the list" it was a run of bays counted round the perimeter,
  // and that put the glass across the near end — behind the stair, around
  // the corner, and down a bit of flank. A side is a side.
  const spare=flanks.map(f=>f.filter(i=>free.has(i)));
  const glazed=new Set(spare[0].length>=spare[1].length?spare[0]:spare[1]);
  return rest.map(bay=>({bay,
    role:bay.place===vista?'vista'
      :behindStair.has(bay.place)?'blind'
      :glazed.has(bay.place)?'window':'alcove'}));
}
/** Every bay a gallery did not take: the window flank, the ends, and any
 *  of the gallery flank left over. */
export function windowBays(rooms:GalleryRoom[]):ScreenSpec[]{
  const h=hallOf(rooms), {plan,galleryFlank}=places(rooms);
  const taken=new Set(galleryFlank.slice(0,rooms.length||1));
  return plan.bays.filter(b=>!taken.has(b.index)).map(b=>wall(b,h.base));
}

/**
 * The upper storey, and what it is FOR.
 *
 * Until now the second floor was a row of windows and a stair that arrived at
 * them: you could climb it and there was nothing up there. The hall itself
 * owned no walls either — `getSlots` said so in as many words — so the
 * museum's own works had nowhere to hang except inside the galleries.
 *
 * Those are the same problem. Every bay the balcony passes has a wall above
 * the arcade, nine metres up and five metres tall, facing the middle of the
 * room. Hanging the hall's own works there makes the balcony a gallery you
 * walk, puts the cube at eye level beside you, and gives the climb a reason.
 */
export function balconyWalls(rooms:GalleryRoom[]){
  const h=hallOf(rooms);
  // The glazed flank is glass from the floor to the vault, so there is no
  // wall over it. Read the same way the arcade reads it, from the same list
  // in the same order, or the two will disagree about which flank is which.
  const glazed=new Set(fillers(rooms)
    .filter(f=>f.role==='window').map(f=>f.bay.place));
  // Clear of the stone, not flush with it: a frame has depth, and the wall
  // behind is bent.
  const clear=.07;
  return hallPlan(rooms).bays.filter(b=>!glazed.has(b.index)).map((b,i)=>({
    place:b.index, id:'hall-u'+b.index, name:'幻境大廳 · 樓座 '+(i+1),
    x:b.x+Math.sin(b.facing)*clear, z:b.z+Math.cos(b.facing)*clear,
    base:h.base+screenHeight, facing:b.facing,
  }));
}
/** How far in front of the upper wall a visitor stands to look: the middle of
 *  the balcony band, not the three and a quarter metres a gallery allows. */
export const balconyStand=.9;

// A portal is the doorway in one screen. Walking into it carries the visitor
// into that museum or exhibition; the hall is the index, so adding a category
// adds a doorway rather than a new building.
export interface Portal {
  id:string; name:string; floor:Floor;
  x:number; z:number; base:number; yaw:number; width:number; height:number;
  /** False for an entrance that is shown but not yet built. */
  open:boolean;
  contactDepth?:number;
  blurb?:string;
}
export function portals(rooms:GalleryRoom[]):Portal[]{
  return screens(rooms).map(s=>({
    id:s.id,name:s.name,floor:s.floor,blurb:s.blurb,open:s.open,base:s.base,
    x:s.x, z:s.z, yaw:s.facing, width:portalWidth, height:portalHeight,
  }));
}

function customDoor(g:Suite){
  const plan=g.blueprint!,e=plan.entry,{p,yaw}=entryPose(plan);
  const opening='wall' in e?plan.walls.find(w=>w.id===e.wall)?.opening:undefined;
  return {x:g.minX+p[0],z:g.minZ+p[1],yaw:yaw+Math.PI,width:opening?.width??1.45,contactDepth:.65};
}
function customArrival(g:Suite){
  const {spawn,yaw}=entryPose(g.blueprint!);
  return {at:[g.minX+spawn[0],g.base,g.minZ+spawn[1]] as Vec3,yaw};
}
/** The way back. Every detached space has one on its entry wall. */
export function templateDoor(g:Suite){
  const original={x:g.maxX-.22,z:(g.minZ+g.maxZ)/2,yaw:-Math.PI/2,width:1.45,height:2.57};
  if(!g.arrangement?.length)return original;
  const door=templateParts(g).find(p=>p.definition.door);
  if(!door)return original;
  const at=transformPartPoint(door,[door.definition.p[0]-.15,door.definition.p[1],door.definition.p[2]]);
  return {x:(g.minX+g.maxX)/2+at[0],z:(g.minZ+g.maxZ)/2+at[2],yaw:original.yaw+door.angle*Math.PI/180,width:1.45*door.scale[2],height:2.57*door.scale[1]};
}
export function returnPortals(rooms:GalleryRoom[]):Portal[]{
  return suites(rooms).map(g=>({
    id:g.id,name:'返回幻境大廳',floor:1,base:g.base,open:true,
    ...(g.blueprint?{height:2.57,...customDoor(g)}:templateDoor(g)),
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
    at:[g.maxX-2.65,g.base,(g.minZ+g.maxZ)/2+.68] as Vec3,yaw:Math.PI/2,
    ...(g.blueprint?customArrival(g):g.arrangement?.length?(()=>{
      const d=templateDoor(g);
      return {at:[Math.max(g.minX+.35,Math.min(g.maxX-.35,d.x+2.45*Math.sin(d.yaw))),g.base,Math.max(g.minZ+.35,Math.min(g.maxZ-.35,d.z+2.45*Math.cos(d.yaw)))] as Vec3,yaw:d.yaw+Math.PI};
    })():{}),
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

/** Movable furnishings are placed clear of the entrance axis and the circular dais. */
export function hallPlinths(rooms:GalleryRoom[]){
  const h=hallOf(rooms);
  return [[.62,-.14,1.46,.55],[-.60,.46,1.14,.43]].map(([side,along,height,radius],i)=>({
    id:'plinth-'+i,x:h.cx+side*h.half,z:h.cz+along*h.straight,base:h.base,radius,height,turn:i*1.9,
  }));
}
export type Plinth=ReturnType<typeof hallPlinths>[number];
export const benchRadius=2.65, benchSpan=2.2;
export function hallBench(rooms:GalleryRoom[]){
  const h=hallOf(rooms),x=h.cx-.70*h.half,z=h.cz-.17*h.straight;
  return {x,z,base:h.base,radius:benchRadius,span:benchSpan,
    turn:Math.atan2(x-h.cx,z-h.cz),seat:.65,width:1.12,...arcReach(benchRadius,benchSpan,benchSection)};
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
/**
 * Something the walk will not pass through. A box, unless it names a centre
 * and a radius — the dais is round, and squaring it off is wrong either way
 * round: to its diameter it stops the visitor a metre and a half out at the
 * diagonals, inside it they walk a metre into the stone.
 */
export interface Obstacle extends Bounds {
  bottom:number; top:number;
  cx?:number; cz?:number; radius?:number;
  oriented?:{x:number;z:number;hw:number;hd:number;cos:number;sin:number};
}
type TemplateFloor={room:string;points:Point[];height:number;bounds:Bounds};
function templateNavigation(g:Suite,stands:ReadonlySet<string>){
  const cx=(g.minX+g.maxX)/2,cz=(g.minZ+g.maxZ)/2;
  const solids:Obstacle[]=[],floors:TemplateFloor[]=[];
  function solid(x:number,z:number,w:number,d:number,angle:number,bottom:number,top:number){
    const cos=Math.cos(angle),sin=Math.sin(angle),hw=w/2,hd=d/2;
    const ex=Math.abs(cos)*hw+Math.abs(sin)*hd,ez=Math.abs(sin)*hw+Math.abs(cos)*hd;
    solids.push({minX:x-ex,maxX:x+ex,minZ:z-ez,maxZ:z+ez,bottom,top,oriented:{x,z,hw,hd,cos,sin}});
  }
  for(const part of templateParts(g)){
    const def=part.definition,[x,y,z]=part.p;
    const top=g.base+y+def.size[1]*part.scale[1]/2,bottom=2*(g.base+y)-top;
    function world(u:number,v:number):Point{
      const [a,,b]=transformPartPoint(part,[u,def.p[1],v]);return [cx+a,cz+b];
    }
    if(def.floor){
      const points=def.floor.map(([u,v])=>world(u,v)),xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
      floors.push({room:g.id,points,height:g.base+y-def.p[1],bounds:{minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)}});
    }
    for(const [a,b,c,d] of def.edges??[]){
      const [u,v]=world(a,b),[j,k]=world(c,d);
      solid((u+j)/2,(v+k)/2,Math.hypot(j-u,k-v),.08,Math.atan2(v-k,j-u),bottom,top);
    }
    if(def.solid||def.fixture!==undefined||def.category==='座椅'||(def.virtual&&def.slot==='stand'&&(stands.has(g.id)||stands.has(g.id+'-'+part.id)))){
      solid(cx+x,cz+z,def.size[0]*part.scale[0],def.size[2]*part.scale[2],part.angle*Math.PI/180,bottom,top);
    }
  }
  return {solids,floors};
}
function onTemplateFloor(f:TemplateFloor,x:number,z:number){
  if(!contains(f.bounds,x,z))return false;
  return f.points.every(([a,b],i)=>{
    const [c,d]=f.points[(i+1)%f.points.length];return (c-a)*(z-b)-(d-b)*(x-a)>=-.00001;
  });
}
export function galleryAt(plan:Building,x:number,z:number){
  const floor=plan.templateFloors.find(f=>onTemplateFloor(f,x,z));
  return (floor&&plan.galleries.find(g=>g.id===floor.room))||plan.galleries.find(g=>contains(g,x,z));
}
export function museumPlan(rooms:GalleryRoom[], displayedStands: ReadonlySet<string> = new Set()){
  const hall=hallOf(rooms), galleries=suites(rooms).filter(g=>!g.placeholder);
  // Template objects collide where their own edges say, in a template room
  // that has been rearranged and in any room built on a blueprint.
  const edited=galleries.filter(g=>g.arrangement?.length||(g.blueprint&&templateParts(g).length)).map(g=>templateNavigation(g,displayedStands));
  const closedDoors=new Map(galleries.filter(g=>g.blueprint).map(g=>[g.id,closedRoomDoors(g.blueprint!,templateParts(g))]));
  const walls:BoxSpec[]=[];
  for(const g of galleries){
    if(g.blueprint||g.arrangement?.length)continue;
    const top=g.base+g.design.height, gap=returnPortals(rooms).find(p=>p.id===g.id)!;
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
  const pedestals=galleries.flatMap(g=>{
    if(g.blueprint||g.arrangement?.length)return [];
    const cx=(g.minX+g.maxX)/2,cz=(g.minZ+g.maxZ)/2;
    const solids=g.design.fixtures.map(f=>box(cx+f.x,g.base+f.h/2,cz+f.z,f.w,f.h,f.d));
    if(displayedStands.has(g.id)&&g.design.model!=='oval'){
      const [x,z]=g.design.stand;
      solids.push(box(cx+x,g.base+.465,cz+z,1.48,.93,1.48));
    }
    return solids;
  });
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
  const obstacles:Obstacle[]=[...[...walls,...pedestals,...stands].map(b=>({
    ...footprint(b),bottom:b.center[1]-b.size[1]/2,top:b.center[1]+b.size[1]/2,
  })),...screenBoxes,...edited.flatMap(n=>n.solids),
    // The dais. Too tall to step onto and nothing is meant to stand on it,
    // so it is walked around rather than over — and it is ROUND, which a
    // box cannot say: squared off to its diameter it stops the visitor a
    // metre and a half out at the diagonals, and squared off inside it lets
    // them walk a metre into the stone.
    {minX:hall.cx-daisRadius,maxX:hall.cx+daisRadius,
     minZ:hall.cz-daisRadius,maxZ:hall.cz+daisRadius,
     bottom:hall.base,top:hall.base+daisHeight,
     cx:hall.cx,cz:hall.cz,radius:daisRadius}];
  return {hall,galleries,walls,obstacles,closedDoors,templateFloors:edited.flatMap(n=>n.floors),stair:hallStair(rooms)};
}
export type Building=ReturnType<typeof museumPlan>;

/**
 * The height of the floor under a point, or null where there is no floor. The
 * hall is a disc with nothing but void beyond it, so the platform edge is a
 * real edge: steps off it are refused rather than dropping the visitor into the
 * dark. Outside the hall and outside a gallery there is no floor at all.
 */
/**
 * The curving flight up to the balcony, and the balcony deck it lands on.
 *
 * Everything here follows from the hall: the climb is the height of the
 * arcade, the slope is chosen, and the sweep of the arc is whatever those
 * two require. Fixing the sweep instead and letting the slope fall out of it
 * would make the stair steeper every time the room grew.
 */
export const stairSlope=.49;      // about 26°, read off the design
/** As steep as the flight is allowed to get when the ring is crowded. */
export const stairSteepest=.78;
/**
 * How much of the flight is a flat bottom landing.
 *
 * Without one the flight is a helix from its first millimetre, so the only
 * place a visitor may step onto it is where it is still under the 20 cm the
 * walk will climb: 2.1 degrees of 99, an arc 41 cm long. Ten degrees up it
 * is already a metre high — a wall. Everyone who tried to use the stair
 * walked into its side and stopped, which is why it read as not connected
 * to anything.
 *
 * A flat bottom is what a real flight has, and it makes the whole of that
 * stretch a place you can step on from any direction.
 */
export const stairFoot=.12;
/** Where the flight has got to, as a fraction of its rise, `t` along it. */
export function stairClimb(t:number,foot=stairFoot){
  return t<=foot?0:(t-foot)/(1-foot);
}
export const stairWidth=2.5;
export function hallStair(rooms:GalleryRoom[]){
  const h=hallOf(rooms);
  const radius=h.half-2.6;        // clear of the balcony's inner edge below
  const rise=screenHeight;

  // The flight has to miss two things. The galleries, because it is a solid
  // climbing to nine metres and `ground()` lifts off the floor underneath
  // it, so an entrance behind it cannot be walked into at all. And the
  // bearing the visit begins on, because `hallEntry` puts the visitor at eye
  // height above the hall's base — on the flight that is inside the stone.
  //
  // Round the near end, which is the one no gallery stands on. Bearings
  // here are measured from that end's own centre, in the slot convention:
  // a quarter turn is the +x junction, a half turn is the apex the visit
  // begins on, three quarters is the -x junction.
  //
  // The flight has to live inside this half-round, between the two
  // junctions — a quarter turn and three quarters. Past either of them the
  // outline stops being a circle about this centre, so the head loses the
  // balcony it is supposed to land on, and it starts eating into the
  // glazed flank. It needs 99 degrees of the 180 available, which means
  // the apex the visit begins on always falls somewhere under it.
  //
  // So the flight stays and the ARRIVAL moves. See `hallEntry`.
  const span=Math.min(Math.PI*.92,rise/(stairSlope*radius));
  const from=Math.PI/2+.08;
  return {cx:h.cx,cz:h.cz-h.straight/2,base:h.base,
    radius,width:stairWidth,rise,span,from,
    // The pitch of the climbing part, which is steeper than the whole arc
    // because the bottom of it is flat.
    slope:rise/((1-stairFoot)*span*radius),
    foot:stairFoot,
    /** The balcony it lands on: a band inside the outline, along the walls. */
    // Inset from the wall and short of the lip, so the walkable strip is
    // strictly inside the slab that is drawn and no step lands on nothing.
    deck:{inset:.1,width:balconyWidth-.22,top:h.base+rise},
    // A flat landing where the flight meets the balcony. Without it the top
    // tread is nine tenths of a metre short of the deck's inner edge, and
    // the visitor has to know to steer outward or they climb to a dead end.
    landing:{from:Math.PI/2+.08+span,span:.45,
      inner:radius-stairWidth/2,outer:h.half-.1,top:h.base+rise}};
}

/** Bearing from the middle of the hall, in the slot convention. */
const bearing=(h:{cx:number;cz:number},x:number,z:number)=>
  Math.atan2(x-h.cx,z-h.cz);
/** `a` brought into [from, from + 2π). */
const since=(a:number,from:number)=>{
  const t=(a-from)%(2*Math.PI);
  return t<0?t+2*Math.PI:t;
};

/**
 * Every surface there is at one point on the plan, lowest first.
 *
 * There used to be one answer per point, and with the balcony running as a
 * band just inside the wall that answer was nine metres in front of every
 * arch — so no gallery could be walked into at all. A floor and the balcony
 * over it are both real; which one is underfoot depends on where the
 * visitor's feet are, and that is not a property of the point.
 */
export function surfaces(x:number,z:number,plan:Building):number[]{
  const floors=plan.templateFloors.filter(f=>onTemplateFloor(f,x,z));
  if(floors.length)return floors.map(f=>f.height);
  // A blueprint room's whole plot is floor; its walls, drawn or template, are
  // what keep a visitor in.
  const g=plan.galleries.find(r=>(r.blueprint||!r.arrangement?.length)&&contains(r,x,z));
  if(g){
    if(g.design.model==='oval'){
      const cx=(g.minX+g.maxX)/2,cz=(g.minZ+g.maxZ)/2;
      const angle=Math.atan2((z-cz)/(g.design.depth/2),(x-cx)/(g.design.width/2));
      const inset=Math.abs(angle)<.40 ? .24 : .85;
      const radial=((x-cx)/(g.design.width/2-inset))**2+((z-cz)/(g.design.depth/2-inset))**2;
      if(radial>1)return [];
    }
    return [g.base];
  }
  const h=plan.hall;
  const found:number[]=[];
  const s=plan.stair;
  if(s){
    // The flight is struck on the middle of the half-round END, not on the
    // middle of the hall — it hugs that end's wall. Measured from the hall's
    // own centre it was a ring of ramp floating in the middle of a long
    // room, attached to nothing.
    const out=Math.hypot(x-s.cx,z-s.cz);
    const along=since(bearing(s,x,z),s.from);
    if(along<=s.span&&Math.abs(out-s.radius)<=s.width/2)
      found.push(s.base+s.rise*stairClimb(along/s.span));
    const onto=since(bearing(s,x,z),s.landing.from);
    if(onto<=s.landing.span&&out>=s.landing.inner&&out<=s.landing.outer)
      found.push(s.landing.top);
    // The balcony runs along the flanks, so it is a band measured from the
    // outline, not a ring measured from a point.
    if(inside(h,x,z,s.deck.inset)&&!inside(h,x,z,s.deck.inset+s.deck.width))
      found.push(s.deck.top);
  }
  if(inside(h,x,z,.55))found.push(h.base);
  return found.sort((a,b)=>a-b);
}
/**
 * What is underfoot. `from` is the height the asker's feet are at, and the
 * answer is the HIGHEST surface they could step up onto from there — which is
 * how a visitor on the hall floor walks under the balcony and into a gallery
 * while a visitor on the balcony walks along it.
 *
 * Not the nearest: at the foot of the flight the floor and the first tread
 * are both at nought, and a visitor who takes the nearer of the two takes the
 * floor every time, so the ramp rises away over their head and they never
 * climb. Walking onto a ramp means choosing the thing that goes up.
 *
 * If nothing is in reach it gives the nearest anyway, so the caller's own
 * rise limit is what refuses the move rather than this function guessing.
 */
export function ground(x:number,z:number,plan:Building,from?:number):number|null{
  const all=surfaces(x,z,plan);
  if(!all.length)return null;
  if(from===undefined)return all[all.length-1];
  const reachable=all.filter(y=>Math.abs(y-from)<=walkRise);
  if(reachable.length)return reachable[reachable.length-1];
  return all.reduce((best,y)=>Math.abs(y-from)<Math.abs(best-from)?y:best);
}
/**
 * The walking contract, in one place because the stair depends on all three
 * at once: a ramp is only climbable if one step along it rises less than
 * `walkRise`, and one step is `walkSpeed * walkSlice` long. Scattered across
 * two files these numbers could drift apart and the staircase would quietly
 * become a wall.
 */
export const walkSpeed=6.5;
/** Each collision check advances at most one 15 cm atrium floor cell. */
export const walkSlice=.15/walkSpeed;
/** The tallest step the walk will take in one go. */
export const walkRise=.20;

/** Integrate one control axis, including the time spent at full speed. */
function rampAxis(value:number,target:number,dt:number){
  const difference=target-value;
  const rate=target===0?20:9;
  const ramp=Math.min(dt,Math.abs(difference)/rate);
  const next=ramp<dt?target:value+Math.sign(difference)*rate*ramp;
  return {next,travel:(value+next)*.5*ramp+target*(dt-ramp)};
}

export function advanceWalk(motion:{forward:number;turn:number},forward:number,turn:number,
  yaw:number,delta:number,move:(dx:number,dz:number)=>void){
  // Limit catch-up after a stalled frame, then check the floor along the arc.
  const dt=Math.min(delta,.125);
  const steps=Math.ceil(dt/walkSlice);
  for(let i=0;i<steps;i++){
    const stride=rampAxis(motion.forward,forward,dt/steps);
    const steer=rampAxis(motion.turn,turn,dt/steps);
    motion.forward=stride.next;
    motion.turn=steer.next;
    const angle=steer.travel*1.55;
    const heading=yaw+angle*.5;
    const distance=stride.travel*walkSpeed;
    if(distance)move(-Math.sin(heading)*distance,-Math.cos(heading)*distance);
    yaw+=angle;
  }
  return yaw;
}

export function walkStep(p:{x:number;y:number;z:number},dx:number,dz:number,plan:Building){
  // Separate axis steps allow sliding along a wall, and along the rim of the
  // platform rather than stopping dead at it.
  for(const axis of ['x','z'] as const){
    const step=axis==='x'?dx:dz;
    if(!step)continue;
    const x=p.x+(axis==='x'?step:0),z=p.z+(axis==='z'?step:0);
    const y=ground(x,z,plan,p.y);
    if(y===null||Math.abs(p.y-y)>walkRise)continue;
    const room=plan.galleries.find(g=>g.blueprint&&contains(g,x,z));
    if(room?.blueprint&&blocked(room.blueprint,[x-room.minX,z-room.minZ],plan.closedDoors.get(room.id)))continue;
    if(plan.obstacles.some(b=>{
      if(!(b.top>y+.12&&b.bottom<y+1.8))return false;
      // A round thing is tested round. Everything else is its box.
      if(b.oriented){
        if(x<b.minX-.26||x>b.maxX+.26||z<b.minZ-.26||z>b.maxZ+.26)return false;
        const o=b.oriented,dx=x-o.x,dz=z-o.z;
        return Math.abs(dx*o.cos-dz*o.sin)<o.hw+.26&&Math.abs(dx*o.sin+dz*o.cos)<o.hd+.26;
      }
      return b.radius!==undefined
        ? Math.hypot(x-b.cx!,z-b.cz!)<b.radius+.26
        : x>b.minX-.26&&x<b.maxX+.26&&z>b.minZ-.26&&z<b.maxZ+.26;
    }))continue;
    p.x=x;p.y=y;p.z=z;
  }
}
