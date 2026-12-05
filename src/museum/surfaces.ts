// SURFACES. Everything in this museum is drawn by code, which until now meant
// every material was a flat colour with a painted pattern on it: no relief, no
// variation in gloss, and nothing for metal to reflect. That is most of what
// separates these rooms from the renders they are drawn from — more than the
// shape of any one object.
//
// Two things live here. A way to turn one painted canvas into the full set of
// maps a physically based material wants, and a small room of coloured light
// for the gilding and the marble to reflect.
import * as T from 'three';

/**
 * The relief of polished stone: not its veining, which is flush, but the fine
 * swell a slab keeps after grinding. Read separately from the colour so the
 * veins are not carved into the floor.
 */
export function stoneGrain(ctx:CanvasRenderingContext2D,size:number){
  const img=ctx.createImageData(size,size);
  let seed=9043;
  const roll=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const swell=Math.sin(x/23+Math.sin(y/31)*1.6)*Math.sin(y/27)*5;
    const v=128+swell+(roll()-.5)*5;
    img.data.set([v,v,v,255],(y*size+x)*4);
  }
  ctx.putImageData(img,0,0);
}

export interface Painted {
  /** Draw the colour of the surface. */
  draw:(ctx:CanvasRenderingContext2D,size:number)=>void;
  /**
   * Draw the height, where it is not the same thing as the colour. Plaster's
   * grain is both at once, so it can be left out; marble's veining is not —
   * a vein is a change of mineral, not a groove, and deriving the relief from
   * the colour carved every one of them into the floor as a scratch.
   */
  height?:(ctx:CanvasRenderingContext2D,size:number)=>void;
  size?:number;
  repeat?:[number,number];
  /** Height of the relief, in normal-map strength. */
  relief?:number;
  /** Gloss where the surface is light, and where it is dark. 0 is a mirror. */
  gloss?:[number,number];
}
export interface Surface {
  map:T.Texture; normalMap:T.Texture; roughnessMap:T.Texture;
  dispose:()=>void;
}

/**
 * Every surface in the museum is painted by code, and until now each component
 * painted its own: three arcade bays each baked their own plaster, five
 * loggias each baked plaster and glass and iridescence, and the floor ran a
 * wrapped Sobel over 512² pixels twice — roughly twenty-five canvases where
 * four would do, all on the thread that is also starting the scene.
 *
 * These caches are module-level and never emptied, which is the point: a
 * surface is a property of the museum, not of the component that happens to
 * ask for it first. They are keyed by name, so two bays asking for plaster
 * get the same object and the GPU uploads it once.
 */
const surfaces=new Map<string,Surface>();
const textures=new Map<string,T.Texture>();

export function sharedSurface(key:string,make:()=>Painted):Surface{
  let found=surfaces.get(key);
  if(!found){found=surface(make());surfaces.set(key,found);}
  return found;
}
export function sharedTexture(key:string,
  draw:(ctx:CanvasRenderingContext2D,size:number)=>void,
  size=512,repeat:[number,number]=[1,1],srgb=true):T.Texture{
  let found=textures.get(key);
  if(!found){
    const {canvas}=paint(draw,size);
    found=wrap(canvas,repeat,srgb);
    textures.set(key,found);
  }
  return found;
}

function paint(draw:Painted['draw'],size:number){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  draw(ctx,size);
  return {canvas,ctx};
}
function wrap(canvas:HTMLCanvasElement,repeat:[number,number],srgb:boolean){
  const t=new T.CanvasTexture(canvas);
  if(srgb)t.colorSpace=T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.repeat.set(repeat[0],repeat[1]);
  t.anisotropy=8;
  return t;
}

/**
 * One painted canvas, three maps. The relief is read out of the colour's own
 * luminance with a Sobel filter and wrapped at the edges so a tiled surface
 * has no seam down it; the gloss is the same luminance remapped, so a vein in
 * marble catches the light differently from the stone around it without
 * anybody having to paint a second image by hand.
 */
export function surface({draw,height,size=512,repeat=[1,1],relief=1,gloss=[.3,.6]}:Painted):Surface{
  const {canvas,ctx}=paint(draw,size);
  const colour=ctx.getImageData(0,0,size,size).data;
  const read=(data:Uint8ClampedArray)=>{
    const out=new Float32Array(size*size);
    for(let i=0;i<size*size;i++)
      out[i]=(data[i*4]*.299+data[i*4+1]*.587+data[i*4+2]*.114)/255;
    return out;
  };
  const lum=read(colour);
  const relieved=height?read(paint(height,size).ctx.getImageData(0,0,size,size).data):lum;

  const at=(x:number,y:number)=>relieved[((y+size)%size)*size+((x+size)%size)];
  const normal=document.createElement('canvas');
  normal.width=normal.height=size;
  const nctx=normal.getContext('2d')!;
  const nimg=nctx.createImageData(size,size);
  const rough=document.createElement('canvas');
  rough.width=rough.height=size;
  const rctx=rough.getContext('2d')!;
  const rimg=rctx.createImageData(size,size);
  const [glossy,matte]=gloss;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x;
    // Sobel, wrapped — the seam of a repeating texture must not be a ridge.
    const dx=(at(x+1,y-1)+2*at(x+1,y)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x-1,y)+at(x-1,y+1));
    const dy=(at(x-1,y+1)+2*at(x,y+1)+at(x+1,y+1))-(at(x-1,y-1)+2*at(x,y-1)+at(x+1,y-1));
    const n=new T.Vector3(-dx*relief,-dy*relief,1).normalize();
    nimg.data.set([(n.x*.5+.5)*255,(n.y*.5+.5)*255,(n.z*.5+.5)*255,255],i*4);
    const r=(glossy+(matte-glossy)*(1-lum[i]))*255;
    rimg.data.set([r,r,r,255],i*4);
  }
  nctx.putImageData(nimg,0,0);
  rctx.putImageData(rimg,0,0);

  const map=wrap(canvas,repeat,true);
  const normalMap=wrap(normal,repeat,false);
  const roughnessMap=wrap(rough,repeat,false);
  return {map,normalMap,roughnessMap,
    dispose(){map.dispose();normalMap.dispose();roughnessMap.dispose();}};
}

/**
 * Something for the room to reflect. three's own RoomEnvironment is a white
 * studio box, which is why gilding in here came out brown and polished marble
 * came out flat: a metal has no colour of its own, only what is around it, and
 * what was around it was a grey wall.
 *
 * This is the same idea — a few emissive planes rendered once into a cube map
 * — but coloured as this museum actually is: warm sky overhead, a band of
 * daylight at window height, and the floor's own colour bouncing up.
 */
export interface Air {sky:string; horizon:string; ground:string; window:string; windowIntensity?:number}
export function museumEnvironment(air:Air):T.Scene{
  const scene=new T.Scene();
  const lit=(color:string)=>new T.MeshBasicMaterial({color,side:T.BackSide});
  const box=(w:number,h:number,d:number,material:T.Material)=>
    new T.Mesh(new T.BoxGeometry(w,h,d),material);

  // The room: ceiling, walls and floor in their own colours.
  const shell=box(12,9,12,lit(air.horizon));
  shell.position.y=3;
  scene.add(shell);
  const ceiling=new T.Mesh(new T.PlaneGeometry(12,12),
    new T.MeshBasicMaterial({color:air.sky}));
  ceiling.rotation.x=Math.PI/2;ceiling.position.y=7.45;
  scene.add(ceiling);
  const floor=new T.Mesh(new T.PlaneGeometry(12,12),
    new T.MeshBasicMaterial({color:air.ground}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-1.45;
  scene.add(floor);

  // Four openings of daylight at the height a window sits, which is what
  // gives a polished surface its long bright streaks.
  const pane=new T.PlaneGeometry(3.4,3.6);
  const bright=new T.MeshBasicMaterial({color:air.window});
  bright.color.multiplyScalar(air.windowIntensity ?? 1);
  for(let i=0;i<4;i++){
    const w=new T.Mesh(pane,bright);
    const a=i*Math.PI/2+Math.PI/4;
    w.position.set(Math.sin(a)*5.9,3.1,Math.cos(a)*5.9);
    w.lookAt(0,3.1,0);
    scene.add(w);
  }
  return scene;
}

/** Build the cube map, and give back something that can be thrown away. */
export function bakeEnvironment(renderer:T.WebGLRenderer,air:Air){
  const room=museumEnvironment(air);
  const generator=new T.PMREMGenerator(renderer);
  const target=generator.fromScene(room,.035);
  generator.dispose();
  room.traverse(node=>{
    const mesh=node as T.Mesh;
    if(mesh.geometry)mesh.geometry.dispose();
    const material=mesh.material as T.Material|T.Material[]|undefined;
    if(Array.isArray(material))material.forEach(m=>m.dispose());
    else material?.dispose();
  });
  return target;
}
