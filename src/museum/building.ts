import {courtWalls,solidWalls,starWalls,piers,plinth,footprint,eyeHeight,type Bounds,type BoxSpec} from './room';
import type { Vec3 } from './collection';

export type Floor = 1|2;
export interface GalleryRoom {id:string;name:string;floor:Floor}
export const openingRooms:GalleryRoom[]=[
  {id:'prints',name:'版畫研究室',floor:2},{id:'paintings',name:'繪畫研究室',floor:1},
];
export const atrium:Bounds={minX:-39,maxX:-19,minZ:-13,maxZ:12};
export const stairs={minX:-29.5,maxX:-24.5,minZ:-4.5,maxZ:6.5,count:28};
export const upperY=6;
export const roofY=13.2;
export const entrance:Vec3=[-33.1,eyeHeight,10.35];
export const floorAt=(y:number):Floor=>y>=upperY-.12?2:1;
export function contains(b:Bounds,x:number,z:number){return x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ;}
export function suites(rooms:GalleryRoom[]){
  const counts={1:0,2:0};
  return rooms.map(room=>{
    const maxX=atrium.minX-10*counts[room.floor]++;
    return {...room,base:room.floor===2?upperY:0,minX:maxX-10,maxX,minZ:-13,maxZ:-4.5};
  });
}
export type Suite=ReturnType<typeof suites>[number];
// Jump destinations. The fixed areas are listed once; gallery suites are
// derived from the room data, so a gallery added in the studio appears here —
// and in the floor plan — with no further wiring. `at` is a floor-level rig
// position, matching walkStep's y convention.
export interface Destination {id:string;name:string;floor:Floor;at:Vec3;yaw:number}
export function destinations(rooms:GalleryRoom[]):Destination[]{
  const fixed:Destination[]=[
    {id:'entrance',name:'入口門廊',floor:1,at:[entrance[0],0,entrance[2]],yaw:0},
    {id:'atrium',name:'中央大廳',floor:1,at:[-33,0,2],yaw:0},
    {id:'west',name:'西展廳',floor:1,at:[-12,0,2],yaw:0},
    {id:'arch',name:'連拱畫廊',floor:1,at:[0,0,-11],yaw:0},
    {id:'hall',name:'畫作展廳',floor:1,at:[0,0,2.6],yaw:0},
    {id:'upper',name:'上層展廊',floor:2,at:[-33,upperY,-8],yaw:0},
  ];
  const rows=suites(rooms).map(g=>({
    id:g.id,name:g.name,floor:g.floor,at:[g.minX+5,g.base,-8.6] as Vec3,yaw:0,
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
const doorA=-10.4,doorB=-7.5;
export function museumPlan(rooms:GalleryRoom[]){
  const galleries=suites(rooms), walls:BoxSpec[]=[
    box(-34.8,1.65,0,5.5,3.3,.32),wallZ(-13,-39,-19,0,roofY),wallZ(12,-39,-19,0,roofY),
    wallX(-19,-13,-1.65,0,roofY),wallX(-19,1.65,12,0,roofY),wallX(-19,-1.65,1.65,3.6,roofY),
  ];
  const partition=(x:number,start:number,end:number,base:number,top:number,open:boolean)=>{
    if(!open){walls.push(wallX(x,start,end,base,top));return;}
    walls.push(wallX(x,start,doorA,base,top),wallX(x,doorB,end,base,top),wallX(x,doorA,doorB,base+3.1,top));
  };
  for(const floor of [1,2] as const){
    const base=floor===2?upperY:0,top=floor===2?roofY:upperY;
    const row=galleries.filter(g=>g.floor===floor);
    partition(-39,-13,12,base,top,row.length>0);
    row.forEach((g,i)=>{
      walls.push(wallZ(g.minZ,g.minX,g.maxX,base,top),wallZ(g.maxZ,g.minX,g.maxX,base,top));
      partition(g.minX,g.minZ,g.maxZ,base,top,i<row.length-1);
    });
  }
  const guards=[
    box((-39+stairs.minX)/2,upperY+.53,stairs.minZ,stairs.minX+39,1.06,.09),
    box((stairs.maxX-19)/2,upperY+.53,stairs.minZ,-19-stairs.maxX,1.06,.09),
  ];
  const pedestals=galleries.map(g=>box(g.minX+2.3,g.base+.465,-6.7,1.48,.93,1.48));
  const obstacles=[...solidWalls,...courtWalls,...starWalls,...piers,plinth,...walls,...guards,...pedestals].map(b=>({
    ...footprint(b),bottom:b.center[1]-b.size[1]/2,top:b.center[1]+b.size[1]/2,
  }));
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
    else if(p.y>upperY-.32 && (contains(atrium,x,z)&&z<=stairs.minZ || plan.galleries.some(g=>g.floor===2&&contains(g,x,z)))) y=upperY;
    if(Math.abs(p.y-y)>.20)continue;
    // The sides of the flight have a continuous stringer and handrail.
    if(z>stairs.minZ+.09&&z<stairs.maxZ-.09 && [stairs.minX,stairs.maxX].some(edge=>Math.abs(x-edge)<.21))continue;
    if(plan.obstacles.some(b=>b.top>y+.12&&b.bottom<y+1.8&&x>b.minX-.26&&x<b.maxX+.26&&z>b.minZ-.26&&z<b.maxZ+.26))continue;
    p.x=x;p.y=y;p.z=z;
  }
}
