// The hall's plan, checked without a browser. These are the numbers that
// everything else is built on — how many bays there are, where they meet,
// how wide a doorway is, what the collision boxes line up with — and they
// had no coverage at all while being the most-edited module in the project.
//
//   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {contains,daisRadius,hallBench,hallEntry,hallFacing,hallOf,hallOverview,
  hallPlinths,hallReach,ground,museumPlan,portalWidth,portals,ringPlaces,screens,
  suites,walkStep,windowBays,type GalleryRoom} from './building.ts';
import {openingHalf,screenFootprints} from './screen.ts';

const room=(id:string,placeholder=false):GalleryRoom=>
  ({id,name:id,floor:1,museum:id,placeholder});
/** One built gallery, one built and two listed, and a crowded ring. */
const cases:GalleryRoom[][]=[
  [room('a')],
  [room('a'),room('b',true),room('c',true)],
  [room('a'),room('b'),room('c'),room('d'),room('e')],
  Array.from({length:9},(_,i)=>room('g'+i,i%3===0)),
];
const near=(a:number,b:number,slack:number,what:string)=>
  assert.ok(Math.abs(a-b)<slack,`${what}: ${a} vs ${b}`);

test('the ring is divided once, and everything uses that division',()=>{
  for(const rooms of cases){
    const {used,places,step}=ringPlaces(rooms);
    assert.equal(used,rooms.length);
    assert.ok(places>=used,'a place for every gallery');
    near(step*places,Math.PI*2,1e-9,'the places fill the circle');
    assert.equal(screens(rooms).length+windowBays(rooms).length,places,
      'galleries plus windows account for every place');
  }
});

test('bays tile the circle: each spans its place, and they meet',()=>{
  for(const rooms of cases){
    const {step}=ringPlaces(rooms);
    const bays=[...screens(rooms),...windowBays(rooms)];
    for(const bay of bays)near(bay.span,step,1e-9,'a bay spans one place');
    // Sorted by bearing, consecutive centres are exactly one place apart.
    const h=hallOf(rooms);
    const bearings=bays.map(b=>Math.atan2(b.x-h.cx,b.z-h.cz))
      .map(a=>(a+Math.PI*4)%(Math.PI*2)).sort((a,b)=>a-b);
    for(let i=1;i<bearings.length;i++)
      near(bearings[i]-bearings[i-1],step,1e-6,'neighbouring bays meet');
  }
});

test('an arch is as wide as it claims, in geometry and in collision',()=>{
  for(const rooms of cases){
    for(const bay of screens(rooms).filter(s=>s.open)){
      const half=openingHalf(bay,portalWidth);
      // The drawn opening subtends `2·half` of the span at the bay's radius.
      near(2*half*bay.span*bay.radius,portalWidth,.01,'opening width');
      // And the collision leaves exactly that gap: the two runs of footprints
      // stop short of the middle by the same fraction.
      const left=screenFootprints(bay,14,0,.5-half);
      const right=screenFootprints(bay,14,.5+half,1);
      assert.ok(left.length&&right.length,'a wall either side of the door');
    }
  }
});

test('a visit begins on the floor, facing the middle, clear of the dais',()=>{
  for(const rooms of cases){
    const h=hallOf(rooms), [x,,z]=hallEntry(rooms);
    const out=Math.hypot(x-h.cx,z-h.cz);
    assert.ok(out>daisRadius+1,'not standing on the dais');
    assert.ok(out<h.radius-1,'not standing off the edge');
    assert.notEqual(ground(x,z,museumPlan(rooms)),null,'there is floor here');
    near(hallFacing(rooms),Math.atan2(x-h.cx,z-h.cz),1e-9,'facing the middle');
  }
});

test('the opening shot starts inside the room, behind the standing point',()=>{
  for(const rooms of cases){
    const h=hallOf(rooms), [x,,z]=hallEntry(rooms);
    const shot=hallOverview(rooms);
    const here=Math.hypot(x-h.cx,z-h.cz);
    const start=Math.hypot(shot.at[0]-h.cx,shot.at[2]-h.cz);
    assert.ok(start>here,'the camera starts further back than it ends');
    assert.ok(start<hallReach(rooms),'and never outside the arcade');
  }
});

test('furniture stands on the floor and off the dais',()=>{
  for(const rooms of cases){
    const h=hallOf(rooms);
    const pieces=[...hallPlinths(rooms).map(p=>({x:p.x,z:p.z,r:p.radius,id:p.id})),
      (b=>({x:b.x,z:b.z,r:b.radius,id:'bench'}))(hallBench(rooms))];
    for(const piece of pieces){
      const out=Math.hypot(piece.x-h.cx,piece.z-h.cz);
      assert.ok(out-piece.r>daisRadius,`${piece.id} clears the dais`);
      assert.ok(out+piece.r<hallReach(rooms),`${piece.id} is inside the arcade`);
    }
  }
});

test('furniture is inside the arrival view',()=>{
  // The frame's edge at a 56° vertical lens on a 16:10 canvas.
  const edge=Math.atan(Math.tan(28*Math.PI/180)*1.6);
  for(const rooms of cases){
    const [ex,,ez]=hallEntry(rooms), yaw=hallFacing(rooms);
    const fx=-Math.sin(yaw), fz=-Math.cos(yaw);
    const pieces=[...hallPlinths(rooms),hallBench(rooms)];
    for(const piece of pieces){
      const dx=piece.x-ex, dz=piece.z-ez;
      const ahead=dx*fx+dz*fz, side=dx*-fz+dz*fx;
      assert.ok(ahead>0,'in front of the visitor');
      assert.ok(Math.abs(Math.atan2(side,ahead))<edge,'within the frame');
    }
  }
});

test('a wall cannot be walked through',()=>{
  const rooms=cases[1], plan=museumPlan(rooms);
  const gallery=suites(rooms).find(g=>g.id==='a')!;
  // Start just inside the gallery's far wall and push hard at it.
  const walker={x:gallery.minX+1,y:gallery.base,z:(gallery.minZ+gallery.maxZ)/2};
  for(let i=0;i<40;i++)walkStep(walker,-1,0,plan);
  assert.ok(walker.x>gallery.minX-.5,'stopped at the wall');
  assert.ok(contains(gallery,walker.x,walker.z),'still in the room');
});

test('the void beyond the floor has no ground',()=>{
  const rooms=cases[1], plan=museumPlan(rooms), h=hallOf(rooms);
  assert.equal(ground(h.cx,h.cz+h.radius+4,plan),null,'past the rim');
  assert.equal(ground(h.cx,h.cz,plan),h.base,'the middle of the floor');
});

test('every gallery gets a detached space of its own',()=>{
  for(const rooms of cases){
    const rooms2=suites(rooms);
    assert.equal(rooms2.length,rooms.length);
    for(let i=0;i<rooms2.length;i++)for(let j=i+1;j<rooms2.length;j++){
      const a=rooms2[i], b=rooms2[j];
      const apart=a.maxX<b.minX||b.maxX<a.minX||a.maxZ<b.minZ||b.maxZ<a.minZ;
      assert.ok(apart,`${a.id} and ${b.id} do not overlap`);
    }
    for(const p of portals(rooms))
      assert.ok(Math.hypot(p.x-hallOf(rooms).cx,p.z-hallOf(rooms).cz)>1,
        'a portal is out on the ring');
  }
});
