import test from 'node:test';
import assert from 'node:assert/strict';
import {SNAP,boxDistance,deadzone,glide,heldScale,placeHead,snapTurn,stepAlong,turnAbout} from './xr.ts';

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-9,`${a} ≠ ${b}`);

test('a snap turn pivots about the head, so the head does not move', ()=>{
  const rig={x:2,z:5,yaw:0}, head={x:2.6,z:4.2};
  const after=turnAbout(rig,head,SNAP);
  close(after.yaw,SNAP);
  // The head's offset from the rig, rotated with the rig, lands on the same spot.
  const local={x:head.x-rig.x,z:head.z-rig.z};
  const c=Math.cos(after.yaw),s=Math.sin(after.yaw);
  const back={x:after.x+local.x*c+local.z*s,z:after.z-local.x*s+local.z*c};
  close(back.x,head.x);close(back.z,head.z);
});

test('turning about a head at the origin of the rig only turns', ()=>{
  const after=turnAbout({x:1,z:1,yaw:.2},{x:1,z:1},-SNAP);
  close(after.x,1);close(after.z,1);close(after.yaw,.2-SNAP);
});

test('one push of the stick turns once; it re-arms only near the centre', ()=>{
  let s=snapTurn(.9,true);assert.deepEqual(s,{turn:-1,armed:false});
  s=snapTurn(.95,s.armed);assert.equal(s.turn,0);   // still held: no second turn
  s=snapTurn(.5,s.armed);assert.equal(s.armed,false); // eased, not released
  s=snapTurn(.1,s.armed);assert.equal(s.armed,true);
  assert.equal(snapTurn(-.8,true).turn,1);           // left is positive, as on the desktop
});

test('the stick rests in a dead zone and moves along the look direction', ()=>{
  assert.equal(deadzone(.1),0);
  close(deadzone(1),1);
  assert.deepEqual(stepAlong({x:0,z:-1},.05,1),{dx:0,dz:0});
  const {dx,dz}=stepAlong({x:0,z:-2},-1,.5,1.6); // full forward for half a second
  close(dx,0);close(dz,-.8);
});

test('placeHead puts the head, not the rig, on the target', ()=>{
  for(const yaw of [0,Math.PI/2,-2.1]){
    const local={x:.7,z:-.4}, rig=placeHead({x:5,z:-3},yaw,local);
    const c=Math.cos(yaw), s=Math.sin(yaw);
    const head={x:rig.x+local.x*c+local.z*s, z:rig.z-local.x*s+local.z*c};
    assert.ok(Math.abs(head.x-5)<1e-9&&Math.abs(head.z+3)<1e-9, JSON.stringify({yaw,head}));
  }
  assert.deepEqual(placeHead({x:1,z:2},1,{x:0,z:0}),{x:1,z:2});
});

test('boxDistance, heldScale and glide', ()=>{
  assert.equal(boxDistance([0,0,0],[-1,-1,-1],[1,1,1]),0);
  assert.ok(Math.abs(boxDistance([0,0,1.05],[-1,-1,-.02],[1,1,.02])-1.03)<1e-9);
  assert.equal(heldScale([.6,.8,.05]),1);
  assert.equal(heldScale([2,1,.05]),.5);
  assert.equal(glide(0),0);assert.equal(glide(1),1);assert.equal(glide(2),1);
  assert.ok(glide(.5)>.5);
});
