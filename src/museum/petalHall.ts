import { balconyWalls, destinations as galleryDestinations, hall, type GalleryRoom, type Portal, type Destination } from './building.ts';
import type { Vec3 } from './collection.ts';

export const hallEntry: Vec3 = [hall.cx, 0, hall.cz + 13.3];
// Centres on the baked walk grid, clear of the upper door triggers and the terrace plinth.
export const hallLandings:{name:string;at:Vec3;yaw:number}[]=[
  {name:'一樓大廳',at:hallEntry,yaw:0},
  {name:'二樓迴廊',at:[-8,4.55,hall.cz],yaw:0},
  {name:'維納斯天台',at:[1,1.65,hall.cz-16],yaw:0},
];
// The first recess on the right is permanently reserved for visitor activities.
export const activityBay={x:hall.cx+7.9983,z:hall.cz+13.4611,yaw:-2.4433};
// Coordinates of the existing recessed opening on the baked, angled atrium wall.
export function withinActivityBay(x:number,z:number,back:number,front:number){
  const dx=x-activityBay.x,dz=z-activityBay.z,c=Math.cos(activityBay.yaw),s=Math.sin(activityBay.yaw);
  const across=dx*c-dz*s,depth=dx*s+dz*c;
  return across> -1.57&&across<2.03&&depth>=back&&depth<=front;
}
export const journalRoom={id:'activity-journal',cx:hall.cx+52,cz:hall.cz,minX:hall.cx+48,maxX:hall.cx+56,minZ:hall.cz-3.5,maxZ:hall.cz+3.5};
export const postcardDesk={x:journalRoom.cx,z:journalRoom.cz-1.35,yaw:0,width:3.20,depth:1.09};
export const journalEntrance:Destination={id:journalRoom.id,name:'手帳亭',floor:1,at:[journalRoom.cx,0,journalRoom.cz+1.75],yaw:0};
export const journalExit:Destination={id:'hall',name:'花瓣拱廳',floor:1,
  at:[activityBay.x+3.2*Math.sin(activityBay.yaw),0,activityBay.z+3.2*Math.cos(activityBay.yaw)],yaw:activityBay.yaw+Math.PI};
export function moveInJournal(p:{x:number;z:number},dx:number,dz:number){
  const clear=(x:number,z:number)=>x>journalRoom.minX+.46&&x<journalRoom.maxX-.46&&z>journalRoom.minZ+.45&&z<journalRoom.maxZ-.22&&
    (Math.abs(x-postcardDesk.x)>postcardDesk.width/2+.20||Math.abs(z-postcardDesk.z)>postcardDesk.depth/2+.20);
  if(clear(p.x+dx,p.z))p.x+=dx;
  if(clear(p.x,p.z+dz))p.z+=dz;
}
export const hallOverview: Vec3 = [hall.cx - .12, .67, hall.cz + 18.65];

// Each threshold is on the walkable side of its recess. The separate back
// position and surface normal were measured on the shipped Baked Architecture mesh.
const lowerBays=[
  [-7.50,12.74,-8.0894,13.429,2.4100],
  [-8.84,-2.7,-10,-2.7,Math.PI/2],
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
// Contact is independent of where the visitor is looking. The narrower upper
// threshold leaves enough room to walk along the balcony past other exhibits.
export function touchedEntrance(p:{x:number;y:number;z:number},doors:HallPortal[],returns:Portal[]){
  if(Math.abs(p.y)<1&&withinActivityBay(p.x,p.z,-.12,1.55))return journalRoom.id;
  if(Math.abs(p.x-journalRoom.cx)<.85&&Math.abs(p.z-journalRoom.maxZ)<.6)return 'exit-journal';
  for(const door of doors){
    if(door.open&&Math.abs(p.y-door.base)<1&&Math.hypot(p.x-door.x,p.z-door.z)<=(door.floor===2?1:2.1))return door.id;
  }
  for(const door of returns){
    const dx=p.x-door.x,dz=p.z-door.z;
    if(door.contactDepth!==undefined){
      const c=Math.cos(door.yaw),s=Math.sin(door.yaw);
      if(Math.abs(dx*c-dz*s)<=door.width/2&&Math.abs(dx*s+dz*c)<=door.contactDepth)return 'return-'+door.id;
    }else if(Math.hypot(dx,dz)<=2.1)return 'return-'+door.id;
  }
  return null;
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
      const y=this.height(x,z,p.y);
      if(y!==undefined){p.x=x;p.y=y;p.z=z;return;}
    }
  }
}
