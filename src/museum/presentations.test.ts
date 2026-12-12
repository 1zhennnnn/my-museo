import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeCells,cellSlot,validPresentations,type Presentation} from './presentations.ts';
import {getSlots,parseLayout,place,withoutRoom} from './exhibition.ts';
import {collection} from './collection.ts';
import {suites,type GalleryRoom} from './building.ts';
import {editPart,presetPlan,templateParts} from './templateParts.ts';

test('a rotated glass shelf carries distinct exhibits, counts them as tour stops and rejects double booking',()=>{
  const room:GalleryRoom={id:'craft',name:'手稿',template:'craft',floor:1,blueprint:presetPlan('craft')};
  const cabinet=templateParts(room).find(p=>p.id==='craft-48')!;
  const host='craft-display-craft-48';
  const group:Presentation={id:'docs',name:'信件',host,layout:'row',cells:arrangeCells(['one','two'],'row',.1)};
  const rooms=[{...room,arrangement:editPart(room,cabinet,{angle:90}),presentations:[group]}];
  const placements=[place('wave',cellSlot(room.id,group.id,'one')),place('seurat',cellSlot(room.id,group.id,'two'))];
  const slots=getSlots(rooms);
  assert.ok(Math.abs(slots[placements[0].slot].center[0]-slots[placements[1].slot].center[0])<.001);
  assert.ok(slots[placements[0].slot].center[2]>slots[placements[1].slot].center[2]);
  const saved=parseLayout({rooms,placements,tour:[{work:'seurat'}]},collection)!;
  assert.deepEqual(saved.tour[0].target,slots[placements[1].slot].center);
  assert.equal(withoutRoom(saved,room.id).placements.length,0);
  assert.equal(parseLayout({...saved,placements:[...placements,place('fold',host)]},collection),null);
  assert.equal(parseLayout({...saved,rooms:[{...rooms[0],presentations:[{...group,host:'other-a'}]}]},collection),null);
});
test('projection walls follow the physical screen; installations stay independent of other rooms',()=>{
  const p:Presentation={id:'ambient',host:'',layout:'free',name:'聲音裝置',floor:{x:6,z:7,width:3,depth:2,yaw:0},
    cells:arrangeCells(['sample'],'grid',.1),zone:{radius:2.5,color:'#deb888'}};
  const rooms:GalleryRoom[]=[{id:'film',floor:1,name:'電影',template:'projection',blueprint:presetPlan('projection'),presentations:[p]}];
  const [r]=suites(rooms),slots=getSlots(rooms),screen=slots['film-screen-blackbox-1'];
  assert.equal(screen.yaw,Math.PI/2);assert.equal(screen.space?.width,11);
  assert.deepEqual(slots['film~ambient~sample'].center,[r.minX+6,r.base,r.minZ+7]);
  assert.ok(validPresentations([p]));
  assert.ok(!validPresentations([{...p,cells:[{...p.cells[0],x:1.4}]}]));
  assert.ok(!validPresentations([{...p,zone:{radius:Infinity,color:'#000000'}}]));
});
