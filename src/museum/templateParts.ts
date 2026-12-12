import {isDisplayModel} from './displayModels.ts';
import atelierInventory from './atelierInventory.json' with {type:'json'};
import inventory from './templateInventory.json' with {type:'json'};
import {galleryDesign,referenceIds,type GalleryTemplate} from './galleryDesign.ts';
import type {Vec3} from './collection.ts';
import {blankPlot,exteriorDoors,type Blueprint,type Furnishing} from './freeBuild.ts';

export interface Asset {
  id:string;label:string;category:string;p:Vec3;size:Vec3;slot?:string;door?:boolean;fixture?:number;solid?:boolean;virtual?:boolean;edges?:[number,number,number,number][];floor?:[number,number][];
}
export interface PartEdit {
  id:string;asset:string;p:Vec3;scale:Vec3;angle:number;color?:string;hidden?:boolean;displayAsset?:string|null;
}
export interface TemplatePart extends PartEdit {definition:Asset;model:string}
/**
 * A room's objects come from its template's defaults plus its own edits. A
 * room drawn from scratch (a blueprint and no template) starts with none.
 */
type Room={template?:GalleryTemplate;arrangement?:PartEdit[];blueprint?:unknown};
const startsBlank=(room:Room)=>!room.template&&room.blueprint!==undefined;
export const templateAssets=new Map<string,{definition:Asset;model:string}>();
const defaults=new Map<GalleryTemplate,Asset[]>();
for(const key of referenceIds){
  const design=galleryDesign(key),assets=[...inventory[key]] as unknown as Asset[];
  // Keep the original eight mounting positions and sculpture station available even
  // in a reference that has no sample print at that position.
  for(const [i,slot] of [...'abcdefgh','stand'].entries()){
    if(assets.some(a=>a.slot===slot))continue;
    const {width:w,depth:d}=design;
    let p:Vec3=i<6?[(i%3-1)*w*.3,1.85,(i<3?-1:1)*(d/2-.18)]:[-w/2+.18,1.85,(i===6?-1:1)*d*.16];
    if(design.model==='oval'){const angle=(i+.7)*Math.PI/4;p=[(w/2-.55)*Math.cos(angle),1.85,(d/2-.55)*Math.sin(angle)];}
    if(slot==='stand')p=[design.stand[0],.465,design.stand[1]];
    assets.push({id:design.model+'-mount-'+slot,label:slot==='stand'?'雕塑展台':'畫位 '+slot.toUpperCase(),category:'展示設備',p,size:slot==='stand'?[1.48,.93,1.48]:[1.45,.95,.05],slot,virtual:true});
  }
  defaults.set(key,assets);
  for(const definition of assets)templateAssets.set(definition.id,{definition,model:design.model});
}
// The atelier is a shared catalogue. Only explicitly placed copies belong to a room.
export const atelierParts=atelierInventory as unknown as Asset[];
for(const definition of atelierParts)templateAssets.set(definition.id,{definition,model:'atelier'});
export function defaultParts(template?:GalleryTemplate){return defaults.get(template??'paintings')!;}
export function templateParts(room:Room):TemplatePart[]{
  const edits=new Map(room.arrangement?.map(e=>[e.id,e]));
  const parts:TemplatePart[]=[];
  function add(a:Asset,e?:PartEdit){
    if(e?.hidden)return;
    const asset=templateAssets.get(a.id)!;
    parts.push({...asset,id:a.id,asset:a.id,p:a.p,scale:[1,1,1],angle:0,...e});
  }
  if(!startsBlank(room))for(const a of defaultParts(room.template)){add(a,edits.get(a.id));edits.delete(a.id);}
  for(const e of edits.values())add(templateAssets.get(e.asset)!.definition,e);
  return parts;
}
export function editPart(room:Room,part:PartEdit,patch:Partial<PartEdit>):PartEdit[]{
  const {id,asset,p,angle,scale,color,hidden,displayAsset}={...part,...patch};
  const kept=(room.arrangement??[]).filter(v=>v.id!==id);
  if(hidden&&!templateAssets.has(id))return kept;
  return [...kept,{id,asset,p,angle,scale,color,hidden,displayAsset}];
}
/** Shelf tops and usable headroom in metres in the source GLBs. */
const shelves:Record<string,[number,number]>={
  'atelier-vitrine':[.6955,.38],
  'craft-48':[.6385,.49],'craft-49':[.6385,.49],'craft-50':[.6785,1.49],'craft-51':[.6385,.49],
  'photo-14':[.8385,.18],'photo-15':[.8385,.18],
  'oval-55':[.38,1.85],'oval-56':[.42,1.85],'oval-57':[.41,1.85],'oval-58':[.68,1.85],
};
/** Loose sample meshes grouped with their original case in the authored galleries. */
export const shelfSamples:Record<string,string[]>={
  'craft-48':['craft-37','craft-38','craft-39'],'craft-49':['craft-40','craft-41','craft-42'],
  'craft-50':['craft-43'],'craft-51':['craft-44','craft-45','craft-46'],
  'photo-14':['photo-17','photo-18'],'photo-15':['photo-19','photo-20'],
  'oval-55':['oval-18'],'oval-56':['oval-19'],'oval-57':['oval-21'],'oval-58':['oval-20'],
};
export function displayShelf(p:TemplatePart){
  const shelf=shelves[p.asset]??(p.definition.virtual&&p.definition.slot==='stand'?[.93,1.85]:undefined);
  if(!shelf)return;
  const [w,,d]=p.definition.size,[x,,z]=p.definition.p;
  const inset=p.asset.startsWith('oval-')?.72:.88;
  const width=p.asset==='atelier-vitrine'?.95:w*inset;
  const depth=p.asset==='atelier-vitrine'?.48:d*inset;
  const size:Vec3=[width*p.scale[0],shelf[1]*p.scale[1],depth*p.scale[2]];
  return {at:transformPartPoint(p,[x,shelf[0],z]),size};
}
export function partSlot(roomId:string,p:TemplatePart){
  if(p.definition.category==='投影')return roomId+'-screen-'+p.id;
  if(p.asset in shelves)return roomId+'-'+(p.id==='oval-55'?'stand':'display-'+p.id);
  if(!p.definition.slot)return undefined;
  return roomId+'-'+(p.id===p.asset?p.definition.slot:p.id);
}
export function transformPartPoint(part:PartEdit,point:Vec3):Vec3{
  const source=templateAssets.get(part.asset)!.definition.p;
  const x=(point[0]-source[0])*part.scale[0],z=(point[2]-source[2])*part.scale[2];
  const a=part.angle*Math.PI/180;
  return [part.p[0]+x*Math.cos(a)+z*Math.sin(a),part.p[1]+(point[1]-source[1])*part.scale[1],part.p[2]-x*Math.sin(a)+z*Math.cos(a)];
}
/** The icon an object is listed with: by what it is, then by what kind it is. */
export type PartIcon='lamp'|'art'|'door'|'floor'|'ceiling'|'wall'|'ornament'|'bench'|'plinth'|'projector';
export function partIcon(a:Pick<Asset,'category'|'label'|'slot'|'door'>):PartIcon{
  if(a.door)return 'door';
  if(a.slot)return a.slot==='stand'?'plinth':'art';
  switch(a.category){
    case '燈具':return 'lamp';
    case '展品':return 'art';
    case '裝飾':return 'ornament';
    case '座椅':return 'bench';
    case '展示設備':return 'plinth';
    case '投影':return 'projector';
  }
  if(/地坪|地板/.test(a.label))return 'floor';
  if(/天花|天窗/.test(a.label))return 'ceiling';
  return 'wall';
}

/**
 * Whether a part is drawn on the plan as a shape of its own. Walls draw as
 * their collision edges; what hangs overhead, and trims that run round the
 * whole room (a cornice, a skirting, a cove light), would cover everything.
 */
export function onPlan(v:TemplatePart){
  const icon=partIcon(v.definition);
  if(icon==='floor'||icon==='ceiling')return false;
  if(v.definition.edges?.length)return true;
  const [w,h,d]=v.definition.size,bottom=v.p[1]-h*v.scale[1]/2;
  return bottom<2&&w*v.scale[0]*d*v.scale[2]<30;
}
/** What a room's template objects add to its overview: walls, display positions, seats, stands. */
export function partCounts(roomId:string,parts:TemplatePart[]){
  const walls=parts.filter(v=>partIcon(v.definition)==='wall'&&v.definition.edges?.length);
  return {walls:walls.length,
    wallLength:walls.reduce((s,v)=>s+Math.max(v.definition.size[0]*v.scale[0],v.definition.size[2]*v.scale[2]),0),
    wallSlots:parts.filter(v=>v.definition.slot&&v.definition.slot!=='stand').map(v=>partSlot(roomId,v)!),
    seats:parts.filter(v=>v.definition.category==='座椅').length,
    stands:new Set(parts.filter(v=>v.definition.slot==='stand'||v.asset in shelves).map(v=>partSlot(roomId,v))).size};
}
/** A floor or a ceiling: chosen from the list, never dragged by accident. */
export const fixedPart=(v:TemplatePart)=>{const icon=partIcon(v.definition);return icon==='floor'||icon==='ceiling';};
/** A template object as a box on the plan, to measure distances from. */
export function asPiece(v:TemplatePart,at?:[number,number]):Furnishing{
  return {id:v.id,kind:'bench',p:at??[partOrigin[0]+v.p[0],partOrigin[1]+v.p[2]],
    width:Math.max(.05,v.definition.size[0]*v.scale[0]),depth:Math.max(.05,v.definition.size[2]*v.scale[2]),height:1,angle:v.angle};
}
/** Template walls and furniture, as the distances around a piece are measured against. */
export function surroundings(parts:TemplatePart[],skip:string){
  return {edges:parts.filter(v=>v.id!==skip).flatMap(partEdges),
    pieces:parts.filter(v=>v.id!==skip&&!v.definition.virtual&&(v.definition.solid||v.definition.category==='座椅'||v.definition.category==='展示設備')).map(v=>asPiece(v))};
}
/** Where a template's objects sit on the blueprint's plot: its centre. */
export const partOrigin:[number,number]=[12,9];
/** A point of a part's own model, on the room's plan. */
export function partPoint(part:PartEdit,u:number,v:number):[number,number]{
  const def=templateAssets.get(part.asset)!.definition;
  const [x,,z]=transformPartPoint(part,[u,def.p[1],v]);
  return [partOrigin[0]+x,partOrigin[1]+z];
}
/** The segments a visitor cannot walk through, on the room's plan. */
export function partEdges(part:PartEdit):[[number,number],[number,number]][]{
  const def=templateAssets.get(part.asset)!.definition;
  return (def.edges??[]).map(([a,b,c,d])=>[partPoint(part,a,b),partPoint(part,c,d)]);
}
/** The outline a part covers on the plan: its floor if it has one, else its box. */
export function partOutline(part:PartEdit):[number,number][]{
  const def=templateAssets.get(part.asset)!.definition;
  if(def.floor)return def.floor.map(([u,v])=>partPoint(part,u,v));
  const [w,,d]=def.size,[cx,,cz]=def.p;
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>partPoint(part,cx+i*w/2,cz+j*d/2));
}

export function closedRoomDoors(plan:Blueprint,parts:TemplatePart[]){
  return exteriorDoors(plan,parts.filter(part=>part.definition.floor).map(partOutline));
}

/**
 * The dollhouse view: the ceiling and the walls nearest the camera are left
 * out, so the room can be seen into. Seats and display furniture stay, and
 * so does whatever is selected.
 */
export function cutawayParts(parts:TemplatePart[],room:{width:number;depth:number;height:number},eye:readonly [number,number],selected:string){
  return parts.filter(part=>{
    if(part.id===selected)return true;
    const a=part.definition,[x,y,z]=part.p;
    if(a.label==='天花'||(y>room.height-.82&&a.category!=='展品'))return false;
    const near=(Math.abs(x)>room.width*.42&&x*eye[0]>.3)||(Math.abs(z)>room.depth*.42&&z*eye[1]>.3);
    return !near||a.category==='座椅'||a.category==='展示設備';
  });
}

/**
 * A template as a starting point: a plot with no drawn walls (the template's
 * own walls are objects) and the way in at the template's return door, facing
 * the middle of the room.
 */
export function presetEntry(template?:GalleryTemplate):{p:[number,number];angle:number}{
  const door=defaultParts(template).find(a=>a.door);
  const design=galleryDesign(template);
  const at:[number,number]=door?[door.p[0],door.p[2]]:[design.width/2-.22,0];
  return entryFacingCentre([partOrigin[0]+at[0],partOrigin[1]+at[1]]);
}
/**
 * A way in at a door on the plan: a little inside the doorway, so the return
 * portal stands in front of the door, facing the middle of the room.
 */
export function entryFacingCentre(door:[number,number]):{p:[number,number];angle:number}{
  const dx0=door[0]-partOrigin[0],dz0=door[1]-partOrigin[1],len=Math.hypot(dx0,dz0)||1,inset=.3;
  const p:[number,number]=[door[0]-dx0/len*inset,door[1]-dz0/len*inset];
  // The visitor looks along (-sin yaw, -cos yaw); face the room's centre.
  const dx=partOrigin[0]-p[0],dz=partOrigin[1]-p[1];
  const angle=Math.round(Math.atan2(-dx,-dz)*180/Math.PI);
  return {p:[Number(p[0].toFixed(3)),Number(p[1].toFixed(3))],angle:angle>180?angle-360:angle};
}
export function presetPlan(template?:GalleryTemplate):Blueprint{
  return {...blankPlot(),entry:presetEntry(template)};
}

export function validArrangement(raw:unknown,template?:GalleryTemplate,blank=false):raw is PartEdit[]{
  if(!Array.isArray(raw)||raw.length>640)return false;
  const ids=new Set<string>(),base=new Set(blank?[]:defaultParts(template).map(p=>p.id));
  const triple=(v:unknown,min:number,max:number)=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&n>=min&&n<=max);
  for(const v of raw){
    if(!v||typeof v!=='object'||typeof v.id!=='string'||!/^[-a-z0-9]{1,70}$/.test(v.id)||ids.has(v.id)||!templateAssets.has(v.asset))return false;
    if(templateAssets.has(v.id)?(!base.has(v.id)||v.asset!==v.id):!v.id.startsWith('copy-'))return false;
    if(!triple(v.p,-25,25)||!triple(v.scale,.1,6)||!Number.isFinite(v.angle)||Math.abs(v.angle)>180||
      (v.color!==undefined&&(typeof v.color!=='string'||!/^#[0-9a-f]{6}$/i.test(v.color)))||
      (v.hidden!==undefined&&typeof v.hidden!=='boolean'))return false;
    if(v.displayAsset!==undefined){
      const definition=templateAssets.get(v.asset)!.definition;
      if(!(v.asset in shelves)&&!(definition.virtual&&definition.slot==='stand'))return false;
      if(v.displayAsset!==null&&!isDisplayModel(v.displayAsset))return false;
    }
    ids.add(v.id);
  }
  return true;
}
