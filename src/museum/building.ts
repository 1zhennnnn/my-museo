import {courtWalls,solidWalls,starWalls,piers,plinth,footprint,eyeHeight,type Bounds,type BoxSpec} from './room';
import type { Vec3 } from './collection';
import {screenFootprints,type ScreenSpec} from './screen';

export type Floor = 1|2;
// A gallery presents one museum, or one exhibition within it — the division
// the visitor collected by. `name` is what the signage shows.
export interface GalleryRoom {
  id:string; name:string; floor:Floor; museum?:string; exhibition?:string;
  /** Shown at the hall but not yet built, and so not enterable. */
  placeholder?:boolean;
  /** One line beside the entrance. */
  blurb?:string;
}
// One built gallery holding the real demonstration collection, plus two
// entrances that are openly marked as not yet built. The names below are
// examples of how a visitor might divide their own collection — they do not
// claim that such a collection exists here.
export const openingRooms:GalleryRoom[]=[
  {id:'paintings',name:'芝加哥藝術博物館',museum:'芝加哥藝術博物館',floor:1,
   blurb:'示範收藏 · 公共領域畫作'},
  {id:'impressionists',name:'印象派收藏',exhibition:'印象派收藏',floor:1,
   placeholder:true,blurb:'示範分類 · 尚未建置'},
  {id:'sculpture',name:'我的雕塑展',exhibition:'我的雕塑展',floor:1,
   placeholder:true,blurb:'示範分類 · 尚未建置'},
];
// Gallery proportions, after a real modern museum: a wide atrium with a long
// run of stairs, and suites big enough to stand back from a large canvas.
// Everything below derives from these, so the building can be re-proportioned
// here rather than by hunting coordinates through the geometry.
// atrium.maxX is fixed at -19 because that is where the original wing joins.
export const atrium:Bounds={minX:-68.4,maxX:-30.4,minZ:-19,maxZ:17};
export const suite={width:17,minZ:-19,maxZ:-4.5};
export const stairs={minX:-31.5,maxX:-25.5,minZ:-4.5,maxZ:9.5,count:34};
export const upperY=6;
export const roofY=13.2;
export const entrance:Vec3=[(atrium.minX+atrium.maxX)/2,eyeHeight,atrium.maxZ-5.4];
export const floorAt=(y:number):Floor=>y>=upperY-.12?2:1;
export function contains(b:Bounds,x:number,z:number){return x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ;}
// Each museum or exhibition is its own detached space. Nothing connects them:
// they are parked far apart and reached only through the hall's portals. That
// is what lets a category be added without finding room for it in a master
// plan, and why two galleries can never share a wall or a corridor.
export const space={width:26,depth:20,height:7.4,gap:120};
function bandRange(floor:Floor){
  return {from:atrium.minZ+2, to:(floor===2?stairs.minZ:atrium.maxZ)-2};
}
export function suites(rooms:GalleryRoom[]){
  return rooms.map((room,index)=>{
    const originX=space.gap*(index+2), originZ=space.gap*(index%3);
    return {...room,base:0,
      minX:originX,maxX:originX+space.width,
      minZ:originZ,maxZ:originZ+space.depth};
  });
}
export type Suite=ReturnType<typeof suites>[number];

// The hub. Every museum or exhibition opens off the great hall through its own
// portal, so adding a category adds a doorway rather than a new building — the
// hall is the index, and nothing has to be laid out by hand.
export interface Portal {
  id:string; name:string; floor:Floor;
  x:number; z:number; base:number; yaw:number; width:number; height:number;
}
export function portals(rooms:GalleryRoom[]):Portal[]{
  const out:Portal[]=[];
  for(const floor of [1,2] as const){
    const row=rooms.filter(r=>r.floor===floor);
    if(!row.length)continue;
    const {from,to}=bandRange(floor);
    const span=(to-from)/row.length;
    row.forEach((room,i)=>out.push({
      id:room.id,name:room.name,floor,base:floor===2?upperY:0,
      x:atrium.minX+.22, z:from+span*(i+.5), yaw:Math.PI/2,
      width:Math.min(4.2,span*.5), height:4.4,
    }));
  }
  return out;
}

/** The way back. Every detached space has one on its entry wall. */
export function returnPortals(rooms:GalleryRoom[]):Portal[]{
  return suites(rooms).map(g=>({
    id:g.id,name:'返回中央大廳',floor:1,base:g.base,
    x:g.maxX-.22, z:(g.minZ+g.maxZ)/2, yaw:-Math.PI/2,
    width:4.2, height:4.4,
  }));
}

// Curved screens standing in the open hall, one per gallery. They divide the
// space the way an exhibition does — you walk around them, not through doors.
export function screens(rooms:GalleryRoom[]):(ScreenSpec&{id:string;name:string;floor:Floor})[]{
  const counts:Record<Floor,number>={1:0,2:0};
  const perFloor=(f:Floor)=>rooms.filter(r=>r.floor===f).length;
  return rooms.map(room=>{
    const total=perFloor(room.floor), i=counts[room.floor]++;
    const left=atrium.minX+9, right=atrium.maxX-9;
    const x=total<2?(left+right)/2:left+(right-left)*(i/(total-1));
    return {id:room.id,name:room.name,floor:room.floor,
      x,z:room.floor===2?stairs.minZ-7:-2,base:room.floor===2?upperY:0,
      facing:0,radius:7,span:1.5,height:4.2,thickness:.36};
  });
}
// Jump destinations. The fixed areas are listed once; gallery suites are
// derived from the room data, so a gallery added in the studio appears here —
// and in the floor plan — with no further wiring. `at` is a floor-level rig
// position, matching walkStep's y convention.
export interface Destination {id:string;name:string;floor:Floor;at:Vec3;yaw:number;ready?:boolean;blurb?:string}
export function destinations(rooms:GalleryRoom[]):Destination[]{
  const fixed:Destination[]=[
    {id:'entrance',name:'入口門廊',floor:1,at:[entrance[0],0,entrance[2]],yaw:0,ready:true},
    {id:'atrium',name:'中央大廳',floor:1,at:[atrium.minX+9,0,atrium.maxZ-11],yaw:0,ready:true},
    {id:'upper',name:'上層展廊',floor:2,at:[atrium.minX+9,upperY,stairs.minZ-5],yaw:0,ready:true},
  ];
  // Unbuilt galleries stay listed so the visitor can see what is coming, but
  // they carry ready:false and cannot be travelled to.
  const rows:Destination[]=suites(rooms).map(g=>({
    id:g.id,name:g.name,floor:g.floor,blurb:g.blurb,ready:!g.placeholder,
    at:[g.maxX-6,g.base,(g.minZ+g.maxZ)/2] as Vec3,yaw:Math.PI/2,
  }));
  return [...fixed,...rows];
}

export function box(x:number,y:number,z:number,w:number,h:number,d:number):BoxSpec{
  return {center:[x,y,z],size:[w,h,d]};
}
function wallX(x:number,start:number,end:number,base:number,top:number){
  return box(x,(base+top)/2,(start+end)/2,.2,top-base,end-start);
}
function wallZ(z:number,start:number,end:number,base:number,top:number){
  return box((start+end)/2,(base+top)/2,z,end-start,top-base,.2);
}
export function museumPlan(rooms:GalleryRoom[]){
  const galleries=suites(rooms).filter(g=>!g.placeholder), walls:BoxSpec[]=[
    box(atrium.minX+9,1.65,0,7.5,3.3,.32),
    wallZ(atrium.minZ,atrium.minX,atrium.maxX,0,roofY),
    wallZ(atrium.maxZ,atrium.minX,atrium.maxX,0,roofY),
    wallX(atrium.maxX,atrium.minZ,-1.65,0,roofY),
    wallX(atrium.maxX,1.65,atrium.maxZ,0,roofY),
    wallX(atrium.maxX,-1.65,1.65,3.6,roofY),
  ];
  for(const floor of [1,2] as const){
    const base=floor===2?upperY:0,top=floor===2?roofY:upperY;
    const row=galleries.filter(g=>g.floor===floor&&!g.placeholder);
    void base;void top;
    const doors=portals(rooms).filter(p=>p.floor===floor)
      .map(p=>({from:p.z-p.width/2,to:p.z+p.width/2})).sort((a,b)=>a.from-b.from);
    if(!doors.length) walls.push(wallX(atrium.minX,atrium.minZ,atrium.maxZ,base,top));
    else {
      let edge=atrium.minZ;
      for(const d of doors){
        if(d.from>edge) walls.push(wallX(atrium.minX,edge,d.from,base,top));
        walls.push(wallX(atrium.minX,d.from,d.to,base+4.6,top));   // over the opening
        edge=d.to;
      }
      if(edge<atrium.maxZ) walls.push(wallX(atrium.minX,edge,atrium.maxZ,base,top));
    }
    row.forEach(g=>{
      const top2=g.base+space.height, gap=returnPortals(rooms).find(p=>p.id===g.id)!;
      walls.push(
        wallZ(g.minZ,g.minX,g.maxX,g.base,top2),
        wallZ(g.maxZ,g.minX,g.maxX,g.base,top2),
        wallX(g.minX,g.minZ,g.maxZ,g.base,top2),
        wallX(g.maxX,g.minZ,gap.z-gap.width/2,g.base,top2),
        wallX(g.maxX,gap.z+gap.width/2,g.maxZ,g.base,top2),
        wallX(g.maxX,gap.z-gap.width/2,gap.z+gap.width/2,g.base+gap.height,top2));
    });
  }
  const guards=[
    box((atrium.minX+stairs.minX)/2,upperY+.53,stairs.minZ,stairs.minX-atrium.minX,1.06,.09),
    box((stairs.maxX+atrium.maxX)/2,upperY+.53,stairs.minZ,atrium.maxX-stairs.maxX,1.06,.09),
  ];
  const pedestals=galleries.map(g=>box(g.minX+suite.width/2,g.base+.465,g.maxZ-3.6,1.48,.93,1.48));
  const screenBoxes=screens(rooms).flatMap(s=>screenFootprints(s));
  const obstacles=[...[...solidWalls,...courtWalls,...starWalls,...piers,plinth,...walls,...guards,...pedestals].map(b=>({
    ...footprint(b),bottom:b.center[1]-b.size[1]/2,top:b.center[1]+b.size[1]/2,
  })),...screenBoxes];
  return {galleries,walls,guards,obstacles};
}
export type Building=ReturnType<typeof museumPlan>;
export function walkStep(p:{x:number;y:number;z:number},dx:number,dz:number,plan:Building){
  // Separate axis steps allow sliding along a wall. The stair's continuous walking
  // surface follows the visible treads without lifting the camera on each riser.
  for(const axis of ['x','z'] as const){
    const step=axis==='x'?dx:dz;
    if(!step)continue;
    const x=p.x+(axis==='x'?step:0),z=p.z+(axis==='z'?step:0);
    let y=0;
    if(contains(stairs,x,z)) y=upperY*(stairs.maxZ-z)/(stairs.maxZ-stairs.minZ);
    else if(plan.galleries.some(g=>contains(g,x,z))) y=0;
    else if(p.y>upperY-.32 && contains(atrium,x,z) && z<=stairs.minZ) y=upperY;
    if(Math.abs(p.y-y)>.20)continue;
    // The sides of the flight have a continuous stringer and handrail.
    if(z>stairs.minZ+.09&&z<stairs.maxZ-.09 && [stairs.minX,stairs.maxX].some(edge=>Math.abs(x-edge)<.21))continue;
    if(plan.obstacles.some(b=>b.top>y+.12&&b.bottom<y+1.8&&x>b.minX-.26&&x<b.maxX+.26&&z>b.minZ-.26&&z<b.maxZ+.26))continue;
    p.x=x;p.y=y;p.z=z;
  }
}
