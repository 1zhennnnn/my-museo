// CURATING FROM A THEME. The visitor says what kind of exhibition they want;
// the AI picks works from their own collection and a room to hang them in;
// this file turns that proposal into a gallery in the studio's draft.
// Everything here is plain data, shared by the API route and the dialog.
import {getSlots,makeStop,place,withPlacements,type Layout,type Slots} from './exhibition.ts';
import {isFlat,type Catalog,type WorkId} from './collection.ts';
import {galleryDesign,isGalleryTemplate,referenceIds,type GalleryTemplate} from './galleryDesign.ts';
import {presetPlan} from './templateParts.ts';
import {hasFreeBay} from './petalHall.ts';
import type {GalleryRoom} from './building.ts';

export interface CurationPick{id:WorkId;reason:string}
export interface Curation{title:string;blurb:string;template:GalleryTemplate;picks:CurationPick[]}

/** A room's display places, in walking order: wall positions for flat works, stands for the rest. */
function placesIn(slots:Slots,roomId:string){
  const mine=Object.keys(slots).filter(k=>slots[k].roomId===roomId&&!slots[k].screen&&!slots[k].group).sort();
  return {walls:mine.filter(k=>slots[k].kind==='wall'),stands:mine.filter(k=>slots[k].kind!=='wall')};
}

/** How many flat works and how many objects each room starting point can show, measured from its own slots. */
const capacities=new Map<GalleryTemplate,{walls:number;stands:number}>();
export function capacity(template:GalleryTemplate){
  let c=capacities.get(template);
  if(!c){
    const probe:GalleryRoom={id:'probe',name:'probe',floor:1,template,blueprint:presetPlan(template)};
    const {walls,stands}=placesIn(getSlots([probe],[]),probe.id);
    c={walls:walls.length,stands:stands.length};
    capacities.set(template,c);
  }
  return c;
}
export const roomLimit=()=>({
  walls:Math.max(...referenceIds.map(t=>capacity(t).walls)),
  stands:Math.max(...referenceIds.map(t=>capacity(t).stands)),
});

/** Flat works and objects among some works of the catalog. */
export function split(catalog:Catalog,ids:WorkId[]){
  const works=ids.filter(id=>catalog[id]);
  return {flats:works.filter(id=>isFlat(catalog[id])),objects:works.filter(id=>!isFlat(catalog[id]))};
}
export const fits=(template:GalleryTemplate,flats:number,objects:number)=>{
  const c=capacity(template);return flats<=c.walls&&objects<=c.stands;
};
/**
 * The room the AI asked for if everything fits in it; else the room that fits
 * with the fewest places left empty; else the one with the most stands.
 */
export function fitTemplate(wanted:unknown,flats:number,objects:number):GalleryTemplate{
  if(isGalleryTemplate(wanted)&&fits(wanted,flats,objects))return wanted;
  const fitting=referenceIds.filter(t=>fits(t,flats,objects));
  const spare=(t:GalleryTemplate)=>capacity(t).walls+capacity(t).stands;
  if(fitting.length)return fitting.sort((a,b)=>spare(a)-spare(b))[0];
  return [...referenceIds].sort((a,b)=>capacity(b).stands-capacity(a).stands)[0];
}

/** Which gallery each hung work is in now, by name. */
export function whereHung(layout:Layout):Map<WorkId,string>{
  const slots=getSlots(layout.rooms,layout.placements);
  const names=new Map(layout.rooms.map(r=>[r.id,r.name]));
  return new Map(layout.placements.flatMap(p=>{
    const room=names.get(slots[p.slot]?.roomId??'');
    return room?[[p.work,room] as const]:[];
  }));
}

/**
 * The draft with the curated gallery added: a new room from the chosen
 * template, the works hung in the order given (flat works along the walls,
 * objects on the stands), each taken down from wherever it hung before, and
 * appended to the tour in the same order.
 */
export function buildCuration(layout:Layout,catalog:Catalog,c:{title:string;blurb:string;template:GalleryTemplate;works:WorkId[]},
  id:string=crypto.randomUUID()):{layout:Layout;room:GalleryRoom}|{error:string}{
  const title=c.title.trim().slice(0,40);
  if(!title)return {error:'請為展覽取一個名稱。'};
  const {flats,objects}=split(catalog,c.works);
  if(!flats.length&&!objects.length)return {error:'請至少選一件作品。'};
  const room0=capacity(c.template);
  if(flats.length>room0.walls)return {error:`這個展廳最多掛 ${room0.walls} 幅平面作品。`};
  if(objects.length>room0.stands)return {error:`這個展廳最多放 ${room0.stands} 件立體作品。`};
  const floor=hasFreeBay(layout.rooms,1)?1:hasFreeBay(layout.rooms,2)?2:0;
  if(!floor)return {error:'大廳的展位已滿，請先移除一個展廳。'};
  let name=title;
  for(let n=2;layout.rooms.some(r=>r.name===name);n++)name=`${title} ${n}`;
  const room:GalleryRoom={id,name,floor,template:c.template,blueprint:presetPlan(c.template),exhibition:name,
    ...(c.blurb.trim()?{blurb:c.blurb.trim().slice(0,80)}:{})};
  const rooms=[...layout.rooms,room];
  const slots=getSlots(rooms,layout.placements);
  const {walls,stands}=placesIn(slots,room.id);
  const hung=[...flats.map((w,i)=>place(w,walls[i])),...objects.map((w,i)=>place(w,stands[i]))];
  const moving=new Set(hung.map(p=>p.work));
  const next=withPlacements({...layout,rooms},[...layout.placements.filter(p=>!moving.has(p.work)),...hung]);
  // Tour order follows the order the works were chosen in.
  const order=new Map(c.works.map((w,i)=>[w,i]));
  const added=[...hung].sort((a,b)=>order.get(a.work)!-order.get(b.work)!).map(p=>makeStop(p,slots));
  return {room,layout:{...next,tour:[...next.tour,...added]}};
}

/**
 * Starting points for the theme box, drawn from what the collection actually
 * holds: its largest movements, an artist with several works, its objects.
 */
export function themeIdeas(catalog:Catalog):string[]{
  const works=Object.values(catalog);
  const count=(key:(w:typeof works[number])=>string|undefined)=>{
    const m=new Map<string,number>();
    for(const w of works){const k=key(w)?.trim();if(k)m.set(k,(m.get(k)??0)+1);}
    return [...m].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).map(([k])=>k);
  };
  const ideas:string[]=[];
  const [movement]=count(w=>w.movement);
  if(movement)ideas.push(`${movement}的光線與色彩`);
  const [artist]=count(w=>w.artist);
  if(artist)ideas.push(`${artist}的創作歷程`);
  if(works.filter(w=>!isFlat(w)).length>=3)ideas.push('從古代到近代的人體雕塑');
  ideas.push('描繪日常生活與勞動的作品','水與光的風景');
  return ideas.slice(0,4);
}

/** The collection as the AI reads it: one line a work, short enough for a few hundred works. */
export function catalogLines(catalog:Catalog,limit=400){
  return Object.values(catalog).slice(0,limit).map(w=>[w.id,isFlat(w)?'flat':'object',w.title,w.artist,w.date,w.movement,w.medium,w.museum,
    w.description?.replace(/\s+/g,' ').slice(0,70)].map(v=>v?.trim()||'-').join(' | ')).join('\n');
}
/** The rooms the AI may choose from, with what each can hold. */
export function roomLines(){
  return referenceIds.map(t=>{const d=galleryDesign(t),c=capacity(t);
    return `${t} | ${d.name} | ${d.description} | ${c.walls} wall places, ${c.stands} stands`;}).join('\n');
}
