'use client';
import {asJpeg,photoAccept} from './heic';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ActiveSelection,Canvas,FabricObject,PencilBrush} from 'fabric';
import {MousePointer2,Images,Sticker,Stamp,Type,Pencil,Undo2,Redo2,Trash2,Download,Upload,Check,BringToFront,SendToBack,Layers} from 'lucide-react';
import type {Catalog} from './collection';
import {addSticker,addText,setPaper,currentPaper,papers,type Paper,IText,localImage,loadPhoto,placePhotos,pageHeight,pageWidth,serialize,serif,stationery,shelves,restorePage,type PostcardDraft} from './postcard';
import {frames,imprint,stampLines,type Frame,type Inscription} from './postmarks';
import styles from './postcard.module.css';
import {groupWorks,matches} from './workGroups';

const tools=[{id:'move',label:'移動',Icon:MousePointer2},{id:'paper',label:'底紙',Icon:Layers},{id:'photos',label:'照片',Icon:Images},{id:'stickers',label:'素材',Icon:Sticker},{id:'stamp',label:'蓋章',Icon:Stamp},{id:'text',label:'文字',Icon:Type},{id:'draw',label:'畫筆',Icon:Pencil}] as const;
type Tool=typeof tools[number]['id'];
const inks=['#483932','#963f4b','#a45b32','#284c42','#405474','#fff4d6'];
function FrameArt({id,ink,lines=[]}:{id:Frame;ink:string;lines?:string[]}){
  return <svg viewBox="0 0 180 110" fill="none" stroke={ink} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {frames[id].lines.map((line,i)=><path key={i} d={line.d} strokeWidth={line.weight}/>)}
    {lines.map((value,i)=><text key={i} x="90" y={lines.length===1?55:i===0?46:65} textAnchor="middle" dominantBaseline="central" fill={ink} stroke="none" fontFamily={serif} fontWeight={600} fontSize={lines.length===1?17:15}
      style={{fontSize:Math.min(lines.length===1?17:15,frames[id].textWidth/(Array.from(value).reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.56),0)||1))}}>{value}</text>)}
  </svg>;
}
// What ⌘C / Ctrl+C last copied. Kept outside the page, so a sticker or photo
// copied on one page can be pasted onto the next.
let clipboard:FabricObject|null=null;
const keep=['name','selectable','evented'];
type Session={canvas:Canvas;abort:AbortController;past:PostcardDraft[];future:PostcardDraft[];date:string;place:string;locked:boolean;commit:()=>void};
export function PostcardStudio({collection,incomingPhoto,initial,initialStamp,onSave,onBusy}:{
  incomingPhoto?:{current:string|null};initialStamp?:Frame;collection:Catalog;initial:PostcardDraft|null;onSave:(d:PostcardDraft)=>void;onBusy:(busy:boolean)=>void;
}){
  const host=useRef<HTMLDivElement>(null),session=useRef<Session|null>(null);
  const start=useRef(initial),save=useRef(onSave);save.current=onSave;
  const works=useMemo(()=>Object.values(collection).filter(work=>work.image),[collection]);
  const [picked,setPicked]=useState<string[]>([]);
  // With dozens of works the picker is searched and narrowed by museum and
  // exhibition rather than scrolled through.
  const [photoQuery,setPhotoQuery]=useState(''),[photoPile,setPhotoPile]=useState('');
  const photoPiles=useMemo(()=>groupWorks(works,'place'),[works]);
  const pileWorks=photoPiles.find(p=>p.key===photoPile)?.works??works;
  const listed=pileWorks.filter(w=>matches(w,photoQuery));
  const [busy,setBusy]=useState(true);
  const [tool,setTool]=useState<Tool>(initialStamp?'stamp':'photos');
  const [frame,setFrame]=useState<Frame>(initialStamp??'seal'),[inscription,setInscription]=useState<Inscription>('日期');
  const [stampInk,setStampInk]=useState('#924437'),[stampPlace,setStampPlace]=useState(initial?.place??'');
  const needsPlace=inscription==='地點'||inscription==='日期與地點';
  const drawing=tool==='draw';
  const [color,setColor]=useState(inks[0]),[width,setWidth]=useState(4),[font,setFont]=useState(serif);
  const [notice,setNotice]=useState(''),[,refresh]=useState(0);
  const [print,setPrint]=useState<{file:File;url:string}|null>(null);
  const [shelf,setShelf]=useState<keyof typeof shelves>('畫室日常');
  const [attempt,retry]=useState(0);
  useEffect(()=>onBusy(busy),[busy,onBusy]);
  useEffect(()=>{
    const wrap=host.current!,el=document.createElement('canvas');wrap.append(el);
    el.setAttribute('aria-label','手帳拼貼畫布');
    const c=new Canvas(el,{width:pageWidth,height:pageHeight,preserveObjectStacking:true,enableRetinaScaling:true});
    c.freeDrawingBrush=new PencilBrush(c);
    const abort=new AbortController(),saved=start.current;
    const s:Session={canvas:c,abort,place:saved?.place??'',
      date:saved?.date??new Intl.DateTimeFormat('sv-SE').format(new Date()),past:[],future:[],locked:true,commit};
    function commit(){
      if(abort.signal.aborted||s.locked)return;
      const d:PostcardDraft={format:'kraft',workId:'',date:s.date,place:s.place,scene:serialize(c)};
      const last=s.past.at(-1);
      if(last?.scene!==d.scene||last.place!==d.place){
        s.past.push(d);if(s.past.length>16)s.past.shift();s.future=[];save.current(d);
      }
      refresh(v=>v+1);
    }
    session.current=s;
    if(process.env.NODE_ENV!=='production')(window as {museoJournal?:Canvas}).museoJournal=c;   // for the browser checks
    c.on('object:added',({target})=>{
      if(target instanceof IText)target.hiddenTextareaContainer=wrap;
      target.set({cornerColor:'#527260',borderColor:'#527260',cornerStrokeColor:'#fffaf0',transparentCorners:false,cornerSize:11,touchCornerSize:36});
    });
    c.on('object:modified',commit);c.on('path:created',commit);c.on('text:editing:exited',commit);
    c.on('text:changed',()=>{if(!s.locked)save.current({format:'kraft',workId:'',date:s.date,place:s.place,scene:serialize(c)});});
    for(const type of ['selection:created','selection:updated','selection:cleared'] as const)c.on(type,()=>refresh(v=>v+1));
    const resize=()=>{const w=wrap.clientWidth;if(w){c.setDimensions({width:w+'px',height:(w*pageHeight/pageWidth)+'px'},{cssOnly:true});c.calcOffset();}};
    const observer=new ResizeObserver(resize);observer.observe(wrap);resize();
    setBusy(true);setNotice('');
    (saved?restorePage(c,saved,abort.signal):setPaper(c,'kraft',abort.signal))
      .then(async()=>{
        if(abort.signal.aborted)return;
        s.locked=false;commit();
        const src=incomingPhoto?.current;
        if(src){
          const photo=await loadPhoto(src,abort.signal);
          if(abort.signal.aborted)return;
          placePhotos(c,[photo]);incomingPhoto.current=null;commit();
        }
        setBusy(false);c.requestRenderAll();
      })
      .catch(()=>{if(!abort.signal.aborted){setNotice('手帳底紙未能載入，請重試。');setBusy(false);}});
    return ()=>{abort.abort();observer.disconnect();session.current=null;void c.dispose();wrap.replaceChildren();};
  },[attempt]);
  useEffect(()=>{
    const c=session.current?.canvas;if(!c||!c.freeDrawingBrush)return;
    c.isDrawingMode=drawing;c.freeDrawingBrush.color=color;c.freeDrawingBrush.width=width;
    if(drawing){c.discardActiveObject();c.requestRenderAll();}
  },[drawing,color,width,busy]);
  useEffect(()=>()=>{if(print)URL.revokeObjectURL(print.url);},[print]);
  async function action(fn:(s:Session)=>Promise<void>,record=true){
    const s=session.current;if(!s||s.locked)return;
    s.locked=true;setBusy(true);setNotice('');
    try{await fn(s);if(s.abort.signal.aborted)return;s.locked=false;if(record)s.commit();s.canvas.requestRenderAll();}
    catch{if(!s.abort.signal.aborted)setNotice('操作未完成。請確認圖片可讀取後再試一次。');}
    finally{if(!s.abort.signal.aborted){s.locked=false;setBusy(false);refresh(v=>v+1);}}
  }
  function history(redo:boolean){
    void action(async s=>{
      const d=redo?s.future.at(-1):s.past.at(-2);if(!d)return;
      s.canvas.discardActiveObject();await s.canvas.loadFromJSON(d.scene,undefined,{signal:s.abort.signal});s.abort.signal.throwIfAborted();
      if(redo){s.past.push(s.future.pop()!);}else{s.future.push(s.past.pop()!);}
      s.place=d.place;setStampPlace(d.place);save.current(d);
    },false);
  }
  function updateSelected(fn:(o:FabricObject)=>void){
    const s=session.current;if(!s||s.locked)return;const o=s.canvas.getActiveObject();if(!o)return;
    fn(o);o.setCoords();s.canvas.requestRenderAll();s.commit();
  }
  async function finish(s:Session){
    const c=s.canvas;const active=c.getActiveObject();if(active instanceof IText&&active.isEditing)active.exitEditing();
    c.discardActiveObject();c.renderAll();
    const blob=await c.toBlob({format:'png',multiplier:2,enableRetinaScaling:false});s.abort.signal.throwIfAborted();
    if(!blob)throw Error();
    const file=new File([blob],'My Museo－看展拼貼.png',{type:'image/png'});
    setPrint({file,url:URL.createObjectURL(file)});
  }
  const current=session.current,selected=current?.canvas.getActiveObject();
  const inputFile=useRef<HTMLInputElement>(null);
  const canShare=print&&navigator.canShare?.({files:[print.file]});
  function chooseColor(value:string){
    setColor(value);if(tool==='text')updateSelected(o=>{if(o instanceof IText)o.set('fill',value);});
  }
  function removeSelected(){
    if(!current||current.locked)return;
    const c=current.canvas,items=c.getActiveObjects();
    c.discardActiveObject();c.remove(...items);current.commit();
  }
  function pastePhotos(ids:string[]){
    if(!ids.length)return;
    void action(async s=>{
      const photos=await Promise.all(ids.map(id=>loadPhoto(collection[id].image!,s.abort.signal)));
      s.abort.signal.throwIfAborted();placePhotos(s.canvas,photos);setPicked([]);closeMobileTray();
    });
  }
  async function pasteClipboard(s:Session){
    const c=s.canvas;if(!clipboard)return;
    const copy=await clipboard.clone(keep);s.abort.signal.throwIfAborted();
    clipboard.set({left:(clipboard.left??0)+18,top:(clipboard.top??0)+18});
    c.discardActiveObject();copy.set({left:(copy.left??0)+18,top:(copy.top??0)+18,evented:true});
    if(copy instanceof ActiveSelection){copy.canvas=c;copy.forEachObject(o=>c.add(o));copy.setCoords();}
    else c.add(copy);
    c.setActiveObject(copy);
  }
  async function copySelection(s:Session,cut:boolean){
    const c=s.canvas,o=c.getActiveObject();if(!o)return;
    clipboard=await o.clone(keep);
    if(cut){const items=c.getActiveObjects();c.discardActiveObject();c.remove(...items);}
  }
  // Keyboard shortcuts on the page. They stop here, so arrows, Enter and Esc
  // never reach the museum behind the journal (Esc used to close the whole
  // journal when all you meant was to let go of a sticker).
  function onKeyDown(e:React.KeyboardEvent){
    e.stopPropagation();
    const s=session.current;if(!s||s.locked||print)return;
    const c=s.canvas,active=c.getActiveObject(),mod=e.metaKey||e.ctrlKey,key=e.key.toLowerCase();
    const typing=active instanceof IText&&active.isEditing||e.target instanceof Element&&!!e.target.closest('input,textarea,select');
    if(e.key==='Escape'){
      if(typing){e.preventDefault();return;}
      if(active){e.preventDefault();c.discardActiveObject();c.requestRenderAll();return;}
      if(tool!=='move'){e.preventDefault();setTool('move');return;}
      return;   // nothing to let go of: Esc closes the journal as before
    }
    if(typing)return;
    const handled=()=>e.preventDefault();
    if(mod&&key==='z'){handled();history(e.shiftKey);return;}
    if(mod&&key==='y'){handled();history(true);return;}
    if(mod&&key==='a'){
      handled();const all=c.getObjects().filter(o=>o.selectable!==false);if(!all.length)return;
      c.discardActiveObject();c.setActiveObject(all.length===1?all[0]:new ActiveSelection(all,{canvas:c}));c.requestRenderAll();return;
    }
    if(mod&&(key==='c'||key==='x')){if(!active)return;handled();void action(t=>copySelection(t,key==='x'),key==='x');return;}
    if(mod&&key==='d'){if(!active)return;handled();void action(async t=>{await copySelection(t,false);await pasteClipboard(t);});return;}
    if(!active)return;
    if(!mod&&(e.key==='Delete'||e.key==='Backspace')){handled();removeSelected();return;}
    const step=e.shiftKey?20:2,move={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(move&&!mod){handled();active.set({left:(active.left??0)+move[0],top:(active.top??0)+move[1]});active.setCoords();c.requestRenderAll();nudged.current=true;}
  }
  // A run of arrow presses is one step to undo, recorded when the key comes up.
  const nudged=useRef(false);
  function onKeyUp(e:React.KeyboardEvent){
    e.stopPropagation();
    if(nudged.current&&e.key.startsWith('Arrow')){nudged.current=false;session.current?.commit();}
  }
  // ⌘V / Ctrl+V: a picture copied from another app or a web page is added as
  // a photo; otherwise whatever was copied in the journal is pasted.
  function onPaste(e:React.ClipboardEvent){
    const s=session.current;if(!s||s.locked||print)return;
    const active=s.canvas.getActiveObject();
    if(active instanceof IText&&active.isEditing||e.target instanceof Element&&e.target.closest('input,textarea,select'))return;
    const files=Array.from(e.clipboardData.files).filter(f=>f.type.startsWith('image/'));
    if(files.length){
      e.preventDefault();
      void action(async t=>{const photos=[];for(const file of files)photos.push(await localImage(await asJpeg(file),t.abort.signal));
        t.abort.signal.throwIfAborted();placePhotos(t.canvas,photos);});
    }else if(clipboard){e.preventDefault();void action(pasteClipboard);}
  }
  function closeMobileTray(){if(window.matchMedia('(max-width: 720px)').matches)setTool('move');}
  function pressStamp(e:React.MouseEvent<HTMLButtonElement>){
    if(!current||current.locked||needsPlace&&!stampPlace.trim())return;
    const rect=e.currentTarget.getBoundingClientRect();
    const x=e.detail?(e.clientX-rect.left)*pageWidth/rect.width:pageWidth/2;
    const y=e.detail?(e.clientY-rect.top)*pageHeight/rect.height:pageHeight/2;
    current.canvas.discardActiveObject();
    imprint(current.canvas,frame,stampInk,stampLines(inscription,stampPlace),x,y);current.commit();
    const el=e.currentTarget;el.style.setProperty('--hit-x',(100*x/pageWidth)+'%');el.style.setProperty('--hit-y',(100*y/pageHeight)+'%');
    const pulse=el.firstElementChild;
    if(pulse&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)pulse.animate([{opacity:.7,transform:'translate(-50%,-50%) scale(.65)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.35)'}],{duration:210});
  }
  return <section className={styles.workspace} aria-busy={busy} onKeyDown={onKeyDown} onKeyUp={onKeyUp} onPaste={onPaste}>
    <div className={styles.commandBar}>
      {print?<><button onClick={()=>setPrint(null)}>繼續編輯</button>
        <button disabled={busy} onClick={()=>void action(async()=>{const {downloadSheetPdf}=await import('./journalPdf');await downloadSheetPdf(print.file);},false)}>下載 PDF</button>
        {canShare&&<button onClick={async()=>{try{await navigator.share({files:[print.file]});}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setNotice('請下載圖片後分享。');}}}>分享</button>}
        <a className={styles.primary} href={print.url} download={print.file.name}><Download size={16}/>下載 PNG</a></>:
        <><button aria-label="復原" title="復原" disabled={busy||(current?.past.length??0)<2} onClick={()=>history(false)}><Undo2/></button>
          <button aria-label="重做" title="重做" disabled={busy||!current?.future.length} onClick={()=>history(true)}><Redo2/></button>
          <button aria-label="移到最上層" title="移到最上層" disabled={busy||!selected||current?.canvas.getActiveObjects().length!==1} onClick={()=>{if(current&&selected){current.canvas.bringObjectToFront(selected);current.commit();}}}><BringToFront/></button>
          <button aria-label="移到最下層" title="移到最下層" disabled={busy||!selected||current?.canvas.getActiveObjects().length!==1} onClick={()=>{if(current&&selected){current.canvas.sendObjectToBack(selected);current.commit();}}}><SendToBack/></button>
          <button aria-label="刪除選取" title="刪除選取" disabled={busy||!selected} onClick={removeSelected}><Trash2/></button>
          <button className={styles.primary} disabled={busy||current?.locked} onClick={()=>void action(finish)}><Download/>匯出拼貼</button></>}
    </div>
    <div className={styles.bench}>
      {!print&&<fieldset className={styles.rail} aria-label="創作工具" disabled={busy||current?.locked}>
        {tools.map(({id,label,Icon})=><button key={id} aria-pressed={tool===id} onClick={()=>{setTool(id);if(id==='stamp'){current?.canvas.discardActiveObject();current?.canvas.requestRenderAll();}}}><Icon size={21}/>{label}</button>)}
      </fieldset>}
      {!print&&tool!=='move'&&<fieldset className={styles.drawer} aria-label="工具選項" disabled={busy||current?.locked}>
        {tool==='paper'&&<><h3>手帳底紙</h3>
          <div className={styles.paperChoices} role="group" aria-label="選擇底紙">
            {(Object.keys(papers) as Paper[]).map(id=><button key={id} aria-pressed={currentPaper(current?.canvas)===id}
              onClick={()=>{if(currentPaper(current?.canvas)!==id)void action(s=>setPaper(s.canvas,id,s.abort.signal));}}>
              <img src={'/journal/'+id+'-swatch.jpg'} alt=""/><span>{papers[id]}</span></button>)}
          </div>
        </>}
        {tool==='photos'&&<>
          <h3>館藏照片</h3>
          {works.length>0?<>
            <div className={styles.finder}>
              <input type="search" aria-label="搜尋館藏照片" placeholder="搜尋作品或作者" value={photoQuery} onChange={e=>setPhotoQuery(e.target.value)}/>
              {photoPiles.length>1&&<select aria-label="依博物館與展覽篩選" value={photoPile} onChange={e=>setPhotoPile(e.target.value)}>
                <option value="">全部收藏（{works.length}）</option>
                {photoPiles.map(p=><option key={p.key} value={p.key}>{p.title}{p.subtitle?'・'+p.subtitle:''}（{p.works.length}）</option>)}
              </select>}
            </div>
            <div className={styles.pickBar}>
              <button className={styles.paste} disabled={!picked.length} onClick={()=>pastePhotos(picked)}>{picked.length?'貼上選取的 '+picked.length+' 張':'選取照片後貼上'}</button>
              {picked.length>0&&<button className={styles.clear} onClick={()=>setPicked([])}>清除選取</button>}
            </div>
            <p className={styles.hint}>點一下選取，點兩下直接貼上。</p>
            {listed.length?<div className={styles.photoGrid} role="group" aria-label="選擇館藏照片，可複選">
              {listed.map((w,index)=><button key={w.id} aria-label={w.title} title={w.title} aria-pressed={picked.includes(w.id)}
                onClick={()=>setPicked(ids=>ids.includes(w.id)?ids.filter(id=>id!==w.id):[...ids,w.id])}
                onDoubleClick={()=>pastePhotos([w.id])}>
                <img src={w.image} loading={index<12?'eager':'lazy'} alt=""/>{picked.includes(w.id)&&<span><Check size={12}/></span>}
              </button>)}
            </div>:<p className={styles.hint}>找不到符合的作品。</p>}
          </>:<p>館藏裡還沒有照片。</p>}
          <button className={styles.upload} onClick={()=>inputFile.current?.click()}><Upload size={15}/>從裝置加入</button>
          <input hidden type="file" ref={inputFile} multiple accept={"image/*,"+photoAccept} aria-label="加入自己的照片" onChange={e=>{
            const files=Array.from(e.target.files??[]);e.target.value='';if(!files.length)return;
            void action(async s=>{const photos=[];for(const file of files)photos.push(await localImage(await asJpeg(file),s.abort.signal));
              s.abort.signal.throwIfAborted();placePhotos(s.canvas,photos);closeMobileTray();});
          }}/>
        </>}
        {tool==='stickers'&&<><h3>拼貼素材</h3>
          <div className={styles.shelves} role="group" aria-label="素材分類">
            {(Object.keys(shelves) as (keyof typeof shelves)[]).map(name=><button key={name} aria-pressed={shelf===name} onClick={()=>setShelf(name)}>{name}</button>)}
          </div>
          <div className={styles.tray}>{shelves[shelf].map(id=><button key={id} aria-label={stationery[id]} title={stationery[id]} onClick={()=>void action(async s=>{await addSticker(s.canvas,id,s.place,new Intl.DateTimeFormat('sv-SE').format(new Date()),s.abort.signal);closeMobileTray();})}>
            <img src={'/postcard/'+id+'.png'} alt=""/></button>)}</div>
          {shelf==='郵票郵戳'&&<label>郵戳地點<input maxLength={24} defaultValue={current?.place} key={current?.place} onBlur={e=>{if(current){current.place=e.target.value;current.commit();}}}/></label>}
        </>}
        {tool==='stamp'&&<><h3>蓋紀念章</h3>
          <div className={styles.frameGrid} role="group" aria-label="空白戳框">
            {(Object.keys(frames) as Frame[]).map(id=><button key={id} aria-pressed={frame===id} onClick={()=>setFrame(id)}>
              <FrameArt id={id} ink={stampInk}/>{frames[id].name}</button>)}
          </div>
          <div className={styles.shelves} role="group" aria-label="戳印內容">
            {(['日期','地點','日期與地點','空白'] as const).map(mode=><button key={mode} aria-pressed={mode===inscription} onClick={()=>setInscription(mode)}>{mode}</button>)}
          </div>
          {needsPlace&&<label>蓋章地點<input maxLength={24} placeholder="輸入地點" value={stampPlace} onChange={e=>{
            setStampPlace(e.target.value);if(current){current.place=e.target.value;current.commit();}
          }}/></label>}
          <div className={styles.swatches} role="group" aria-label="印泥">
            {[['朱砂','#924437'],['靛青','#344d76'],['墨綠','#354d3d']].map(([label,ink])=><button key={ink} aria-label={label} aria-pressed={stampInk===ink} style={{backgroundColor:ink}} onClick={()=>setStampInk(ink)}/>)}
          </div>
          <p className={styles.hint}>{needsPlace&&!stampPlace.trim()?'先填上地點，再點紙面落印。':'點紙面蓋章，可連續落印。'}</p>
        </>}
        {(tool==='text'||drawing)&&<><h3>{drawing?'畫筆':'文字'}</h3>
          <div className={styles.swatches} role="group" aria-label="墨色">{inks.map((value,i)=><button key={value} aria-label={['深褐','酒紅','赤陶','松綠','靛藍','奶白'][i]} aria-pressed={color===value} style={{backgroundColor:value}} onClick={()=>chooseColor(value)}/>)}
          <label title="自訂墨色"><input aria-label="自訂墨色" type="color" value={color} onChange={e=>chooseColor(e.target.value)}/></label></div>
          {drawing?<label>筆寬 <output>{width}</output><input type="range" min="1" max="24" value={width} onChange={e=>setWidth(+e.target.value)}/></label>:
          <><div className={styles.shelves} aria-label="字體">{[[serif,'宋體'],['sans-serif','黑體'],['cursive','手寫']].map(([f,n])=><button key={n} style={{fontFamily:f}} aria-pressed={font===f} onClick={()=>{setFont(f);updateSelected(o=>{if(o instanceof IText)o.set('fontFamily',f);});}}>{n}</button>)}</div>
          <button className={styles.paste} onClick={()=>{if(current){const t=addText(current.canvas,'在這裡寫字',color,font);t.enterEditing();t.selectAll();current.commit();}}}>＋ 在紙上寫字</button></>}
        </>}
      </fieldset>}
      <div className={styles.mat}>
        <div className={styles.paper}>
          <div hidden={!!print} className={styles.fabricHost} ref={host} style={{pointerEvents:busy?'none':undefined}}
            tabIndex={0} role="application" aria-label="手帳頁面。刪除鍵移除選取，⌘Z 復原，⌘C／⌘V 複製貼上，方向鍵微調位置"
            onPointerDownCapture={e=>e.currentTarget.focus({preventScroll:true})}/>
          {tool==='stamp'&&!print&&<button className={styles.stampSurface} aria-label="在紙上蓋章" disabled={busy||current?.locked||needsPlace&&!stampPlace.trim()} onClick={pressStamp} onPointerMove={e=>{
            if(e.pointerType==='touch')return;
            const el=e.currentTarget,r=el.getBoundingClientRect();el.style.setProperty('--cursor-x',(e.clientX-r.left)+'px');el.style.setProperty('--cursor-y',(e.clientY-r.top)+'px');
            el.dataset.preview='true';
          }} onPointerLeave={e=>{delete e.currentTarget.dataset.preview;}}>
            <i aria-hidden="true"/><span aria-hidden="true" style={{width:(frames[frame].width/pageWidth*100*180/({seal:103,arcade:153,ticket:155,wings:180}[frame]))+'%'}}>
              <FrameArt id={frame} ink={stampInk} lines={stampLines(inscription,stampPlace)}/>
            </span></button>}
          {print&&<img src={print.url} alt="匯出的手帳拼貼"/>}
        </div>
      </div>
    </div>
    {notice&&<p role="status">{notice} {current?.locked&&!busy&&<button onClick={()=>retry(attempt+1)}>重試</button>}</p>}
  </section>;
}
