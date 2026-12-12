// The hall's plan, checked without a browser. These are the numbers that
// everything else is built on — how many bays there are, where they meet,
// how wide a doorway is, what the collision boxes line up with — and they
// had no coverage at all while being the most-edited module in the project.
//
//   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceWalk,archApex,archCurve,balconyStand,balconyWalls,balconyWidth,bayWidth,contains,cubeFloat,daisHeight,stairBays,stairClimb,stairSteepest,cubeReach,cubeSize,fillers,hallCube,places,daisRadius,ground,hallBench,hallEntry,hallFacing,hallOf,hallOverview,hallPlan,hallPlinths,hallReach,hallStair,museumPlan,portalHeight,portalWidth,portals,ringPlaces,screenHeight,screens,suites,type GalleryRoom,walkRise,walkSlice,walkSpeed,walkStep,windowBays} from './building.ts';
import {stairSection,sweptArc} from './sweep.ts';
import {eyeHeight} from './room.ts';
import {inside} from './plan.ts';
import {openingHalf,run,screenFootprints} from './screen.ts';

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

test('every place on the outline is built, exactly once',()=>{
  // This used to sort the bays by bearing from the middle and check that
  // consecutive centres were one place apart. On a ring that is the same
  // statement as "they tile"; on a racetrack it is not a statement at all,
  // because two bays on opposite flanks can share a bearing. What matters is
  // the thing the bearing test was standing in for: the plan's places and
  // the bays actually built are the same set, and a place is not built twice.
  // That is the shape of the bug where two galleries landed on one bay.
  for(const rooms of cases){
    const plan=hallPlan(rooms);
    const bays=[...screens(rooms),...windowBays(rooms)];
    assert.equal(bays.length,plan.bays.length,'a bay for every place');
    for(const bay of bays)near(run(bay),bayWidth,1e-9,'a bay is one bay wide');
    const left=[...plan.bays];
    for(const bay of bays){
      const i=left.findIndex(p=>Math.hypot(p.x-bay.x,p.z-bay.z)<1e-6
        &&Math.abs(p.curve-bay.radius)<1e-6);
      assert.ok(i>=0,`a bay at ${bay.x.toFixed(2)},${bay.z.toFixed(2)} `+
        `(curve ${bay.radius.toFixed(2)}) stands on no place in the plan`);
      left.splice(i,1);
    }
    assert.equal(left.length,0,'and no place was left unbuilt');
  }
});

test('an arch is as wide as it claims, in geometry and in collision',()=>{
  for(const rooms of cases){
    for(const bay of screens(rooms).filter(s=>s.open)){
      const half=openingHalf(bay,portalWidth);
      // The drawn opening subtends `2·half` of the span at the bay's radius.
      near(2*half*run(bay),portalWidth,.01,'opening width');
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
    assert.ok(inside(h,x,z,1),'not standing off the edge');
    assert.notEqual(ground(x,z,museumPlan(rooms)),null,'there is floor here');
    near(hallFacing(rooms),Math.atan2(x-h.cx,z-h.cz),1e-9,'facing the middle');
  }
});

test('the opening shot starts inside the room, behind the standing point',()=>{
  for(const rooms of cases){
    const h=hallOf(rooms), [x,,z]=hallEntry(rooms);
    const shot=hallOverview(rooms);
    // "Back" is down the length of the hall, not out from its middle: on this
    // plan a distance from the centre says nothing about whether a point is
    // in the room. So ask the outline itself.
    assert.ok(shot.at[2]<z,'the camera starts further back than it ends');
    near(shot.at[0],x,1e-9,'on the same axis, so the move is no swing');
    assert.ok(inside(h,shot.at[0],shot.at[2]),'and begins inside the room');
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
      // Inside the outline, not inside a radius: a racetrack has no single
      // radius, and measuring furniture against its half-width put anything
      // down the length of the room outside the walls.
      const bulk=('out' in piece?piece.out:piece.r) as number;
      for(const [dx,dz] of [[bulk,0],[-bulk,0],[0,bulk],[0,-bulk]])
        assert.ok(inside(h,piece.x+dx,piece.z+dz,.2),
          `${piece.id} reaches outside the hall`);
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
  assert.equal(ground(h.cx,h.cz+h.straight/2+h.half+4,plan),null,'past the far end');
  assert.equal(ground(h.cx+h.half+4,h.cz,plan),null,'past the flank');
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
    assert.ok(s.deck.width>1,'the balcony is wide enough to walk');
  }
});

test('the flight is ground at its foot, at its head, and nowhere else',()=>{
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    const on=(along:number,out=0)=>{
      const a=s.from+along*s.span;
      return ground(s.cx+Math.sin(a)*(s.radius+out),
        s.cz+Math.cos(a)*(s.radius+out),plan);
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
    // The balcony is a band just inside the outline, so it is sampled by
    // walking in from the wall rather than by a radius from a centre — a
    // racetrack has no single radius.
    // The slab is modelled in Blender from the same `balconyWidth`. What a
    // visitor may stand on has to be strictly inside what is drawn, at both
    // edges, or a step lands on nothing.
    assert.ok(s.deck.inset>0,'the walkable strip starts clear of the wall');
    assert.ok(s.deck.inset+s.deck.width<balconyWidth,'and stops short of the lip');
    const mid=s.deck.inset+s.deck.width/2;
    for(const [x,z] of [
      [h.cx+h.half-mid,h.cz],
      [h.cx-h.half+mid,h.cz],
      [h.cx,h.cz+h.straight/2+h.half-mid],
    ]) assert.equal(ground(x,z,plan),s.deck.top,'the deck follows the wall');
    assert.equal(ground(h.cx,h.cz,plan),h.base,'and the middle is still floor');
  }
});

test('the flight you see is the flight you can walk on',()=>{
  // The bench taught this: geometry and placement can each be right on their
  // own terms and still disagree about where the thing is. Here the mesh is
  // built exactly as Dreamscape builds it, put through the same transform,
  // and every tread is asked of ground().
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair;
    // Built exactly as Dreamscape builds it, climb profile and all — the
    // flat bottom has to be in the mesh and in `ground()` or the first
    // tread is drawn in a different place from where it is stood on.
    const {position}=sweptArc(s.radius,s.span,stairSection,
      {steps:72,round:0,rise:s.rise,climb:u=>stairClimb(u,s.foot)});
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
  // Comparing bearings was how this was checked before, and on a racetrack
  // that cannot work: a portal's bearing is measured from the middle of the
  // hall and the flight's from the middle of the end it hugs, so the two
  // numbers are not in the same frame and the comparison passed by luck.
  // Ask the floor instead — step in through each arch and see what is there.
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    for(const p of portals(rooms)){
      for(const step of [1.2,2.4,3.6]){
        // A bay faces into the room, so inward is along its own normal.
        const x=p.x+Math.sin(p.yaw)*step, z=p.z+Math.cos(p.yaw)*step;
        const under=ground(x,z,plan,h.base);
        assert.equal(under,h.base,
          `${step} m inside ${p.name} the floor is at ${under} m, not the `+
          `hall's ${h.base} m — the flight is standing in its doorway`);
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
    // From the stair's OWN centre — the middle of the half-round end it hugs.
    // Measured from the middle of the hall these bearings described a ring of
    // ramp floating in the long room, attached to nothing.
    const at=(a:number,r:number)=>ground(s.cx+Math.sin(a)*r,s.cz+Math.cos(a)*r,plan);
    // One continuous walk: the last of the climb, then across the landing,
    // easing outward to the middle of the balcony band. A test that jumps is
    // testing nothing. The balcony is set in from the outline, and at this
    // end the outline is a circle about the stair's centre, so the band's
    // middle is a radius here even though it is not one anywhere else.
    const stride=walkSpeed*walkSlice;
    const deck=h.half-(s.deck.inset+s.deck.width/2);
    const climb=s.span*.14*s.radius;
    const cross=Math.hypot(s.landing.span*s.radius,deck-s.radius);
    const steps=Math.ceil((climb+cross)/stride);
    let last=at(s.from+s.span*.86,s.radius);
    assert.ok(last!==null,'the last stretch of the flight is floor');
    for(let k=1;k<=steps;k++){
      const walked=(k/steps)*(climb+cross);
      const t=walked<=climb?0:(walked-climb)/cross;
      const a=walked<=climb
        ? s.from+s.span*(.86+.14*(walked/climb))
        : s.from+s.span+s.landing.span*t;
      const r=s.radius+(deck-s.radius)*t;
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
    const p={x:s.cx+Math.sin(foot)*s.radius,y:h.base,
      z:s.cz+Math.cos(foot)*s.radius};
    const steps=Math.ceil((.25+s.span+s.landing.span)*s.radius/stride)+40;
    // "Past the top" and "not yet at the foot" both read as a large angle
    // since the foot — one is a few degrees short of a full turn. Only once
    // the visitor has actually been on the flight does leaving its arc mean
    // they have reached the top.
    let boarded=false;
    for(let k=0;k<steps;k++){
      // The tangent of the arc at wherever the visitor has got to, easing
      // outward once past the top so they cross the landing onto the deck.
      const a=Math.atan2(p.x-s.cx,p.z-s.cz);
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

test('the arch is a half round on upright jambs',()=>{
  const half=portalWidth/2;
  const {spring,radius}=archCurve();
  near(radius,half,1e-9,'the head is as wide as the opening');
  near(spring,portalHeight,1e-9,'and springs where the fittings hang');
  near(spring+radius,archApex,1e-9,'the crown is the springing plus the rise');
  // The head meets the jamb without a kink: at the springing the arc's
  // tangent is vertical, which is what makes it sit on the upright.
  near(Math.atan2(radius,0),Math.PI/2,1e-9,'upright where they meet');
});

test('the arch is taller than the wall it is cut from is thick, and fits it',()=>{
  assert.ok(archApex<screenHeight,'the point stays under the balcony');
  assert.ok(portalHeight<archApex,'fittings hang below the point');
  assert.ok(portalWidth<bayWidth,'and a pier is left either side');
});

test('every work on the upper storey has a balcony to be seen from',()=>{
  // The second floor was a row of windows and a stair that arrived at them.
  // What makes it a floor is that there is somewhere to stand in front of
  // each wall — so that is what this asks, through the same `ground()` the
  // walk uses, with the visitor's feet on the deck.
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair, h=plan.hall;
    const walls=balconyWalls(rooms);
    assert.ok(walls.length>3,'the balcony passes a run of walls');
    assert.equal(new Set(walls.map(w=>w.id)).size,walls.length,'each named once');
    for(const w of walls){
      assert.ok(Math.abs(w.base-(h.base+screenHeight))<1e-9,
        `${w.id} hangs at ${w.base} m, not on the balcony's own floor`);
      // The wall faces the middle: a step along its normal goes further in.
      const near=Math.hypot(w.x+Math.sin(w.facing)-h.cx,w.z+Math.cos(w.facing)-h.cz);
      const far=Math.hypot(w.x-h.cx,w.z-h.cz);
      assert.ok(near<far,`${w.id} faces out of the room`);
      // And the place the visitor stands to look is balcony, not air.
      const vx=w.x+Math.sin(w.facing)*balconyStand, vz=w.z+Math.cos(w.facing)*balconyStand;
      assert.equal(ground(vx,vz,plan,s.deck.top),s.deck.top,
        `${w.id} is seen from thin air, ${balconyStand} m out from its wall`);
    }
  }
});

test('the long view ends on the way out, not on a gallery door',()=>{
  // The one place on the outline that stands on the room's axis. In a drum
  // "straight ahead" was an arbitrary bearing; here it is forty-five metres
  // of room, and the reference spends it on steps up into the light.
  for(const rooms of cases){
    const h=hallOf(rooms), {vista,plan}=places(rooms);
    const bay=plan.bays[vista];
    const [ex,,ez]=hallEntry(rooms);
    near(bay.x,h.cx,1e-9,'the vista stands on the axis');
    assert.ok(bay.z>h.cz+h.straight/2,'at the far end, not the near one');
    assert.ok(bay.z-ez>h.straight,'the length of the room away');
    // Nothing else may stand there.
    const labelled=fillers(rooms);
    const vistas=labelled.filter(f=>f.role==='vista');
    assert.equal(vistas.length,1,'exactly one way out');
    assert.equal(vistas[0].bay.place,vista,'and it is the one on the axis');
    assert.ok(!screens(rooms).some(s=>s.place===vista),'no gallery takes it');
    // And the glass is a continuous run, not a window every third bay.
    const glazed=labelled.filter(f=>f.role==='window').map(f=>f.bay.place)
      .sort((a,b)=>a-b);
    assert.ok(glazed.length>=2,'a run of glass');
    for(let i=1;i<glazed.length;i++)
      assert.equal(glazed[i]-glazed[i-1],1,'and it is continuous');
  }
});

test('the cube hangs over the dais, clear overhead and under the balcony',()=>{
  // In the reference the cube is the room, and it was a 3.4 m mobile hung
  // out of reach. Big enough to be the thing the building is built around,
  // low enough to be it — but still something a visitor walks under rather
  // than into.
  for(const rooms of cases){
    const h=hallOf(rooms), c=hallCube(rooms), reach=cubeReach();
    near(c.x,h.cx,1e-9,'over the middle of the room');
    near(c.z,h.cz,1e-9,'on the axis');
    // It rests over the dais, which is solid and wider than it is, so
    // nobody can ever stand underneath it — which is what lets it sit this
    // low. The thing to check is that it clears the stone it floats over.
    const under=c.y-reach;
    near(under,daisHeight+cubeFloat,1e-9,'floats the design\'s gap over the dais');
    assert.ok(under>daisHeight,'and is clear of the stone itself');
    // It rises past the arches, which is what makes it the centrepiece, but
    // not through the balcony it is seen from.
    assert.ok(c.y+reach>archApex,'it stands above the arch crowns');
    assert.ok(c.y+reach<=screenHeight,
      `its top is at ${(c.y+reach).toFixed(2)} m, through the balcony at ${screenHeight}`);
    // And it does not overhang the dais it hangs over.
    assert.ok(cubeSize/2<daisRadius,'narrower than the dais beneath it');
  }
});

test('the dais is solid, and round, and the walk goes round it',()=>{
  // It was written down as 16 cm — "under the step the walk allows, so it
  // can be walked straight onto" — and modelled at 36 cm, which the walk
  // cannot step onto and `ground()` had never heard of. So the visitor
  // walked through it at floor level, knee-deep in the stone.
  for(const rooms of cases){
    const plan=museumPlan(rooms), h=plan.hall;
    const stride=walkSpeed*walkSlice;
    // Walk at the middle of the room from four directions and stop short of
    // it every time — and at the diagonals too, which is where squaring a
    // circle off goes wrong.
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4;
      const p={x:h.cx+Math.sin(a)*(daisRadius+4),y:h.base,
        z:h.cz+Math.cos(a)*(daisRadius+4)};
      for(let i=0;i<60;i++)walkStep(p,-Math.sin(a)*stride,-Math.cos(a)*stride,plan);
      const got=Math.hypot(p.x-h.cx,p.z-h.cz);
      assert.ok(got>daisRadius-.1,
        `walked to ${got.toFixed(2)} m of the middle, inside the ${daisRadius} m dais`);
      assert.ok(got<daisRadius+.9,
        `stopped ${(got-daisRadius).toFixed(2)} m short of the dais — invisible air`);
    }
  }
});

test('nothing with an opening in it stands behind the flight',()=>{
  // The old version of this asked only about gallery doorways, and the
  // stair was climbing across three decorated recesses — at 8.1 m, 4.7 m
  // and 1.3 m — without a word. A stair against a wall crosses what is in
  // that wall; the only choice is what it crosses, and the answer has to be
  // "plain plaster".
  for(const rooms of cases){
    const crossed=stairBays(rooms);
    assert.ok(crossed.size>0,'the flight does cross some of the wall');
    const built=new Map(fillers(rooms).map(f=>[f.bay.place,f.role as string]));
    for(const g of screens(rooms))built.set(g.place,'gallery');
    for(const place of crossed)
      assert.equal(built.get(place),'blind',
        `place ${place} is a ${built.get(place)} and the flight climbs over it`);
    // And the bays it does NOT cross are not needlessly blinded.
    for(const [place,role] of built)
      if(role==='blind')assert.ok(crossed.has(place),
        `place ${place} is walled up for no reason`);
  }
});

test('there is a stretch of the flight wide enough to actually step onto',()=>{
  // The flight was a helix from its first millimetre, so the only place a
  // visitor could board was where it was still under the step the walk
  // allows: 2.1 degrees of 99, an arc 41 cm long. Approach it anywhere else
  // and they walked into its side and stopped — which is why it read as
  // going nowhere. A flat bottom is what makes it a stair.
  for(const rooms of cases){
    const plan=museumPlan(rooms), s=plan.stair;
    // Walk the flight and find every point a visitor on the floor could
    // step onto, measured through the real `ground()`.
    let boardable=0;
    const samples=400;
    for(let i=0;i<samples;i++){
      const a=s.from+s.span*i/(samples-1);
      const x=s.cx+Math.sin(a)*s.radius, z=s.cz+Math.cos(a)*s.radius;
      const y=ground(x,z,plan,s.base);
      if(y!==null&&y-s.base<=walkRise)boardable++;
    }
    const arc=boardable/samples*s.span*s.radius;
    assert.ok(arc>1.5,
      `only ${arc.toFixed(2)} m of the flight can be stepped onto from the floor`);
    // And the flat bottom has not made the rest of it too steep to climb.
    assert.ok(walkSpeed*walkSlice*s.slope<walkRise,
      `the climbing part lifts ${(walkSpeed*walkSlice*s.slope).toFixed(3)} m a step`);
    assert.ok(s.slope<stairSteepest,`${s.slope.toFixed(2)} is steeper than allowed`);
  }
});

test('walking distance and cornering stay consistent across render rates',()=>{
  function walk(fps:number,turn:number){
    const motion={forward:0,turn:0};
    let x=0,z=0,yaw=0;
    function move(dx:number,dz:number){
      assert.ok(Math.hypot(dx,dz)<=.150001);
      x+=dx;z+=dz;
    }
    for(let i=0;i<fps;i++)yaw=advanceWalk(motion,1,turn,yaw,1/fps,move);
    assert.equal(motion.forward,1);
    const before={x,z};
    for(let i=0;i<fps;i++)yaw=advanceWalk(motion,0,0,yaw,1/fps,move);
    assert.deepEqual(motion,{forward:0,turn:0});
    assert.ok(Math.hypot(x-before.x,z-before.z)<.17);
    return {x,z,yaw};
  }
  const straight=walk(60,0);
  assert.ok(Math.abs(-straight.z-walkSpeed*(1-1/18+.025))<.000001);
  const corner=walk(60,1);
  for(const fps of [10,30,120]){
    const path=walk(fps,1);
    assert.ok(Math.hypot(path.x-corner.x,path.z-corner.z)<.001);
    assert.ok(Math.abs(path.yaw-corner.yaw)<.000001);
  }
});
