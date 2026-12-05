import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ground,openingRooms,museumPlan,returnPortals,type GalleryRoom} from './building.ts';
import {AtriumWalk,destinations,hallReturn,portals} from './petalHall.ts';
import {getSlots,paintingWidth,place,parseLayout,initialLayout} from './exhibition.ts';
import {galleryDesign,referenceIds} from './galleryDesign.ts';
import {migrateTemplateRooms} from './galleryMigration.ts';
import {collection} from './collection.ts';

const rooms:GalleryRoom[]=referenceIds.map((template,index)=>({
  id:'custom-'+index,name:'策展 '+index,floor:index>4?2:1,template
}));
test('templates do not reserve entrances and a saved room selects its own design',()=>{
  assert.equal(openingRooms.length,0);
  assert.deepEqual(portals(initialLayout.rooms),[]);
  const second={...rooms[5],id:'another-photo-show'};
  const layout=parseLayout({...initialLayout,rooms:[rooms[5],second]},collection)!;
  assert.equal(layout.rooms[1].template,'photography');
  assert.deepEqual(museumPlan(layout.rooms).galleries.map(r=>r.design.model),['photo','photo']);
  const upper=portals(layout.rooms);
  assert.deepEqual(upper.map(p=>p.z),[-302.7,-297.3]);
  assert.ok(upper.every(p=>p.backX<-10 && p.x>p.backX));
  assert.equal(parseLayout({...initialLayout,rooms:[{...second,template:'other'}]},collection),null);
});
test('migration retains curated exhibits, titles and locations while retiring unused samples',()=>{
  const originals:GalleryRoom[]=[
    {id:'paintings',name:'圓角繪畫廳',floor:1,museum:'芝加哥藝術博物館'},
    {id:'projection',name:galleryDesign('projection').name,floor:2},
    {id:'photography',name:'我的攝影展',floor:2},
    {id:'my-room',name:'大都會博物館',floor:1}
  ];
  const old={rooms:originals,placements:[place('wave','paintings-a')],tour:[]};
  const updated=migrateTemplateRooms(old,true);
  assert.deepEqual(updated.rooms.map(r=>r.name),['芝加哥藝術博物館','我的攝影展','大都會博物館']);
  assert.equal(updated.rooms[1].template,'photography');
  assert.equal(updated.rooms[2].floor,2);
  assert.deepEqual(updated.placements,old.placements);
  assert.deepEqual(migrateTemplateRooms(updated,true),updated);
});
test('each independent room has a lobby entrance and a walkable return on the same level',()=>{
  const plan=museumPlan(rooms);
  const data=readFileSync(new URL('../../public/atrium/walk.bin',import.meta.url));
  const floor=new AtriumWalk(Uint8Array.from(data).buffer);
  const doors=portals(rooms);
  assert.equal(doors.length,rooms.length);
  assert.equal(new Set(doors.map(d=>[d.x,d.base,d.z].join(','))).size,rooms.length);
  assert.equal(new Set(plan.galleries.map(r=>r.design.model)).size,7);
  for(const door of doors){
    const stop=destinations(rooms).find(r=>r.id===door.id)!;
    const back=returnPortals(rooms).find(p=>p.id===door.id)!;
    assert.equal(stop.ready,true);
    assert.equal(ground(stop.at[0],stop.at[2],plan),stop.at[1]);
    assert.ok(Math.hypot(back.x-stop.at[0],back.z-stop.at[2])>2.1);
    const [x,y,z]=hallReturn(rooms,door.id).at;
    assert.equal(y,door.base);
    const point={x,y,z};
    floor.move(point,.03,0);
    assert.ok(point.x>x,door.id+' lands on the hall floor');
    assert.ok(doors.every(other=>other.base!==y||Math.hypot(other.x-x,other.z-z)>(other.floor===2?1:2.1)));
  }
});
test('enlarged and tilted paintings fit side by side on the short end wall',()=>{
  const slots=getSlots(rooms);
  for(const room of rooms){
    const g=slots[room.id+'-g'],h=slots[room.id+'-h'];
    const gap=Math.hypot(g.center[0]-h.center[0],g.center[2]-h.center[2]);
    for(const id of ['wave','renoir']){
      const item={...place(id,room.id+'-g'),angle:12,scale:1.5};
      const width=paintingWidth(item,collection[id],room.template), radians=item.angle*Math.PI/180;
      const across=width*Math.cos(radians)+width/collection[id].aspect!*Math.sin(radians);
      assert.ok(across+.2<gap,room.name);
    }
  }
});
