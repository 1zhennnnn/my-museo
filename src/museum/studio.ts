// The arithmetic behind the curating studio's panels: what a room measures,
// how far a piece of furniture stands from the walls around it, and the plan
// drawing a curator can download. No React here, so it is tested directly.
import {floorLayers,lengthOf,onWall,plot,slotKey,wallRuns,type Blueprint,type Furnishing,type Point} from './freeBuild.ts';

/** Every tool the studio offers. room, floor and entry only exist on the 2D plan. */
export type StudioTool='select'|'room'|'wall'|'floor'|'entry'|'bench'|'plinth'|'art';
export const planOnly:readonly StudioTool[]=['room','floor','entry'];

// Wall paints are what a room is made of, not interface colour: they are
// stored in the plan and drawn by WebGL, so they stay fixed values.
export const paints=[
  // quill-check: allow raw-color — wall paint stored in the plan
  {name:'燕麥',hex:'#e6d8c7'},{name:'象牙白',hex:'#efe8dc'},{name:'暖灰',hex:'#d6cdc1'},{name:'鼠尾草',hex:'#b9c2ae'},
  // quill-check: allow raw-color — wall paint stored in the plan
  {name:'霧藍',hex:'#aebccb'},{name:'玫瑰灰',hex:'#d8bfbc'},{name:'陶土',hex:'#c98f74'},{name:'深墨綠',hex:'#3f4f45'},
] as const;
/** A new wall's paint. */
export const defaultWall=paints[0].hex;
/**
 * Colours drawn inside the 3D canvas. WebGL materials and canvas textures
 * cannot read the theme's CSS variables, so these mirror Dawn's ink, paper
 * and terracotta by value.
 */
// quill-check: allow raw-color — WebGL colours; CSS tokens do not reach the canvas
export const sceneInk={ink:'#2f2a26',line:'#3b332e',paper:'#fbf8f2',warn:'#9b3b25',sketch:'#995136',clear:'#e3ddd3'} as const;

export const furniture={
  bench:{name:'長椅',width:2.4,depth:.7,height:.52},
  plinth:{name:'展台',width:1.2,depth:1.2,height:1},
} as const;
export function newFurniture(kind:'bench'|'plinth',p:Point,id:string):Furnishing{
  return {id,kind,p,...furniture[kind],angle:0};
}

/** 1 坪 is 400/121 m² (a square of 6 shaku × 6 shaku), about 3.3058 m². */
export const squareMetresPerPing=400/121;
export function polygonArea(points:Point[]){
  return Math.abs(points.reduce((sum,a,i)=>{
    const b=points[(i+1)%points.length];return sum+a[0]*b[1]-b[0]*a[1];
  },0))/2;
}
function inside(p:Point,poly:Point[]){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<a[0]+(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1]))hit=!hit;
  }
  return hit;
}
/**
 * The floor a visitor can stand on. A patch laid inside a bigger one is a
 * change of finish, not more room, so only the outermost patches count.
 */
export function floorArea(plan:Blueprint,extra:Point[][]=[]){
  // Template floors are objects; they count like drawn ones.
  const layers=[...plan.floors.map(f=>f.points),...extra].sort((a,b)=>polygonArea(b)-polygonArea(a));
  const outer=layers.filter((f,i)=>!layers.slice(0,i).some(big=>{
    // A patch sharing an edge with its parent has vertices on that edge, so
    // test points pulled slightly towards the patch's own centre.
    const c=f.reduce<Point>((s,p)=>[s[0]+p[0]/f.length,s[1]+p[1]/f.length],[0,0]);
    return f.every(p=>inside([p[0]+(c[0]-p[0])*.01,p[1]+(c[1]-p[1])*.01],big));
  }));
  return outer.reduce((sum,f)=>sum+polygonArea(f),0);
}

export type RoomSummary={area:number;ping:number;walls:number;wallLength:number;
  hangings:number;filled:number;benches:number;plinths:number};
export function roomSummary(plan:Blueprint,roomId:string,usedSlots:Iterable<string>,extraFloors:Point[][]=[]):RoomSummary{
  const used=new Set(usedSlots);
  const area=floorArea(plan,extraFloors);
  return {area,ping:area/squareMetresPerPing,walls:plan.walls.length,
    wallLength:plan.walls.reduce((s,w)=>s+lengthOf(w.a,w.b),0),
    hangings:plan.hangings.length,filled:plan.hangings.filter(h=>used.has(slotKey(roomId,h.id))).length,
    benches:plan.objects.filter(o=>o.kind==='bench').length,plinths:plan.objects.filter(o=>o.kind==='plinth').length};
}

/** Half the width and depth a turned piece covers along the plan's axes. */
export function footprint(o:Pick<Furnishing,'width'|'depth'|'angle'>){
  const r=o.angle*Math.PI/180,c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));
  return {hw:(c*o.width+s*o.depth)/2,hd:(s*o.width+c*o.depth)/2};
}

/** Below this, the gap beside a piece is too narrow to walk through. */
export const aisle=.9;
export type Clearance={from:Point;to:Point;distance:number;target:'wall'|'furniture'|'edge';tight:boolean};
const cross=(a:Point,b:Point)=>a[0]*b[1]-a[1]*b[0];
/**
 * How far the piece stands from whatever is next to it, measured from each of
 * its four sides straight out along the plan's axes: to the face of a wall,
 * the side of another piece, or the edge of the plot. A gap narrower than an
 * aisle, but not flush, is marked tight.
 */
export type Surroundings={edges?:[Point,Point][];pieces?:Furnishing[]};
export function clearances(plan:Blueprint,piece:Furnishing,around:Surroundings={}):Clearance[]{
  // Template walls come as thin collision edges; template furniture as boxes.
  const walls=[...plan.walls.flatMap(w=>wallRuns(w).map(r=>({run:r,thickness:w.thickness}))),
    ...(around.edges??[]).map(run=>({run,thickness:.08}))];
  const pieces=[...plan.objects,...(around.pieces??[])];
  const {hw,hd}=footprint(piece),[x,z]=piece.p;
  const rays:[Point,number][]=[[[1,0],hw],[[-1,0],hw],[[0,1],hd],[[0,-1],hd]];
  return rays.map(([d,extent])=>{
    const from:Point=[x+d[0]*extent,z+d[1]*extent];
    const edge=d[0]>0?plot.width-from[0]:d[0]<0?from[0]:d[1]>0?plot.depth-from[1]:from[1];
    let best=Math.max(0,edge),target:Clearance['target']='edge';
    for(const {run:[a,b],thickness} of walls){
      const e:Point=[b[0]-a[0],b[1]-a[1]],denom=cross(d,e);
      if(Math.abs(denom)<1e-9)continue;
      const ao:Point=[a[0]-from[0],a[1]-from[1]];
      const s=cross(ao,e)/denom,u=cross(ao,d)/denom;
      if(u<0||u>1)continue;
      // To the wall's face, not its centre line: half its thickness, measured
      // along the ray, which crosses a slanted wall at an angle.
      const face=s-thickness/2/Math.max(.2,Math.abs(denom)/lengthOf(a,b));
      if(s>-thickness&&face<best){best=Math.max(0,face);target='wall';}
    }
    for(const o of pieces){
      if(o.id===piece.id)continue;
      const f=footprint(o);
      const across=d[0]?Math.abs(z-o.p[1])<=f.hd:Math.abs(x-o.p[0])<=f.hw;
      if(!across)continue;
      const gap=d[0]>0?o.p[0]-f.hw-from[0]:d[0]<0?from[0]-(o.p[0]+f.hw):d[1]>0?o.p[1]-f.hd-from[1]:from[1]-(o.p[1]+f.hd);
      if(gap>-1e-6&&gap<best){best=Math.max(0,gap);target='furniture';}
    }
    return {from,to:[from[0]+d[0]*best,from[1]+d[1]*best],distance:best,target,tight:target!=='edge'&&best>.05&&best<aisle};
  });
}
export const centimetres=(m:number)=>Math.round(m*100)+' cm';

const escapeXml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]!);
const n=(v:number)=>Number(v.toFixed(3));
// The exported plan leaves the app and its themes, so it carries fixed
// colours: Dawn's paper and ink, an oak and a stone floor, terracotta dots.
// quill-check: allow raw-color — colours written into a downloaded SVG file
const planInk={paper:'#fbf8f2',ink:'#2f2924',wall:'#3b332e',note:'#6b5f55',edge:'#a8998a',plot:'#d8cfc3',oak:'#e9d7c1',stone:'#e4e2dc',bench:'#9a7b5f',plinth:'#f4efe6',trim:'#5d5047',hang:'#a3543a'} as const;
type Attrs=Record<string,string|number>;
/** One SVG element. Attributes are given in camelCase and written kebab-case. */
function el(tag:string,attrs:Attrs,body?:string){
  const list=Object.entries(attrs).map(([k,v])=>' '+k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+v+'"').join('');
  return body===undefined?'<'+tag+list+'/>':'<'+tag+list+'>'+body+'</'+tag+'>';
}
/**
 * The room as a standalone SVG plan in metres: floors, walls with their
 * lengths, furniture, hanging positions and the way in, with a scale bar.
 */
export function planSvg(plan:Blueprint,name:string,summary?:RoomSummary){
  const m=1.4,out:string[]=[];
  for(const f of floorLayers(plan.floors))
    out.push(el('polygon',{points:f.points.map(p=>p.map(n).join(',')).join(' '),fill:f.finish==='oak'?planInk.oak:planInk.stone,stroke:planInk.edge,strokeWidth:.04}));
  for(const w of plan.walls){
    for(const [a,b] of wallRuns(w))
      out.push(el('line',{x1:n(a[0]),y1:n(a[1]),x2:n(b[0]),y2:n(b[1]),stroke:planInk.wall,strokeWidth:n(Math.max(.12,w.thickness)),strokeLinecap:'square'}));
    const len=lengthOf(w.a,w.b);
    if(len<1.2)continue;
    const [lx,lz]=onWall(w,.5,.55),angle=Math.atan2(w.b[1]-w.a[1],w.b[0]-w.a[0])*180/Math.PI;
    const upright=angle>90||angle<-90?angle+180:angle;
    out.push(el('text',{x:n(lx),y:n(lz),transform:`rotate(${n(upright)} ${n(lx)} ${n(lz)})`,fontSize:.38,textAnchor:'middle',dominantBaseline:'middle',fill:planInk.note},len.toFixed(2)+' m'));
  }
  for(const o of plan.objects)
    out.push(el('rect',{transform:`translate(${n(o.p[0])} ${n(o.p[1])}) rotate(${n(-o.angle)})`,x:n(-o.width/2),y:n(-o.depth/2),width:n(o.width),height:n(o.depth),rx:.06,
      fill:o.kind==='bench'?planInk.bench:planInk.plinth,stroke:planInk.trim,strokeWidth:.05}));
  for(const h of plan.hangings){
    const w=plan.walls.find(v=>v.id===h.wall);if(!w)continue;
    const [hx,hz]=onWall(w,h.at,h.side*(w.thickness/2+.12));
    out.push(el('circle',{cx:n(hx),cy:n(hz),r:.13,fill:planInk.hang}));
  }
  const title=escapeXml(name),facts=summary?`${summary.area.toFixed(1)} m² · ${summary.ping.toFixed(1)} 坪 · 牆面 ${summary.wallLength.toFixed(1)} m`:'';
  const W=plot.width+2*m,H=plot.depth+2*m+1.6;
  const tick=(x:number)=>el('rect',{x,width:.04,y:-.15,height:.38,fill:planInk.wall});
  const scale=el('g',{transform:`translate(0 ${plot.depth+.9})`,fill:planInk.note,fontSize:.34},
    el('rect',{width:5,height:.08,fill:planInk.wall})+tick(0)+tick(4.96)+el('text',{x:5.3,y:.14},'5 m'));
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+el('svg',{xmlns:'http://www.w3.org/2000/svg',viewBox:`${-m} ${-m-1.2} ${W} ${H}`,width:W*40,height:H*40,fontFamily:'Raleway, sans-serif'},[
    el('title',{},title),
    el('rect',{x:-m,y:-m-1.2,width:W,height:H,fill:planInk.paper}),
    el('text',{x:0,y:-1.4,fontSize:.7,fill:planInk.ink,fontFamily:'Fraunces, Georgia, serif'},title),
    el('text',{x:plot.width,y:-1.4,fontSize:.38,fill:planInk.note,textAnchor:'end'},facts),
    el('rect',{width:plot.width,height:plot.depth,fill:'none',stroke:planInk.plot,strokeWidth:.03,strokeDasharray:'.2 .2'}),
    ...out,scale,
  ].join('\n'));
}
