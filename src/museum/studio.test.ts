import test from 'node:test';
import assert from 'node:assert/strict';
import {blankPlot,type Blueprint} from './freeBuild.ts';
import {aisle,clearances,floorArea,footprint,newFurniture,planSvg,roomSummary,squareMetresPerPing} from './studio.ts';

const room:Blueprint={...blankPlot(),
  walls:[
    {id:'north',a:[2,2],b:[12,2],height:3.5,thickness:.2,color:'#e6d8c7'},
    {id:'west',a:[2,2],b:[2,10],height:3.5,thickness:.2,color:'#e6d8c7'},
    {id:'east',a:[12,2],b:[12,10],height:3.5,thickness:.2,color:'#e6d8c7',opening:{at:.5,width:1.8}},
  ],
  floors:[
    {id:'room',finish:'oak',points:[[2,2],[12,2],[12,10],[2,10]]},
    // A stone inlay inside the room is a finish, not extra floor.
    {id:'inlay',finish:'stone',points:[[2,2],[5,2],[5,5],[2,5]]},
    {id:'annex',finish:'stone',points:[[14,2],[18,2],[18,6],[14,6]]},
  ],
  hangings:[{id:'h1',wall:'north',at:.5,height:1.6,side:1},{id:'h2',wall:'west',at:.5,height:1.6,side:-1}],
};

test('floor area counts outer patches once and converts to ping', ()=>{
  assert.equal(floorArea(room),80+16);
  const s=roomSummary(room,'r',['r.h1','elsewhere.h2']);
  assert.equal(s.ping,96/squareMetresPerPing);
  assert.ok(Math.abs(s.ping-29.04)<.01);
  assert.equal(s.filled,1);assert.equal(s.hangings,2);assert.equal(s.wallLength,26);
});

test('a turned piece covers its rotated footprint', ()=>{
  const f=footprint({width:2,depth:1,angle:90});
  assert.ok(Math.abs(f.hw-.5)<1e-9&&Math.abs(f.hd-1)<1e-9);
});

test('clearances measure from the piece to wall faces, furniture and the plot edge', ()=>{
  const bench=newFurniture('bench',[5,4],'b');// 2.4 × 0.7
  const plinth={...newFurniture('plinth',[9,4],'p')};// 1.2 × 1.2
  const plan={...room,objects:[bench,plinth]};
  const [east,west,south,north]=clearances(plan,bench);
  // West wall face at x=2.1; the bench's west side at 3.8.
  assert.equal(west.target,'wall');assert.ok(Math.abs(west.distance-1.7)<1e-9);
  // North wall face at z=2.1; the bench's north side at 3.65.
  assert.equal(north.target,'wall');assert.ok(Math.abs(north.distance-1.55)<1e-9);
  // The plinth's west side at 8.4; the bench's east side at 6.2.
  assert.equal(east.target,'furniture');assert.ok(Math.abs(east.distance-2.2)<1e-9);
  assert.equal(south.target,'edge');assert.ok(Math.abs(south.distance-(18-4.35))<1e-9);
});

test('a gap narrower than an aisle is tight, flush is not', ()=>{
  const near=newFurniture('plinth',[2.1+.6+.5,6],'p');// 0.5 m from the west wall
  const [, west]=clearances({...room,objects:[near]},near);
  assert.ok(west.distance<aisle&&west.tight);
  const flush=newFurniture('plinth',[2.1+.6,6],'q');
  assert.equal(clearances({...room,objects:[flush]},flush)[1].tight,false);
});

test('a ray through a door opening passes it', ()=>{
  const piece=newFurniture('plinth',[10,6],'p');// in line with the east door
  const [east]=clearances({...room,objects:[piece]},piece);
  assert.equal(east.target,'edge');
});

test('the plan export is a standalone SVG with the room name escaped', ()=>{
  const svg=planSvg(room,'Monet & <friends>',roomSummary(room,'r',[]));
  assert.match(svg,/^<\?xml/);
  assert.match(svg,/Monet &amp; &lt;friends&gt;/);
  assert.match(svg,/10\.00 m/);
  assert.match(svg,/29\.0 坪/);
});
