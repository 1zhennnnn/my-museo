import { balconyWalls, destinations as galleryDestinations, hall, type GalleryRoom, type Portal, type Destination } from './building.ts';
import type { Vec3 } from './collection.ts';

export const hallEntry: Vec3 = [hall.cx, 0, hall.cz + 13.3];
export const postcardDesk={x:hall.cx+3.2,z:hall.cz+8.7};
export const hallOverview: Vec3 = [hall.cx - .12, .67, hall.cz + 18.65];

// Each threshold is on the walkable side of its recess. The separate back
// position and surface normal were measured on the shipped Baked Architecture mesh.
const lowerBays=[
  [7.41,12.73,7.9983,13.4611,-2.4433],
  [-8.84,-2.7,-10,-2.7,Math.PI/2],
  [-7.50,12.74,-8.0894,13.429,2.4100],
  [7.84,-12.77,8.5053,-13.3067,-.8858],
  [-7.06,-12.71,-7.6203,-13.5997,.5799],
];
const upperBays=[-2.7,2.7,-8.1,8.1].map(z=>[-8.80,z,-10.0147,z,Math.PI/2]);
export interface HallPortal extends Portal { backX:number; backZ:number }
export function portals(rooms:GalleryRoom[]):HallPortal[] {
  const available={1:[...lowerBays],2:[...upperBays]};
  return rooms.filter(r=>!r.placeholder).flatMap(room=>{
    const other=room.floor===1?2:1;
    const floor=available[room.floor].length?room.floor:other;
    const bay=available[floor].shift();
    if(!bay)return [];
    const [x,z,backX,backZ,yaw]=bay;
    return [{...room,x:hall.cx+x,z:hall.cz+z,backX:hall.cx+backX,backZ:hall.cz+backZ,
      yaw,base:floor===2?4.55:0,floor,width:3.18,height:3.12,open:true}];
  });
}
export function hasFreeBay(rooms:GalleryRoom[],floor:1|2){
  return portals(rooms).filter(d=>d.floor===floor).length<(floor===1?lowerBays:upperBays).length;
}
export function destinations(rooms: GalleryRoom[]): Destination[] {
  const [, ...galleries] = galleryDestinations(rooms);
  const doors=new Map(portals(rooms).map(d=>[d.id,d]));
  return [{ id:'hall', name:'花瓣拱廳', floor:1, ready:true, at:hallEntry, yaw:0 },
    ...galleries.map(g=>({...g,floor:doors.get(g.id)?.floor??g.floor}))];
}
export function hallReturn(rooms: GalleryRoom[], id: string): Destination {
  const entry = destinations(rooms)[0], door = portals(rooms).find(d=>d.id===id);
  if (!door) return entry;
  const step=door.floor===2?1.55:3;
  return { ...entry, at:[door.x+Math.sin(door.yaw)*step,door.base,door.z+Math.cos(door.yaw)*step], yaw:door.yaw+Math.PI };
}

// Retain existing slot IDs saved by the curator, along the authored gallery wall.
export function balconySlots(rooms:GalleryRoom[],placements:readonly {slot:string}[]=[]){
  const bays=balconyWalls(rooms);
  for(const {slot} of placements){
    if(!/^hall-u\d+$/.test(slot)||bays.some(b=>b.id===slot))continue;
    const place=Number(slot.slice(6));
    bays.push({...bays[0],id:slot,place,name:'花瓣拱廳 · 樓座 '+(place+1)});
  }
  return bays.map((bay,i)=>({
    ...bay, x:hall.cx-8.65, z:hall.cz+9.6-19.2*(i+.5)/bays.length, base:4.55, facing:Math.PI/2,
  }));
}

export class AtriumWalk {
  private heights: Uint8Array;
  private x: number;
  private z: number;
  private step: number;
  private width: number;
  private depth: number;
  constructor(data: ArrayBuffer) {
    const header = new DataView(data);
    this.x=header.getInt16(0,true)/100; this.z=header.getInt16(2,true)/100;
    this.step=header.getUint16(4,true)/100;
    this.width=header.getUint16(6,true); this.depth=header.getUint16(8,true);
    this.heights=new Uint8Array(data,10);
    if(this.heights.length!==2*this.width*this.depth) throw Error('Invalid atrium floor grid');
  }
  private height(x:number,z:number,from:number) {
    const i=Math.round((x-hall.cx-this.x)/this.step), j=Math.round((z-hall.cz-this.z)/this.step);
    if(i<0||j<0||i>=this.width||j>=this.depth)return;
    const n=2*(j*this.width+i);
    // Prefer an ascending tread over the atrium floor underneath it.
    for(const sample of [this.heights[n+1],this.heights[n]]){
      const y=sample/40;
      if(sample!==255 && Math.abs(y-from)<.28)return y;
    }
  }
  move(p:{x:number;y:number;z:number},dx:number,dz:number) {
    for(const [x,z] of [[p.x+dx,p.z+dz],[p.x+dx,p.z],[p.x,p.z+dz]]){
      if(x===p.x&&z===p.z)continue;
      if(p.y<1.2&&Math.abs(x-postcardDesk.x)<1.2&&Math.abs(z-postcardDesk.z)<.68)continue;
      const y=this.height(x,z,p.y);
      if(y!==undefined){p.x=x;p.y=y;p.z=z;return;}
    }
  }
}
