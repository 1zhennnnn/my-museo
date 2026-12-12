import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {GalleryRoom} from './building.ts';
import {museumPlan,suites,walkStep,destinations} from './building.ts';
import {getSlots,parseLayout,place,type Layout} from './exhibition.ts';
import {referenceIds} from './galleryDesign.ts';
import {collection,isFlat} from './collection.ts';
import {entryPose,interiorPlot,validPlan} from './freeBuild.ts';
import {defaultParts,editPart,partEdges,partIcon,partOutline,presetPlan,templateParts,validArrangement} from './templateParts.ts';
import {clearances,floorArea,newFurniture} from './studio.ts';

const flat=Object.values(collection).filter(isFlat).map(w=>w.id);
const sculpture=Object.values(collection).find(w=>!isFlat(w))!.id;

test('every template becomes a valid preset whose way in stands on its floor',()=>{
  for(const t of referenceIds){
    const plan=presetPlan(t);
    assert.ok(validPlan(plan),t+' preset plan is valid');
    assert.deepEqual(plan.walls,[],'the template\'s own walls are objects, not drawn walls');
    const {spawn}=entryPose(plan);
    const floor=defaultParts(t).find(a=>a.floor)!;
    const outline=partOutline({id:floor.id,asset:floor.id,p:floor.p,scale:[1,1,1],angle:0});
    const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1]);
    assert.ok(spawn[0]>Math.min(...xs)&&spawn[0]<Math.max(...xs)&&spawn[1]>Math.min(...zs)&&spawn[1]<Math.max(...zs),t+' arrives on its floor');
  }
});

test('a room drawn from scratch has no template objects, only the ones added',()=>{
  const blank:GalleryRoom={id:'blank',name:'空白',floor:1,blueprint:interiorPlot()};
  assert.equal(templateParts(blank).length,0);
  const lamp=defaultParts('paintings').find(a=>a.category==='燈具')!;
  const copy={id:'copy-1',asset:lamp.id,p:[0,lamp.p[1],0] as [number,number,number],scale:[1,1,1] as [number,number,number],angle:0};
  const withLamp={...blank,arrangement:editPart(blank,copy,{})};
  assert.equal(templateParts(withLamp).length,1);
  assert.ok(validArrangement(withLamp.arrangement,undefined,true));
  // A blank room cannot claim to edit a template default it never had.
  assert.ok(!validArrangement([{id:lamp.id,asset:lamp.id,p:lamp.p,scale:[1,1,1],angle:0}],undefined,true));
});

/** A template room as saved before rooms were unified, with every position filled. */
function legacy():{rooms:GalleryRoom[];layout:Layout}{
  const rooms:GalleryRoom[]=[{id:'chicago',name:'芝加哥',floor:1,template:'paintings'}];
  const placements=[...'abcdefgh'].map((k,i)=>place(flat[i%flat.length],'chicago-'+k)).filter((p,i,all)=>all.findIndex(q=>q.work===p.work)===i);
  placements.push(place(sculpture,'chicago-stand'));
  return {rooms,layout:{rooms,placements,tour:[]}};
}

test('converting a template room keeps every placement on a real position',()=>{
  const {rooms,layout}=legacy();
  const before=getSlots(rooms,layout.placements);
  const converted:GalleryRoom[]=rooms.map(r=>({...r,blueprint:presetPlan(r.template)}));
  const after=getSlots(converted,layout.placements);
  for(const p of layout.placements){
    assert.ok(after[p.slot],p.slot+' still exists');
    assert.equal(after[p.slot].kind,before[p.slot].kind);
  }
  const saved=parseLayout({...layout,rooms:converted},collection,false,layout.placements);
  assert.ok(saved,'the server accepts a blueprint room with a template');
  assert.equal(saved.rooms[0].template,'paintings');
  assert.ok(saved.rooms[0].blueprint);
});

test('a converted room can be rearranged and still saves',()=>{
  const {rooms,layout}=legacy();
  const room={...rooms[0],blueprint:presetPlan('paintings')};
  const wall=templateParts(room).find(p=>p.definition.label==='北側展牆')!;
  const moved={...room,arrangement:editPart(room,wall,{p:[wall.p[0],wall.p[1],wall.p[2]-1]})};
  assert.ok(parseLayout({...layout,rooms:[moved]},collection,false,layout.placements));
});

test('template walls in a converted room stop a visitor',()=>{
  const room:GalleryRoom={id:'chicago',name:'芝加哥',floor:1,template:'paintings',blueprint:presetPlan('paintings')};
  const plan=museumPlan([room]);
  const [g]=suites([room]);
  const arrival=destinations([room]).find(d=>d.id==='chicago')!;
  const p={x:arrival.at[0],y:arrival.at[1],z:arrival.at[2]};
  // Walk north (−z) for 20 m: the north wall is about 5.5 m from the middle.
  for(let i=0;i<200;i++)walkStep(p,0,-.1,plan);
  assert.ok(p.z>g.minZ+9-6,'stopped at the north wall, not at the plot edge');
});

test('area counts template floors, and clearances reach template walls',()=>{
  const plan=presetPlan('paintings');
  const floor=defaultParts('paintings').find(a=>a.floor)!;
  const outline=partOutline({id:floor.id,asset:floor.id,p:floor.p,scale:[1,1,1],angle:0});
  assert.ok(Math.abs(floorArea(plan,[outline])-16*11)<2);
  const edges=defaultParts('paintings').filter(a=>a.edges).flatMap(a=>partEdges({id:a.id,asset:a.id,p:a.p,scale:[1,1,1],angle:0}));
  const bench=newFurniture('bench',[12,9],'b');
  const north=clearances(plan,bench,{edges})[3];
  assert.equal(north.target,'wall');
  assert.ok(north.distance>4&&north.distance<5.5,'about five metres to the north wall, not nine to the plot edge');
});

test('every object has an icon by what it is',()=>{
  const byLabel=(l:string)=>partIcon(defaultParts('paintings').find(a=>a.label===l)!);
  assert.equal(byLabel('返回門'),'door');
  assert.equal(byLabel('石木地坪'),'floor');
  assert.equal(byLabel('天花'),'ceiling');
  assert.equal(byLabel('北側展牆'),'wall');
  assert.equal(byLabel('嵌燈'),'lamp');
  assert.equal(partIcon({category:'座椅',label:'長椅'}),'bench');
});
