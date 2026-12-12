import test from 'node:test';
import assert from 'node:assert/strict';
import {suites} from './building.ts';
import {atelierParts,editPart} from './templateParts.ts';
import {blankPlot} from './freeBuild.ts';
import {museumSeats,onSeat,sittingPoint} from './seating.ts';

test('rotated seats follow the placed model, using the end nearest each approach',()=>{
  const rooms=suites([{id:'r',floor:1,name:'自訂',blueprint:{...blankPlot(),objects:[
    {id:'bench',kind:'bench',width:3,depth:.6,height:.57,angle:90,p:[6,7]},
    {id:'plinth',kind:'plinth',width:1,depth:1,height:1,angle:0,p:[8,7]}]}}]);
  const seats=museumSeats(rooms).filter(s=>s.source==='custom');
  assert.equal(seats.length,1);
  const s=seats[0];
  const a=sittingPoint(s,s.x,s.z-2),b=sittingPoint(s,s.x,s.z+2);
  assert.ok(a.z<s.z-1&&b.z>s.z+1);
  assert.ok(onSeat(s,a)&&onSeat(s,b));
  assert.equal(a.y,.57);
  assert.equal(onSeat(s,{...a,y:1.7}),false);
});

test('templates contribute benches including the curved seat, leaving pedestals free',()=>{
  const seats=museumSeats(suites([{id:'one',name:'繪畫',floor:1,template:'paintings'},{id:'two',name:'雕塑',floor:1,template:'sculpture'}]));
  assert.equal(seats.filter(s=>s.source==='hall').length,3);
  assert.equal(seats.filter(s=>s.source==='template').length,28);
});

test('a placed atelier banquette can be sat on in a room built from scratch',()=>{
  const asset=atelierParts.find(a=>a.category==='座椅')!;
  const room={id:'r',name:'自訂展廳',floor:1 as const,blueprint:blankPlot()};
  const arrangement=editPart(room,{asset:asset.id,id:'copy-bench',p:[2,asset.p[1],1],angle:45,scale:[1,1,1]},{});
  const rooms=suites([{...room,arrangement}]);
  const chair=museumSeats(rooms).find(s=>s.id==='r.copy-bench')!;
  assert.equal(chair.source,'template');
  assert.equal(chair.x,(rooms[0].minX+rooms[0].maxX)/2+2);
  assert.equal(chair.angle,Math.PI/4);
  assert.ok(onSeat(chair,sittingPoint(chair,chair.x-1,chair.z)));
});

test('a long rotated bench responds along its whole side, ends and legs',async()=>{
  const {Ray,Vector3}=await import('three');
  const {seatDistance,seatHitDistance}=await import('./seating.ts');
  const seat={id:'long',source:'custom' as const,x:3,z:5,base:0,width:5,height:.6,depth:.8,angle:Math.PI/2};
  for(const z of [2.54,5,7.46]){
    assert.ok(Math.abs(seatDistance(seat,4.4,z)-1)<.0001);
    for(const y of [.04,.3,.59])assert.ok(Math.abs(seatHitDistance(seat,new Ray(new Vector3(4.4,y,z),new Vector3(-1,0,0)))-1)<.0001);
  }
  assert.equal(seatHitDistance(seat,new Ray(new Vector3(4.4,.3,8.1),new Vector3(-1,0,0))),Infinity);
});
