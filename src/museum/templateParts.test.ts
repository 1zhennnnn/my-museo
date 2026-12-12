import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultParts,editPart,templateParts,validArrangement} from './templateParts.ts';
import {galleryDesign,referenceIds} from './galleryDesign.ts';
import {collection} from './collection.ts';
import {displayScale,getSlots,parseLayout,place,setDisplayModel} from './exhibition.ts';
import {museumPlan,surfaces,suites,walkStep,type GalleryRoom} from './building.ts';
import {museumSeats} from './seating.ts';

test('each baked triangle belongs to exactly one visible template component',()=>{
  let total=0;
  for(const template of referenceIds){
    const model=galleryDesign(template).model;
    const components=defaultParts(template).filter(d=>!d.virtual);
    total+=components.length;
    const root=new URL('../../public/galleries/',import.meta.url);
    const glb=readFileSync(new URL(model+'.glb',root));
    const scene=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    const sidecar:Record<string,[string,number,number,number][]>=JSON.parse(readFileSync(new URL('parts/'+model+'.json',root),'utf8'));
    assert.deepEqual(Object.keys(sidecar).sort(),components.map(c=>c.id).sort());
    for(const node of scene.nodes){
      if(node.mesh===undefined)continue;
      for(const [i,prim] of scene.meshes[node.mesh].primitives.entries()){
        const ranges=Object.values(sidecar).flat().filter(row=>row[0]===node.name&&row[1]===i).sort((a,b)=>a[2]-b[2]);
        let end=0;
        for(const [,,start,count] of ranges){assert.equal(start,end);assert.equal(count%3,0);end+=count;}
        assert.equal(end,scene.accessors[prim.indices].count);
      }
    }
  }
  assert.equal(total,332);
});

test('edited components persist within one room, and copies keep their own mount',()=>{
  const one:GalleryRoom={id:'one',name:'一',floor:1,template:'paintings'},two={...one,id:'two'};
  const art=templateParts(one).find(p=>p.definition.slot==='b')!;
  const edited={...one,arrangement:editPart(one,art,{p:[2,3,1],angle:90,color:'#654321'})};
  const old=getSlots([one,two]),slots=getSlots([edited,two]);
  assert.deepEqual(old['two-b'],slots['two-b']);assert.notDeepEqual(old['one-b'].center,slots['one-b'].center);
  assert.equal(slots['one-b'].yaw,Math.PI/2);
  const oval=templateParts({template:'sculpture'}).find(p=>p.definition.slot==='a')!;
  const copy={...oval,id:'copy-piece'};
  const copied={...edited,arrangement:editPart(edited,copy,{})};
  assert.notEqual(getSlots([copied])['one-copy-piece'].yaw,0);
  const removed={...copied,arrangement:editPart(copied,art,{hidden:true})};
  assert.equal(getSlots([removed])['one-b'],undefined);assert.ok(getSlots([removed])['one-copy-piece']);
  const snapshot={rooms:[removed,two],placements:[],tour:[]};
  assert.deepEqual(parseLayout(JSON.parse(JSON.stringify(snapshot)),collection)?.rooms[0].arrangement,JSON.parse(JSON.stringify(removed.arrangement)));
  assert.equal(validArrangement([{...copy,scale:[0,1,1]}],'paintings'),false);
});

test('seat and wall collisions follow edits and the floor follows its transformed footprint',()=>{
  const r:GalleryRoom={id:'edit',floor:1,name:'一',template:'paintings'};
  const parts=templateParts(r),bench=parts.find(p=>p.definition.category==='座椅')!;
  const updated={...r,arrangement:editPart(r,bench,{p:[0,.35,0],angle:90})};
  const [s]=suites([updated]),x=(s.minX+s.maxX)/2,z=(s.minZ+s.maxZ)/2;
  assert.ok(museumSeats([s]).some(i=>i.source==='template'&&i.x===x&&i.z===z&&i.angle===Math.PI/2));
  const at={x:x+.4,y:s.base,z};walkStep(at,-.4,0,museumPlan([updated]));assert.equal(at.x,x+.4);
  const empty={...updated,arrangement:editPart(updated,bench,{hidden:true})};
  walkStep(at,-.4,0,museumPlan([empty]));assert.equal(at.x,x);
  const floor=parts.find(p=>p.definition.floor)!;
  const moved={...empty,arrangement:editPart(empty,floor,{p:[12,floor.p[1]+1,0]})};
  assert.deepEqual(surfaces(x,z,museumPlan([moved])),[]);
  assert.ok(Math.abs(surfaces(x+12,z,museumPlan([moved]))[0]-s.base-1)<1e-6);
});


test('vitrines retain independent shelf placements, including after moving, turning and stretching a copy',()=>{
  const room:GalleryRoom={id:'case-room',name:'典藏',floor:1,template:'craft'};
  const source=templateParts(room).find(p=>p.id==='craft-48')!;
  const copy={...source,id:'copy-case',asset:'atelier-vitrine',p:[2,1,3] as [number,number,number],scale:[2,1.5,.7] as [number,number,number],angle:90};
  const rooms=[{...room,arrangement:editPart(room,copy,{})}];
  const slots=getSlots(rooms),key='case-room-display-copy-case',slot=slots[key];
  assert.ok(Math.abs(slot.center[1]-(1+(.6955-.6665)*1.5))<1e-6);
  assert.equal(slot.yaw,Math.PI/2);assert.ok(slot.displaySize);
  assert.deepEqual(slot.displaySize,[.95*2,.38*1.5,.48*.7]);
  for(const work of ['fold','wave']){
    const saved=parseLayout({rooms,placements:[place(work,key)],tour:[{work}]},collection);
    assert.deepEqual(saved?.tour[0].target,slot.center);
  }
  const decorated=setDisplayModel(rooms,key,'atelier-celadon');
  assert.equal(getSlots(decorated)[key].displayAsset,'atelier-celadon');
  assert.equal(getSlots(decorated)['case-room-display-craft-48'].displayAsset,undefined);
  const layout={rooms:decorated,placements:[],tour:[]};
  assert.ok(parseLayout(layout,collection));
  assert.equal(parseLayout({...layout,placements:[place('fold',key)]},collection),null);
  assert.equal(parseLayout({...layout,rooms:setDisplayModel(rooms,key,'not-a-model')},collection),null);
  assert.ok(parseLayout({...layout,rooms:setDisplayModel(decorated,key),placements:[place('wave',key)]},collection));
});

test('art at maximum scale fits the glass at any angle',()=>{
  for(const degrees of [0,45,90,135,180]){
    const angle=degrees*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const fit=displayScale([2,1,.6],[.95,.38,.48],angle,1.5);
    assert.ok((2*c+.6*s)*fit<=.950001&&fit<=.380001&&(2*s+.6*c)*fit<=.480001);
  }
});
