import type {Slot,Slots} from './exhibition.ts';
import type {Suite} from './building.ts';
import type {Vec3} from './collection.ts';

export interface ExhibitCell {id:string;x:number;y:number;width:number;height:number}
export interface Presentation {
  id:string;name:string;host:string;layout:'row'|'grid'|'free';cells:ExhibitCell[];
  /** Floor position in metres from the room's near corner. */
  floor?:{x:number;z:number;width:number;depth:number;yaw:number};
  zone?:{radius:number;color:string};
}
export const cellSlot=(room:string,group:string,cell:string)=>[room,group,cell].join('~');
const within=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const key=(v:unknown)=>typeof v==='string'&&/^[a-z0-9-]{1,70}$/.test(v);
export function validPresentations(value:unknown):value is Presentation[]{
  if(!Array.isArray(value)||value.length>60)return false;
  const ids=new Set(),hosts=new Set();
  return value.every(g=>{
    if(!g||!key(g.id)||ids.has(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.length>80||
      typeof g.host!=='string'||g.host.length>155||!['row','grid','free'].includes(g.layout)||
      !Array.isArray(g.cells)||g.cells.length<1||g.cells.length>24)return false;
    ids.add(g.id);
    if(g.floor){
      const f=g.floor;
      if(g.host!==''||!within(f.x,0,24)||!within(f.z,0,18)||!within(f.width,.5,8)||!within(f.depth,.5,8)||!within(f.yaw,-180,180))return false;
      const a=f.yaw*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
      const hw=(f.width*c+f.depth*s)/2,hd=(f.width*s+f.depth*c)/2;
      if(!within(f.x,hw,24-hw)||!within(f.z,hd,18-hd))return false;
    }else if(!g.host||hosts.has(g.host)||g.host.includes('~'))return false;
    else hosts.add(g.host);
    if(g.zone&&(!within(g.zone.radius,.5,8)||typeof g.zone.color!=='string'||!/^#[\da-f]{6}$/i.test(g.zone.color)))return false;
    const members=new Set();
    return g.cells.every((c:ExhibitCell)=>{
      if(!c||!key(c.id)||members.has(c.id)||!within(c.width,.015,1)||!within(c.height,.015,1)||
        !within(c.x,c.width/2-.000001,1-c.width/2+.000001)||!within(c.y,c.height/2-.000001,1-c.height/2+.000001))return false;
      members.add(c.id);return true;
    });
  });
}
export function arrangeCells(ids:string[],mode:'row'|'grid',gap:number):ExhibitCell[]{
  const cols=mode==='row'?ids.length:Math.ceil(Math.sqrt(ids.length)),rows=Math.ceil(ids.length/cols);
  return ids.map((id,i)=>({id,x:(i%cols+.5)/cols,y:(Math.floor(i/cols)+.5)/rows,width:(1-gap)/cols,height:(1-gap)/rows}));
}
export function presentationBase(room:Suite,g:Presentation,slots:Slots):Slot|undefined{
  if(!g.floor)return slots[g.host];
  const f=g.floor,center:Vec3=[room.minX+f.x,room.base,room.minZ+f.z],yaw=f.yaw*Math.PI/180;
  return {roomId:room.id,name:g.name,kind:'plinth',center,yaw,displaySize:[f.width,2.5,f.depth],
    viewpoint:[center[0]+Math.sin(yaw)*(f.depth/2+1.5),room.base+1.68,center[2]+Math.cos(yaw)*(f.depth/2+1.5)]};
}
export function addPresentationSlots(room:Suite,slots:Slots){
  for(const group of room.presentations??[]){
    const base=presentationBase(room,group,slots);
    if(!base||(!group.floor&&base.roomId!==room.id)||(!base.displaySize&&base.kind!=='wall'))continue;
    const width=base.displaySize?.[0]??(base.space?.width??3.4)*(base.mountScale?.[0]??1);
    const height=base.displaySize?.[2]??(base.space?.height??2.2)*(base.mountScale?.[1]??1);
    group.cells.forEach((cell,i)=>{
      const across=(cell.x-.5)*width,vertical=(.5-cell.y)*height;
      const depth=base.displaySize?-vertical:.016;
      const x=base.center[0]+across*Math.cos(base.yaw)+depth*Math.sin(base.yaw);
      const z=base.center[2]-across*Math.sin(base.yaw)+depth*Math.cos(base.yaw);
      const center:Vec3=[x,base.center[1]+(base.displaySize?0:vertical),z];
      slots[cellSlot(room.id,group.id,cell.id)]={roomId:room.id,group:group.id,name:group.name+' · '+(i+1),
        kind:base.kind,screen:base.screen,center,yaw:base.yaw,viewpoint:base.viewpoint,
        ...(base.displaySize?{displaySize:[width*cell.width,base.displaySize[1],height*cell.height]}:{space:{width:width*cell.width,height:height*cell.height}})};
    });
  }
}
