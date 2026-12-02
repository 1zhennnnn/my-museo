import { collection, isFlat, worksIn, type Catalog, type Vec3, type WorkId } from './collection';
import {contains,openingRooms,space,suites,type GalleryRoom} from './building';
import { moonCourt, plinth, room, starGallery } from './room';

export type SlotId = string;
export type Frame = 'wood' | 'dark' | 'none';
export interface Slot {
  name: string;
  kind: 'wall' | 'plinth';
  center: Vec3;
  yaw: number;
  viewpoint: Vec3;
}
// Pinned to the walls they hang on, so the wing can be re-proportioned in
// room.ts without the works drifting off the plaster.
const baseSlots: Record<SlotId, Slot> = {
  north: {name:'北牆主展位', kind:'wall', center:[-2.3,2,room.minZ+.18], yaw:0, viewpoint:[-2.3,1.68,room.minZ+3.9]},
  east: {name:'東牆內側', kind:'wall', center:[room.maxX-.18,1.93,-1.45], yaw:-Math.PI/2, viewpoint:[room.maxX-3.9,1.68,-1.45]},
  entry: {name:'東牆入口側', kind:'wall', center:[room.maxX-.18,1.93,4.9], yaw:-Math.PI/2, viewpoint:[room.maxX-3.9,1.68,4.9]},
  lunar: {name:'西展廳西壁',kind:'wall',center:[moonCourt.minX+.19,1.9,4],yaw:Math.PI/2,viewpoint:[moonCourt.minX+3.9,1.68,4]},
  stars: {name:'連拱畫廊北壁',kind:'wall',center:[0,1.9,starGallery.minZ+.19],yaw:0,viewpoint:[0,1.68,starGallery.minZ+4.2]},
  plinth: {name:'中央展示台', kind:'plinth', center:[plinth.center[0],1.85,plinth.center[2]], yaw:0, viewpoint:[2.85,1.68,2.4]},
};
export function getSlots(rooms:GalleryRoom[]):Record<string,Slot>{
  const slots={...baseSlots};
  const wall=(id:string,name:string,x:number,y:number,z:number,yaw:number)=>{
    slots[id]={name,kind:'wall',center:[x,y+1.85,z],yaw,viewpoint:[x+Math.sin(yaw)*3.25,y+1.68,z+Math.cos(yaw)*3.25]};
  };
  // The hall has no walls to hang on — it carries the entrances, and the works
  // hang in the galleries those entrances lead to. A white box hangs along
  // three walls; the fourth carries the way out.
  for(const g of suites(rooms)){
    const label=g.name, depth=g.maxZ-g.minZ;
    (['a','b','c'] as const).forEach((key,i)=>
      wall(g.id+'-'+key,label+' · 北牆 '+(i+1),g.minX+space.width*(.2+i*.3),g.base,g.minZ+.18,0));
    (['d','e','f'] as const).forEach((key,i)=>
      wall(g.id+'-'+key,label+' · 南牆 '+(i+1),g.minX+space.width*(.2+i*.3),g.base,g.maxZ-.18,Math.PI));
    (['g','h'] as const).forEach((key,i)=>
      wall(g.id+'-'+key,label+' · 西牆 '+(i+1),g.minX+.18,g.base,g.minZ+depth*(.34+i*.32),Math.PI/2));
    slots[g.id+'-stand']={name:label+' · 展示台',kind:'plinth',
      center:[g.minX+space.width*.5,g.base+1.85,(g.minZ+g.maxZ)/2],yaw:0,
      viewpoint:[g.minX+space.width*.5+3.4,g.base+1.68,(g.minZ+g.maxZ)/2]};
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
  const slots=getSlots(layout.rooms);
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
export function paintingWidth(p: Placement,work=collection[p.work]) {
  const available = p.slot === 'north' ? 5.2 : 4.6;
  const baseWidth = p.work === 'renoir' ? 2.6 : 5.2;
  return Math.min(available,baseWidth,3.2*(work.aspect??1)) * p.scale;
}
// The demonstration collection lives in the one built gallery.
const initial = [
  place('seurat','paintings-a'), place('lilies','paintings-b'), place('paris','paintings-c'),
  place('renoir','paintings-d'), place('bath','paintings-e'), place('bedroom','paintings-f'),
  place('wave','paintings-g'), place('fold','paintings-stand'),
];
const newWorks:Placement[]=[];
const base=getSlots(openingRooms);
export const initialLayout: Layout = {rooms:openingRooms,placements:[...initial,...newWorks],tour:[makeStop(initial[0],base),makeStop(initial[2],base)]};

// Repositioning keeps a work's tour order. Removing it also removes its stop.
export function withPlacements(layout: Layout, placements: Placement[]): Layout {
  const slots=getSlots(layout.rooms);
  const tour = layout.tour.flatMap(stop => {
    const item = placements.find(p => p.work === stop.work);
    return item ? [makeStop(item,slots)] : [];
  });
  return {...layout,placements,tour};
}

function record(value: unknown): value is Record<string,unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
// Only the fixed room's verified viewpoints may be saved in this version.
export function parseLayout(value: unknown,catalog:Catalog,legacy=false): Layout | null {
  if(!record(value)||!Array.isArray(value.placements)||!Array.isArray(value.tour))return null;
  const rawRooms=legacy && value.rooms===undefined ? openingRooms : value.rooms;
  if(!Array.isArray(rawRooms))return null;
  const rooms:GalleryRoom[]=[];
  for(const r of rawRooms){
    if(!record(r)||typeof r.id!=='string'||!(/^[a-z0-9-]{1,64}$/.test(r.id))||rooms.some(room=>room.id===r.id)||
      typeof r.name!=='string'||!r.name.trim()||r.name.length>60||(r.floor!==1&&r.floor!==2))return null;
    const label=(v:unknown)=>typeof v==='string'&&v.trim()&&v.length<=60?v.trim():undefined;
    rooms.push({id:r.id,name:r.name.trim(),floor:r.floor,museum:label(r.museum),
      exhibition:label(r.exhibition),blurb:label(r.blurb),placeholder:r.placeholder===true});
  }
  const slots=getSlots(rooms);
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
