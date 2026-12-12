import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {GalleryRoom} from './building.ts';
import {getSlots,makeStop,parseLayout,place,renamedRoom,roomNameMax,type Layout} from './exhibition.ts';
import {referenceIds} from './galleryDesign.ts';
import {collection,isFlat} from './collection.ts';

const rooms:GalleryRoom[]=referenceIds.slice(0,2).map((template,index)=>({
  id:'room-'+index,name:'展廳 '+index,floor:1,template,museum:'羅浮宮',
}));
const [first]=Object.values(collection).filter(isFlat).map(w=>w.id);

function hung():Layout{
  const placements=[place(first,'room-0-a')];
  const slots=getSlots(rooms,placements);
  return {rooms,placements,tour:placements.map(p=>makeStop(p,slots))};
}

test('renaming changes the name and nothing else',()=>{
  const layout=hung();
  const after=renamedRoom(layout,'room-0','  印象派  ')!;
  assert.equal(after.rooms[0].name,'印象派');
  assert.deepEqual({...after.rooms[0],name:rooms[0].name},rooms[0]);
  assert.deepEqual(after.rooms[1],rooms[1]);
  assert.deepEqual(after.placements,layout.placements);
  assert.deepEqual(after.tour,layout.tour);
});

test('the walls take the new name, and the result saves',()=>{
  const after=renamedRoom(hung(),'room-0','印象派')!;
  assert.match(getSlots(after.rooms,after.placements)['room-0-a'].name,/^印象派 · /);
  const saved=parseLayout(after,collection,false,after.placements);
  assert.ok(saved,'the server accepts it');
  assert.equal(saved.rooms[0].name,'印象派');
});

test('a name that would not save is refused',()=>{
  const layout=hung();
  assert.equal(renamedRoom(layout,'room-0','   '),null);
  assert.equal(renamedRoom(layout,'room-0','字'.repeat(roomNameMax+1)),null);
  assert.equal(renamedRoom(layout,'nowhere','印象派'),null);
  assert.ok(renamedRoom(layout,'room-0','字'.repeat(roomNameMax)));
});
