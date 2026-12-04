// The hall's plan, checked without a browser. These are the numbers that
// everything else is built on — how many bays there are, where they meet,
// how wide a doorway is, what the collision boxes line up with — and they
// had no coverage at all while being the most-edited module in the project.
//
//   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {archApex,archCurve,bayWidth,contains,daisRadius,ground,hallBench,hallEntry,hallFacing,hallOf,hallOverview,hallPlinths,hallReach,hallStair,museumPlan,portalHeight,portalWidth,portals,ringPlaces,screenHeight,screens,suites,type GalleryRoom,walkRise,walkSlice,walkSpeed,walkStep,windowBays} from './building.ts';
import {stairSection,sweptArc} from './sweep.ts';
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
      // The bench is a band, not a disc: what has to clear the dais is how
      // far it reaches inward, and what has to stay inside the arcade is how
      // far it reaches at all. Its radius is neither — that is the curve it
      // is drawn on.
      (b=>({x:b.x,z:b.z,r:b.inner,out:b.bulk,id:'bench'}))(hallBench(rooms))];
    for(const piece of pieces){
      const out=Math.hypot(piece.x-h.cx,piece.z-h.cz);
      assert.ok(out-piece.r>daisRadius,`${piece.id} clears the dais`);
      assert.ok(out+(('out' in piece?piece.out:piece.r) as number)<hallReach(rooms),
        `${piece.id} is inside the arcade`);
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

test('the stair can actually be climbed',()=>{
  for(const rooms of cases){
    const s=hallStair(rooms);
    // One step of the walk, at the slowest frame the walk will honour.
    const step=walkSpeed*walkSlice;
    assert.ok(step*s.slope<walkRise,
      `a ${(Math.atan(s.slope)*180/Math.PI).toFixed(0)}° flight lifts ` +
      `${(step*s.slope).toFixed(3)} m a step, over the ${walkRise} m the walk allows`);
    // And it reaches the balcony rather than stopping short of it.
    assert.ok(Math.abs(s.rise-screenHeight)<1e-9,'it climbs the whole storey');
    assert.ok(s.radius+s.width/2>s.deck.inner,'its top edge meets the deck');
  }
});

test('the flight is ground at its foot, at its head, and nowhere else',()=>{
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    const on=(along:number,out=0)=>{
      const a=s.from+along*s.span;
      return ground(h.cx+Math.sin(a)*(s.radius+out),
        h.cz+Math.cos(a)*(s.radius+out),plan);
    };
    assert.ok(Math.abs((on(0)??NaN)-s.base)<1e-9,'the foot is at floor level');
    assert.ok(Math.abs((on(1)??NaN)-(s.base+s.rise))<1e-9,'the head is at the deck');
    const middle=on(.5)??NaN;
    assert.ok(middle>s.base&&middle<s.base+s.rise,'and it climbs in between');
    // Step off the inner side of the flight and you are on the hall floor
    // again. Inward, not outward: the floor stops before the arcade, so a
    // step the other way lands in the void and tests nothing about the stair.
    assert.equal(on(.5,-s.width),h.base);
  }
});

test('the balcony is a ring you can walk, inside the arcade',()=>{
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    for(const turn of [0,1.4,3,4.7]){
      const r=(s.deck.inner+s.deck.outer)/2;
      assert.equal(ground(h.cx+Math.sin(turn)*r,h.cz+Math.cos(turn)*r,plan),
        s.deck.top,'the deck carries all the way round');
    }
    assert.ok(s.deck.outer<hallReach(rooms),'and stops short of the wall');
  }
});

test('the flight you see is the flight you can walk on',()=>{
  // The bench taught this: geometry and placement can each be right on their
  // own terms and still disagree about where the thing is. Here the mesh is
  // built exactly as Dreamscape builds it, put through the same transform,
  // and every tread is asked of ground().
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair;
    const {position}=sweptArc(s.radius,s.span,stairSection,
      {steps:72,round:0,rise:s.rise});
    const n=stairSection.length, rings=position.length/3/n;
    const turn=s.from+s.span/2, cos=Math.cos(turn), sin=Math.sin(turn);
    let checked=0;
    for(let ring=1;ring<rings-1;ring++){
      // The tread is the top of the section. Take its MIDDLE: the section's
      // two top corners sit exactly on the edge of the band ground() accepts,
      // and a test that samples the edge is testing the rounding.
      let best=-Infinity;
      for(let j=0;j<n;j++)best=Math.max(best,position[(ring*n+j)*3+1]);
      let sx=0,sz=0,k=0;
      for(let j=0;j<n;j++){
        if(Math.abs(position[(ring*n+j)*3+1]-best)>1e-9)continue;
        sx+=position[(ring*n+j)*3];sz+=position[(ring*n+j)*3+2];k++;
      }
      // Dreamscape's transform: push out by the radius, turn to the bearing
      // of the arc's middle, then stand it at the middle of the hall.
      const lx=sx/k, lz=sz/k+s.radius;
      const x=s.cx+lx*cos+lz*sin, z=s.cz-lx*sin+lz*cos;
      const under=ground(x,z,plan);
      assert.ok(under!==null,`ring ${ring} hangs over nothing`);
      assert.ok(Math.abs(under!-(s.base+best))<.02,
        `ring ${ring}: drawn at ${(s.base+best).toFixed(2)} m, walkable at ${under!.toFixed(2)} m`);
      checked++;
    }
    assert.ok(checked>50,'enough of the flight was sampled');
  }
});

test('the stair never climbs across a gallery entrance',()=>{
  // It is a solid rising to nine metres. Across an arch it does not merely
  // hide it — ground() lifts off the floor there, so the visitor cannot walk
  // into that gallery at all. `fan` always seats the galleries around the
  // far bearing, so the flight has to take what they leave.
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    const {step}=ringPlaces(rooms);
    for(const p of portals(rooms)){
      const a=Math.atan2(p.x-h.cx,p.z-h.cz);
      // Each end of the arch, not just its middle.
      for(const edge of [-step/2,0,step/2]){
        const along=(((a+edge)-s.from)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
        assert.ok(along>s.span,
          `${p.name} sits ${(along*180/Math.PI).toFixed(0)}° into a ` +
          `${(s.span*180/Math.PI).toFixed(0)}° flight`);
      }
    }
  }
});

test('the head of the flight is continuous with the balcony',()=>{
  // The top tread is most of a metre short of the deck's inner edge, so
  // without a landing the climb ends in mid-air and the visitor has to know
  // to steer outward. Walk the last stretch and the balcony's first, and
  // check no step is taller than the walk will take.
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    const at=(a:number,r:number)=>ground(h.cx+Math.sin(a)*r,h.cz+Math.cos(a)*r,plan);
    // One continuous walk: the last of the climb, then the landing, then
    // out onto the deck. A test that jumps is testing nothing.
    const stride=walkSpeed*walkSlice;
    const climb=s.span*.14*s.radius, cross=s.landing.span*s.radius;
    const steps=Math.ceil((climb+cross)/stride);
    let last=at(s.from+s.span*.86,s.radius);
    assert.ok(last!==null,'the last stretch of the flight is floor');
    for(let k=1;k<=steps;k++){
      const run=(k/steps)*(climb+cross);
      const a=run<=climb
        ? s.from+s.span*(.86+.14*(run/climb))
        : s.from+s.span+(run-climb)/s.radius;
      const t=run<=climb?0:(run-climb)/cross;
      const r=s.radius+((s.deck.inner+s.deck.outer)/2-s.radius)*t;
      const y=at(a,r);
      assert.ok(y!==null,`step ${k} off the top of the flight is over nothing`);
      assert.ok(Math.abs(y!-last!)<=walkRise,
        `step ${k} changes ${(y!-last!).toFixed(2)} m`);
      last=y;
    }
    assert.ok(Math.abs(last!-s.deck.top)<1e-9,'and arrives on the balcony');
  }
});

test('a visitor can actually walk up the stair to the balcony',()=>{
  // End to end, through the real walkStep: start at the foot, steer along
  // the arc, and arrive on the deck. Every other test here checks a number;
  // this one checks the thing the numbers are for.
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    const stride=walkSpeed*walkSlice;
    // Start on the FLOOR, short of the flight, and walk on. Standing the
    // visitor a little way up the ramp but at floor height asks them to
    // climb the whole of that first step at once, which is not what walking
    // onto a ramp is.
    const foot=s.from-.25;
    const p={x:h.cx+Math.sin(foot)*s.radius,y:h.base,
      z:h.cz+Math.cos(foot)*s.radius};
    const steps=Math.ceil((.25+s.span+s.landing.span)*s.radius/stride)+40;
    // "Past the top" and "not yet at the foot" both read as a large angle
    // since the foot — one is a few degrees short of a full turn. Only once
    // the visitor has actually been on the flight does leaving its arc mean
    // they have reached the top.
    let boarded=false;
    for(let k=0;k<steps;k++){
      // The tangent of the arc at wherever the visitor has got to, easing
      // outward once past the top so they cross the landing onto the deck.
      const a=Math.atan2(p.x-h.cx,p.z-h.cz);
      const since=((a-s.from)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
      if(since<=s.span)boarded=true;
      const out=boarded&&since>s.span?.45:0;
      const t={x:Math.cos(a)+Math.sin(a)*out,z:-Math.sin(a)+Math.cos(a)*out};
      const len=Math.hypot(t.x,t.z);
      walkStep(p,t.x/len*stride,t.z/len*stride,plan);
    }
    assert.ok(Math.abs(p.y-s.deck.top)<.05,
      `climbed to ${p.y.toFixed(2)} m, balcony is at ${s.deck.top.toFixed(2)} m`);
  }
});

test('the arch leaves the floor vertical and meets at a point',()=>{
  const half=portalWidth/2, apex=archApex;
  const {offset,radius}=archCurve();
  // The right-hand arc is struck from (-offset, 0). It has to pass through
  // the foot of the jamb and through the apex, or it is not this arch.
  near(Math.hypot(half+offset,0),radius,1e-9,'through the foot of the jamb');
  near(Math.hypot(offset,apex),radius,1e-9,'through the point');
  // Vertical at the foot: the radius there is horizontal.
  near(Math.atan2(0,half+offset),0,1e-9,'the jamb leaves the floor upright');
  // And a real point, not a dome: the two arcs meet at an angle.
  const lean=Math.atan2(offset,apex);
  assert.ok(lean>.4,`the arcs meet at ${(2*lean*180/Math.PI).toFixed(0)}°, too blunt`);
});

test('the arch is taller than the wall it is cut from is thick, and fits it',()=>{
  assert.ok(archApex<screenHeight,'the point stays under the balcony');
  assert.ok(portalHeight<archApex,'fittings hang below the point');
  assert.ok(portalWidth<bayWidth,'and a pier is left either side');
});
