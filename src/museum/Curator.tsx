'use client';
import {editPart,partCounts,partOutline,templateParts,validArrangement,type PartEdit} from './templateParts';
import {ObjectLibrary,PartInspector} from './ObjectPanels';
import {PresentationEditor,floorHost} from './PresentationEditor';
import WorkLibrary from './WorkLibrary';
import {Collapsible,CollapsibleContent,CollapsibleTrigger} from '@/components/ui/collapsible';
import {MediaEditor} from './WorkMedia';
import {arrangeCells,cellSlot,validPresentations,type Presentation} from './presentations';
import {BuildStudio} from './BuildStudio';
import type {UploadedTrack} from './music';
import {MusicSettings} from './RoomMusic';
import {removePlanItem,slotKey,validPlan,wallViews,type Blueprint,type FloorPatch,type Hanging,type Point} from './freeBuild';
import {planOnly,planSvg,roomSummary,type StudioTool} from './studio';
import {FinishSwatches,PaintSwatches,StudioInspector} from './StudioInspector';
import {Minimap} from './Minimap';
import type {CameraAction} from './SpatialStudio';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {AddToMuseum} from './AddToMuseum';
import {CurateDialog} from './CurateDialog';
import Icon from './Icon';
import {Button} from '@/components/ui/button';
import {Icon as QIcon} from '@/components/ui/icon';
import {Item,ItemActions,ItemContent,ItemDescription,ItemGroup,ItemMedia,ItemTitle} from '@/components/ui/item';
import {Field,FieldDescription,FieldGroup,FieldLabel} from '@/components/ui/field';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Slider} from '@/components/ui/slider';
import {Checkbox} from '@/components/ui/checkbox';
import {Textarea} from '@/components/ui/textarea';
import {ToggleGroup,ToggleGroupItem} from '@/components/ui/toggle-group';
import {Toggle} from '@/components/ui/toggle';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {Separator} from '@/components/ui/separator';
import {Alert,AlertAction,AlertDescription} from '@/components/ui/alert';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle,AlertDialogTrigger} from '@/components/ui/alert-dialog';
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle,DialogTrigger} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import SiteHeader from './SiteHeader';
import WorkEditor from './WorkEditor';
import { isFlat, type WorkId } from './collection';
import { setDisplayModel, compatible, makeStop, paintingWidth, place, getSlots, withPlacements, withoutRoom, worksShown, renamedRoom, roomNameMax,
  type Frame, type Layout, type Placement, type SlotId, type Snapshot } from './exhibition';
import { destinations,suites, type Destination } from './building';
import type { Jump, Movement } from './Viewer';
import { SceneBoundary } from './SceneBoundary';

const SpatialStudio=dynamic(()=>import('./SpatialStudio'),{ssr:false});
const Viewer = dynamic(()=>import('./Viewer'),{ssr:false});
const ignore = () => {};
const frames: Record<Frame,string> = {wood:'木框', dark:'深色框', none:'無框'};
const floating='rounded-lg bg-popover text-popover-foreground shadow ring-1 ring-foreground/10';
type Tab='structure'|'objects'|'materials'|'displays';
const structureTools:[StudioTool,string,string,ReactNode][]=[
  ['select','選取','點選或拖動牆、地板與家具',<Icon key="i" name="guide"/>],
  ['room','矩形房間','點兩個對角，自動補外牆與天花板',<Icon key="i" name="expand"/>],
  ['wall','隔牆','點起點與終點，畫一道展牆',<Icon key="i" name="map"/>],
  ['floor','鋪地','依序點出地板輪廓',<QIcon key="i" name="space_dashboard"/>],
  ['entry','入口','決定觀眾從哪裡進場',<Icon key="i" name="pin"/>],
];

function Stat({label,value}:{label:string;value:string}){
  return <div className="flex flex-col gap-0.5"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="m-0 font-heading text-lg tabular-nums">{value}</dd></div>;
}
function Eyebrow({children}:{children:ReactNode}){
  return <span className="text-xs uppercase tracking-eyebrow text-muted-foreground">{children}</span>;
}

export default function Curator({initial,initialMusic}:{initial:Snapshot;initialMusic:UploadedTrack[]}) {
  const [musicLibrary,setMusicLibrary]=useState(initialMusic);
  const [saved,setSaved] = useState(initial);
  const [draft,setDraft] = useState(initial.layout);
  const [collection,setCollection]=useState(initial.collection);
  const slots=useMemo(()=>getSlots(draft.rooms,draft.placements),[draft.rooms,draft.placements]);
  const slotIds=Object.keys(slots);
  const [selected,setSelected] = useState<WorkId>('seurat');
  const [focus,setFocus] = useState(false);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');
  const [conflict,setConflict] = useState(false);
  const [sceneError,setSceneError] = useState(false);
  const [ready,setReady] = useState(false);
  const pad = useRef(new Set<Movement>());
  // The galleries are detached spaces hundreds of metres apart, so the preview
  // needs a way between them: without it the studio could only ever edit the
  // one room it happened to open in.
  const [jump,setJump] = useState<Jump|null>(null);
  const [visiting,setVisiting] = useState<string|null>(null);
  const rooms = useMemo(()=>destinations(draft.rooms).filter(d=>d.id!=='hall'),[draft.rooms]);
  const here = visiting ?? rooms.find(d=>d.ready!==false)?.id ?? null;
  const [mode,setMode]=useState<'studio'|'hang'|'plan'|'walk'>('studio');
  const [reserve,setReserve]=useState(false),[picked,setPicked]=useState(''),[wallNote,wallMessage]=useState('');
  const [planId,setPlanId]=useState(''),[selectedSlot,setSelectedSlot]=useState('');
  const [corners,setCorners]=useState<Point[]>([]),[undoneCorners,setUndoneCorners]=useState<Point[]>([]);
  // A committed wall leaves one endpoint ready for drawing the next segment.
  const [continuingWall,setContinuingWall]=useState(false);
  function sketch(points:Point[],continuing=false){
    setCorners(points);setUndoneCorners([]);setContinuingWall(continuing);
  }
  // What the right-hand panel shows: the one structural piece selected, else
  // the work last chosen, else the room as a whole.
  const [workFocus,setWorkFocus]=useState(false);
  const [tool,setTool]=useState<StudioTool>('select'),[hint,setHint]=useState('');
  const [dimensions,setDimensions]=useState(true),[snap,setSnap]=useState(true);
  const [eye,setEye]=useState<Point>();
  const [displayTarget,setDisplayTarget]=useState('');
  const [groupOpen,setGroupOpen]=useState(false);
  const [tab,setTab]=useState<Tab>('structure');
  const [leftOpen,setLeftOpen]=useState(true),[rightOpen,setRightOpen]=useState(true);
  const camera=useRef<((c:CameraAction)=>void)|null>(null);
  function selectPiece(id:string){setPlanId(id);setSelectedSlot('');setPicked('');}
  function selectWork(id:string){selectPiece('');setSelected(id);setReserve(false);setPicked('');setFocus(false);wallMessage('');setWorkFocus(true);}
  function visit(room:Destination){
    setDisplayTarget('');
    selectPiece('');sketch([]);setReserve(false);
    setPicked('');wallMessage('');
    setJump(j=>({at:room.at,yaw:room.yaw,n:(j?.n??0)+1}));
    setVisiting(room.id);setFocus(false);setWorkFocus(false);setTool('select');setHint('');
  }
  const hereRoom = draft.rooms.find(r=>r.id===here);
  const studioRoom=useMemo(()=>suites(draft.rooms).find(r=>r.id===here&&!r.placeholder),[draft.rooms,here]);
  const spatial=mode==='studio'&&!!studioRoom;
  const views=useMemo(()=>{
    const plan=hereRoom?.blueprint;
    return plan?plan.walls.flatMap((w,i)=>wallViews(plan,w).map(v=>({...v,key:w.id+':'+v.side,label:`展牆 ${i+1} · ${v.side===1?'正面':'背面'}`}))):[];
  },[hereRoom]);
  const [confirming,setConfirming] = useState(false);
  const hereShown = hereRoom ? worksShown(draft,collection,hereRoom).length : 0;
  const [renaming,setRenaming] = useState(false);
  const [newName,setNewName] = useState('');
  const renamed = hereRoom ? renamedRoom(draft,hereRoom.id,newName) : null;
  /** Give a gallery a new name in the draft; its walls and arch follow. */
  function rename() {
    if(!hereRoom||!renamed)return;
    const name=newName.trim();
    setRenaming(false);
    if(name===hereRoom.name)return;
    change(renamed);
    setMessage('「'+hereRoom.name+'」已改名為「'+name+'」。按「儲存配置」後才會生效。');
  }
  /** Take a gallery out of the draft. Nothing is lost until the draft is saved. */
  function remove(id:string) {
    const room=draft.rooms.find(r=>r.id===id);
    if(!room)return;
    const taken=worksShown(draft,collection,room).length;
    const next=withoutRoom(draft,id);
    change(next);
    const remaining=destinations(next.rooms);
    const elsewhere=remaining.find(d=>d.id!=='hall'&&d.ready!==false);
    visit(elsewhere??remaining[0]);
    if(!elsewhere)setVisiting(null);
    setMessage('「'+room.name+'」已從草稿刪除'+(taken?'，展出的 '+taken+' 件作品已撤回收藏庫':'')+'。按「儲存配置」後才會生效。');
  }
  const dirty = JSON.stringify(saved.layout) !== JSON.stringify(draft);
  const item = draft.placements.find(p=>p.work===selected);
  const work = collection[selected];
  const isPainting = isFlat(work);
  const onWall=!!item&&slots[item.slot]?.kind==='wall';
  const activeStop = focus && item ? slots[item.slot] : null;
  const cameraStop = useRef<ReturnType<typeof makeStop>|null>(null);
  if (activeStop && item) {
    if (cameraStop.current?.target !== activeStop.center)
      cameraStop.current = makeStop(item,slots);
  } else cameraStop.current = null;

  useEffect(()=>{
    if (!dirty) return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);

  const history=useRef<Layout[]>([]), redo=useRef<Layout[]>([]);
  const preview=useRef<HTMLDivElement>(null);
  function restore(back:boolean){
    if((mode==='plan'||spatial)&&back&&corners.length&&!continuingWall){
      setUndoneCorners([...undoneCorners,corners[corners.length-1]]);setCorners(corners.slice(0,-1));return;
    }
    if((mode==='plan'||spatial)&&!back&&undoneCorners.length){
      setCorners([...corners,undoneCorners[undoneCorners.length-1]]);setUndoneCorners(undoneCorners.slice(0,-1));return;
    }
    const from=back?history.current:redo.current,to=back?redo.current:history.current;
    const next=from.pop();
    if(!next)return;
    to.push(draft);setDraft(next);setFocus(false);setMessage('');
    const room=destinations(next.rooms).find(d=>d.id===here)??destinations(next.rooms).find(d=>d.id!=='hall'&&d.ready!==false);
    sketch([]);selectPiece('');wallMessage('');
    if(room&&room.id!==here)visit(room);else if(!room)setVisiting(null);
  }
  function editPlan(blueprint:Blueprint,slot?:string,workId=selected){
    if(!hereRoom)return;
    const rooms=draft.rooms.map(r=>r.id===hereRoom.id?{...r,blueprint}:r);
    const available=getSlots(rooms,draft.placements);
    let kept=draft.placements.filter(p=>Object.hasOwn(available,p.slot));
    if(slot){
      if(kept.some(p=>p.slot===slot&&p.work!==workId)){setMessage('此展位已有作品。');return;}
      const displayed=draft.placements.find(p=>p.work===workId);
      kept=[...kept.filter(p=>p.work!==workId),{...(displayed??place(workId,slot)),slot}];
    }
    change(withPlacements({...draft,rooms},kept));setFocus(false);
  }
  function pickWall(roomId:string,target:Omit<Hanging,'id'>,source?:string,work?:WorkId){
    const plan=hereRoom?.blueprint;
    if(!hereRoom||roomId!==hereRoom.id||!plan)return;
    const moved=source?draft.placements.find(p=>p.slot===source):undefined;
    const workId=source?moved?.work:work??(reserve?undefined:selected);
    if(workId&&!isFlat(collection[workId])){wallMessage('請選一幅平面作品，或選「新增空畫位」。');return;}
    const previous=source??(reserve?picked:draft.placements.find(p=>p.work===workId)?.slot);
    const h=plan.hangings.find(h=>slotKey(roomId,h.id)===previous);
    const next={...target,id:h?.id??crypto.randomUUID()};
    const blueprint={...plan,hangings:[...plan.hangings.filter(v=>v.id!==next.id),next]};
    if(!validPlan(blueprint)){wallMessage('請點牆面內側，並和門洞、牆角或地面留一點距離。');return;}
    const slot=slotKey(roomId,next.id);
    editPlan(blueprint,workId?slot:undefined,workId);
    selectPiece(workId?'':next.id);if(workId){setSelected(workId);setSelectedSlot(slot);setWorkFocus(true);}
    setPicked('');wallMessage(workId?'已掛上「'+collection[workId].title+'」，可直接拖動畫作調整位置。':h?'已移動畫位。':'已新增空畫位，可繼續點牆新增。');
  }
  function pickAnchor(slot:string){
    if(!hereRoom?.blueprint)return;
    const placed=draft.placements.find(p=>p.slot===slot);
    if(placed){selectWork(placed.work);setSelectedSlot(slot);wallMessage('已選「'+collection[placed.work].title+'」。');return;}
    const anchor=hereRoom.blueprint.hangings.find(h=>slotKey(hereRoom.id,h.id)===slot);
    if(!anchor){assign(slot);return;}
    if(reserve){selectPiece(anchor.id);setPicked(slot);wallMessage('已選空畫位，點新的位置移動，或刪除此畫位。');return;}
    if(!isPainting){wallMessage('請先選擇一幅平面作品。');return;}
    editPlan(hereRoom.blueprint,slot);selectPiece('');setSelectedSlot(slot);wallMessage('已將「'+work.title+'」放入畫位。');
  }
  function change(next:Layout) {
    const used=new Set(next.placements.map(p=>p.slot));
    next={...next,rooms:next.rooms.map(r=>!r.presentations?.length?r:{...r,presentations:r.presentations.flatMap(g=>{
      const cells=g.cells.filter(c=>used.has(cellSlot(r.id,g.id,c.id)));
      return cells.length?[{...g,cells}]:[];
    })})};
    if(JSON.stringify(next)===JSON.stringify(draft))return;
    history.current=[...history.current.slice(-49),draft];redo.current=[];
    setDraft(next);
    if (!conflict) setMessage('');
  }
  function openDisplay(id:string){setTab('displays');setLeftOpen(true);setDisplayTarget(id);setGroupOpen(true);}
  function applyGroup(group:Presentation,ids:string[],source=draft){
    const room=source.rooms.find(r=>r.id===hereRoom?.id);
    if(!room||!validPresentations([group])){setHint('請檢查展組尺寸與位置。');return;}
    const groups=(room.presentations??[]).filter(g=>g.id!==group.id&&(!group.host||g.host!==group.host));
    const replaced=(room.presentations??[]).filter(g=>!groups.includes(g));
    const occupied=new Set(replaced.flatMap(g=>g.cells.map(c=>cellSlot(room.id,g.id,c.id))));
    let rooms=source.rooms.map(r=>r.id===room.id?{...r,presentations:[...groups,group]}:r);
    if(group.host&&slots[group.host]?.displayAsset)rooms=setDisplayModel(rooms,group.host,null);
    const kept=source.placements.filter(p=>!occupied.has(p.slot)&&p.slot!==group.host&&!ids.includes(p.work));
    const wall=group.host&&getSlots(rooms)[group.host]?.kind==='wall';
    const next=group.cells.map((c,i)=>{
      const id=ids[i],slot=cellSlot(room.id,group.id,c.id),previous=source.placements.find(p=>p.work===id);
      return previous?{...previous,slot,angle:wall?Math.max(-12,Math.min(12,previous.angle)):previous.angle}:place(id,slot);
    });
    change(withPlacements({...source,rooms},[...kept,...next]));openDisplay(group.id);setHint('');
  }
  /**
   * One work dragged from the collection onto the 3D room: it goes there. An
   * empty position takes it; a taken one swaps (the work that hung there goes
   * back to the collection); a bare stretch of wall gets a new picture
   * position; a display group or the floor take it into their group.
   */
  function hangOne(id:WorkId,host:string,anchor?:Omit<Hanging,'id'>,at?:Point){
    const w=collection[id];if(!w||!hereRoom)return;
    const group=hereRoom.presentations?.find(g=>(!!host&&g.host===host)||g.id===slots[host]?.group);
    if(group||(!host&&!anchor)){dropSeries([id],host,anchor,at);return;}
    if(!host&&anchor){
      if(!isFlat(w)){setHint('立體作品請拖到展台、展櫃或地面。');return;}
      pickWall(hereRoom.id,anchor,undefined,id);return;
    }
    if(!compatible(id,host,collection,slots)){setHint(isFlat(w)?'平面作品請拖到牆面或畫位。':'立體作品請拖到展台、展櫃或地面。');return;}
    if(slots[host].displaySize){exhibit(host,'work:'+id);selectWork(id);setSelectedSlot(host);setHint('已展出「'+w.title+'」。');return;}
    const occupant=draft.placements.find(p=>p.slot===host);
    if(occupant?.work===id)return;
    const previous=draft.placements.find(p=>p.work===id);
    const wall=slots[host].kind==='wall';
    const next=previous?{...previous,slot:host,angle:wall?Math.max(-12,Math.min(12,previous.angle)):previous.angle}:place(id,host);
    change(withPlacements(draft,[...draft.placements.filter(p=>p.slot!==host&&p.work!==id),next]));
    selectWork(id);setSelectedSlot(host);
    setHint(occupant?'已把「'+collection[occupant.work].title+'」換成「'+w.title+'」，原作品回到收藏。':'已展出「'+w.title+'」，可在右側調整大小、畫框與角度。');
  }
  function dropSeries(incoming:string[],host:string,anchor?:Omit<Hanging,'id'>,at?:Point){
    if(!hereRoom?.blueprint||!incoming.length||incoming.some(id=>!Object.hasOwn(collection,id)))return;
    let source=draft;
    const existing=hereRoom.presentations?.find(g=>(!!host&&g.host===host)||g.id===slots[host]?.group);
    if(existing)host=existing.host;
    if(!host&&anchor){
      const id=crypto.randomUUID(),blueprint={...hereRoom.blueprint,hangings:[...hereRoom.blueprint.hangings,{...anchor,id}]};
      if(!validPlan(blueprint)){setHint('這面牆的剩餘空間不足。');return;}
      host=slotKey(hereRoom.id,id);source={...draft,rooms:draft.rooms.map(r=>r.id===hereRoom.id?{...r,blueprint}:r)};
    }
    const onWall=!!anchor||slots[host]?.kind==='wall';
    if(onWall&&incoming.some(id=>!isFlat(collection[id]))){setHint('立體作品可放在展櫃、展台或地面。');return;}
    if(host&&!onWall&&!slots[host]?.displaySize){setHint('請選擇展牆、展櫃或地面。');return;}
    const previous=existing?existing.cells.flatMap(c=>draft.placements.filter(p=>p.slot===cellSlot(hereRoom.id,existing.id,c.id)).map(p=>p.work)):
      draft.placements.filter(p=>p.slot===host).map(p=>p.work);
    const ids=[...new Set([...previous,...incoming])];
    if(ids.length>24){setHint('每組最多可陳列 24 件作品。');return;}
    const floor=existing?.floor??(!host&&at?{x:at[0],z:at[1],width:3,depth:2,yaw:0}:undefined);
    if(!host&&!floor)return;
    applyGroup({...existing,id:existing?.id??crypto.randomUUID(),host,floor,name:existing?.name??(onWall?'系列掛畫':host?'櫃內陳列':'落地裝置'),
      layout:'grid',cells:arrangeCells(ids,'grid',.12)},ids,source);
  }
  function removeGroup(g:Presentation){
    if(!hereRoom)return;
    const keys=new Set(g.cells.map(c=>cellSlot(hereRoom.id,g.id,c.id)));
    const rooms=draft.rooms.map(r=>r.id===hereRoom.id?{...r,presentations:r.presentations?.filter(group=>group.id!==g.id)}:r);
    change(withPlacements({...draft,rooms},draft.placements.filter(p=>!keys.has(p.slot))));openDisplay(g.host||floorHost);
  }
  function exhibit(slot:string,value:string){
    if(slots[slot].group){if(value.startsWith('work:')){const work=value.slice(5);change(withPlacements(draft,[...draft.placements.filter(p=>p.slot!==slot&&p.work!==work),place(work,slot)]));}return;}
    const group=hereRoom?.presentations?.find(g=>g.host===slot);
    if(group){openDisplay(group.id);return;}
    const model=value.startsWith('model:')?value.slice(6):slots[slot].authoredDisplay&&value!=='template'?null:undefined;
    const workId=value.startsWith('work:')?value.slice(5):undefined;
    const rooms=slots[slot].displayAsset!==model?setDisplayModel(draft.rooms,slot,model):draft.rooms;
    const kept=draft.placements.filter(p=>p.slot!==slot&&p.work!==workId);
    if(workId){
      const previous=draft.placements.find(p=>p.work===workId);
      kept.push(previous?{...previous,slot}:place(workId,slot));
      setSelected(workId);
    }
    change(withPlacements({...draft,rooms},kept));
  }
  const displayControls={
    groupName:(slot:string)=>hereRoom?.presentations?.find(g=>g.host===slot)?.name,
    arrange:openDisplay,
    hasSamples:(slot:string)=>!!slots[slot]?.authoredDisplay,
    content:(slot:string)=>{
      const item=draft.placements.find(p=>p.slot===slot);
      return item?'work:'+item.work:slots[slot]?.displayAsset?'model:'+slots[slot].displayAsset:slots[slot]?.authoredDisplay&&slots[slot].displayAsset===undefined?'template':'';
    },
    exhibit,inspect:(id:string,slot:string)=>{selectWork(id);setSelectedSlot(slot);}
  };
  function assign(slot:SlotId) {
    const group=draft.rooms.flatMap(r=>r.presentations??[]).find(g=>g.host===slot);
    if(group){openDisplay(group.id);return;}
    if (!compatible(selected,slot,collection,slots)) {setMessage(isPainting?'請選擇牆面展位。':'請選擇雕塑展示台。');return;}
    if(slots[slot].displaySize){
      exhibit(slot,'work:'+selected);selectPiece('');setSelectedSlot(slot);setFocus(true);return;
    }
    const occupant = draft.placements.find(p=>p.slot===slot);
    if (occupant && occupant.work!==selected) {setMessage('此展位已有作品，請先將它移位或撤下。');return;}
    selectPiece('');setSelectedSlot(slot);
    if (item?.slot === slot) {setFocus(true);return;}
    const next = item ? {...item,slot,angle:slots[slot].kind==='wall'?Math.max(-12,Math.min(12,item.angle)):item.angle} : place(selected,slot);
    change(withPlacements(draft,[...draft.placements.filter(p=>p.work!==selected),next]));
    setFocus(true);
  }
  const plan=hereRoom?.blueprint;
  const furnishing=plan?.objects.find(o=>o.id===planId);
  const anchor=plan?.hangings.find(h=>h.id===planId);
  const placed=draft.placements.find(p=>p.slot===(anchor&&hereRoom?slotKey(hereRoom.id,anchor.id):selectedSlot));
  // The room's template objects: a template's preset furniture, and anything added.
  const parts=useMemo(()=>hereRoom?templateParts(hereRoom):[],[hereRoom]);
  const templatePiece=parts.find(p=>p.id===planId);
  function editTemplate(arrangement:PartEdit[]){
    if(!hereRoom)return;
    const rooms=draft.rooms.map(r=>r.id===hereRoom.id?{...r,arrangement}:r);
    const available=getSlots(rooms,draft.placements);
    change(withPlacements({...draft,rooms},draft.placements.filter(p=>Object.hasOwn(available,p.slot))));
    setFocus(false);
  }
  const pieceName=templatePiece?templatePiece.definition.label:placed?collection[placed.work].title:anchor?'空畫位':furnishing?.kind==='bench'?'長椅':furnishing?'展台':
    plan?.walls.some(w=>w.id===planId)?'展牆':plan?.floors.some(f=>f.id===planId)?'地板':'';
  function deleteSelected(){
    if(!pieceName)return;
    if(templatePiece&&hereRoom){
      editTemplate(editPart(hereRoom,templatePiece,{hidden:true}));
    }else if(placed){
      change(withPlacements(draft,draft.placements.filter(p=>p.slot!==placed.slot)));
      setFocus(false);wallMessage('已撤下「'+pieceName+'」，作品保留在收藏庫。');
    }else if(plan){
      editPlan(removePlanItem(plan,planId));wallMessage('已刪除'+pieceName+'。');
    }
    selectPiece('');setWorkFocus(false);
  }
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.altKey||document.querySelector('[aria-modal="true"],[role="dialog"],[role="alertdialog"]')||
        (e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]')))return;
      const key=e.key.toLowerCase();
      if((e.ctrlKey||e.metaKey)&&(key==='z'||key==='y')){
        e.preventDefault();restore(key==='z'&&!e.shiftKey);
      }else if(!e.ctrlKey&&!e.metaKey&&(key==='delete'||key==='backspace')&&pieceName){
        e.preventDefault();if(!e.repeat)deleteSelected();
      }
    }
    window.addEventListener('keydown',shortcut);return ()=>window.removeEventListener('keydown',shortcut);
  });
  function update(settings:Partial<Pick<Placement,'scale'|'angle'|'frame'|'note'>>) {
    change({...draft,placements:draft.placements.map(p=>p.work===selected?{...p,...settings}:p)});
  }
  function moveStop(index:number,offset:number) {
    const tour = [...draft.tour];
    [tour[index],tour[index+offset]] = [tour[index+offset],tour[index]];
    change({...draft,tour});
  }
  async function save() {
    if(saving||!dirty) return;
    setSaving(true);setMessage('');
    try {
      const response = await fetch('/api/exhibition',{method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({revision:saved.revision,layout:draft})});
      if(!response.ok) {
        setConflict(response.status===409);
        const body=await response.json().catch(()=>null);
        throw new Error(body?.error || '儲存失敗，草稿仍然保留。');
      }
      const snapshot:Snapshot=await response.json();setSaved(snapshot);setDraft(active=>active===draft?snapshot.layout:active);setConflict(false);setMessage('配置與導覽順序已儲存。');
    } catch(error) {
      setMessage(error instanceof Error?error.message:'連線失敗，請再試一次。');
    } finally {setSaving(false);}
  }

  /** A plan edit from the studio's canvases and panels, refused when it does not fit. */
  function commitPlan(next:Blueprint,slot?:string){
    if(!validPlan(next)){setHint('這裡放不下：請留在展間範圍內，牆與門洞要夠寬，並保留入口到圓點之間的通道。');return false;}
    setHint('');editPlan(next,slot);
    if(slot){
      wallMessage('已掛上「'+work.title+'」。');
      // Hanging from a wall's elevation keeps the wall open for the next one;
      // filling an empty position moves on to the work now in it.
      if(plan?.walls.some(w=>w.id===planId))setSelectedSlot(slot);
      else{selectPiece('');setSelectedSlot(slot);setWorkFocus(true);}
    }
    return true;
  }
  /** A template room's parts changed, refused when a part leaves the usable range. */
  function commitTemplate(next:PartEdit[]){
    if(!validArrangement(next,hereRoom?.template,!!hereRoom?.blueprint&&!hereRoom.template)){setHint('調整超出可用範圍，請縮小尺寸或移近展間。');return false;}
    setHint('');editTemplate(next);return true;
  }
  /** Put the chosen work in a position from the inspector, then show its settings. */
  function placeHere(slot:SlotId){assign(slot);setWorkFocus(true);}
  /** A click on the canvas. A picture position with a work in it selects the work. */
  function selectFromCanvas(id:string){
    if(!id){selectPiece('');setWorkFocus(false);return;}
    const h=plan?.hangings.find(h=>h.id===id);
    const filled=h&&hereRoom?draft.placements.find(p=>p.slot===slotKey(hereRoom.id,h.id)):undefined;
    if(filled){selectWork(filled.work);setSelectedSlot(filled.slot);return;}
    selectPiece(id);
  }
  function chooseTool(t:StudioTool){
    setTool(t);sketch([]);setHint('');wallMessage('');
    if(t!=='art')setReserve(false);
    if(t!=='select'&&t!=='art')selectPiece('');
    if(!plan)return;
    if(planOnly.includes(t))setMode('plan');
    else if(mode==='walk'||mode==='hang'||(t==='art'&&mode==='plan'))setMode('studio');
  }
  function switchView(view:'studio'|'plan'){
    setMode(view);setFocus(false);sketch([]);setHint('');wallMessage('');setReserve(false);
    if((view==='studio'&&planOnly.includes(tool))||(view==='plan'&&tool==='art'))setTool('select');
  }
  const firstPerson=mode==='walk'||mode==='hang';
  function walkthrough(on:boolean){
    if(!hereRoom)return;
    setTool('select');sketch([]);setHint('');setReserve(false);
    if(!on){setMode('studio');return;}
    setMode('walk');visit(rooms.find(d=>d.id===hereRoom.id)!);
    requestAnimationFrame(()=>preview.current?.querySelector('canvas')?.focus({preventScroll:true}));
  }
  function paint(hex:string){
    if(!plan)return;
    const one=plan.walls.find(w=>w.id===planId);
    if(commitPlan({...plan,walls:plan.walls.map(w=>!one||w.id===one.id?{...w,color:hex}:w)}))wallMessage(one?'已替所選展牆上色。':'已替這間展廳的全部展牆上色。');
  }
  function lay(finish:FloorPatch['finish']){
    if(!plan)return;
    const one=plan.floors.find(f=>f.id===planId);
    if(commitPlan({...plan,floors:plan.floors.map(f=>!one||f.id===one.id?{...f,finish}:f)}))wallMessage(one?'已更換所選地板。':'已更換這間展廳的全部地板。');
  }
  const summary=useMemo(()=>{
    if(!plan||!hereRoom)return null;
    const used=draft.placements.map(p=>p.slot);
    const own=roomSummary(plan,hereRoom.id,used,parts.filter(v=>v.definition.floor).map(partOutline));
    // A template's walls, display positions, seats and stands are objects; they count too.
    const more=partCounts(hereRoom.id,parts);
    return {...own,walls:own.walls+more.walls,wallLength:own.wallLength+more.wallLength,
      hangings:own.hangings+more.wallSlots.length,filled:own.filled+more.wallSlots.filter(s=>used.includes(s)).length,
      benches:own.benches+more.seats,plinths:own.plinths+more.stands};
  },[plan,hereRoom,draft.placements,parts]);
  function exportPlan(){
    if(!plan||!hereRoom)return;
    const url=URL.createObjectURL(new Blob([planSvg(plan,hereRoom.name,summary??undefined)],{type:'image/svg+xml'}));
    const a=document.createElement('a');a.href=url;a.download=hereRoom.name+' 平面圖.svg';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const selectedWall=plan?.walls.find(w=>w.id===planId),selectedFloor=plan?.floors.find(f=>f.id===planId);
  const structural=!!plan&&(planId==='entry'||[plan.walls,plan.objects,plan.floors,plan.hangings].some(list=>list.some(v=>v.id===planId)));
  const panel=structural||templatePiece?'piece':workFocus?'work':'room';
  const helpText:Record<StudioTool,string>=mode==='plan'?{
    select:'點選物件編輯，拖動牆角或家具調整位置。',room:corners.length?'點另一個對角，完成房間。':'點兩個對角，建立含門洞、外牆與天花板的房間。',
    wall:corners.length?'點下一個轉角，或按 Esc 結束畫牆。':'點下第一個牆角，再點終點。',floor:'依序點地板輪廓，至少三點後完成鋪地。',
    entry:'點選觀眾進場的位置，再到右側調整面向。',bench:'點選放置長椅的位置。',plinth:'點選放置展台的位置。',art:'選取一面展牆，再從右側的牆面立面掛畫。',
  }:{
    select:'點選物件編輯，拖動家具或畫作移位；拖曳空白處旋轉視角。',room:'',floor:'',entry:'',
    wall:corners.length?'點終點完成隔牆。':'點地板設定隔牆起點。',bench:'點地板放置長椅。',plinth:'點地板放置展台。',
    art:reserve?'點展牆新增空畫位。':isPainting?'點展牆掛畫，或點展櫃、展台陳列「'+work.title+'」。':'點展櫃或展台陳列「'+work.title+'」。',
  };
  const status=hint||wallNote||(mode==='walk'?'方向鍵或螢幕按鈕行走，拖曳環視。':
    mode==='hang'?(plan?(reserve?'點牆新增空畫位。':'點牆掛上「'+work.title+'」，或點已有的畫作移位。'):'點牆上的「＋」指定展位。拖曳環視，上下鍵行走，左右鍵轉向。'):
    plan&&(spatial||mode==='plan')?helpText[tool]:'');
  const itemClass=(on:boolean)=>'cursor-pointer text-left hover:bg-accent '+(on?'border-ring bg-muted/50':'');

  // The workspace, after the floor-planner pattern: a toolbar across the top,
  // the material library on the left (Quill tabs and item rows), the canvas in
  // the middle with its floating controls, and an inspector on the right.
  return <div className="quill museo-page flex min-h-dvh flex-col text-foreground lg:h-dvh lg:overflow-hidden">
    <SiteHeader current="curate"/>
    <h1 className="sr-only">布展工作室</h1>
    <div role="toolbar" aria-label="布展工具列" className="relative z-raised flex flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-2">
      <Button variant="ghost" size="icon-sm" className="max-lg:hidden" aria-label={leftOpen?'收起左側面板':'展開左側面板'} aria-pressed={leftOpen} onClick={()=>setLeftOpen(!leftOpen)}><QIcon name="dock_to_left"/></Button>
      <NativeSelect size="sm" aria-label="目前展間" value={here??''} className="w-chip-lg" onChange={e=>{const room=rooms.find(r=>r.id===e.target.value);if(room){setMode('studio');visit(room);}}}>
        {rooms.length===0&&<NativeSelectOption value="" disabled>還沒有展間</NativeSelectOption>}
        {rooms.map(room=><NativeSelectOption key={room.id} value={room.id} disabled={room.ready===false}>{room.name}{room.ready===false?'（尚未建置）':''}</NativeSelectOption>)}
      </NativeSelect>
      {hereRoom&&<AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogTrigger render={<Button variant="outline" size="sm"/>}>
          <QIcon name="delete"/>刪除展廳</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>刪除整個「{hereRoom.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              儲存後，大廳通往此展廳的入口會關閉。
              {hereShown>0&&`展出的 ${hereShown} 件作品會撤展，作品仍保留在收藏庫。`}
              儲存前可按「復原」還原整間展廳。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>保留展廳</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={()=>{setConfirming(false);remove(hereRoom.id);}}>確認刪除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
      <AddToMuseum rooms={draft.rooms} collection={collection} onRoom={room=>{
        const updated=[...draft.rooms,room];
        setMode('studio');change({...draft,rooms:updated});visit(destinations(updated).find(d=>d.id===room.id)!);setMessage('「'+room.name+'」已加入草稿，可以開始布展。');
      }}/>
      <CurateDialog layout={draft} collection={collection} onBuild={(next,room)=>{
        setMode('studio');change(next);visit(destinations(next.rooms).find(d=>d.id===room.id)!);
        setMessage('「'+room.name+'」已依提案布展並加入草稿，確認後記得儲存配置。');
      }}/>
      <Separator orientation="vertical" className="mx-1 h-6"/>
      {studioRoom&&<ToggleGroup variant="outline" size="sm" aria-label="檢視方式" value={mode==='plan'?['plan']:mode==='studio'?['studio']:[]}
        onValueChange={v=>{if(v[0]==='plan'||v[0]==='studio')switchView(v[0]);}}>
        <ToggleGroupItem value="studio" aria-label="3D 佈置"><Icon name="cube"/>3D</ToggleGroupItem>
        {plan&&<ToggleGroupItem value="plan" aria-label="2D 平面"><Icon name="map"/>2D</ToggleGroupItem>}
      </ToggleGroup>}
      <div className="flex items-center gap-0.5">
        {plan&&<Button variant={tool==='select'&&!firstPerson?'secondary':'ghost'} size="icon-sm" aria-label="選取工具" title="選取（Esc）" aria-pressed={tool==='select'} onClick={()=>chooseTool('select')}><Icon name="guide"/></Button>}
        <Button variant="ghost" size="icon-sm" aria-label="復原" title="復原（⌘ / Ctrl + Z）" disabled={!history.current.length&&!(corners.length&&!continuingWall)} onClick={()=>restore(true)}><QIcon name="undo"/></Button>
        <Button variant="ghost" size="icon-sm" aria-label="重做" title="重做（⌘ / Ctrl + Shift + Z）" disabled={!redo.current.length&&!undoneCorners.length} onClick={()=>restore(false)}><QIcon name="undo" className="-scale-x-100"/></Button>
        <Button variant="ghost" size="icon-sm" aria-label={pieceName?'刪除所選：'+pieceName:'刪除所選'} title="刪除所選（Delete / Backspace）" disabled={!pieceName} onClick={deleteSelected}><QIcon name="delete"/></Button>
      </div>
      {plan&&<Toggle variant="outline" size="sm" pressed={dimensions} onPressedChange={on=>setDimensions(on)}>尺寸標註</Toggle>}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground" role="status">{dirty?'有未儲存的變更':'已儲存'}</span>
        {plan&&<Button variant="ghost" size="sm" onClick={exportPlan}><QIcon name="download"/>匯出平面圖</Button>}
        <Button variant="outline" size="sm" render={<a href="/"/>} nativeButton={false}><QIcon name="visibility"/>參觀展廳</Button>
        <Button size="sm" onClick={save} disabled={!dirty||saving||conflict}><QIcon name="save"/>{saving?'儲存中…':'儲存配置'}</Button>
        <Button variant="ghost" size="icon-sm" className="max-lg:hidden" aria-label={rightOpen?'收起右側面板':'展開右側面板'} aria-pressed={rightOpen} onClick={()=>setRightOpen(!rightOpen)}><QIcon name="dock_to_left" className="-scale-x-100"/></Button>
      </div>
    </div>

    {(message||conflict)&&<div className="border-b border-border bg-background px-4 py-2">
      <Alert variant={conflict?'destructive':'default'} role="status">
        <QIcon name={conflict?'warning':'info'}/>
        <AlertDescription>{message}</AlertDescription>
        {conflict&&<AlertAction><Button size="sm" variant="outline" onClick={()=>location.reload()}>重新載入最新版</Button></AlertAction>}
      </Alert>
    </div>}

    <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
      {leftOpen&&plan&&<aside aria-label="素材庫" className="order-2 border-t border-border bg-card lg:order-none lg:w-rail lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-r xl:w-panel">
        <Tabs value={tab} onValueChange={v=>setTab(v as Tab)} className="gap-0">
          <TabsList variant="line" className="sticky top-0 z-above w-full justify-start rounded-none border-b border-border bg-card px-2">
            <TabsTrigger value="structure">結構</TabsTrigger>
            <TabsTrigger value="objects">物件</TabsTrigger>
            <TabsTrigger value="materials">材質</TabsTrigger>
            <TabsTrigger value="displays">展示</TabsTrigger>
          </TabsList>

          <TabsContent value="structure" className="flex flex-col gap-4 p-4">
            <p className="m-0 text-sm text-muted-foreground">選一種工具，再到畫布上點選。按 Esc 回到選取。標「2D」的工具會切到平面圖。</p>
            <ItemGroup className="gap-1">
              {structureTools.map(([t,name,desc,icon])=><Item key={t} size="sm" variant={tool===t?'outline':'default'} className={itemClass(tool===t)}
                render={<button type="button" aria-pressed={tool===t}/>} onClick={()=>chooseTool(t)}>
                <ItemMedia variant="icon">{icon}</ItemMedia>
                <ItemContent><ItemTitle>{name}{planOnly.includes(t)&&<span className="text-xs font-normal text-muted-foreground">2D</span>}</ItemTitle>
                  <ItemDescription>{desc}</ItemDescription></ItemContent>
              </Item>)}
            </ItemGroup>
            <Field orientation="horizontal">
              <Checkbox id="plan-snap" checked={snap} onCheckedChange={on=>setSnap(!!on)}/>
              <FieldLabel htmlFor="plan-snap" className="font-normal">2D 格線吸附（每 25 公分）</FieldLabel>
            </Field>
            <div className="flex flex-col gap-2">
              <h3 className="m-0 font-heading text-base">畫位</h3>
              <p className="m-0 text-xs text-muted-foreground">先在牆上留好位置，之後再放入作品。</p>
              <Button variant={reserve?'secondary':'outline'} size="sm" className="self-start" aria-pressed={reserve} onClick={()=>{
                selectPiece('');setReserve(true);setPicked('');setFocus(false);sketch([]);setHint('');
                if(!firstPerson){setMode('studio');setTool('art');}
                wallMessage('點牆新增空畫位，之後可以再放入作品。');
              }}><QIcon name="add"/>新增空畫位</Button>
            </div>
          </TabsContent>

          <TabsContent value="objects" className="p-4">
            {hereRoom&&<ObjectLibrary key={hereRoom.id} room={hereRoom} plan={plan} selected={planId} tool={tool} chooseTool={chooseTool}
              commitParts={commitTemplate} select={id=>{selectPiece(id);setWorkFocus(false);if(mode!=='studio'&&mode!=='plan')setMode('studio');}}/>}
          </TabsContent>

          <TabsContent value="displays" className="grid gap-5 p-4">
            <WorkLibrary catalog={collection} placements={draft.placements} selected={selected} onPick={id=>{
              selectWork(id);const at=draft.placements.find(p=>p.work===id);if(at)setSelectedSlot(at.slot);}}/>
            {/* A display group: several works arranged on one position. Rarely
                needed, so folded away, with what each arrangement does said. */}
            {studioRoom&&<Collapsible open={groupOpen} onOpenChange={setGroupOpen} className="rounded-lg border border-border">
              <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-left text-sm font-medium hover:bg-muted/50">
                <QIcon name="chevron_right" className="transition-transform group-data-[panel-open]:rotate-90"/>進階：同一個位置展出多件（展組）
              </CollapsibleTrigger>
              <CollapsibleContent className="flex flex-col gap-3 border-t border-border px-3 py-3">
                <p className="m-0 text-xs text-muted-foreground leading-reading">
                  把幾件作品當成一組，放在同一面牆、同一個展櫃或一塊地面上。先選「展示位置」，再點選要放的作品（可多選），
                  然後選排法：<b>單列</b>排成一排；<b>網格</b>自動排成格子；<b>自由</b>在下方預覽框裡拖動每件的位置。
                  「間距」調整作品之間的空隙。<b>按「套用到展間」才會出現在 3D 畫面</b>，之前都只是預覽。
                </p>
                <PresentationEditor key={studioRoom.id} room={studioRoom} slots={slots} placements={draft.placements} catalog={collection}
                  target={displayTarget} choose={setDisplayTarget} commit={applyGroup} remove={removeGroup}/>
              </CollapsibleContent>
            </Collapsible>}
            <MediaEditor catalog={collection} onSaved={w=>setCollection(prev=>({...prev,[w.id]:w}))}/>
          </TabsContent>

          <TabsContent value="materials" className="flex flex-col gap-6 p-4">
            <div className="flex flex-col gap-2">
              <h3 className="m-0 font-heading text-base">牆面油漆</h3>
              <p className="m-0 text-xs text-muted-foreground">{selectedWall?'套用到所選的展牆。':'沒有選取展牆時，套用到這間展廳的全部展牆。'}</p>
              <PaintSwatches value={selectedWall?.color} onPick={paint}/>
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="m-0 font-heading text-base">地板</h3>
              <p className="m-0 text-xs text-muted-foreground">{selectedFloor?'套用到所選的地板。':'沒有選取地板時，套用到這間展廳的全部地板。'}</p>
              <FinishSwatches value={selectedFloor?.finish} onPick={lay}/>
            </div>
          </TabsContent>
        </Tabs>
      </aside>}

      <section aria-label="布展畫布" className="relative order-1 h-frame-sm min-w-0 overflow-hidden bg-muted lg:order-none lg:h-auto lg:flex-1">
        {spatial&&studioRoom?.blueprint&&<SpatialStudio artDrop={(ids,host,anchor,at,single)=>single&&ids.length===1?hangOne(ids[0],host,anchor,at):dropSeries(ids,host,anchor,at)} key={studioRoom.id} room={studioRoom} layout={draft} catalog={collection} work={work} reserve={reserve}
          selected={planId} corners={corners} tool={tool} setTool={chooseTool} dimensions={dimensions} controls={camera}
          sketch={sketch} select={selectFromCanvas} commit={next=>commitPlan(next)} commitParts={commitTemplate} setHint={setHint} onEye={setEye}
          hang={(h,source)=>pickWall(studioRoom.id,h,source)} pickSlot={(slot,placeWork)=>{
            const occupant=draft.placements.find(p=>p.slot===slot);
            if(occupant){selectWork(occupant.work);setSelectedSlot(slot);}else{
              const anchor=studioRoom.blueprint!.hangings.find(h=>slotKey(studioRoom.id,h.id)===slot);
              if(anchor&&placeWork)pickAnchor(slot);else if(anchor)selectPiece(anchor.id);
              // A template object's display position: put the chosen work in it.
              else if(placeWork&&slots[slot])assign(slot);
            }
          }} placeSculpture={assign}/>}
        {plan&&hereRoom&&mode==='plan'&&<BuildStudio key={hereRoom.id} room={hereRoom} id={planId} select={selectFromCanvas} points={corners} draw={sketch}
          commit={next=>commitPlan(next)} commitParts={commitTemplate} tool={tool} setTool={chooseTool} snap={snap} dimensions={dimensions} setHint={setHint}/>}
        {!spatial&&<div ref={preview} hidden={!!plan&&mode==='plan'} className="absolute inset-0">
          {rooms.length>0?<SceneBoundary onError={()=>setSceneError(true)}><Viewer selectedPiece={planId} collection={collection} layout={draft} onSlot={slot=>{const p=draft.placements.find(p=>p.slot===slot);if(p){selectWork(p.work);setSelectedSlot(slot);}else assign(slot);}} onPickFurniture={id=>{selectPiece(id);wallMessage('可在工具列刪除家具，或回到 3D／2D 調整尺寸與位置。');}} onWallPick={plan&&mode==='hang'?pickWall:undefined} onPickSlot={pickAnchor} previewOnly={mode==='walk'} station={cameraStop.current} paused={!!plan&&mode==='plan'} reset={0}
            pad={pad} jump={jump} onPose={ignore} onWork={ignore} onReady={()=>setReady(true)}/></SceneBoundary>:<div className="grid h-full place-items-center text-muted-foreground">從「增設展廳」建立第一個空間。</div>}
          {rooms.length>0&&(!ready||sceneError)&&<div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">{sceneError?'3D 預覽無法載入，仍可使用右側的展位選單。':'正在開啟 3D 展廳…'}</div>}
        </div>}

        {hereRoom&&<div className="pointer-events-none absolute top-3 left-3 z-raised flex max-w-card-sm flex-col items-start gap-2">
          <p className={floating+' m-0 rounded-full px-4 py-1.5 text-sm tabular-nums'}>
            展出 {hereShown} 件{summary&&<><span className="text-muted-foreground"> ｜ </span>{summary.area.toFixed(1)} m²（{summary.ping.toFixed(1)} 坪）<span className="text-muted-foreground"> ｜ </span>物件 {plan!.objects.length+parts.length} 件</>}
          </p>
          {status&&<p role="status" className={floating+' m-0 px-3 py-2 text-sm'}>{status}</p>}
        </div>}

        {hereRoom&&<div className="absolute right-3 bottom-3 z-raised flex flex-col items-end gap-2">
          {plan&&<div className={floating+' p-1.5 max-sm:hidden'}><Minimap plan={plan} parts={parts} selected={planId} eye={spatial?eye:undefined} onSelect={id=>{chooseTool('select');selectPiece(id);}}/></div>}
          {plan&&firstPerson&&<div className={floating+' flex items-center gap-1 p-1'}>
            <Toggle size="sm" pressed={mode==='hang'} onPressedChange={on=>{setMode(on?'hang':'walk');setReserve(false);wallMessage('');}}>點牆掛畫</Toggle>
            {views.length>0&&<NativeSelect size="sm" aria-label="鏡頭位置" value="" onChange={e=>{
              const v=views.find(v=>v.key===e.target.value),g=suites(draft.rooms).find(r=>r.id===hereRoom.id);
              if(!g)return;setFocus(false);
              if(!v)visit(rooms.find(d=>d.id===hereRoom.id)!);
              else setJump(j=>({at:[g.minX+v.p[0],g.base,g.minZ+v.p[1]],yaw:v.yaw,n:(j?.n??0)+1}));
            }}><NativeSelectOption value="" disabled>正對一面展牆…</NativeSelectOption><NativeSelectOption value="entry">回到入口</NativeSelectOption>
              {views.map(v=><NativeSelectOption key={v.key} value={v.key}>{v.label}</NativeSelectOption>)}</NativeSelect>}
          </div>}
          <div className={floating+' flex items-center gap-0.5 p-1'}>
            {spatial&&<>
              <Button variant="ghost" size="icon-sm" aria-label="縮小" title="縮小" onClick={()=>camera.current?.('farther')}><QIcon name="remove"/></Button>
              <Button variant="ghost" size="icon-sm" aria-label="放大" title="放大" onClick={()=>camera.current?.('closer')}><QIcon name="add"/></Button>
              <Button variant="ghost" size="icon-sm" aria-label="旋轉視角" title="旋轉視角 45°" onClick={()=>camera.current?.('turn')}><QIcon name="refresh"/></Button>
              <Button variant="ghost" size="icon-sm" aria-label="重設視角" title="重設視角" onClick={()=>camera.current?.('home')}><QIcon name="home"/></Button>
            </>}
            {!spatial&&mode!=='plan'&&<Button variant="ghost" size="sm" disabled={!item} onClick={()=>setFocus(!focus)}><QIcon name={focus?'arrow_back':'search'}/>{focus?'返回全景':'近看所選'}</Button>}
            {studioRoom&&<Button variant={firstPerson?'default':'ghost'} size="sm" aria-pressed={firstPerson} onClick={()=>walkthrough(!firstPerson)}><Icon name="walk"/>第一人稱</Button>}
          </div>
        </div>}

        {!spatial&&mode!=='plan'&&rooms.length>0&&<div className="absolute bottom-3 left-3 z-raised flex gap-2 [@media(pointer:fine)]:hidden" aria-label="展間移動">
          {(['left','forward','back','right'] as const).map((dir,i)=><Button key={dir} size="sm" variant="outline" className="touch-none bg-popover select-none"
            onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pad.current.add(dir);}}
            onLostPointerCapture={()=>pad.current.delete(dir)} onPointerUp={()=>pad.current.delete(dir)} onPointerCancel={()=>pad.current.delete(dir)}>
            {['左轉','前進','後退','右轉'][i]}</Button>)}
        </div>}
      </section>

      {rightOpen&&<aside aria-label="屬性" className="order-3 border-t border-border bg-card p-4 lg:order-none lg:w-panel lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l xl:w-card-sm">
        {panel==='piece'&&plan&&hereRoom&&<StudioInspector display={displayControls} plan={plan} roomId={hereRoom.id} id={planId} work={work} item={item} catalog={collection} placements={draft.placements}
          commit={commitPlan} onSelectWork={(id,slot)=>{selectWork(id);setSelectedSlot(slot);}} onPlaceSculpture={placeHere} chooseWork={setSelected}/>}
        {panel==='piece'&&plan&&hereRoom&&templatePiece&&<PartInspector display={displayControls} room={hereRoom} plan={plan} part={templatePiece} catalog={collection} work={work}
          chooseWork={setSelected} assign={placeHere} commitParts={commitTemplate} commitPlan={next=>commitPlan(next)} select={selectPiece}/>}

        {panel==='work'&&<div className="flex flex-col gap-6">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1"><Eyebrow>展品設定</Eyebrow><h2 className="m-0 font-heading text-xl">{work.title}</h2></div>
            <Button variant="ghost" size="icon-sm" aria-label="回到展間概覽" title="回到展間概覽" onClick={()=>setWorkFocus(false)}><QIcon name="close"/></Button>
          </div>
          {work.original&&<Button variant="link" size="sm" className="self-start px-0" render={<a href={work.original} target="_blank" rel="noreferrer"/>} nativeButton={false}>收藏原圖<QIcon name="open_in_new"/></Button>}
          <WorkEditor work={work} onSaved={next=>{setCollection(all=>({...all,[next.id]:next}));setMessage('「'+next.title+'」的資料已更新。');}}/>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="placement-slot">展位</FieldLabel>
              <NativeSelect id="placement-slot" className="w-full" value={item?.slot??''} onChange={e=>assign(e.target.value as SlotId)}>
                <NativeSelectOption value="" disabled>選擇展位</NativeSelectOption>
                {slotIds.filter(id=>compatible(selected,id,collection,slots)).map(id=>{
                  const occupant=draft.placements.find(p=>p.slot===id && p.work!==selected);
                  return <NativeSelectOption key={id} value={id} disabled={!!occupant&&!slots[id].displaySize}>{slots[id].name}{occupant?'（已使用）':''}</NativeSelectOption>;
                })}
              </NativeSelect>
              {!item&&<FieldDescription>指定展位後，即可調整展示設定。</FieldDescription>}
            </Field>
            {item&&<>
              <Field>
                <div className="flex items-center justify-between"><FieldLabel>展示尺寸</FieldLabel><output className="text-sm tabular-nums text-muted-foreground">{Math.round(item.scale*100)}%</output></div>
                <Slider min={50} max={150} step={1} value={[Math.round(item.scale*100)]} aria-label="展示尺寸"
                  onValueChange={v=>update({scale:(Array.isArray(v)?v[0]:v)/100})}/>
                <FieldDescription>{item&&slots[item.slot].displaySize?'尺寸依展位空間等比例調整':onWall?`寬 ${paintingWidth(item,work,slots[item.slot].template,slots[item.slot].space).toFixed(2)} × 高 ${(paintingWidth(item,work,slots[item.slot].template,slots[item.slot].space)/work.aspect!).toFixed(2)} 公尺`:'顯示尺寸為示意'}</FieldDescription>
              </Field>
              <Field>
                <div className="flex items-center justify-between"><FieldLabel>{onWall?'畫面傾角':'作品朝向'}</FieldLabel><output className="text-sm tabular-nums text-muted-foreground">{item.angle}°</output></div>
                <Slider min={onWall?-12:-180} max={onWall?12:180} step={1} value={[item.angle]} aria-label={onWall?'畫面傾角':'作品朝向'}
                  onValueChange={v=>update({angle:Array.isArray(v)?v[0]:v})}/>
              </Field>
              {onWall&&<Field>
                <FieldLabel htmlFor="placement-frame">畫框</FieldLabel>
                <NativeSelect id="placement-frame" className="w-full" value={item.frame} onChange={e=>update({frame:e.target.value as Frame})}>
                  {Object.entries(frames).map(([key,label])=><NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
                </NativeSelect>
              </Field>}
              <Field>
                <FieldLabel htmlFor="placement-note">本展說明</FieldLabel>
                <Textarea id="placement-note" rows={3} maxLength={1000} value={item.note} placeholder="寫下這件作品在本展的看點" onChange={e=>update({note:e.target.value})}/>
              </Field>
              <Field orientation="horizontal">
                <Checkbox id="placement-tour" checked={draft.tour.some(s=>s.work===selected)}
                  onCheckedChange={checked=>change({...draft,tour:checked?[...draft.tour,makeStop(item,slots)]:draft.tour.filter(s=>s.work!==selected)})}/>
                <FieldLabel htmlFor="placement-tour" className="font-normal">列入導覽</FieldLabel>
              </Field>
              <Button variant="destructive" className="self-start" onClick={()=>{change(withPlacements(draft,draft.placements.filter(p=>p.work!==selected)));setFocus(false);}}>
                <QIcon name="remove"/>從展廳撤下</Button>
            </>}
          </FieldGroup>
        </div>}

        {panel==='room'&&(hereRoom?<div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1"><Eyebrow>展間概覽</Eyebrow><h2 className="m-0 font-heading text-xl">{hereRoom.name}</h2></div>
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
            <Stat label="展出作品" value={hereShown+' 件'}/>
            {summary&&<>
              <Stat label="畫位" value={summary.filled+' / '+summary.hangings}/>
              <Stat label="地板面積" value={summary.area.toFixed(1)+' m²'}/>
              <Stat label="約合" value={summary.ping.toFixed(1)+' 坪'}/>
              <Stat label="展牆" value={summary.walls+' 道'}/>
              <Stat label="牆面總長" value={summary.wallLength.toFixed(1)+' m'}/>
              <Stat label="座椅" value={summary.benches+' 張'}/>
              <Stat label="展台" value={summary.plinths+' 座'}/>
            </>}
          </dl>
          <p className="m-0 text-sm text-muted-foreground">在畫布上點選牆、地板、家具或作品，這裡會換成它的屬性。</p>
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-medium">導覽順序</h3>
            {draft.tour.length===0&&<p className="m-0 text-sm text-muted-foreground">點選已展出的作品，勾選「列入導覽」。</p>}
            <ItemGroup>{draft.tour.map((stop,i)=><Item key={stop.work} size="xs" variant="muted">
              <ItemMedia className="font-heading tabular-nums text-muted-foreground">{i+1}</ItemMedia>
              <ItemContent><ItemTitle className="line-clamp-1">{collection[stop.work].title}</ItemTitle></ItemContent>
              <ItemActions>
                <Button size="icon-xs" variant="ghost" aria-label={'提前'+collection[stop.work].title} disabled={i===0} onClick={()=>moveStop(i,-1)}><QIcon name="arrow_upward"/></Button>
                <Button size="icon-xs" variant="ghost" aria-label={'延後'+collection[stop.work].title} disabled={i===draft.tour.length-1} onClick={()=>moveStop(i,1)}><QIcon name="arrow_downward"/></Button>
              </ItemActions>
            </Item>)}</ItemGroup>
          </div>
          <MusicSettings key={'music'+hereRoom.id} music={hereRoom.music} library={musicLibrary} onUpload={track=>setMusicLibrary(list=>[track,...list.filter(t=>t.id!==track.id)])} onChange={music=>change({...draft,rooms:draft.rooms.map(r=>r.id===hereRoom.id?{...r,music}:r)})}/>
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-medium">展間管理</h3>
            <div className="flex flex-wrap gap-2">
              <Dialog open={renaming} onOpenChange={open=>{setRenaming(open);if(open)setNewName(hereRoom.name);}}>
                <DialogTrigger render={<Button variant="outline" size="sm"/>}>
                  <QIcon name="edit"/>改名</DialogTrigger>
                <DialogContent>
                  <form className="contents" onSubmit={e=>{e.preventDefault();rename();}}>
                    <DialogHeader>
                      <DialogTitle>替「{hereRoom.name}」改名</DialogTitle>
                      <DialogDescription>新名字會出現在大廳的拱門、展位清單和導覽上。展出的作品不會變動。</DialogDescription>
                    </DialogHeader>
                    <Field>
                      <FieldLabel htmlFor="room-name">展廳名稱</FieldLabel>
                      <Input id="room-name" value={newName} maxLength={roomNameMax} autoFocus autoComplete="off"
                        aria-invalid={!renamed} onChange={e=>setNewName(e.target.value)}/>
                      <FieldDescription>{newName.trim()?`最多 ${roomNameMax} 個字。`:'名稱不能空白。'}</FieldDescription>
                    </Field>
                    <DialogFooter>
                      <DialogClose render={<Button type="button" variant="outline"/>}>取消</DialogClose>
                      <Button type="submit" disabled={!renamed}>改名</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>:<p className="m-0 text-sm text-muted-foreground">從工具列的「增設展廳」建立第一個空間。</p>)}
      </aside>}
    </div>
  </div>;
}
