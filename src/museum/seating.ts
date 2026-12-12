import {Box3,Ray,Vector3} from 'three';
import {templateParts} from './templateParts.ts';
import {hall,type Suite} from './building.ts';

export interface Seat {
  id:string;source:'custom'|'template'|'hall';x:number;z:number;base:number;
  width:number;depth:number;height:number;angle:number;
}
export const sitReach=2.1;
export const seatedEyeHeight=.76;

export function museumSeats(galleries:Suite[]):Seat[]{
  // The three separate cushions share one upholstery mesh in the atrium GLB.
  const seats:Seat[]=[-7.40,-.40,6.50].map((z,i)=>({id:'hall-seat-'+i,source:'hall',
    x:hall.cx+7.72,z:hall.cz+z,base:hall.base,width:3.08,depth:1.38,height:.58,angle:Math.PI/2}));
  for(const g of galleries){
    if(g.blueprint){
      for(const o of g.blueprint.objects)if(o.kind==='bench')seats.push({id:g.id+'.'+o.id,source:'custom',
        x:g.minX+o.p[0],z:g.minZ+o.p[1],base:g.base,width:o.width,depth:o.depth,height:o.height,angle:o.angle*Math.PI/180});
    }
    for(const part of templateParts(g).filter(p=>p.definition.category==='座椅')){
      const [w,h,d]=part.definition.size;
      seats.push({id:g.id+'.'+part.id,source:'template',x:(g.minX+g.maxX)/2+part.p[0],z:(g.minZ+g.maxZ)/2+part.p[2],
        base:g.base,width:w*part.scale[0],depth:d*part.scale[2],height:part.p[1]+h*part.scale[1]/2,angle:part.angle*Math.PI/180});
    }
  }
  return seats;
}

/** A point on the cushion near the visitor, leaving space inside each edge. */
export function sittingPoint(seat:Seat,x:number,z:number){
  const c=Math.cos(seat.angle),s=Math.sin(seat.angle),dx=x-seat.x,dz=z-seat.z;
  const inset=(v:number,span:number)=>Math.max(-span*.5+Math.min(.24,span*.4),Math.min(span*.5-Math.min(.24,span*.4),v));
  const u=inset(dx*c-dz*s,seat.width),v=inset(dx*s+dz*c,seat.depth);
  return {x:seat.x+u*c+v*s,y:seat.base+seat.height,z:seat.z-u*s+v*c};
}
export function onSeat(seat:Seat,p:{x:number;y:number;z:number}){
  const dx=p.x-seat.x,dz=p.z-seat.z,c=Math.cos(seat.angle),s=Math.sin(seat.angle);
  return Math.abs(dx*c-dz*s)<=seat.width/2+.09&&Math.abs(dx*s+dz*c)<=seat.depth/2+.09&&
    p.y>=seat.base-.02&&p.y<=seat.base+seat.height+.13;
}

/** Distances use the full rotated footprint, including the ends of a long bench. */
export function seatDistance(seat:Seat,x:number,z:number){
  const c=Math.cos(seat.angle),s=Math.sin(seat.angle),dx=x-seat.x,dz=z-seat.z;
  return Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-seat.width/2),Math.max(0,Math.abs(dx*s+dz*c)-seat.depth/2));
}

/** Intersect only the interaction volume. The caller compares this to the first
 * scene hit, so a wall in front of the furniture still blocks the action. */
export function seatHitDistance(seat:Seat,world:Ray){
  const axis=new Vector3(0,1,0);
  const ray=world.clone();
  ray.origin.sub(new Vector3(seat.x,seat.base,seat.z)).applyAxisAngle(axis,-seat.angle);
  ray.direction.applyAxisAngle(axis,-seat.angle);
  const box=new Box3(new Vector3(-seat.width/2,.015,-seat.depth/2),new Vector3(seat.width/2,seat.height+.04,seat.depth/2));
  if(box.containsPoint(ray.origin))return 0;
  const hit=ray.intersectBox(box,new Vector3());
  return hit?hit.distanceTo(ray.origin):Infinity;
}

export function cushionPoints(seat:Seat,x:number,z:number){
  const c=Math.cos(seat.angle),s=Math.sin(seat.angle);
  const points=[sittingPoint(seat,x,z)];
  for(const u of [0,-.4,.4])for(const v of [0,-.32,.32]){
    points.push({x:seat.x+u*seat.width*c+v*seat.depth*s,y:seat.base+seat.height,z:seat.z-u*seat.width*s+v*seat.depth*c});
  }
  return [points[0],...points.slice(1).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))];
}
