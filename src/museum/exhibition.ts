import {addPresentationSlots,validPresentations,cellSlot} from './presentations.ts';
import {editPart,displayShelf,shelfSamples,templateParts,partSlot,transformPartPoint,validArrangement} from './templateParts.ts';
import {blocked,hangingSpace,onWall,slotKey,validMusic,validPlan} from './freeBuild.ts';
import {eyeHeight} from './room.ts';
import { galleryDesign,referenceIds,isGalleryTemplate,type GalleryTemplate } from './galleryDesign.ts';
import {balconySlots} from './petalHall.ts';
import { collection, isFlat, worksIn, type Catalog, type Work, type Vec3, type WorkId } from './collection.ts';
import {balconyStand,contains,openingRooms,suites,type GalleryRoom,type Suite} from './building.ts';

export type SlotId = string;
export type Frame = 'wood' | 'dark' | 'none';
export interface Slot {
  name: string;
  roomId?:string;
  group?:string;
  screen?:boolean;
  mountScale?:Vec3;
  displaySize?:Vec3;
  authoredDisplay?:boolean;
  displayAsset?:string|null;
  kind: 'wall' | 'plinth';
  template?:GalleryTemplate;
  center: Vec3;
  yaw: number;
  viewpoint: Vec3;
  space?:{width:number;height:number};
}
export const paintingFaceOffset=.008;
const paintingCaptionRange=3;

export function artworkCaptionScore(slot:Slot,pose:{x:number;y:number;z:number;yaw:number},item:Placement,work:Work){
  const dx=pose.x-slot.center[0],dz=pose.z-slot.center[2];
  const distance=Math.hypot(dx,dz);
  if(slot.kind==='wall'){
    const sin=Math.sin(slot.yaw),cos=Math.cos(slot.yaw);
    const depth=dx*sin+dz*cos-paintingFaceOffset;
    if(depth< -1e-9||depth>paintingCaptionRange+1e-9)return Infinity;
    // Measure to the nearest point on the displayed canvas, including its
    // edges when the visitor approaches a scaled or tilted painting obliquely.
    const across=dx*cos-dz*sin,up=pose.y+eyeHeight-slot.center[1];
    const tilt=item.angle*Math.PI/180;
    const u=across*Math.cos(tilt)+up*Math.sin(tilt);
    const v=up*Math.cos(tilt)-across*Math.sin(tilt);
    const halfWidth=paintingWidth(item,work,slot.template,slot.space)/2;
    const outsideX=Math.max(0,Math.abs(u)-halfWidth*(slot.mountScale?.[0]??1));
    const outsideY=Math.max(0,Math.abs(v)-halfWidth*(slot.mountScale?.[1]??1)/(work.aspect??1));
    if(Math.hypot(depth,outsideX,outsideY)>paintingCaptionRange+1e-9)return Infinity;
  }else if(slot.displaySize){
    if(Math.hypot(distance,pose.y+eyeHeight-slot.center[1])>paintingCaptionRange)return Infinity;
  }else{
    const [vx,vy,vz]=slot.viewpoint;
    if(Math.hypot(pose.x-vx,pose.y+eyeHeight-vy,pose.z-vz)>=1.5)return Infinity;
  }
  const facing=(dx*Math.sin(pose.yaw)+dz*Math.cos(pose.yaw))/Math.max(.001,distance);
  return distance+2*(1-facing);
}

// Every slot in the museum belongs to a gallery, and every gallery is derived
// from the room data — so a category added in the studio arrives with its own
// walls to hang on and nothing has to be registered by hand.
export function getSlots(rooms:GalleryRoom[],placements:readonly {slot:string}[]=[]):Record<string,Slot>{
  return layoutSlots(rooms,placements,false);
}
function layoutSlots(rooms:GalleryRoom[],placements:readonly {slot:string}[],reference:boolean):Record<string,Slot>{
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
    if(g.blueprint){
      for(const [i,h] of g.blueprint.hangings.entries()){
        const w=g.blueprint.walls.find(w=>w.id===h.wall)!;
        const [x,z]=onWall(w,h.at,h.side*(w.thickness/2+.035));
        const yaw=Math.atan2(w.a[1]-w.b[1],w.b[0]-w.a[0])+(h.side===1?0:Math.PI);
        const key=slotKey(g.id,h.id);
        wall(key,g.name+' · 畫位 '+(i+1),g.minX+x,g.base+h.height-1.85,g.minZ+z,yaw);
        const slot=slots[key];
        slot.space=hangingSpace(w,h);
        for(let d=.35;d<=3.25;d+=.1){
          const dx=x+Math.sin(yaw)*d,dz=z+Math.cos(yaw)*d;
          if(!contains(g,g.minX+dx,g.minZ+dz)||blocked(g.blueprint,[dx,dz]))break;
          slot.viewpoint=[g.minX+dx,g.base+1.68,g.minZ+dz];
        }
      }
      for(const [i,o] of g.blueprint.objects.entries()){
        if(o.kind!=='plinth')continue;
        const x=g.minX+o.p[0],z=g.minZ+o.p[1];
        slots[slotKey(g.id,o.id)]={name:g.name+' · 展台 '+(i+1),kind:'plinth',center:[x,g.base+o.height,z],yaw:o.angle*Math.PI/180,displaySize:[o.width*.9,2,o.depth*.9],displayAsset:o.displayAsset,viewpoint:[x+Math.sin(o.angle*Math.PI/180)*(o.depth/2+2),g.base+1.68,z+Math.cos(o.angle*Math.PI/180)*(o.depth/2+2)]};
      }
      // The template objects in it bring their own display positions.
      partSlots(g,slots);
      continue;
    }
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
    if(g.arrangement?.length){
      const baseSlots=new Map([... 'abcdefgh','stand'].map(s=>[s,slots[g.id+'-'+s]]));
      for(const s of baseSlots.keys())delete slots[g.id+'-'+s];
      partSlots(g,slots,baseSlots);
    }else if(!reference)partSlots(g,slots,new Map(),true);
  }
  if(!reference)for(const room of suites(rooms)){
    for(const [id,slot] of Object.entries(slots))if(!slot.roomId&&id.startsWith(room.id+'-')&&contains(room,slot.center[0],slot.center[2]))slot.roomId=room.id;
    addPresentationSlots(room,slots);
  }
  return slots;
}
/**
 * The display positions a room's template objects carry: each mount or
 * stand keeps the position its own template gave it, moved with the object.
 */
function partSlots(g:Suite,slots:Record<string,Slot>,baseSlots:ReadonlyMap<string,Slot>=new Map(),shelvesOnly=false){
  const cx=g.minX+g.design.width/2,cz=g.minZ+g.design.depth/2;
  const sources=new Map<string,{slots:Record<string,Slot>;origin:Vec3}>();
  const parts=templateParts(g);
  for(const part of parts){
    const id=partSlot(g.id,part),key=part.definition.slot;
    if(!id)continue;
    if(part.definition.category==='投影'){
      const index=Number(part.asset.split('-')[1]),floor=index===3;
      const yaw=part.angle*Math.PI/180+([0,Math.PI/2,Math.PI,0][index]??0);
      const [w,h,d]=part.definition.size,[sx,sy,sz]=part.scale;
      const center:Vec3=[cx+part.p[0]+.02*Math.sin(yaw),g.base+part.p[1]+(floor?.012:0),cz+part.p[2]+.02*Math.cos(yaw)];
      slots[id]={name:g.name+' · '+(floor?'投影地幕':'投影牆 '+(index+1)),screen:true,roomId:g.id,
        kind:floor?'plinth':'wall',center,yaw,viewpoint:[center[0]+Math.sin(yaw)*3,g.base+1.68,center[2]+Math.cos(yaw)*3],
        ...(floor?{displaySize:[w*sx,1,d*sz]}:{space:{width:Math.max(w*sx,d*sz),height:h*sy}})};
      continue;
    }
    const shelf=displayShelf(part);
    if(shelf){
      const [x,y,z]=shelf.at,yaw=part.angle*Math.PI/180,dist=part.definition.size[2]*part.scale[2]/2+1.25;
      slots[id]={kind:'plinth',name:g.name+' · '+part.definition.label,roomId:g.id,displaySize:shelf.size,displayAsset:part.displayAsset,authoredDisplay:!!shelfSamples[part.id],
        center:[cx+x,g.base+y,cz+z],yaw,viewpoint:[cx+x+Math.sin(yaw)*dist,g.base+1.68,cz+z+Math.cos(yaw)*dist]};
      continue;
    }
    if(shelvesOnly||!key||(part.id==='oval-18'&&parts.some(p=>p.id==='oval-55')))continue;
    let old=baseSlots.get(key),origin:Vec3=[cx,g.base,cz];
    if(part.model!==g.design.model||!old){
      let source=sources.get(part.model);
      if(!source){
        const template=referenceIds.find(t=>galleryDesign(t).model===part.model)!;
        const ref:GalleryRoom={id:'reference',floor:1,name:'',template};
        const [r]=suites([ref]);
        source={slots:layoutSlots([ref],[],true),origin:[(r.minX+r.maxX)/2,r.base,(r.minZ+r.maxZ)/2]};
        sources.set(part.model,source);
      }
      old=source.slots['reference-'+key];origin=source.origin;
    }
    const convert=(p:Vec3):Vec3=>{
      const at=transformPartPoint(part,[p[0]-origin[0],p[1]-origin[1],p[2]-origin[2]]);
      return [cx+at[0],g.base+at[1],cz+at[2]];
    };
    const c=Math.cos(old.yaw),s=Math.sin(old.yaw);
    const mountScale:Vec3=[Math.hypot(c*part.scale[0],s*part.scale[2]),part.scale[1],1];
    slots[id]={...old,roomId:g.id,mountScale,name:g.name+' · '+part.definition.label,center:convert(old.center),viewpoint:convert(old.viewpoint),yaw:old.yaw+part.angle*Math.PI/180};
  }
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

export function slotInRoom(slot:Slot|undefined,room:Suite){
  return !!slot&&(slot.roomId?slot.roomId===room.id:contains(room,slot.center[0],slot.center[2]));
}
/** The works actually hanging in one gallery, found by where their slots are. */
export function worksShown(layout:Layout,catalog:Catalog,room:GalleryRoom){
  const g=suites(layout.rooms).find(s=>s.id===room.id);
  if(!g)return [];
  const slots=getSlots(layout.rooms,layout.placements);
  return layout.placements.flatMap(p=>{
    const work=catalog[p.work];
    return work&&slotInRoom(slots[p.slot],g)?[work]:[];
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
  return !!collection[work]&&!!slots[slot]&&(!!slots[slot].displaySize||isFlat(collection[work]) === (slots[slot].kind === 'wall'));
}
/** Fit the rotated footprint as well as the height, keeping the work in proportion. */
export function displayScale(bounds:Vec3,available:Vec3,angle:number,scale:number){
  const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const [w,h,d]=bounds;
  const limit=Math.min(available[0]/(w*c+d*s),available[1]/h,available[2]/(w*s+d*c));
  return limit*Math.min(1,scale/1.5);
}
export function place(work: WorkId, slot: SlotId): Placement {
  return {work, slot, scale:1, angle:0, frame:'wood', note:''};
}
export function setDisplayModel(rooms:GalleryRoom[],slot:string,displayAsset?:string|null):GalleryRoom[]{
  return rooms.map(room=>{
    const part=templateParts(room).find(p=>partSlot(room.id,p)===slot&&displayShelf(p));
    if(part)return {...room,arrangement:editPart(room,part,{displayAsset})};
    const plan=room.blueprint;
    if(plan?.objects.some(o=>o.kind==='plinth'&&slotKey(room.id,o.id)===slot))
      return {...room,blueprint:{...plan,objects:plan.objects.map(o=>slotKey(room.id,o.id)===slot?{...o,displayAsset}:o)}};
    return room;
  });
}
export function makeStop(p: Placement,slots:Slots): Stop {
  const slot = slots[p.slot];
  return {work:p.work, position:slot.viewpoint, target:slot.center};
}
export function paintingWidth(p: Placement,work=collection[p.work],template?:GalleryTemplate,space?:Slot['space']) {
  const aspect=work.aspect??1;
  if(space&&p.slot.includes('~')){
    const radians=Math.abs(p.angle)*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
    return Math.min(space.width/(c+s/aspect),space.height/(s+c/aspect))*p.scale/1.5;
  }
  if(space){
    const r=Math.abs(p.angle)*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
    return Math.min(2.3*Math.min(1,aspect)*p.scale,(space.width-.14)/(c+s/aspect),(space.height-.14)/(s+c/aspect));
  }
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
    return !(gone&&slotInRoom(before[p.slot],gone));
  });
  const after=getSlots(rooms,kept);
  return withPlacements({...layout,rooms},kept.filter(p=>Object.hasOwn(after,p.slot)));
}

/** The longest name a gallery may carry; parseLayout refuses anything longer. */
export const roomNameMax=60;
/**
 * The layout with one gallery renamed, or null when the name would not save.
 * Only the name changes: which works belong to a gallery is decided by its
 * museum and exhibition, and its walls, arch and stops follow its id.
 */
export function renamedRoom(layout: Layout, id: string, name: string): Layout | null {
  const clean=name.trim();
  if(!clean||clean.length>roomNameMax||!layout.rooms.some(r=>r.id===id))return null;
  return {...layout,rooms:layout.rooms.map(r=>r.id===id?{...r,name:clean}:r)};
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
    if(r.presentations!==undefined&&!validPresentations(r.presentations))return null;
    if(r.blueprint!==undefined&&!validPlan(r.blueprint))return null;
    if(r.music!==undefined&&!validMusic(r.music))return null;
    if(r.template!==undefined&&!isGalleryTemplate(r.template))return null;
    // A room drawn from scratch has no template defaults to edit, only added objects.
    if(r.arrangement!==undefined&&!validArrangement(r.arrangement,r.template??(r.blueprint?undefined:isGalleryTemplate(r.id)?r.id:undefined),r.blueprint!==undefined&&r.template===undefined))return null;
    rooms.push({...(r.presentations?{presentations:r.presentations}:{}),...(r.arrangement?{arrangement:r.arrangement}:{}),...(r.blueprint?{blueprint:r.blueprint}:{}),...(r.music?{music:r.music}:{}),template:r.template??(r.blueprint?undefined:isGalleryTemplate(r.id)?r.id:'paintings'),id:r.id,name:r.name.trim(),floor:r.floor,museum:label(r.museum),
      exhibition:label(r.exhibition),blurb:label(r.blurb),placeholder:r.placeholder===true});
  }
  const legacyHangings=legacy?value.placements.filter((p):p is {slot:string}=>record(p)&&typeof p.slot==='string'&&/^hall-u\d+$/.test(p.slot)):savedHangings;
  const slots=getSlots(rooms,legacyHangings);
  const groupedHosts=new Set<string>();
  for(const room of rooms)for(const group of room.presentations??[]){
    if(group.cells.some(c=>!slots[cellSlot(room.id,group.id,c.id)]))return null;
    if(group.host){if(slots[group.host].displayAsset)return null;groupedHosts.add(group.host);}
  }
  if(value.placements.length>Object.keys(slots).length || value.tour.length>value.placements.length)return null;
  const placements: Placement[] = [];
  for (const item of value.placements) {
    if (!record(item) || typeof item.work !== 'string' || !Object.hasOwn(catalog,item.work) ||
        typeof item.slot !== 'string' || !Object.hasOwn(slots,item.slot)) return null;
    const work = item.work as WorkId, slot = item.slot as SlotId;
    const maxAngle = slots[slot].kind === 'wall' ? 12 : 180;
    if (groupedHosts.has(slot)||slots[slot].displayAsset || !compatible(work,slot,catalog,slots) || placements.some(p => p.work === work || p.slot === slot) ||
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
