import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bendPoint} from './kit.ts';

const close=(a:number,b:number,slack=1e-9)=>assert.ok(Math.abs(a-b)<slack,`${a} != ${b}`);

test('the middle of a module lands on the arc, facing along +z',()=>{
  const [x,y,z]=bendPoint(0,0,0,15,.56);
  close(x,0);close(y,0);close(z,15.28);
});

test('the concave face sits exactly at the radius',()=>{
  // +z is toward the room, so the face at out = thickness/2 is the one the
  // visitor sees, and it must be `radius` from the hall's middle.
  const [x,,z]=bendPoint(0,0,.28,15,.56);
  close(Math.hypot(x,z),15);
});

test('width along the wall is arc length at the concave face',()=>{
  const radius=15, width=8.6;
  const a=bendPoint(-width/2,0,.28,radius,.56);
  const b=bendPoint(width/2,0,.28,radius,.56);
  const sweep=Math.atan2(b[0],b[2])-Math.atan2(a[0],a[2]);
  close(sweep*radius,width,1e-9);
});

test('height is untouched',()=>{
  close(bendPoint(3.1,7.25,-.2,15,.56)[1],7.25);
});

test('bays tile: a module spans one place of the ring',()=>{
  // Eleven places, so a bay's own sweep must be a eleventh of the circle.
  const places=11, step=2*Math.PI/places, radius=8.6/step;
  const a=bendPoint(-8.6/2,0,.28,radius,.56), b=bendPoint(8.6/2,0,.28,radius,.56);
  close(Math.atan2(b[0],b[2])-Math.atan2(a[0],a[2]),step,1e-12);
});

test('bending curves away from the chord, not along it',()=>{
  // The whole reason for the cut loops in the Blender script: a vertex partway
  // along the wall must stand further out than the straight line between the
  // ends, or the bay is a flat plate standing clear of its own arch.
  const radius=15, half=4.3, mid=bendPoint(0,0,.28,radius,.56);
  const end=bendPoint(half,0,.28,radius,.56);
  assert.ok(mid[2]>end[2]+.5,'sagitta should be over half a metre here');
});
