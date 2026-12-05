import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {GalleryRoom} from './building.ts';
import {getSlots,makeStop,parseLayout,place,withoutRoom,type Layout} from './exhibition.ts';
import {referenceIds} from './galleryDesign.ts';
import {collection,isFlat} from './collection.ts';

const rooms:GalleryRoom[]=referenceIds.slice(0,3).map((template,index)=>({
  id:'room-'+index,name:'展廳 '+index,floor:1,template,
}));
const [first,second]=Object.values(collection).filter(isFlat).map(w=>w.id);

function hung():Layout{
  const placements=[place(first,'room-0-a'),place(second,'room-1-b')];
  const slots=getSlots(rooms,placements);
  return {rooms,placements,tour:placements.map(p=>makeStop(p,slots))};
}

test('deleting a gallery takes down what hung in it, and its tour stops',()=>{
  const after=withoutRoom(hung(),'room-0');
  assert.deepEqual(after.rooms.map(r=>r.id),['room-1','room-2']);
  assert.deepEqual(after.placements.map(p=>p.work),[second]);
  assert.deepEqual(after.tour.map(s=>s.work),[second]);
});

test('the galleries that stay keep their hangings, and the result saves',()=>{
  const after=withoutRoom(hung(),'room-0');
  const slots=getSlots(after.rooms,after.placements);
  // The remaining gallery may move along the ring; its stop moves with it.
  assert.deepEqual(after.tour[0].target,slots['room-1-b'].center);
  const saved=parseLayout(after,collection,false,after.placements);
  assert.ok(saved,'the server accepts it');
  assert.deepEqual(saved.rooms.map(r=>r.id),after.rooms.map(r=>r.id));
  assert.deepEqual(saved.placements,after.placements);
  assert.deepEqual(saved.tour,after.tour);
});

test('deleting an empty or unknown gallery changes nothing else',()=>{
  const layout=hung();
  assert.deepEqual(withoutRoom(layout,'room-2').placements,layout.placements);
  assert.deepEqual(withoutRoom(layout,'nowhere'),layout);
});
