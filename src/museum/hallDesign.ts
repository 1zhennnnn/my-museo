// The visitor and the Blender authoring scene use the same plan, in metres.
// Local +Z faces into the hall. Only wall modules follow the curved perimeter.
import {balconyWidth,bayWidth,daisHeight,daisRadius,fillers,hallBench,hallCube,hallEntry,
  hallOf,hallPlinths,hallStair,screenHeight,screens,stairClimb,storeyHeight,
  type GalleryRoom} from './building.ts';
import {outline} from './plan.ts';

export type Point=[number,number,number];
export interface Unit {name:string; at:Point; yaw:number; curve:number; scale:number}
export interface Surface {name:string; material:string; points:Point[]; faces:number[][]}

export function designHall(rooms:GalleryRoom[]){
  const h=hallOf(rooms), stair=hallStair(rooms);
  const units:Unit[]=[], surfaces:Surface[]=[];
  const put=(name:string,at:Point,yaw=0,curve=0,scale=1)=>units.push({name,at,yaw,curve,scale});
  const add=(name:string,material:string):Surface=>{
    const surface:Surface={name,material,points:[],faces:[]};surfaces.push(surface);return surface;
  };
  function strip(surface:Surface,rows:Point[][],close=false){
    const start=surface.points.length, n=rows[0].length;
    rows.forEach(row=>surface.points.push(...row));
    for(let j=1;j<rows.length;j++)for(let i=0;i<(close?n:n-1);i++){
      const next=(i+1)%n, a=start+(j-1)*n, b=a+n;
      surface.faces.push([a+i,b+i,b+next,a+next]);
    }
  }
  const origin=(x:number,y:number,z:number):Point=>[x-h.cx,y,z-h.cz];
  const bays=[...screens(rooms).map(b=>({bay:b,role:b.open?'gallery':'niche'})),...fillers(rooms)];
  for(const {bay:b,role} of bays){
    const at=origin(b.x,0,b.z);
    if(role==='vista'||role==='window'){
      put(role==='vista'?'Belvedere':'Orangery',at,b.facing,b.radius);
      if(role==='vista')put('Terrace',at,b.facing);
      else put('CherryGarden',at,b.facing);
    }else{
      put(role==='blind'?'StairWall':'Arcade',at,b.facing,b.radius);
      put('Loggia',origin(b.x,screenHeight,b.z),b.facing,b.radius);
      if(role!=='blind'){
        const palette=role==='gallery'?0:b.place%3;
        put(['CoralSalon','IrisSalon','SageSalon'][palette],at,b.facing);
      }
    }
  }
  const east=bays.find(b=>b.role==='window')?.bay;
  const lightSide=east&&east.x>h.cx?1:-1;
  // Continuous gallery deck. Its front balustrade opens for the entire landing.
  const pointOnBand=(inset:number,y:number)=>outline(h,-inset,80).map(p=>origin(p.x,y,p.z));
  const deck=add('Promenade','Limestone');
  strip(deck,[pointOnBand(-.10,screenHeight),pointOnBand(balconyWidth,screenHeight),
    pointOnBand(balconyWidth,screenHeight-.28),pointOnBand(-.10,screenHeight-.28)],true);
  const baseRim=pointOnBand(balconyWidth-.08,screenHeight);
  const gate=(p:Point)=>{
    const a=(Math.atan2(p[0],p[2]+h.cz-stair.cz)-stair.landing.from+2*Math.PI)%(2*Math.PI);
    return a<=stair.landing.span+.018;
  };
  const glass=add('Gallery glass','Opal'), brass=add('Handrails','Brass');
  function railing(a:Point,b:Point){
    const offset=(p:Point,height:number):Point=>[p[0],p[1]+height,p[2]];
    strip(glass,[[offset(a,.025),offset(a,1.01)],[offset(b,.025),offset(b,1.01)]]);
    const dx=b[0]-a[0], dz=b[2]-a[2], len=Math.hypot(dx,dz)||1;
    const tube=(p:Point)=>Array.from({length:8},(_,k):Point=>{
      const t=k*Math.PI/4, side=.045*Math.cos(t);
      return [p[0]+dz/len*side,p[1]+1.035+.038*Math.sin(t),p[2]-dx/len*side];
    });
    strip(brass,[tube(a),tube(b)],true);
  }
  baseRim.forEach((p,i)=>{const q=baseRim[(i+1)%baseRim.length];if(!gate(p)&&!gate(q))railing(p,q);});
  const flight=add('Helical limestone treads','Travertine'), edge=add('Stair soffit','Limestone');
  const polar=(a:number,r:number,y:number):Point=>
    origin(stair.cx+r*Math.sin(a),y,stair.cz+r*Math.cos(a));
  const across=(a:number,y:number)=>[polar(a,stair.radius-stair.width/2,y),polar(a,stair.radius+stair.width/2,y)];
  const risers=Math.ceil(stair.rise/.158);
  const angles=[0,stair.foot,...Array.from({length:risers},(_,i)=>stair.foot+(1-stair.foot)*(i+1)/risers)];
  for(let i=1;i<angles.length;i++){
    const t=angles[i-1],u=angles[i],a=stair.from+stair.span*t,b=stair.from+stair.span*u;
    const low=stair.rise*stairClimb(t,stair.foot),high=stair.rise*stairClimb(u,stair.foot);
    const top=across(b,high);
    strip(flight,[across(a,low),across(b,low)]);if(high>low)strip(flight,[across(b,low),top]);
    strip(edge,[across(a,low-.24),across(b,high-.24)]);
    for(const j of [0,1])strip(edge,[[across(a,low-.24)[j],across(a,low)[j]],[across(b,high-.24)[j],across(b,low)[j]]]);
    for(const r of [stair.radius-stair.width/2+.05,stair.radius+stair.width/2-.05])
      railing(polar(a,r,low),polar(b,r,high));
  }
  const landing=add('Upper landing','Travertine');
  const landRows=Array.from({length:25},(_,i)=>{
    const a=stair.landing.from+stair.landing.span*i/24;
    return [polar(a,stair.landing.inner,stair.rise),polar(a,h.half-balconyWidth,stair.rise)];
  });
  strip(landing,landRows);
  strip(edge,landRows.map(([p])=>[p,[p[0],p[1]-.24,p[2]] as Point]));
  for(let i=1;i<landRows.length;i++)railing(landRows[i-1][0],landRows[i][0]);
  const paving=add('Grand hall marble','Marble');
  const perimeter=pointOnBand(-.48,0);paving.points.push([0,0,0],...perimeter);
  perimeter.forEach((_,i)=>paving.faces.push([0,1+(i+1)%perimeter.length,1+i]));
  const ceiling=add('Elliptical lantern vault','Plaster');
  const trim=add('Lantern rim','Limestone');
  const roof=Array.from({length:33},(_,i)=>{
    const angle=i/32*1.29, r=h.half*Math.cos(angle);
    return pointOnBand(h.half-r,screenHeight+storeyHeight+5.1*Math.sin(angle));
  });
  strip(ceiling,roof,true);
  strip(trim,[roof[32],pointOnBand(h.half*(1-Math.cos(1.29))+.10,screenHeight+storeyHeight+4.98)],true);
  put('Dais',[0,0,0]);
  const bench=hallBench(rooms);put('Settee',origin(bench.x,0,bench.z),bench.turn);
  hallPlinths(rooms).forEach((p,i)=>put('BlossomUrn',origin(p.x,0,p.z),i*1.9,0,i?.80:1.04));
  const cube=hallCube(rooms), entry=hallEntry(rooms);
  return {units,surfaces,lightSide,cube:{at:origin(cube.x,cube.y,cube.z),size:cube.size,tilt:cube.tilt},
    entry:origin(entry[0],entry[1],entry[2]),half:h.half,straight:h.straight,
    bayWidth,daisHeight,daisRadius,ceilingHeight:screenHeight+storeyHeight};
}
