import { galleryDesign,isGalleryTemplate,type GalleryTemplate } from './galleryDesign.ts';
import {balconySlots} from './petalHall.ts';
import { collection, isFlat, worksIn, type Catalog, type Vec3, type WorkId } from './collection.ts';
import {balconyStand,contains,openingRooms,suites,type GalleryRoom} from './building.ts';

export type SlotId = string;
export type Frame = 'wood' | 'dark' | 'none';
export interface Slot {
  name: string;
  kind: 'wall' | 'plinth';
  template?:GalleryTemplate;
  center: Vec3;
  yaw: number;
  viewpoint: Vec3;
}
// Every slot in the museum belongs to a gallery, and every gallery is derived
// from the room data — so a category added in the studio arrives with its own
// walls to hang on and nothing has to be registered by hand.
export function getSlots(rooms:GalleryRoom[],placements:readonly {slot:string}[]=[]):Record<string,Slot>{
  const slots:Record<string,Slot>={};
  const wall=(id:string,name:string,x:number,y:number,z:number,yaw:number)=>{
    slots[id]={name,kind:'wall',center:[x,y+1.85,z],yaw,viewpoint:[x+Math.sin(yaw)*3.25,y+1.68,z+Math.cos(yaw)*3.25]};
  };
  // The hall's own gallery: the upper storey, walked from the balcony. The
  // ground floor carries the entrances and has no wall free, but above the
  // arcade every bay has one — which is the whole answer to what the second
  // floor is for.
  for(const b of balconySlots(rooms,placements))
    slots[b.id]={name:b.name,kind:'wall',center:[b.x,b.base+1.75,b.z],yaw:b.facing,
      viewpoint:[b.x+Math.sin(b.facing)*balconyStand,b.base+1.68,
        b.z+Math.cos(b.facing)*balconyStand]};
  // A white box hangs along three walls; the fourth carries the way out.
  for(const g of suites(rooms)){
    const label=g.name, depth=g.design.depth, width=g.design.width;
    (['a','b','c'] as const).forEach((key,i)=>
      wall(g.id+'-'+key,label+' · 北牆 '+(i+1),g.minX+width*(.2+i*.3),g.base,g.minZ+.18,0));
    (['d','e','f'] as const).forEach((key,i)=>
      wall(g.id+'-'+key,label+' · 南牆 '+(i+1),g.minX+width*(.2+i*.3),g.base,g.maxZ-.18,Math.PI));
    (['g','h'] as const).forEach((key,i)=>
      wall(g.id+'-'+key,label+' · 西牆 '+(i+1),g.minX+.18,g.base,g.minZ+depth*(.34+i*.32),Math.PI/2));
    if(g.design.model==='oval'){
      for(const [i,key] of [...'abcdefgh'].entries()){
        const angle=(i+.7)*2*Math.PI/8;
        const rx=width/2,rz=depth/2;
        const yaw=Math.atan2(-Math.cos(angle)/rx,-Math.sin(angle)/rz);
        wall(g.id+'-'+key,label+' · 弧牆 '+(i+1),g.minX+rx+(rx-.55)*Math.cos(angle),g.base,g.minZ+rz+(rz-.55)*Math.sin(angle),yaw);
      }
    }
    for(const key of 'abcdefgh')slots[g.id+'-'+key].template=g.template;
    const sx=g.minX+width/2+g.design.stand[0],sz=g.minZ+depth/2+g.design.stand[1];
    slots[g.id+'-stand']={name:label+' · 展示台',kind:'plinth',
      center:[sx,g.base+1.85,sz],yaw:0,
      viewpoint:[sx,g.base+1.68,sz+((sz-g.minZ)>depth/2?-2.65:2.65)]};
  }
  return slots;
}
export type Slots=ReturnType<typeof getSlots>;

export interface Placement {
  work: WorkId;
  slot: SlotId;
  scale: number;
  angle: number;
  frame: Frame;
  note: string;
}
export interface Stop { work: WorkId; position: Vec3; target: Vec3 }
export interface Layout { rooms:GalleryRoom[]; placements: Placement[]; tour: Stop[] }
export interface Snapshot { collection:Catalog; revision: number; layout: Layout }

/** The works actually hanging in one gallery, found by where their slots are. */
export function worksShown(layout:Layout,catalog:Catalog,room:GalleryRoom){
  const g=suites(layout.rooms).find(s=>s.id===room.id);
  if(!g)return [];
  const slots=getSlots(layout.rooms,layout.placements);
  return layout.placements.flatMap(p=>{
    const centre=slots[p.slot]?.center, work=catalog[p.work];
    return centre&&work&&contains(g,centre[0],centre[2])?[work]:[];
  });
}
/**
 * What an entrance says about itself. A built gallery describes what is hanging
 * in it — which is what the visitor will actually find — and one that is not
 * built yet describes the works in the collection waiting for it.
 */
export function entranceFacts(layout:Layout,catalog:Catalog,room:GalleryRoom){
  const shown=worksShown(layout,catalog,room);
  const works=shown.length?shown:worksIn(catalog,room);
  return {count:works.length,cover:works.find(w=>w.image)?.image};
}

export function compatible(work: WorkId, slot: SlotId, collection:Catalog, slots:Slots) {
  return isFlat(collection[work]) === (slots[slot].kind === 'wall');
}
export function place(work: WorkId, slot: SlotId): Placement {
  return {work, slot, scale:1, angle:0, frame:'wood', note:''};
}
export function makeStop(p: Placement,slots:Slots): Stop {
  const slot = slots[p.slot];
  return {work:p.work, position:slot.viewpoint, target:slot.center};
}
export function paintingWidth(p: Placement,work=collection[p.work],template?:GalleryTemplate) {
  const aspect=work.aspect??1;
  if(p.slot.startsWith('hall-u'))return Math.min(4.6,p.work==='renoir'?2.6:5.2,3.2*aspect)*p.scale;
  const i=p.slot.lastIndexOf('-'), face=p.slot.slice(i+1);
  const design=galleryDesign(template);
  const span=design.model==='oval'?3.3:'gh'.includes(face)?design.depth*.32:design.width*.30;
  const angle=Math.abs(p.angle)*Math.PI/180;
  const available=Math.min((span-.52)/(Math.cos(angle)+Math.sin(angle)/aspect),
    3.06/(Math.sin(angle)+Math.cos(angle)/aspect));
  return Math.min(available,Math.min(span*.68,2.30*aspect)*p.scale);

}
export const initialLayout:Layout={rooms:openingRooms,placements:[],tour:[]};

// Repositioning keeps a work's tour order. Removing it also removes its stop.
export function withPlacements(layout: Layout, placements: Placement[]): Layout {
  const slots=getSlots(layout.rooms,layout.placements);
  const tour = layout.tour.flatMap(stop => {
    const item = placements.find(p => p.work === stop.work);
    return item ? [makeStop(item,slots)] : [];
  });
  return {...layout,placements,tour};
}

/**
 * The layout with one gallery taken out. Whatever hung in it comes down (the
 * works stay in the collection, only their hanging goes) and leaves the tour
 * with it. Which hangings were in it is found by where their slots stand, not
 * by their names, so it holds for any template.
 */
export function withoutRoom(layout: Layout, id: string): Layout {
  const gone=suites(layout.rooms).find(g=>g.id===id);
  const before=getSlots(layout.rooms,layout.placements);
  const rooms=layout.rooms.filter(r=>r.id!==id);
  const kept=layout.placements.filter(p=>{
    const c=before[p.slot]?.center;
    return !(gone&&c&&contains(gone,c[0],c[2]));
  });
  const after=getSlots(rooms,kept);
  return withPlacements({...layout,rooms},kept.filter(p=>Object.hasOwn(after,p.slot)));
}

function record(value: unknown): value is Record<string,unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
// Only the fixed room's verified viewpoints may be saved in this version.
export function parseLayout(value: unknown,catalog:Catalog,legacy=false,savedHangings:readonly {slot:string}[]=[]): Layout | null {
  if(!record(value)||!Array.isArray(value.placements)||!Array.isArray(value.tour))return null;
  const rawRooms=legacy && value.rooms===undefined ? openingRooms : value.rooms;
  if(!Array.isArray(rawRooms))return null;
  const rooms:GalleryRoom[]=[];
  for(const r of rawRooms){
    if(!record(r)||typeof r.id!=='string'||!(/^[a-z0-9-]{1,64}$/.test(r.id))||rooms.some(room=>room.id===r.id)||
      typeof r.name!=='string'||!r.name.trim()||r.name.length>60||(r.floor!==1&&r.floor!==2))return null;
    const label=(v:unknown)=>typeof v==='string'&&v.trim()&&v.length<=60?v.trim():undefined;
    if(r.template!==undefined&&!isGalleryTemplate(r.template))return null;
    rooms.push({template:r.template??(isGalleryTemplate(r.id)?r.id:'paintings'),id:r.id,name:r.name.trim(),floor:r.floor,museum:label(r.museum),
      exhibition:label(r.exhibition),blurb:label(r.blurb),placeholder:r.placeholder===true});
  }
  const legacyHangings=legacy?value.placements.filter((p):p is {slot:string}=>record(p)&&typeof p.slot==='string'&&/^hall-u\d+$/.test(p.slot)):savedHangings;
  const slots=getSlots(rooms,legacyHangings);
  if(value.placements.length>Object.keys(slots).length || value.tour.length>value.placements.length)return null;
  const placements: Placement[] = [];
  for (const item of value.placements) {
    if (!record(item) || typeof item.work !== 'string' || !Object.hasOwn(catalog,item.work) ||
        typeof item.slot !== 'string' || !Object.hasOwn(slots,item.slot)) return null;
    const work = item.work as WorkId, slot = item.slot as SlotId;
    const maxAngle = slots[slot].kind === 'wall' ? 12 : 180;
    if (!compatible(work,slot,catalog,slots) || placements.some(p => p.work === work || p.slot === slot) ||
        !inRange(item.scale,.5,1.5) || !inRange(item.angle,-maxAngle,maxAngle) ||
        (item.frame !== 'wood' && item.frame !== 'dark' && item.frame !== 'none') ||
        typeof item.note !== 'string' || item.note.length > 1000) return null;
    placements.push({work,slot,scale:item.scale,angle:item.angle,frame:item.frame,note:item.note});
  }
  const tour: Stop[] = [];
  for (const item of value.tour) {
    if (!record(item)) return null;
    const placement = placements.find(p => p.work === item.work);
    if (!placement || tour.some(s => s.work === item.work)) return null;
    // A stop is derived from its placement, so it is regenerated rather than
    // trusted. Incoming coordinates are ignored entirely — which is both safer
    // than checking them and survives the gallery being re-proportioned.
    tour.push(makeStop(placement,slots));
  }
  return {rooms,placements,tour};
}
