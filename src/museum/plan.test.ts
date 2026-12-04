import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inside,layout,type Hall} from './plan.ts';

const W=8.6;
const near=(a:number,b:number,slack=1e-9,what='')=>
  assert.ok(Math.abs(a-b)<slack,`${what} ${a} vs ${b}`);

test('the bays tile the whole perimeter exactly',()=>{
  for(const [ends,sides] of [[5,2],[4,6],[6,3]]){
    const h=layout(W,ends,sides);
    near(h.perimeter,h.bays.length*W,1e-9,'perimeter');
    // Consecutive bays are one bay-width apart along the perimeter, and the
    // last wraps to the first.
    for(let i=1;i<h.bays.length;i++)
      near(h.bays[i].along-h.bays[i-1].along,W,1e-9,`gap before ${i}`);
  }
});

test('every bay sits on the outline, straight or curved',()=>{
  const h=layout(W,5,2);
  const quarter=h.straight/2;
  for(const b of h.bays){
    if(b.curve===0){
      near(Math.abs(b.x-h.cx),h.half,1e-9,`flank bay ${b.index} off the side`);
      assert.ok(Math.abs(b.z-h.cz)<=quarter+1e-9,'and between the ends');
    }else{
      near(b.curve,h.half,1e-9,'an end bay is bent to the half-width');
      const d=Math.abs(b.z-h.cz)-quarter;
      near(Math.hypot(b.x-h.cx,d),h.half,1e-9,`end bay ${b.index} off the arc`);
    }
  }
});

test('every bay faces into the room',()=>{
  const h=layout(W,5,2);
  for(const b of h.bays){
    // A step along the face's own normal has to land inside.
    const x=b.x+Math.sin(b.facing)*.5, z=b.z+Math.cos(b.facing)*.5;
    assert.ok(inside(h,x,z),`bay ${b.index} faces outward`);
    assert.ok(!inside(h,b.x-Math.sin(b.facing)*.5,b.z-Math.cos(b.facing)*.5),
      `bay ${b.index} has the room on both sides`);
  }
});

test('it is a long room, not a drum',()=>{
  const h=layout(W,5,2);
  const length=h.straight+2*h.half, width=2*h.half;
  assert.ok(length>width*1.4,
    `${length.toFixed(1)} by ${width.toFixed(1)} is not long enough to have a far end`);
});

test('two kinds of bay, and only two',()=>{
  const h=layout(W,5,2);
  const kinds=new Set(h.bays.map(b=>b.curve));
  assert.deepEqual([...kinds].sort(), [0,h.half],
    'a third curvature would need a third module and a third bake');
  assert.equal(h.bays.filter(b=>b.curve===0).length,4,'four straight bays');
  assert.equal(h.bays.filter(b=>b.curve!==0).length,10,'ten round the ends');
});

test('inside knows the room from the void',()=>{
  const h=layout(W,5,2);
  assert.ok(inside(h,h.cx,h.cz),'the middle');
  assert.ok(inside(h,h.cx,h.cz+h.straight/2+h.half-.1),'just short of the far end');
  assert.ok(!inside(h,h.cx,h.cz+h.straight/2+h.half+.1),'just past it');
  assert.ok(!inside(h,h.cx+h.half+.1,h.cz),'and past the flank');
});
