import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ground,openingRooms,museumPlan,returnPortals,type GalleryRoom} from './building.ts';
import {journalRoom,journalEntrance,journalExit,postcardDesk,moveInJournal,activityBay,withinActivityBay,AtriumWalk,destinations,hallEntry,hallLandings,hallReturn,hasFreeBay,portals,touchedEntrance} from './petalHall.ts';
import {artworkCaptionScore,paintingFaceOffset,getSlots,paintingWidth,place,parseLayout,initialLayout} from './exhibition.ts';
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
test('the ground-floor activity bay stays available to postcard visitors when the gallery entrances fill',()=>{
  const full=Array.from({length:9},(_,i)=>({...rooms[0],id:'exhibition-'+i,floor:1 as const}));
  const doors=portals(full);
  assert.equal(doors.length,8);
  assert.equal(hasFreeBay(full,1),false);
  assert.equal(hasFreeBay(full,2),false);
  assert.equal(destinations(full).filter(d=>d.id!=='hall').length,9);
  const bytes=readFileSync(new URL('../../public/atrium/walk.bin',import.meta.url));
  const walk=new AtriumWalk(Uint8Array.from(bytes).buffer);
  const front={x:activityBay.x+1.48*Math.sin(activityBay.yaw),z:activityBay.z+1.48*Math.cos(activityBay.yaw)};
  const pos={x:hallEntry[0],y:hallEntry[1],z:hallEntry[2]};
  for(let i=0;i<150;i++){
    walk.move(pos,(front.x-hallEntry[0])/150,(front.z-hallEntry[2])/150);
    assert.ok(doors.every(d=>d.floor===2||Math.hypot(d.x-pos.x,d.z-pos.z)>2.1));
  }
  assert.ok(Math.hypot(pos.x-front.x,pos.z-front.z)<.02);
});
test('XR landing pads have walkable clearance and do not activate a gallery',()=>{
  const data=readFileSync(new URL('../../public/atrium/walk.bin',import.meta.url));
  const floor=new AtriumWalk(Uint8Array.from(data).buffer),doors=portals(rooms);
  for(const {at:[x,y,z]} of hallLandings){
    for(const [dx,dz] of [[.15,0],[-.15,0],[0,.15],[0,-.15]]){
      const p={x,y,z};floor.move(p,dx,dz);
      assert.deepEqual(p,{x:x+dx,y,z:z+dz});
      assert.equal(touchedEntrance(p,doors,[]),null);
    }
  }
});
test('the postcard desk is inside the journal room and the desk and walls stop the visitor',()=>{
  assert.ok(Math.hypot(activityBay.x-postcardDesk.x,activityBay.z-postcardDesk.z)>10);
  const [x,,z]=journalEntrance.at;
  const visitor={x,z};
  for(let i=0;i<200;i++)moveInJournal(visitor,0,-.06);
  assert.ok(Math.abs(visitor.z-postcardDesk.z-.73)<.07);
  for(let i=0;i<200;i++)moveInJournal(visitor,.06,0);
  assert.ok(visitor.x<journalRoom.maxX&&visitor.x>journalRoom.maxX-.6);
  for(let i=0;i<200;i++)moveInJournal(visitor,0,-.06);
  assert.ok(visitor.z>journalRoom.minZ&&visitor.z<journalRoom.minZ+.55);
  assert.ok(Math.hypot(journalExit.at[0]-activityBay.x,journalExit.at[2]-activityBay.z)>3);
});
test('the full recessed activity bay accepts approaches on both sides',()=>{
  function inside(across:number,depth:number){
    const c=Math.cos(activityBay.yaw),s=Math.sin(activityBay.yaw);
    return withinActivityBay(activityBay.x+c*across+s*depth,activityBay.z-s*across+c*depth,-.12,1.55);
  }
  assert.ok(inside(-1.45,.9)&&inside(1.88,.9));
  assert.ok(!inside(-1.75,.9)&&!inside(2.17,.9)&&!inside(0,2.1));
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

test('looking distance, floor contact and safe arrival are distinct at each entrance',()=>{
  const doors=portals(rooms),returns=returnPortals(rooms);
  for(const d of doors){
    const at=(depth:number,y=d.base)=>touchedEntrance({x:d.x+Math.sin(d.yaw)*depth,y,z:d.z+Math.cos(d.yaw)*depth},doors,returns);
    assert.equal(at(2.4),null);
    assert.equal(at(.55),d.id);
    assert.notEqual(at(.55,d.base+(d.floor===1?4.55:-4.55)),d.id);
    const back=hallReturn(rooms,d.id).at;
    assert.equal(touchedEntrance({x:back[0],y:back[1],z:back[2]},doors,returns),null);
  }
  const near=(depth:number)=>touchedEntrance({x:activityBay.x+Math.sin(activityBay.yaw)*depth,y:0,z:activityBay.z+Math.cos(activityBay.yaw)*depth},doors,returns);
  assert.equal(near(3),null);assert.equal(near(1.4),journalRoom.id);
  assert.equal(touchedEntrance({x:journalRoom.cx,y:0,z:journalRoom.maxZ-.4},doors,returns),'exit-journal');
  for(const d of returns)assert.equal(touchedEntrance({x:d.x-.6,y:d.base,z:d.z},doors,returns),'return-'+d.id);
});

test('a painting caption appears within 3 metres of its face, including near its edges',()=>{
  const id=rooms[0].id+'-a',slot=getSlots(rooms)[id];
  const item=place('renoir',id),work=collection[item.work];
  const halfWidth=paintingWidth(item,work,slot.template)/2;
  const score=(x:number,depth:number,y=0)=>artworkCaptionScore(slot,{
    x:slot.center[0]+x,y,z:slot.center[2]+depth+paintingFaceOffset,yaw:slot.yaw,
  },item,work);
  for(const [x,d] of [[0,.01],[0,3],[halfWidth-.01,3],[halfWidth+.3,2.9]])assert.ok(Number.isFinite(score(x,d)));
  for(const [x,d,y] of [[0,3.001,0],[0,3.25,0],[halfWidth+.3,2.99,0],[0,-.1,0],[0,1,4.55]])assert.equal(score(x,d,y),Infinity);
});
