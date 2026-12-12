'use client';
import {Suspense,useEffect,useMemo,useRef,useState,type MutableRefObject} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {StudioFurniture} from './StudioFurniture';
import {BuiltGallery} from './Gallery';
import {GalleryEnvironment} from './Architecture';
import {Registry} from './Registry';
import {getSlots,type Layout} from './exhibition';
import {isFlat,type Catalog,type Work} from './collection';
import {cutawayWalls,hitHanging,lengthOf,plot,slotKey,validPlan,type Blueprint,type Furnishing,type Hanging,type Point} from './freeBuild';
import {centimetres,clearances,defaultWall,newFurniture,sceneInk,type StudioTool,type Surroundings} from './studio';
import {partSlot,asPiece,cutawayParts,editPart,fixedPart,partOrigin,surroundings,templateParts,type PartEdit} from './templateParts';
import {galleryDesign} from './galleryDesign';
import type {Suite} from './building';
import {SceneBoundary} from './SceneBoundary';

type Anchor=Omit<Hanging,'id'>;
type Tool=StudioTool;
export type Hit={point?:[number,number,number];piece?:string;wall?:string;floor?:string;slot?:string;anchor?:Omit<Hanging,'id'>};
export type CameraAction='home'|'closer'|'farther'|'turn';
type ArtDrop=(ids:string[],host:string,anchor?:Anchor,at?:Point,single?:boolean)=>void;
type Props={artDrop:ArtDrop;room:Suite;layout:Layout;catalog:Catalog;work:Work;reserve:boolean;selected:string;corners:Point[];
  tool:Tool;setTool:(t:Tool)=>void;dimensions:boolean;controls:MutableRefObject<((c:CameraAction)=>void)|null>;
  sketch:(p:Point[])=>void;select:(id:string)=>void;commit:(p:Blueprint)=>boolean;commitParts:(parts:PartEdit[])=>boolean;setHint:(hint:string)=>void;onEye:(eye:Point)=>void;
  hang:(h:Omit<Hanging,'id'>,source?:string)=>void;pickSlot:(s:string,assign?:boolean)=>void;placeSculpture:(s:string)=>void};
const startView=new T.Vector3(23,24,27);
const center=new T.Vector3(plot.width/2,.8,plot.depth/2);
const snap=(n:number)=>Math.round(n*4)/4;
const cameraZoom=(w:number,h:number)=>Math.min(w/34,h/26);

/** A label that keeps one size on screen however far the plan is zoomed. */
function Tag({at,text,warn}:{at:[number,number,number];text:string;warn:boolean}){
  const sprite=useRef<T.Sprite>(null);
  const texture=useMemo(()=>{
    const c=document.createElement('canvas');c.width=200;c.height=64;
    const g=c.getContext('2d')!;
    g.fillStyle=warn?sceneInk.warn:sceneInk.ink;g.beginPath();g.roundRect(4,6,192,52,26);g.fill();
    g.fillStyle=sceneInk.paper;g.font='600 30px Raleway, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,100,33);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
  },[text,warn]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  useFrame(({camera})=>{const z=(camera as T.OrthographicCamera).zoom||1;sprite.current?.scale.set(66/z,21/z,1);});
  return <sprite ref={sprite} position={at} renderOrder={11} raycast={()=>{}}>
    <spriteMaterial map={texture} depthTest={false} transparent/></sprite>;
}
/** Live dimension lines from a piece to the walls and pieces around it. */
function Dimensions({plan,piece,around}:{plan:Blueprint;piece:Furnishing;around:Surroundings}){
  const lines=useMemo(()=>clearances(plan,piece,around).filter(c=>c.distance>.04),[plan,piece,around]);
  return <group userData={{preview:true}}>{lines.map((c,i)=>{
    const len=c.distance,mid:[number,number,number]=[(c.from[0]+c.to[0])/2,.06,(c.from[1]+c.to[1])/2];
    const along=Math.atan2(c.from[1]-c.to[1],c.to[0]-c.from[0]),color=c.tight?sceneInk.warn:sceneInk.line;
    return <group key={i}>
      <mesh position={mid} rotation-y={along} renderOrder={10} raycast={()=>{}}><boxGeometry args={[len,.02,.035]}/><meshBasicMaterial color={color} depthTest={false} transparent/></mesh>
      {[c.from,c.to].map((p,k)=><mesh key={k} position={[p[0],.06,p[1]]} rotation-y={along} renderOrder={10} raycast={()=>{}}><boxGeometry args={[.035,.02,.3]}/><meshBasicMaterial color={color} depthTest={false} transparent/></mesh>)}
      <Tag at={[mid[0],.35,mid[2]]} text={centimetres(len)} warn={c.tight}/>
    </group>;
  })}</group>;
}

type InputProps={artDrop?:(ids:string[],hit:Hit,at:Point|null,single:boolean)=>void;zoomFactor?:number;piecePoint?:(id:string)=>Point|undefined;ignore?:(piece:string)=>boolean;plan:Blueprint;tool:Tool;controls:MutableRefObject<((c:CameraAction)=>void)|null>;
  direction:(eye:Point)=>void;onTap:(hit:Hit,p:Point|null)=>void;onDrop:(hit:Hit,p:Point|null,source:Hit)=>void;
  onHover:(p:Point|null,source?:Hit,anchor?:Anchor)=>void;onReady:()=>void};
export function SceneInput(props:InputProps){
  const {gl,camera,size,scene,invalidate}=useThree();
  const current=useRef(props);current.current=props;
  const viewport=useRef(size);viewport.current=size;
  useEffect(()=>{
    const cam=camera as T.OrthographicCamera,el=gl.domElement;
    const orbit=new OrbitControls(cam,el);
    orbit.minPolarAngle=.16;orbit.maxPolarAngle=Math.PI*.465;orbit.enableDamping=false;
    orbit.screenSpacePanning=false;orbit.target.copy(center);
    const baseline=()=>cameraZoom(viewport.current.width,viewport.current.height)*(current.current.zoomFactor??1);
    function home(){cam.position.copy(center).add(startView);orbit.target.copy(center);cam.zoom=baseline();cam.updateProjectionMatrix();orbit.update();invalidate();}
    const update=()=>{
      const delta=cam.position.clone().sub(orbit.target);const len=Math.hypot(delta.x,delta.z)||1;
      current.current.direction([delta.x/len,delta.z/len]);invalidate();
    };
    orbit.addEventListener('change',update);
    orbit.minZoom=baseline()*.42;orbit.maxZoom=baseline()*6;
    home();
    props.controls.current=cmd=>{
      if(cmd==='home'){home();return;}
      if(cmd==='turn')cam.position.sub(orbit.target).applyAxisAngle(new T.Vector3(0,1,0),Math.PI/4).add(orbit.target);
      else cam.zoom=T.MathUtils.clamp(cam.zoom*(cmd==='closer'?1.25:.8),orbit.minZoom,orbit.maxZoom);
      cam.updateProjectionMatrix();orbit.update();invalidate();
    };
    const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),0);
    function aim(e:Pick<PointerEvent,'clientX'|'clientY'>){
      const r=el.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),cam);
    }
    function floorPoint():Point|null{
      const p=ray.ray.intersectPlane(ground,new T.Vector3());
      return p&&p.x>=0&&p.x<=plot.width&&p.z>=0&&p.z<=plot.depth?[p.x,p.z]:null;
    }
    function hit(skip?:string):Hit{
      hits: for(const h of ray.intersectObjects(scene.children,true)){
        const result:Hit={point:h.point.toArray() as [number,number,number]};
        for(let o:T.Object3D|null=h.object;o;o=o.parent){
          const d=o.userData;if(d.preview)continue hits;
          if(d.slot)result.slot=d.slot;
          if(d.furniture)result.piece=d.furniture;
          if(d.floorId)result.floor=d.floorId;
          if(d.wallId||d.buildWall||d.cutWall)result.wall=d.wallId||d.buildWall||d.cutWall;
        }
        // Some objects (a floor, a ceiling) are chosen from the list, never by a click.
        if(result.piece&&current.current.ignore?.(result.piece))delete result.piece;
        if(skip&&result.slot===skip)continue;
        const w=current.current.plan.walls.find(w=>w.id===h.object.userData.wallId);
        if(w&&h.face&&Math.abs(h.face.normal.z)>.9){
          const {wall,at,height,side}=hitHanging(w,[h.point.x,h.point.z],h.point.y,h.face.normal.z>0?1:-1,'');
          result.anchor={wall,at,height,side};
        }
        if(result.wall||result.piece||result.floor||result.slot)return result;
      }
      return {};
    }
    let press:{id:number;x:number;y:number;source:Hit;offset:Point;drag:boolean;locked:boolean}|null=null;
    function clear(){press=null;orbit.enabled=true;current.current.onHover(null);}
    function down(e:PointerEvent){
      if(press){clear();return;}
      if(e.button!==0||!e.isPrimary||e.shiftKey||e.ctrlKey||e.metaKey)return;
      aim(e);const source=hit(),p=floorPoint(),origin=(source.piece&&current.current.piecePoint?.(source.piece))||current.current.plan.objects.find(o=>o.id===source.piece)?.p;
      const movableSlot=source.slot&&current.current.plan.hangings.some(h=>source.slot!.endsWith('.'+h.id));
      const locked=current.current.tool==='select'&&!!(origin||movableSlot);
      press={id:e.pointerId,x:e.clientX,y:e.clientY,source,drag:false,locked,offset:p&&origin?[origin[0]-p[0],origin[1]-p[1]]:[0,0]};
      if(locked){orbit.enabled=false;el.setPointerCapture(e.pointerId);}
    }
    function position():Point|null{
      const p=floorPoint();if(!p)return null;
      return [snap(p[0]+(press?.offset[0]??0)),snap(p[1]+(press?.offset[1]??0))];
    }
    function move(e:PointerEvent){
      if(press&&press.id!==e.pointerId)return;
      if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>4)press.drag=true;
      if(press&&!press.locked)return;
      if(!press&&current.current.tool!=='bench'&&current.current.tool!=='plinth'&&current.current.tool!=='wall')return;
      aim(e);
      const source=press?.source;
      const anchor=source?.slot?hit(source.slot).anchor:undefined;
      current.current.onHover(position(),source,anchor);
    }
    function up(e:PointerEvent){
      if(!press||press.id!==e.pointerId)return;
      aim(e);const p=position(),{source,locked,drag}=press;
      if(!drag)current.current.onTap(hit(),p);
      else if(locked)current.current.onDrop(hit(source.slot),p,source);
      clear();
    }
    function leave(){if(!press)current.current.onHover(null);}
    const cancel=(e:PointerEvent)=>{if(press?.id===e.pointerId)clear();};
    function over(e:DragEvent){if(current.current.artDrop&&e.dataTransfer?.types.includes('application/x-museo-exhibits'))e.preventDefault();}
    function dropArt(e:DragEvent){
      if(!current.current.artDrop||!e.dataTransfer?.types.includes('application/x-museo-exhibits'))return;
      e.preventDefault();aim(e);
      let ids:unknown;try{ids=JSON.parse(e.dataTransfer.getData('application/x-museo-exhibits'));}catch{return;}
      // One work from the collection list hangs on its own; a set builds a display group.
      if(Array.isArray(ids)&&ids.every(id=>typeof id==='string'))current.current.artDrop(ids,hit(),floorPoint(),e.dataTransfer.types.includes('application/x-museo-single'));
    }
    el.addEventListener('dragover',over);el.addEventListener('drop',dropArt);
    el.addEventListener('pointerdown',down,true);el.addEventListener('pointermove',move,true);
    el.addEventListener('pointerup',up,true);el.addEventListener('pointercancel',cancel);el.addEventListener('lostpointercapture',cancel);
    el.addEventListener('pointerleave',leave);window.addEventListener('blur',clear);
    current.current.onReady();
    return ()=>{
      el.removeEventListener('dragover',over);el.removeEventListener('drop',dropArt);
      el.removeEventListener('pointerdown',down,true);el.removeEventListener('pointermove',move,true);
      el.removeEventListener('pointerup',up,true);el.removeEventListener('pointercancel',cancel);el.removeEventListener('lostpointercapture',cancel);
      el.removeEventListener('pointerleave',leave);window.removeEventListener('blur',clear);
      props.controls.current=null;orbit.removeEventListener('change',update);orbit.dispose();
    };
  },[gl,camera,scene,invalidate,props.controls]);
  const previousSize=useRef(size);
  useEffect(()=>{
    const cam=camera as T.OrthographicCamera,last=previousSize.current;
    if(last.width&&last.height)cam.zoom*=cameraZoom(size.width,size.height)/cameraZoom(last.width,last.height);
    previousSize.current=size;cam.updateProjectionMatrix();invalidate();
  },[size,camera,invalidate]);
  return null;
}

export default function SpatialStudio(p:Props){
  const plan=p.room.blueprint!;
  const tool=p.tool;
  const [preview,setPreview]=useState<{at:Point;piece?:string;slot?:string;anchor?:Anchor}|null>(null);
  const [eye,setEye]=useState<Point>([.65,.76]);
  const [ready,setReady]=useState(false),[failed,setFailed]=useState(false);
  useEffect(()=>{setPreview(null);},[tool]);
  const onEye=p.onEye;
  useEffect(()=>{onEye(eye);},[eye,onEye]);
  useEffect(()=>{
    function escape(e:KeyboardEvent){
      if(e.key!=='Escape'||(e.target instanceof Element&&e.target.closest('input,textarea,select,[role="dialog"]')))return;
      p.sketch([]);p.setTool('select');
    }
    window.addEventListener('keydown',escape);return ()=>window.removeEventListener('keydown',escape);
  });
  const moving=plan.objects.find(o=>o.id===preview?.piece);
  // The room's template objects: its starting furniture and whatever was added.
  const parts=useMemo(()=>templateParts(p.room),[p.room]);
  const partById=useMemo(()=>new Map(parts.map(v=>[v.id,v])),[parts]);
  const movingPart=preview?.piece?partById.get(preview.piece):undefined;
  const displayedRoom=useMemo(()=>{
    if(!preview)return p.room;
    if(moving)return {...p.room,blueprint:{...plan,objects:plan.objects.map(o=>o.id===moving.id?{...o,p:preview.at}:o)}};
    if(movingPart)return {...p.room,arrangement:editPart(p.room,movingPart,{p:[preview.at[0]-partOrigin[0],movingPart.p[1],preview.at[1]-partOrigin[1]]})};
    if(preview.slot&&preview.anchor){
      const anchor=preview.anchor;
      const next={...plan,hangings:plan.hangings.map(h=>slotKey(p.room.id,h.id)===preview.slot?{...h,...anchor,id:h.id}:h)};
      if(validPlan(next))return {...p.room,blueprint:next};
    }
    return p.room;
  },[p.room,plan,moving,movingPart,preview]);
  const displayRooms=useMemo(()=>displayedRoom===p.room?p.layout.rooms:p.layout.rooms.map(r=>r.id===p.room.id?displayedRoom:r),[p.layout.rooms,displayedRoom,p.room]);
  const registry=useMemo(()=>({collection:p.catalog,slots:getSlots(displayRooms,p.layout.placements)}),[p.catalog,displayRooms,p.layout.placements]);
  const cut=useMemo(()=>cutawayWalls(plan,eye),[plan,eye]);
  // Template objects get the same dollhouse cut, measured against the template's own room.
  const shownParts=useMemo(()=>{
    const box=p.room.template?galleryDesign(p.room.template):{width:plot.width,depth:plot.depth};
    return cutawayParts(templateParts(displayedRoom),{width:box.width,depth:box.depth,height:p.room.design.height},eye,p.selected);
  },[displayedRoom,p.room.template,p.room.design.height,eye,p.selected]);
  function tap(h:Hit,at:Point|null){
    p.setHint('');
    if(tool==='art'){
      const host=shownParts.find(part=>part.id===h.piece);
      const display=h.slot??(host&&partSlot(p.room.id,host))??(h.piece?slotKey(p.room.id,h.piece):'');
      if(!p.reserve&&registry.slots[display]?.displaySize){p.placeSculpture(display);return;}
      if(!p.reserve&&!isFlat(p.work)){
        if(h.piece&&plan.objects.find(o=>o.id===h.piece)?.kind==='plinth')p.placeSculpture(slotKey(p.room.id,h.piece));
        else p.setHint('點選展台表面即可放上這件作品。');
      }else if(h.anchor)p.hang(h.anchor);
      else if(h.slot)p.pickSlot(h.slot,true);
      else p.setHint('請點展牆的垂直表面。');
      return;
    }
    if(tool!=='bench'&&tool!=='plinth'&&tool!=='wall'){
      if(h.piece&&h.slot&&registry.slots[h.slot]?.displaySize)p.select(h.piece);
      else if(h.slot)p.pickSlot(h.slot);else p.select(h.piece??h.wall??h.floor??'');
      return;
    }
    if(!at){p.setHint('請在展間地板範圍內點選位置。');return;}
    if(tool==='wall'){
      if(!p.corners.length){p.sketch([at]);return;}
      const w={id:crypto.randomUUID(),a:p.corners[0],b:at,height:3.5,thickness:.2,color:defaultWall};
      if(p.commit({...plan,walls:[...plan.walls,w]})){p.setTool('select');p.select(w.id);}
      return;
    }
    const o=newFurniture(tool,at,crypto.randomUUID());
    if(p.commit({...plan,objects:[...plan.objects,o]})){p.setTool('select');p.select(o.id);}
  }
  function drop(hit:Hit,at:Point|null,source:Hit){
    const part=source.piece?partById.get(source.piece):undefined;
    if(part&&at){if(p.commitParts(editPart(p.room,part,{p:[at[0]-partOrigin[0],part.p[1],at[1]-partOrigin[1]]})))p.select(part.id);return;}
    const o=plan.objects.find(o=>o.id===source.piece);
    if(o&&at){if(p.commit({...plan,objects:plan.objects.map(v=>v.id===o.id?{...v,p:at}:v)}))p.select(o.id);return;}
    if(source.slot&&hit.anchor){p.hang(hit.anchor,source.slot);return;}
    p.setHint(source.slot?'請把畫作拖到另一處展牆上。':'請將家具放在展間地板上。');
  }
  const lineFrom=tool==='wall'?p.corners[0]:undefined;
  const marker=preview?.at;
  // The piece whose distances are shown: the one being dragged, the one about
  // to be placed, or else the one selected.
  const measured=useMemo(()=>{
    if(!p.dimensions)return null;
    const around=(skip:string):Surroundings=>surroundings(parts,skip);
    if(moving&&marker)return {plan:{...plan,objects:plan.objects.map(o=>o.id===moving.id?{...o,p:marker}:o)},piece:{...moving,p:marker},around:around('')};
    if(movingPart&&marker)return {plan,piece:asPiece(movingPart,marker),around:around(movingPart.id)};
    if(marker&&(tool==='bench'||tool==='plinth')){const piece=newFurniture(tool,marker,'preview');return {plan,piece,around:around('')};}
    const chosen=plan.objects.find(o=>o.id===p.selected);
    if(chosen)return {plan,piece:chosen,around:around('')};
    const part=partById.get(p.selected);
    return part&&!fixedPart(part)?{plan,piece:asPiece(part),around:around(part.id)}:null;
  },[p.dimensions,moving,movingPart,marker,tool,plan,p.selected,parts,partById]);
  return <div aria-label="3D 佈置畫布" className="absolute inset-0 touch-none" style={{cursor:tool==='select'?'grab':'crosshair'}}>
    <SceneBoundary onError={()=>setFailed(true)}><Canvas orthographic shadows frameloop="demand" dpr={[1,1.6]} camera={{position:[35,25,36],near:.1,far:180}} gl={{antialias:true,alpha:false}}
      // While developing, the same handle the visit's canvas gives (window.museo), so a
      // scripted check can find where a work sits on screen. Absent from production.
      onCreated={({gl,scene,camera})=>{if(process.env.NODE_ENV!=='production')(window as unknown as {museoStudio?:unknown}).museoStudio={gl,scene,camera};}}
      fallback={<span>此瀏覽器無法顯示 3D，可切換到 2D 平面。</span>}>
      <color attach="background" args={[sceneInk.clear]}/>
      <Suspense fallback={null}><Registry.Provider value={registry}>
        <GalleryEnvironment/>
        <mesh receiveShadow rotation-x={-Math.PI/2} position={[12,-.2,9]} raycast={()=>{}}><planeGeometry args={[180,180]}/><shadowMaterial transparent opacity={.18}/></mesh>
        <group position={[-p.room.minX,-p.room.base,-p.room.minZ]}>
          <BuiltGallery room={displayedRoom} layout={p.layout} editing selectedPiece={moving?.id??movingPart?.id??p.selected} cutaway={cut} parts={shownParts}/>
        </group>
        {marker&&(tool==='bench'||tool==='plinth')&&<group userData={{preview:true}}>
          <StudioFurniture piece={newFurniture(tool,marker,'preview')} selected/>
        </group>}
        {measured&&<Dimensions plan={measured.plan} piece={measured.piece} around={measured.around}/>}
        {lineFrom&&<mesh position={[lineFrom[0],.16,lineFrom[1]]} raycast={()=>{}}><sphereGeometry args={[.17,12,8]}/><meshBasicMaterial color={sceneInk.sketch}/></mesh>}
        {lineFrom&&marker&&<mesh position={[(lineFrom[0]+marker[0])/2,.13,(lineFrom[1]+marker[1])/2]} rotation-y={Math.atan2(lineFrom[1]-marker[1],marker[0]-lineFrom[0])} raycast={()=>{}}>
          <boxGeometry args={[lengthOf(lineFrom,marker),.18,.16]}/><meshBasicMaterial color={sceneInk.sketch}/>
        </mesh>}
        {lineFrom&&marker&&p.dimensions&&<Tag at={[(lineFrom[0]+marker[0])/2,.6,(lineFrom[1]+marker[1])/2]} text={lengthOf(lineFrom,marker).toFixed(2)+' m'} warn={false}/>}
        <SceneInput artDrop={(ids,h,at,single)=>{
          const part=h.piece&&partById.get(h.piece);
          let host=h.slot||(part?partSlot(p.room.id,part):undefined)||(h.piece&&plan.objects.some(o=>o.id===h.piece&&o.kind==='plinth')?slotKey(p.room.id,h.piece):'');
          if(!host&&!h.anchor&&part&&h.point&&part.definition.category==='建築'&&part.definition.edges?.length){
            const [px,,pz]=h.point;
            const positions=Object.entries(registry.slots).filter(([,s])=>s.roomId===p.room.id&&s.kind==='wall'&&!s.group).map(([id,s])=>{
              const dx=p.room.minX+px-s.center[0],dz=p.room.minZ+pz-s.center[2];
              return {id,depth:Math.abs(dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw)),distance:Math.hypot(dx,dz)};
            }).filter(s=>s.depth<.65&&s.distance<4).sort((a,b)=>a.distance-b.distance);
            host=positions[0]?.id??'';
          }
          if(!host&&!h.anchor&&part){p.setHint('請拖到展牆畫位、展台、玻璃櫃或空地。');return;}
          p.artDrop(ids,host,h.anchor,at??undefined,single);
        }} plan={plan} tool={tool} controls={p.controls}
          piecePoint={id=>{const v=partById.get(id);return v&&!fixedPart(v)?[partOrigin[0]+v.p[0],partOrigin[1]+v.p[2]]:undefined;}}
          ignore={id=>{const v=partById.get(id);return !!v&&fixedPart(v);}} direction={next=>setEye(old=>Math.abs(old[0]-next[0])+Math.abs(old[1]-next[1])<.015?old:next)}
          onReady={()=>setReady(true)} onTap={tap} onDrop={drop} onHover={(at,source,anchor)=>setPreview(at?{at,piece:source?.piece,slot:source?.slot,anchor}:null)}/>
      </Registry.Provider></Suspense>
    </Canvas></SceneBoundary>
    {(!ready||failed)&&<div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">{failed?'3D 無法開啟，可切換至 2D 平面。':'正在載入展間…'}</div>}
  </div>;
}
