import { collection, isFlat, type Catalog, type Vec3, type WorkId } from './collection';
import {atrium,openingRooms,screens,space,suites,upperY,type GalleryRoom} from './building';
import {screenFace} from './screen';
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
  const westWall=atrium.minX+.19, northWall=atrium.minZ+.19;
  wall('foyer-left','1F 序廳展牆',westWall+5.5,0,.25,Math.PI/2);
  wall('foyer-pair','1F 序廳小幅展位',westWall+5.5,0,7.5,Math.PI/2);
  wall('salon','2F 樓梯藝廊',atrium.minX+13,upperY,northWall,0);
  wall('foyer-side','1F 大廳北牆',atrium.minX+5,0,northWall,0);
  // Each curved screen carries two hanging positions per face.
  for(const screen of screens(rooms)){
    const label=screen.floor+'F '+screen.name;
    for(const [key,fraction,back,side] of [
      ['fa',.28,false,'屏風正面 左'],['fb',.72,false,'屏風正面 右'],
      ['ba',.28,true,'屏風背面 左'],['bb',.72,true,'屏風背面 右'],
    ] as const){
      const face=screenFace(screen,fraction,back);
      slots[screen.id+'-'+key]={name:label+' · '+side,kind:'wall',
        center:[face.x,screen.base+1.95,face.z],yaw:face.yaw,
        viewpoint:[face.x+Math.sin(face.yaw)*3.4,screen.base+1.68,face.z+Math.cos(face.yaw)*3.4]};
    }
  }
  for(const g of suites(rooms)){
    const label=g.floor+'F '+g.name;
    wall(g.id+'-a',label+' · 北牆 A',g.minX+space.width*.28,g.base,g.minZ+.18,0);
    wall(g.id+'-b',label+' · 北牆 B',g.minX+space.width*.72,g.base,g.minZ+.18,0);
    wall(g.id+'-c',label+' · 南牆',g.minX+space.width*.5,g.base,g.maxZ-.18,Math.PI);
    slots[g.id+'-stand']={name:label+' · 展示台',kind:'plinth',
      center:[g.minX+space.width*.3,g.base+1.85,(g.minZ+g.maxZ)/2],yaw:0,
      viewpoint:[g.minX+space.width*.3+3.2,g.base+1.68,(g.minZ+g.maxZ)/2]};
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
const initial = [place('seurat','north'), place('renoir','east'), place('fold','plinth')];
const newWorks=[place('bath','foyer-pair'),place('paris','foyer-side'),place('lilies','foyer-left'),place('wave','salon'),place('bedroom','prints-a')];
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
    rooms.push({id:r.id,name:r.name.trim(),floor:r.floor,museum:label(r.museum),exhibition:label(r.exhibition)});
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
