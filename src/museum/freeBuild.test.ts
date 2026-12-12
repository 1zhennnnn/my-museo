import test from 'node:test';
import assert from 'node:assert/strict';
import {blankPlot,blocked,exteriorDoors,ceilingLayers,floorLayers,enclose,entryPose,hitHanging,interiorPlot,cutawayWalls,removePlanItem,moveCorner,wallViews,type Point,validFloor,validPlan,type Blueprint} from './freeBuild.ts';
import {setDisplayModel,getSlots,parseLayout,place,withPlacements,withoutRoom} from './exhibition.ts';
import {returnPortals,museumPlan,walkStep,type GalleryRoom} from './building.ts';
import {destinations,hallReturn,portals,touchedEntrance} from './petalHall.ts';
import {collection} from './collection.ts';

const plan:Blueprint={...blankPlot(),walls:[
  {id:'exterior',a:[2,3],b:[16,3],height:4,thickness:.3,color:'#dac1a0',opening:{at:.5,width:1.8}},
  {id:'angled',a:[4,10],b:[10,14],height:3,thickness:.2,color:'#96aabb'}
],floors:[{id:'oak',finish:'oak',points:[[2,3],[16,3],[16,8],[8,8],[8,14],[2,14]]}],
objects:[{id:'base',kind:'plinth',p:[17,12],angle:45,width:2,height:1.2,depth:1}],
entry:{wall:'exterior',side:1},hangings:[{id:'print',wall:'angled',at:.5,height:1.7,side:-1}]};
const rooms:GalleryRoom[]=[{id:'mine',name:'私人攝影廊',floor:2,blueprint:plan,music:{track:'keys',volume:.4,loop:true}},
  {id:'second',name:'另一展間',floor:1,blueprint:blankPlot()}];
test('custom geometry, wall anchors and per-room music survive a save and regeneration of tour stops',()=>{
  assert.ok(validPlan(plan));
  const layout={rooms,placements:[place('wave','mine.print'),place('fold','mine.base')],tour:[{work:'wave'}]};
  const saved=parseLayout(layout,collection)!;
  assert.deepEqual(saved.rooms[0].blueprint,plan);
  assert.deepEqual(saved.rooms[0].music,rooms[0].music);
  assert.deepEqual(parseLayout(JSON.parse(JSON.stringify(saved)),collection,true),saved);
  assert.deepEqual(saved.tour[0].target,getSlots(rooms)['mine.print'].center);
  assert.equal(Object.hasOwn(getSlots(rooms),'mine-a'),false);
  assert.equal(withoutRoom(saved,'mine').placements.length,0);
});
test('drawn entrance leads from its own hall arch, through the opening and back, walls and plinths are solid',()=>{
  const building=museumPlan(rooms),g=building.galleries[0],doors=portals(rooms),returns=returnPortals(rooms);
  const arrive=destinations(rooms).find(d=>d.id==='mine')!,e=entryPose(plan);
  assert.equal(touchedEntrance({x:arrive.at[0],y:0,z:arrive.at[2]},doors,returns),null);
  assert.deepEqual([returns[0].x,returns[0].z],[g.minX+e.p[0],g.minZ+e.p[1]]);
  const visitor={x:arrive.at[0],y:0,z:arrive.at[2]};
  for(let i=0;i<35;i++)walkStep(visitor,0,-.08,building);
  assert.equal(touchedEntrance(visitor,doors,returns),'return-mine');
  assert.ok(visitor.z>returns[0].z); // Still inside, within reach of the return trigger.
  assert.equal(hallReturn(rooms,'mine').at[1],doors[0].base);
  assert.ok(blocked(plan,[7,12]));assert.ok(!blocked(plan,[5,12]));
  assert.ok(blocked(plan,[17,12]));
  assert.ok(!blocked(plan,e.spawn));
});
test('bad polygons, blocked arrivals, broken anchors and invalid audio are rejected',()=>{
  assert.ok(!validFloor([[1,1],[5,5],[1,5],[5,1]]));
  assert.ok(!validPlan({...plan,entry:{wall:'missing',side:1}}));
  assert.ok(!validPlan({...plan,hangings:[{...plan.hangings[0],wall:'missing'}]}));
  assert.ok(!validPlan({...plan,objects:[{...plan.objects[0],p:entryPose(plan).spawn}]}));
  assert.equal(parseLayout({rooms:[{...rooms[0],music:{track:'???',volume:1,loop:true}}],placements:[],tour:[]},collection),null);
});

test('an interior starts enclosed, with a walkable door, wall cameras and ceiling that follows its corners',()=>{
  const shell=interiorPlot();
  assert.ok(validPlan(shell));
  assert.equal(shell.walls.length,4);
  assert.ok(shell.floors[0].ceiling);
  assert.equal(shell.walls.filter(w=>w.opening).length,1);
  assert.ok(shell.walls.every(w=>wallViews(shell,w).length>=1));
  const corner=shell.walls[0].a;
  const edited=moveCorner(shell,corner,[1,1]);
  assert.deepEqual(edited.floors[0].points[0],[1,1]);
  assert.ok(validPlan(edited));
  const hit=hitHanging(shell.walls[0],[12,.62],1.8,1,'reserved');
  const room={...rooms[0],blueprint:{...shell,hangings:[hit]}};
  const saved=parseLayout({rooms:[room],placements:[],tour:[]},collection)!;
  assert.deepEqual(saved.rooms[0].blueprint!.hangings,[hit]);
  assert.ok(getSlots(saved.rooms)['mine.reserved']);
});
test('finishing an existing polygon reuses its wall segments and existing hangings',()=>{
  let n=0;const id=()=>'added-'+(++n);
  const outline:Point[]=[[2,3],[16,3],[16,8],[8,8],[8,14],[2,14]];
  const next=enclose(plan,outline,id)!;
  assert.ok(next.floors[0].ceiling);
  assert.equal(next.floors.length,1);
  assert.deepEqual(next.hangings,plan.hangings);
  assert.deepEqual(next.entry,plan.entry);
  assert.equal(next.walls.filter(w=>w.a[1]===3&&w.b[1]===3).length,1);
  assert.deepEqual(enclose(next,outline,id),next);
});
test('a second enclosed room has its own door, keeps the lobby return and shares the ceiling above it',()=>{
  const shell=interiorPlot(),outline:Point[]=[[3,3],[9,3],[9,8],[3,8]];
  const next=enclose(shell,outline,()=>crypto.randomUUID())!;
  assert.deepEqual(next.entry,shell.entry);
  const openings=next.walls.filter(w=>w.opening);
  assert.equal(openings.length,2);
  assert.deepEqual([...exteriorDoors(next)],[shell.walls.find(w=>w.opening)!.id]);
  const inner=openings.find(w=>!exteriorDoors(next).has(w.id))!;
  assert.ok(!blocked(next,[(inner.a[0]+inner.b[0])/2,(inner.a[1]+inner.b[1])/2],exteriorDoors(next)));
  const floors=floorLayers(next.floors);
  assert.deepEqual(floors[1].points,outline);
  assert.equal(ceilingLayers(floors).length,1);
  assert.ok(validPlan(next));
});

test('removing a placed piece releases only its attachments and their tour stops',()=>{
  const layout=parseLayout({rooms,placements:[place('wave','mine.print'),place('fold','mine.base')],tour:[{work:'wave'},{work:'fold'}]},collection)!;
  for(const [id,remaining] of [['base','wave'],['angled','fold'],['print','fold']]){
    const next=removePlanItem(plan,id);
    assert.ok(validPlan(next));
    const updated={...layout,rooms:[{...rooms[0],blueprint:next},rooms[1]]};
    const slots=getSlots(updated.rooms,updated.placements);
    const result=withPlacements(updated,layout.placements.filter(p=>Object.hasOwn(slots,p.slot)));
    assert.deepEqual(result.tour.map(stop=>stop.work),[remaining]);
    assert.deepEqual(result.placements.map(p=>p.work),[remaining]);
    assert.ok(parseLayout(result,collection));
  }
  const removed=removePlanItem(plan,'exterior');
  assert.ok(validPlan(removed));
  assert.deepEqual(entryPose(removed).p,entryPose(plan).p);
  assert.equal(layout.placements.length,2);
});

test('the 3D editing view lowers the two near perimeter walls and keeps interior partitions visible',()=>{
  const p=interiorPlot(),partition={...p.walls[0],id:'partition',a:[4,4] as Point,b:[6,4] as Point};
  const withPartition={...p,walls:[...p.walls,partition]};
  assert.deepEqual(cutawayWalls(withPartition,[.6,.8]),new Set([p.walls[1].id,p.walls[2].id]));
  assert.deepEqual(cutawayWalls(withPartition,[-.6,-.8]),new Set([p.walls[0].id,p.walls[3].id]));
  assert.equal(withPartition.walls[0].height,4.2);
});

test('a free-standing plinth can exhibit a print or a fitted library sculpture across saves',()=>{
  const slot='mine.base',models=setDisplayModel(rooms,slot,'atelier-sphere');
  assert.deepEqual(getSlots(models)[slot].displaySize,[1.8,2,.9]);
  assert.equal(getSlots(models)[slot].yaw,Math.PI/4);
  assert.equal(parseLayout({rooms:models,placements:[],tour:[]},collection)?.rooms[0].blueprint?.objects[0].displayAsset,'atelier-sphere');
  const cleared=setDisplayModel(models,slot);
  const shown=parseLayout({rooms:cleared,placements:[place('seurat',slot)],tour:[{work:'seurat'}]},collection);
  assert.deepEqual(shown?.tour[0].target,getSlots(rooms)[slot].center);
});

test('extra perimeter openings stay shut when the return point is moved off the wall',()=>{
  const shell=interiorPlot();
  const wall=shell.walls.find(w=>!w.opening)!;
  const plan:Blueprint={...shell,entry:{p:[12,15],angle:0},
    walls:shell.walls.map(w=>w===wall?{...w,opening:{at:.38,width:1.5}}:w)};
  const closed=exteriorDoors(plan);
  assert.equal(closed.size,2);
  const p:Point=[wall.a[0]+(wall.b[0]-wall.a[0])*.38,wall.a[1]+(wall.b[1]-wall.a[1])*.38];
  assert.ok(validPlan(plan));
  assert.ok(blocked(plan,p,closed));
});
