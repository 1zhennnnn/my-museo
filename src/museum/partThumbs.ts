'use client';
// A small picture of each template object, rendered from its own model in
// the browser: one offscreen renderer, one object at a time, each model file
// fetched once and every picture kept for the rest of the visit.
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {unpack,type Runs} from './TemplateMeshes';
import {templateAssets} from './templateParts';

const size=160;
let renderer:T.WebGLRenderer|null|undefined;
function canvasRenderer(){
  if(renderer!==undefined)return renderer;
  try{
    renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
    renderer.setPixelRatio(1);renderer.setSize(size,size,false);
    renderer.outputColorSpace=T.SRGBColorSpace;
  }catch{renderer=null;}
  return renderer;
}

type Pack=ReturnType<typeof unpack>;
const packs=new Map<string,Promise<Pack>>();
function modelPack(model:string){
  let pack=packs.get(model);
  if(!pack){
    pack=Promise.all([
      new GLTFLoader().loadAsync('/galleries/'+model+'.glb'),
      fetch('/galleries/parts/'+model+'.json').then(r=>r.json() as Promise<Runs>),
    ]).then(([gltf,runs])=>unpack(gltf.scene,runs));
    packs.set(model,pack);
  }
  return pack;
}

// quill-check: allow raw-color — WebGL lights; CSS tokens do not reach the canvas
const lamp={sky:'#fff8eb',ground:'#b7a89c',sun:'#ffffff'};
/** The same soft daylight for every picture. */
function light(scene:T.Scene){
  scene.add(new T.HemisphereLight(lamp.sky,lamp.ground,2.2));
  const sun=new T.DirectionalLight(lamp.sun,1.6);sun.position.set(3,5,4);scene.add(sun);
}

const pictures=new Map<string,Promise<string|null>>();
let queue:Promise<unknown>=Promise.resolve();
/** The object's picture as a data URL, or null when it has no model of its own. */
export function partThumbnail(assetId:string):Promise<string|null>{
  let picture=pictures.get(assetId);
  if(picture)return picture;
  const entry=templateAssets.get(assetId);
  if(!entry||entry.definition.virtual)return Promise.resolve(null);
  if(entry.model==='atelier')return Promise.resolve('/galleries/atelier/'+assetId+'.png');
  // One at a time, so a long list does not stall the page's own 3D view.
  picture=queue.then(async()=>{
    const gl=canvasRenderer();
    if(!gl)return null;
    const chunks=(await modelPack(entry.model)).all.get(assetId);
    if(!chunks?.length)return null;
    const scene=new T.Scene(),{definition:d}=entry;
    light(scene);
    const group=new T.Group();group.position.set(-d.p[0],-d.p[1],-d.p[2]);scene.add(group);
    for(const c of chunks){
      const mesh=new T.Mesh(c.geometry,c.material);
      mesh.matrixAutoUpdate=false;mesh.matrix.copy(c.matrix);group.add(mesh);
    }
    return snapshot(gl,scene,d.size);
  }).catch(()=>null);
  queue=picture;
  pictures.set(assetId,picture);
  return picture;
}

/** Three-quarter view from the front, framed on the object's own box. */
function snapshot(gl:T.WebGLRenderer,scene:T.Scene,box:readonly number[]){
  const r=Math.max(.15,Math.hypot(...box)/2)*1.08;
  const camera=new T.OrthographicCamera(-r,r,r,-r,.01,r*20);
  camera.position.set(r*2.2,r*1.6,r*3);camera.lookAt(0,0,0);
  gl.setClearColor(0x000000,0);gl.render(scene,camera);
  return gl.domElement.toDataURL('image/png');
}

/** A journal card for a sculpture whose catalogue entry has no photograph. */
export function workThumbnail(object:T.Object3D){
  const gl=canvasRenderer();if(!gl)return null;
  const copy=object.clone(true);
  copy.matrixAutoUpdate=true;copy.position.set(0,0,0);copy.quaternion.identity();copy.scale.set(1,1,1);
  const box=new T.Box3().setFromObject(copy);
  if(box.isEmpty())return null;
  copy.position.sub(box.getCenter(new T.Vector3()));
  const scene=new T.Scene();light(scene);scene.add(copy);
  return snapshot(gl,scene,box.getSize(new T.Vector3()).toArray());
}

// The studio's own bench and plinth are drawn in code (StudioFurniture), not
// loaded from a model, so their pictures are built from the same proportions
// and finishes: a linen pad on an oak apron and turned legs; a stone block
// with a brass band.
// quill-check: allow raw-color — WebGL materials matching StudioFurniture
const finish={linen:'#69786d',oak:'#96765b',leg:'#634b39',brass:'#b48a54',stone:'#eee5d7'};
export function furnitureThumbnail(kind:'bench'|'plinth',width:number,depth:number,height:number):Promise<string|null>{
  const key=kind+':'+[width,depth,height].join('x');
  let picture=pictures.get(key);
  if(picture)return picture;
  picture=queue.then(()=>{
    const gl=canvasRenderer();
    if(!gl)return null;
    const scene=new T.Scene(),g=new T.Group();
    light(scene);
    const slab=(w:number,h:number,d:number,y:number,color:string,radius=.02)=>{
      const m=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,Math.min(radius,h*.45)),new T.MeshStandardMaterial({color,roughness:.7}));
      m.position.y=y;g.add(m);
    };
    if(kind==='bench'){
      const pad=Math.min(.13,height*.28),apron=Math.min(.09,height*.17),leg=height-pad-apron,foot=Math.min(width,depth)*.055;
      slab(width,pad,depth,height-pad/2,finish.linen,.05);
      slab(width*.96,apron,depth*.91,leg+apron/2,finish.oak);
      for(const x of [-1,1])for(const z of [-1,1]){
        const m=new T.Mesh(new T.CylinderGeometry(foot*1.45,foot,leg,16),new T.MeshStandardMaterial({color:finish.leg,roughness:.56}));
        m.position.set(x*width*.397,leg/2,z*depth*.32);g.add(m);
      }
    }else{
      const lip=Math.min(.065,height*.13);
      slab(width*.96,lip,depth*.96,lip/2,finish.stone);
      slab(width*.89,lip*.45,depth*.89,lip*1.225,finish.brass,.007);
      slab(width*.92,height-lip*2.45,depth*.92,(height+lip*.45)/2,finish.stone);
      slab(width,lip,depth,height-lip/2,finish.stone);
    }
    g.position.y=-height/2;scene.add(g);
    const url=snapshot(gl,scene,[width,height,depth]);
    g.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose();}});
    return url;
  }).catch(()=>null);
  queue=picture;
  pictures.set(key,picture);
  return picture;
}
