// The cube's model, checked without a browser. Everything here is pure, so a
// bad turn or a misread drag shows up as a failing assertion rather than as a
// cube that quietly scrambles itself wrong on the front page.
//
//   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {faces,matrix3d,onScreen,outside,readDrag,solved,turned,
  type Axis,type Cubie,type Vec} from './rubik.ts';

const square=(c:Cubie[])=>[...c].map(x=>x.key+':'+x.pos.join(',')+':'+JSON.stringify(x.ori)).sort().join('|');
const start=solved();
const identity=[[1,0,0],[0,1,0],[0,0,1]];
const allAxes:Axis[]=['x','y','z'];

test('a solved cube is 26 cubies on their home squares', ()=>{
  assert.equal(start.length,26);
  assert.ok(!start.some(c=>c.pos.every(n=>n===0)),'the hidden core is not rendered');
  for(const c of start){
    assert.deepEqual(c.pos,c.home);
    assert.deepEqual(c.ori,identity);
  }
});

test('four quarter turns of any layer leave the cube exactly as it was', ()=>{
  for(const axis of allAxes)for(const layer of [-1,0,1])for(const dir of [1,-1] as const){
    let c=start;
    for(let i=0;i<4;i++)c=turned(c,{axis,layer,dir});
    assert.equal(square(c),square(start),`${axis}=${layer} dir ${dir}`);
  }
});

test('a turn and its counter-turn cancel', ()=>{
  const once=turned(start,{axis:'y',layer:1,dir:1});
  assert.notEqual(square(once),square(start),'the turn does something');
  assert.equal(square(turned(once,{axis:'y',layer:1,dir:-1})),square(start));
});

test('only the named layer moves, and its centre turns in place', ()=>{
  const c=turned(start,{axis:'y',layer:-1,dir:1});
  const moved=c.filter((x,i)=>JSON.stringify(x.pos)!==JSON.stringify(start[i].pos));
  const turnedOver=c.filter((x,i)=>JSON.stringify(x.ori)!==JSON.stringify(start[i].ori));
  // Nine cubies are in the layer, but the middle one sits on the axis: it
  // turns where it stands, so only eight change square.
  assert.equal(moved.length,8);
  assert.equal(turnedOver.length,9);
  assert.equal(c.filter(x=>x.pos[1]===-1).length,9,'the layer is still a layer');
  const centre=c.find(x=>x.key==='0,-1,0')!;
  assert.deepEqual(centre.pos,[0,-1,0]);
  assert.notDeepEqual(centre.ori,identity);
});

test('two hundred random turns leave a legal cube', ()=>{
  let seed=7;
  const pick=(n:number)=>Math.floor((seed=(seed*1664525+1013904223)>>>0)/4294967296*n);
  let c=start;
  for(let i=0;i<200;i++)
    c=turned(c,{axis:allAxes[pick(3)],layer:[-1,0,1][pick(3)],dir:pick(2)?1:-1});
  for(const x of c){
    assert.ok(x.pos.every(n=>n===-1||n===0||n===1),'still on a lattice square');
    // Every orientation must stay a signed permutation: one ±1 per column and
    // a different row each time. Anything else is drift or shear.
    for(const column of x.ori)
      assert.equal(column.filter(n=>n!==0).length,1,'one non-zero per column');
    assert.ok(x.ori.every(col=>col.every(n=>n===0||Math.abs(n)===1)));
    assert.equal(new Set(x.ori.map(col=>col.findIndex(n=>n!==0))).size,3);
  }
  assert.equal(new Set(c.map(x=>x.pos.join(','))).size,26,'no two cubies share a square');
});

test('each face carries nine distinct tiles, fifty-four in all', ()=>{
  let total=0;
  for(const face of faces){
    const side=start.flatMap(c=>outside(c.home,face.outward)?[face.tile(c.home).join(',')]:[]);
    assert.equal(side.length,9);
    assert.equal(new Set(side).size,9,'no tile of a picture is used twice');
    total+=side.length;
  }
  assert.equal(total,54);
});

test('matrix3d emits sixteen values, column-major', ()=>{
  const m=matrix3d([[0,1,0],[-1,0,0],[0,0,1]]);
  assert.equal(m,'matrix3d(0,1,0,0,-1,0,0,0,0,0,1,0,0,0,0,1)');
});

test('a drag turns the layer it grabbed, the way the hand went', ()=>{
  const view={x:-24,y:-32};            // how the cube sits before anyone touches it
  const down=[0,1,2].map(a=>onScreen(a as 0|1|2,view)[1]);
  assert.ok(Math.abs(down[1])>Math.abs(down[0])&&Math.abs(down[1])>Math.abs(down[2]),
    'at rest it is the cube\'s own y axis that points down the screen');
  const grabbed:Vec=[1,-1,1];
  const right=readDrag(grabbed,60,4,view);
  assert.deepEqual([right.axis,right.layer],['y',-1],'sideways: the band you grabbed');
  assert.equal(readDrag(grabbed,-60,4,view).dir,-right.dir,'the other way round');
  const up=readDrag(grabbed,3,-60,view);
  assert.deepEqual([up.axis,up.layer],['x',1],'up and down: the column you grabbed');
  assert.equal(readDrag(grabbed,3,60,view).dir,-up.dir);
});

test('a drag follows the cube, not the screen, however it is held', ()=>{
  const grabbed:Vec=[1,-1,1];
  const rest=readDrag(grabbed,60,4,{x:-24,y:-32});
  const rolled=readDrag(grabbed,60,4,{x:-24,y:-122});   // spun a quarter turn
  assert.deepEqual([rolled.axis,rolled.dir],['y',rest.dir],
    'the axis pointing down the screen is still the one that turns');
  const tipped=readDrag(grabbed,60,4,{x:-95,y:0});      // tipped past vertical
  assert.equal(tipped.axis,'z','past vertical, z is what now points down');
});
