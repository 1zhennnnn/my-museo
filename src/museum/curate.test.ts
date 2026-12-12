// Turning an AI's exhibition proposal into a gallery in the draft.
//
//   npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCuration,capacity,fitTemplate,themeIdeas,whereHung} from './curate.ts';
import {getSlots,parseLayout,type Layout} from './exhibition.ts';
import {collection,isFlat,type Catalog} from './collection.ts';
import {referenceIds} from './galleryDesign.ts';
import {presetPlan} from './templateParts.ts';

const flats=Object.values(collection).filter(isFlat).map(w=>w.id);
const object=Object.values(collection).find(w=>!isFlat(w))!.id;
const empty:Layout={rooms:[],placements:[],tour:[]};

test('every room starting point can show eight flat works and at least one object',()=>{
  for(const t of referenceIds){
    const c=capacity(t);
    assert.equal(c.walls,8,t);
    assert.ok(c.stands>=1,t);
  }
});

test('the room asked for is kept when the works fit, and changed when they do not',()=>{
  assert.equal(fitTemplate('impressionists',6,1),'impressionists');
  const t=fitTemplate('impressionists',2,4);
  assert.ok(capacity(t).stands>=4,'a room with four stands');
  assert.equal(fitTemplate('nonsense',1,0),fitTemplate(undefined,1,0));
});

test('a curated gallery hangs the works in order, flat ones on walls and objects on stands',()=>{
  const works=[flats[2],object,flats[0],flats[1]];
  const built=buildCuration(empty,collection,{title:'光的展覽',blurb:'一行介紹',template:'paintings',works},'cur');
  assert.ok('layout' in built,'built');
  const {layout,room}=built;
  assert.equal(room.name,'光的展覽');assert.equal(room.blurb,'一行介紹');
  const slots=getSlots(layout.rooms,layout.placements);
  for(const p of layout.placements){
    assert.equal(slots[p.slot].roomId,'cur');
    assert.equal(slots[p.slot].kind==='wall',isFlat(collection[p.work]),p.work);
  }
  assert.deepEqual(layout.tour.map(s=>s.work),works,'the tour follows the chosen order');
  assert.ok(parseLayout(layout,collection),'the saved layout is valid');
});

test('a work already hanging elsewhere moves to the new gallery',()=>{
  const first=buildCuration(empty,collection,{title:'甲',blurb:'',template:'paintings',works:[flats[0],flats[1]]},'a');
  assert.ok('layout' in first);
  assert.equal(whereHung(first.layout).get(flats[0]),'甲');
  const second=buildCuration(first.layout,collection,{title:'乙',blurb:'',template:'paintings',works:[flats[0]]},'b');
  assert.ok('layout' in second);
  const where=whereHung(second.layout);
  assert.equal(where.get(flats[0]),'乙');
  assert.equal(where.get(flats[1]),'甲');
  assert.equal(second.layout.placements.filter(p=>p.work===flats[0]).length,1,'hung once');
});

test('a taken name gets a number, and too many works are refused',()=>{
  const room={id:'x',name:'光',floor:1 as const,template:'paintings' as const,blueprint:presetPlan('paintings')};
  const built=buildCuration({rooms:[room],placements:[],tour:[]},collection,{title:'光',blurb:'',template:'paintings',works:[flats[0]]},'y');
  assert.ok('room' in built);assert.equal(built.room.name,'光 2');
  const many:Catalog={...collection};
  const ids=Array.from({length:9},(_,i)=>{const id='w'+i;many[id]={...collection[flats[0]],id};return id;});
  const refused=buildCuration(empty,many,{title:'太多',blurb:'',template:'paintings',works:ids});
  assert.ok('error' in refused);
  const nothing=buildCuration(empty,collection,{title:'空',blurb:'',template:'paintings',works:['missing']});
  assert.ok('error' in nothing);
});

test('theme ideas come from what the collection holds',()=>{
  const catalog:Catalog={
    a:{id:'a',title:'A',english:'',artist:'梵谷',date:'',medium:'',description:'',movement:'後印象派',image:'/a.jpg'},
    b:{id:'b',title:'B',english:'',artist:'梵谷',date:'',medium:'',description:'',movement:'後印象派',image:'/b.jpg'},
  };
  const ideas=themeIdeas(catalog);
  assert.ok(ideas.some(i=>i.includes('後印象派')));
  assert.ok(ideas.some(i=>i.includes('梵谷')));
  assert.ok(ideas.length<=4);
});
