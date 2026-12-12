import {isDisplayModel} from './displayModels.ts';
import {validTrack,type RoomMusic} from './music.ts';
export type {RoomMusic} from './music.ts';
// All plan coordinates are in metres relative to this gallery's own plot.
export const plot={width:24,depth:18};
export type Point=[number,number];
export interface Wall {id:string;a:Point;b:Point;height:number;thickness:number;color:string;opening?:{at:number;width:number}}
export interface FloorPatch {id:string;points:Point[];finish:'oak'|'stone';ceiling?:number}
export interface Furnishing {id:string;kind:'bench'|'plinth';displayAsset?:string|null;p:Point;width:number;depth:number;height:number;angle:number}
export interface Hanging {id:string;wall:string;at:number;height:number;side:1|-1}
export interface Blueprint {
  walls:Wall[]; floors:FloorPatch[]; objects:Furnishing[]; hangings:Hanging[];
  entry:{p:Point;angle:number}|{wall:string;side:1|-1};
}
export function blankPlot():Blueprint {
  return {walls:[],floors:[],objects:[],hangings:[],entry:{p:[12,17],angle:0}};
}
export const lengthOf=(a:Point,b:Point)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
export function onWall(w:Wall,t:number,offset=0):Point{
  const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],len=Math.hypot(dx,dz);
  return [w.a[0]+dx*t-dz/len*offset,w.a[1]+dz*t+dx/len*offset];
}
export function hangingSpace(w:Wall,h:Hanging){
  const len=lengthOf(w.a,w.b);
  let halfWidth=Math.min(h.at,1-h.at)*len;
  let halfHeight=Math.min(h.height,w.height-h.height);
  if(w.opening){
    const gap=Math.abs(h.at-w.opening.at)*len-w.opening.width/2;
    if(gap>.12)halfWidth=Math.min(halfWidth,gap);
    else halfHeight=Math.min(halfHeight,h.height-2.4);
  }
  return {width:halfWidth*2,height:halfHeight*2};
}
export function wallRuns(w:Wall):[Point,Point][]{
  if(!w.opening)return [[w.a,w.b]];
  const half=w.opening.width/(2*lengthOf(w.a,w.b));
  return [[w.a,onWall(w,w.opening.at-half)],[onWall(w,w.opening.at+half),w.b]];
}
export function entryPose(plan:Blueprint){
  const e=plan.entry;
  let p:Point, yaw:number;
  if('wall' in e){
    const w=plan.walls.find(w=>w.id===e.wall)!;
    p=onWall(w,w.opening!.at);
    yaw=Math.atan2(w.b[1]-w.a[1],w.a[0]-w.b[0])+(e.side===1?0:Math.PI);
  }else {p=e.p;yaw=e.angle*Math.PI/180;}
  const spawn:Point=[p[0]-2.65*Math.sin(yaw),p[1]-2.65*Math.cos(yaw)];
  return {p,yaw,spawn};
}
/** Remove a selected structural piece and its attachments as one layout edit. */
export function removePlanItem(plan:Blueprint,id:string):Blueprint {
  const pose=entryPose(plan);
  const entry='wall' in plan.entry&&plan.entry.wall===id
    ? {p:pose.p,angle:((pose.yaw*180/Math.PI+540)%360)-180} : plan.entry;
  return {...plan,entry,walls:plan.walls.filter(w=>w.id!==id),floors:plan.floors.filter(f=>f.id!==id),
    objects:plan.objects.filter(o=>o.id!==id),hangings:plan.hangings.filter(h=>h.id!==id&&h.wall!==id)};
}
function nearSegment(p:Point,a:Point,b:Point,r:number){
  const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz;
  const t=l2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l2)):0;
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)<r;
}
function floorContains(points:Point[],[x,z]:Point){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,az]=points[i],[bx,bz]=points[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
  }
  return inside;
}

/** Only doors with interior floor on both sides can swing open into another space. */
export function exteriorDoors(plan:Blueprint,templateFloors:Point[][]=[]){
  const closed=new Set<string>();
  const ceilings=plan.floors.filter(f=>f.ceiling!==undefined);
  const floors=[...(ceilings.length?ceilings:plan.floors).map(f=>f.points),...templateFloors];
  for(const w of plan.walls){
    if(!w.opening)continue;
    const at=w.opening.at;
    const indoor=(offset:number)=>floors.some(points=>floorContains(points,onWall(w,at,offset)));
    const step=w.thickness/2+.02;
    if(('wall' in plan.entry&&w.id===plan.entry.wall)||!indoor(step)||!indoor(-step))closed.add(w.id);
  }
  return closed;
}

export function blocked(plan:Blueprint,p:Point,closedDoors?:ReadonlySet<string>){
  if(plan.walls.some(w=>wallRuns(w).some(([a,b])=>nearSegment(p,a,b,.26+w.thickness/2))||
    (closedDoors?.has(w.id)&&nearSegment(p,w.a,w.b,.30))))return true;
  return plan.objects.some(o=>{
    const dx=p[0]-o.p[0],dz=p[1]-o.p[1],angle=o.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    return Math.abs(dx*c-dz*s)<o.width/2+.26 && Math.abs(dx*s+dz*c)<o.depth/2+.26;
  });
}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const num=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const point=(v:unknown):v is Point=>Array.isArray(v)&&v.length===2&&num(v[0],0,plot.width)&&num(v[1],0,plot.depth);
const side=(v:unknown)=>v===1||v===-1;
export function validFloor(points:Point[]){
  if(points.length<3||points.length>64||!points.every(point))return false;
  const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  let area=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    if(lengthOf(a,b)<.2)return false;
    area+=a[0]*b[1]-a[1]*b[0];
    for(let j=i+2;j<points.length;j++){
      if(i===0&&j===points.length-1)continue;
      const c=points[j],d=points[(j+1)%points.length];
      if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||
         Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))continue;
      if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return false;
    }
  }
  return Math.abs(area)>=1;
}
export function validPlan(raw:unknown):raw is Blueprint{
  if(!obj(raw)||!obj(raw.entry))return false;
  const ids=new Set<string>();
  for(const key of ['walls','floors','objects','hangings'] as const){
    const rows=raw[key];
    if(!Array.isArray(rows)||rows.length>160)return false;
    for(const v of rows){
      if(!obj(v)||typeof v.id!=='string'||!(/^[a-z0-9-]{1,48}$/).test(v.id)||ids.has(v.id))return false;
      ids.add(v.id);
      if(key==='walls'){
        if(!point(v.a)||!point(v.b)||lengthOf(v.a,v.b)<.75||!num(v.height,2.5,8)||!num(v.thickness,.1,.8)||typeof v.color!=='string'||!/^#[a-f0-9]{6}$/i.test(v.color))return false;
        if(v.opening!==undefined){
          const o=v.opening;
          if(!obj(o)||!num(o.at,0,1)||!num(o.width,1,5)||Math.min(o.at,1-o.at)*lengthOf(v.a,v.b)<o.width/2+.05)return false;
        }
      }else if(key==='floors'){
        if(v.ceiling!==undefined&&!num(v.ceiling,2.5,8))return false;
        if(!Array.isArray(v.points)||!validFloor(v.points)||(v.finish!=='oak'&&v.finish!=='stone'))return false;
      }else if(key==='objects'){
        if(v.displayAsset!==undefined&&(v.kind!=='plinth'||(v.displayAsset!==null&&!isDisplayModel(v.displayAsset))))return false;
        if(!point(v.p)||!['bench','plinth'].includes(String(v.kind))||!num(v.width,.4,6)||!num(v.depth,.4,4)||!num(v.height,.25,3)||!num(v.angle,-180,180))return false;
        const r=v.angle*Math.PI/180,hw=(Math.abs(Math.cos(r))*v.width+Math.abs(Math.sin(r))*v.depth)/2,hd=(Math.abs(Math.sin(r))*v.width+Math.abs(Math.cos(r))*v.depth)/2;
        if(v.p[0]<hw||v.p[0]>plot.width-hw||v.p[1]<hd||v.p[1]>plot.depth-hd)return false;
      }else if(typeof v.wall!=='string'||!num(v.at,0,1)||!num(v.height,.15,8)||!side(v.side))return false;
    }
  }
  const plan=raw as unknown as Blueprint;
  for(const h of plan.hangings){
    const w=plan.walls.find(w=>w.id===h.wall);
    if(!w)return false;
    const space=hangingSpace(w,h);
    if(space.width<.25||space.height<.25||!point(onWall(w,h.at,h.side*(w.thickness/2+.4))))return false;
  }
  const e=raw.entry;
  if('wall' in e){if(!plan.walls.some(w=>w.id===e.wall&&w.opening)||!side(e.side))return false;}
  else if(!point(e.p)||!num(e.angle,-180,180))return false;
  const {p,spawn}=entryPose(plan);
  if(!point(spawn))return false;
  for(let i=0;i<=12;i++){
    if(blocked(plan,[p[0]+(spawn[0]-p[0])*i/12,p[1]+(spawn[1]-p[1])*i/12]))return false;
  }
  return true;
}
export const slotKey=(room:string,id:string)=>room+'.'+id;
export function validMusic(v:unknown):v is RoomMusic{
  return obj(v)&&validTrack(v.track)&&num(v.volume,0,1)&&typeof v.loop==='boolean';
}

export const baseOutline:Point[]=[[.5,.5],[23.5,.5],[23.5,17.5],[.5,17.5]];
const sameCorner=(a:Point,b:Point)=>lengthOf(a,b)<.015;
export function moveCorner(plan:Blueprint,from:Point,to:Point):Blueprint{
  const replace=(p:Point)=>sameCorner(p,from)?to:p;
  return {...plan,walls:plan.walls.map(w=>({...w,a:replace(w.a),b:replace(w.b)})),
    floors:plan.floors.map(f=>({...f,points:f.points.map(replace)}))};
}

// Fill only the uncovered spans along each edge. Existing windows, openings
// and wall identifiers (including those holding artworks) are retained.
export function enclose(plan:Blueprint,outline:Point[],makeId:()=>string):Blueprint|null{
  if(!validFloor(outline))return null;
  const oldFloor=plan.floors.find(f=>f.points.length===outline.length&&outline.every(p=>f.points.some(q=>sameCorner(p,q))));
  const walls=[...plan.walls],boundary=new Set<string>();
  let height=oldFloor?.ceiling??4.2;
  const added:Wall[]=[];
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length],len=lengthOf(a,b),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
    const along=(p:Point)=>(p[0]-a[0])*dx+(p[1]-a[1])*dz;
    const across=(p:Point)=>Math.abs((p[0]-a[0])*dz-(p[1]-a[1])*dx);
    const spans=plan.walls.filter(w=>{
      if(across(w.a)>=.015||across(w.b)>=.015)return false;
      if(Math.min(along(w.a),along(w.b))>=-.015&&Math.max(along(w.a),along(w.b))<=len+.015){
        boundary.add(w.id);height=Math.max(height,w.height);
      }
      return true;
    })
      .map(w=>[Math.max(0,Math.min(along(w.a),along(w.b))),Math.min(len,Math.max(along(w.a),along(w.b)))])
      .filter(([start,end])=>end>start).sort((x,y)=>x[0]-y[0]);
    let covered=0;
    for(const [start,end] of [...spans,[len,len]]){
      if(start-covered>.02){
        if(start-covered<.75)return null;
        const wall:Wall={id:makeId(),a:[a[0]+dx*covered,a[1]+dz*covered],b:[a[0]+dx*start,a[1]+dz*start],height,thickness:.24,color:'#e9dfcf'};
        walls.push(wall);added.push(wall);
      }
      covered=Math.max(covered,end);
    }
  }
  for(let i=0;i<walls.length;i++){
    if(boundary.has(walls[i].id)||added.includes(walls[i])){
      if(walls[i].height!==height)walls[i]={...walls[i],height};
    }
  }
  const floor:FloorPatch={id:oldFloor?.id??makeId(),points:outline,finish:oldFloor?.finish??'oak',ceiling:height};
  const next={...plan,walls,floors:oldFloor?plan.floors.map(f=>f===oldFloor?floor:f):[floor,...plan.floors]};
  const entry=plan.entry;
  if(!walls.some(w=>boundary.has(w.id)&&w.opening)){
    const reference=entryPose(plan).p;
    const candidates=[...added,...walls.filter(w=>boundary.has(w.id))].filter(w=>lengthOf(w.a,w.b)>=2.2).sort((a,b)=>lengthOf(reference,onWall(a,.5))-lengthOf(reference,onWall(b,.5)));
    const winding=Math.sign(outline.reduce((sum,a,i)=>{const b=outline[(i+1)%outline.length];return sum+a[0]*b[1]-b[0]*a[1];},0));
    for(const w of candidates){
      const opened={...w,height,opening:{at:.5,width:1.9}};
      const result={...next,walls:walls.map(v=>v.id===w.id?opened:v)};
      const fresh='p' in entry&&!plan.walls.length&&!plan.objects.length&&entry.p[0]===12&&entry.p[1]===17&&entry.angle===0;
      if(fresh)result.entry={wall:w.id,side:winding>0?1:-1};
      if(validPlan(result))return result;
    }
  }
  return validPlan(next)?next:null;
}
export function interiorPlot(){
  return enclose(blankPlot(),baseOutline,()=>crypto.randomUUID())!;
}
export function hitHanging(w:Wall,p:Point,height:number,side:1|-1,id:string):Hanging{
  const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1];
  return {id,wall:w.id,at:((p[0]-w.a[0])*dx+(p[1]-w.a[1])*dz)/(dx*dx+dz*dz),height,side};
}

export function wallViews(plan:Blueprint,w:Wall){
  const at=w.opening?(w.opening.at>=.5?w.opening.at/2:(1+w.opening.at)/2):.5;
  const [x,z]=onWall(w,at);
  return ([1,-1] as const).flatMap(side=>{
    let last:Point|undefined;
    for(let d=.45+w.thickness/2;d<=4.8;d+=.2){
      const p=onWall(w,at,d*side);
      if(!point(p)||blocked(plan,p))break;
      if(d>=1.2)last=p;
    }
    return last?[{p:last,yaw:Math.atan2(last[0]-x,last[1]-z),side}]:[];
  });
}

export function floorLayers(floors:FloorPatch[]){
  const area=(f:FloorPatch)=>Math.abs(f.points.reduce((sum,a,i)=>{
    const b=f.points[(i+1)%f.points.length];return sum+a[0]*b[1]-b[0]*a[1];
  },0));
  return [...floors].sort((a,b)=>area(b)-area(a));
}
export function ceilingLayers(layers:FloorPatch[]){
  const roofs=layers.filter(f=>f.ceiling!==undefined);
  return roofs.filter((f,i)=>!roofs.slice(0,i).some(parent=>parent.ceiling===f.ceiling&&
    f.points.every((a,k)=>{
      const b=f.points[(k+1)%f.points.length];
      return [a,[(a[0]+b[0])/2,(a[1]+b[1])/2] as Point].every(p=>{
        return floorContains(parent.points,p)||parent.points.some((u,j)=>nearSegment(p,u,parent.points[(j+1)%parent.points.length],.001));
      });
    })));
}

// A dollhouse view lowers only boundary walls facing the camera. Interior
// partitions and walls belonging to neighbouring rooms stay independently editable.
export function cutawayWalls(plan:Blueprint,eye:Point):Set<string>{
  const outline=floorLayers(plan.floors)[0]?.points??baseOutline;
  const winding=Math.sign(outline.reduce((sum,a,i)=>{
    const b=outline[(i+1)%outline.length];return sum+a[0]*b[1]-a[1]*b[0];
  },0));
  const hidden=new Set<string>();
  outline.forEach((a,i)=>{
    const b=outline[(i+1)%outline.length],len=lengthOf(a,b);
    const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
    if(winding*(dz*eye[0]-dx*eye[1])<.03)return;
    function onEdge(p:Point){
      const x=p[0]-a[0],z=p[1]-a[1],t=x*dx+z*dz;
      return Math.abs(x*dz-z*dx)<.03&&t>=-.03&&t<=len+.03;
    }
    plan.walls.forEach(w=>{if(onEdge(w.a)&&onEdge(w.b))hidden.add(w.id);});
  });
  return hidden;
}
