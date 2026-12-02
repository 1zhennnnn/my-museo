// The model behind the opening cube: positions, orientations, turns, and the
// reading of a drag. No React and no DOM, so it can be reasoned about — and
// tested — on its own.
//
// Everything is in CSS transform space: x right, y DOWN, z toward the viewer.
// Using the same handedness as the stylesheet is what keeps these matrices and
// the `rotateX/Y/Z` applied to the turning layer in agreement.
export type Vec=[number,number,number];
/** An orientation, held as the images of the three basis vectors. */
export type Mat=[Vec,Vec,Vec];
export const IDENTITY:Mat=[[1,0,0],[0,1,0],[0,0,1]];

// Negating a zero coordinate yields -0, which every consumer here happens to
// treat as 0 — but it is still the wrong number to be carrying around, so it
// is cleaned at the source rather than tolerated at each use.
const flat=(n:number)=>n===0?0:n;
const quarter={
  x:(v:Vec):Vec=>[v[0],flat(-v[2]),v[1]],   // equals CSS rotateX(90deg)
  y:(v:Vec):Vec=>[v[2],v[1],flat(-v[0])],   // equals CSS rotateY(90deg)
  z:(v:Vec):Vec=>[flat(-v[1]),v[0],v[2]],   // equals CSS rotateZ(90deg)
};
export type Axis=keyof typeof quarter;
export const axes:Axis[]=['x','y','z'];
export const axisIndex={x:0,y:1,z:2} as const;

/** A quarter turn, or three of them for the other direction. */
export function spin(axis:Axis,dir:1|-1,v:Vec):Vec{
  let out=v;
  for(let i=0;i<(dir===1?1:3);i++)out=quarter[axis](out);
  return out;
}

export interface Cubie {key:string; home:Vec; pos:Vec; ori:Mat}
export interface Turn {axis:Axis; layer:number; dir:1|-1}

export function solved():Cubie[]{
  const out:Cubie[]=[];
  for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
    if(!x&&!y&&!z)continue;              // the hidden core
    const home:Vec=[x,y,z];
    out.push({key:x+','+y+','+z,home,pos:home,ori:IDENTITY});
  }
  return out;
}
export const inLayer=(c:Cubie,t:Turn)=>c.pos[axisIndex[t.axis]]===t.layer;
/** The cube a quarter turn on. Only the named layer moves. */
export function turned(cubies:Cubie[],t:Turn):Cubie[]{
  return cubies.map(c=>!inLayer(c,t)?c:{
    ...c,
    pos:spin(t.axis,t.dir,c.pos),
    ori:c.ori.map(column=>spin(t.axis,t.dir,column)) as Mat,
  });
}

// Which tile of which face a sticker shows, fixed from the cubie's home square
// so that turning scrambles the pictures the way a real cube scrambles colour.
export const faces:{css:string;outward:Vec;tile:(home:Vec)=>[number,number]}[]=[
  {outward:[0,0,1], css:'translateZ(var(--half))',                tile:h=>[h[0]+1,h[1]+1]},
  {outward:[0,0,-1],css:'rotateY(180deg) translateZ(var(--half))',tile:h=>[1-h[0],h[1]+1]},
  {outward:[1,0,0], css:'rotateY(90deg) translateZ(var(--half))', tile:h=>[1-h[2],h[1]+1]},
  {outward:[-1,0,0],css:'rotateY(-90deg) translateZ(var(--half))',tile:h=>[h[2]+1,h[1]+1]},
  {outward:[0,-1,0],css:'rotateX(90deg) translateZ(var(--half))', tile:h=>[h[0]+1,h[2]+1]},
  {outward:[0,1,0], css:'rotateX(-90deg) translateZ(var(--half))',tile:h=>[h[0]+1,1-h[2]]},
];
export const outside=(home:Vec,n:Vec)=>home[0]*n[0]+home[1]*n[1]+home[2]*n[2]===1;
/** CSS matrix3d is column-major, and a Mat is already its three columns. */
export const matrix3d=(m:Mat)=>`matrix3d(${m[0]},0,${m[1]},0,${m[2]},0,0,0,0,1)`;

/** Where one of the cube's own axes has ended up on screen, under the view. */
export function onScreen(axis:0|1|2,view:{x:number;y:number}):Vec{
  const rx=view.x*Math.PI/180, ry=view.y*Math.PI/180;
  const e:Vec=[0,0,0];e[axis]=1;
  const a:Vec=[e[0]*Math.cos(ry)+e[2]*Math.sin(ry),e[1],-e[0]*Math.sin(ry)+e[2]*Math.cos(ry)];
  return [a[0],a[1]*Math.cos(rx)-a[2]*Math.sin(rx),a[1]*Math.sin(rx)+a[2]*Math.cos(rx)];
}
/**
 * The turn a drag asks for. Sideways drags turn about whichever of the cube's
 * axes now points down the screen, up-and-down drags about whichever points
 * across it — so dragging right always carries the layer rightwards, however
 * the cube is being held at the time.
 */
export function readDrag(pos:Vec,dx:number,dy:number,view:{x:number;y:number}):Turn{
  const sideways=Math.abs(dx)>=Math.abs(dy);
  const component=sideways?1:0;
  let pick:0|1|2=1, lean=0;
  ([0,1,2] as const).forEach(axis=>{
    const d=onScreen(axis,view)[component];
    if(Math.abs(d)>Math.abs(lean)){pick=axis;lean=d;}
  });
  const way=(sideways?Math.sign(dx):-Math.sign(dy))*(lean>=0?1:-1);
  return {axis:axes[pick],layer:pos[pick],dir:way>=0?1:-1};
}
