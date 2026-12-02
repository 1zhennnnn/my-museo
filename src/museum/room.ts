// Doorway carving and wall construction adapted from Museum Engine (MIT).
// See public/licenses/museum-engine.txt. Coordinates are metres, Y is up.
import type { Vec3 } from './collection';
export interface BoxSpec { center: Vec3; size: Vec3 }
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
export const room = { minX: -5.6, maxX: 5.6, minZ: -5.5, maxZ: 5.5, height: 6.2, thickness: .22 };
// Floor-level metres throughout the museum; desktop eye height is local to the rig.
export const eyeHeight = 1.68;
export const spawn: Vec3 = [-12, eyeHeight, 4.95];
export const studioSpawn: Vec3 = [0, eyeHeight, 6.45];
export const moonCourt = { minX:-19, maxX:room.minX, minZ:room.minZ, maxZ:room.maxZ, height:10.4 };
export const starGallery = { minX:-19, maxX:room.maxX, minZ:-14.5, maxZ:room.minZ, height:8.4 };
export const zones = [
  {name:'西展廳',bounds:moonCourt}, {name:'連拱畫廊',bounds:starGallery},
  {name:'畫作展廳',bounds:room}, {name:'畫廳前室',bounds:{minX:-3.2,maxX:3.2,minZ:5.5,maxZ:7.8}},
];
export function currentZone(x:number,z:number) {
  return zones.find(({bounds:b})=>x>=b.minX && x<=b.maxX && z>=b.minZ && z<=b.maxZ)?.name ?? '門廊';
}
export const passages = {
  moonToArt: {from:-1.7,to:1.7},
  artToStars: {from:1.45,to:4.65},
  moonToStars: {from:-13.75,to:-10.25},
};
export const doorway = { min: -3.2, max: 3.2, height: 3.6 };
const {minX, maxX, minZ, maxZ, height, thickness} = room;

function wall(axis: 'x' | 'z', at: number, from: number, to: number, bottom = 0, top = height): BoxSpec {
  const mid = (from + to) / 2, y = (bottom + top) / 2;
  return axis === 'x'
    ? {center: [at,y,mid], size: [thickness,top-bottom,to-from]}
    : {center: [mid,y,at], size: [to-from,top-bottom,thickness]};
}
export const solidWalls = [
  wall('z',minZ,minX,passages.artToStars.from), wall('z',minZ,passages.artToStars.to,maxX),
  wall('x',minX,minZ,passages.moonToArt.from), wall('x',minX,passages.moonToArt.to,maxZ),
  wall('x',maxX,minZ,maxZ),
  wall('z',maxZ,minX,doorway.min), wall('z',maxZ,doorway.max,maxX),
  wall('x',doorway.min,maxZ,7.8), wall('x',doorway.max,maxZ,7.8), wall('z',7.8,doorway.min,doorway.max),
];
export const lintel = wall('z',maxZ,doorway.min,doorway.max,doorway.height);
// Each shared wall is built once. Clear openings connect all three spaces in a loop.
export const courtWalls = [
  wall('x',moonCourt.minX,minZ,-1.65,0,moonCourt.height), wall('x',moonCourt.minX,1.65,maxZ,0,moonCourt.height),
  wall('z',maxZ,moonCourt.minX,minX,0,moonCourt.height),
  wall('z',minZ,moonCourt.minX,passages.moonToStars.from,0,moonCourt.height),
  wall('z',minZ,passages.moonToStars.to,minX,0,moonCourt.height),
];
export const starWalls = [
  wall('z',starGallery.minZ,starGallery.minX,starGallery.maxX,0,starGallery.height),
  wall('x',starGallery.minX,starGallery.minZ,minZ,0,starGallery.height),
  wall('x',starGallery.maxX,starGallery.minZ,minZ,0,starGallery.height),
];
export const upperWalls = [
  wall('x',minX,minZ,maxZ,height,moonCourt.height),
  wall('z',minZ,minX,maxX,height,starGallery.height),
];
export const plinth: BoxSpec = {center: [.82,.47,.05], size: [1.48,.94,1.48]};

export function footprint({center:[x,,z],size:[w,,d]}: BoxSpec): Bounds {
  return {minX:x-w/2, maxX:x+w/2, minZ:z-d/2, maxZ:z+d/2};
}
// Structural piers carry the three arches between the sculpture and the rear wall.
export const arcadeZ = -3.05;
export const piers: BoxSpec[] = [-3.28,3.28].map(x=>({
  center:[x,room.height/2,arcadeZ], size:[.42,room.height,.4],
}));
export const obstacles = [...solidWalls,...courtWalls,...starWalls,...piers,plinth].map(footprint);

// Adapted from FirstPersonController.resolveCollisions. Expand each solid by the
// visitor radius and project onto the nearest edge, retaining movement along it.
export function constrainWalk(p: {x:number;z:number}) {
  const radius = .28;
  for (let pass=0; pass<2; pass++) for (const box of obstacles) {
    const left = box.minX-radius, right=box.maxX+radius, near=box.minZ-radius, far=box.maxZ+radius;
    if (p.x<=left || p.x>=right || p.z<=near || p.z>=far) continue;
    const depths=[p.x-left,right-p.x,p.z-near,far-p.z];
    switch(depths.indexOf(Math.min(...depths))) {
      case 0:p.x=left;break; case 1:p.x=right;break;
      case 2:p.z=near;break; default:p.z=far;
    }
  }
}
