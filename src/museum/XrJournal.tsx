'use client';
import {useEffect,useMemo,useRef} from 'react';
import {Canvas,Point,type FabricObject} from 'fabric';
import type {Catalog} from './collection';
import {currentPaper,loadPhoto,pageHeight,pageWidth,papers,placePhotos,restorePage,serialize,setPaper,type Paper,type PostcardDraft} from './postcard';
import {frames,imprint,stampLines,type Frame} from './postmarks';
import {loadPages,newPage,savePage,type JournalPage} from './journalStore';
import {postcardDesk} from './petalHall';
import {painted,panelCanvas,XrPanel,type PanelPoint} from './XrPanel';

interface Controls {down(p:PanelPoint):void;move(p:PanelPoint):void;up():void}
type Button={x:number;y:number;w:number;h:number;run:()=>void};
const pageX=20,pageY=58,recentKey='my-museo-journal-last-page';
const stampTypes=Object.keys(frames) as Frame[];
const paperTypes=Object.keys(papers) as Paper[];

/** The desk renders the same Fabric objects that the web editor saves. */
export default function XrJournal({cards,collection}:{cards:Map<string,string>;collection:Catalog}){
  const board=useMemo(()=>panelCanvas(1010,904),[]);
  const controls=useRef<Controls|null>(null);
  useEffect(()=>{
    const c=new Canvas(document.createElement('canvas'),{width:pageWidth,height:pageHeight,enableRetinaScaling:false,renderOnAddRemove:false});
    const ctx=board.getContext('2d')!,abort=new AbortController();
    const tray=[...cards].filter(([id])=>collection[id]),thumbs=new Map<string,HTMLImageElement>();
    let pages:JournalPage[]=[],page:JournalPage,ready=false,busy=false,dirty=false,status='正在鋪開底紙…',offset=0;
    let stamp:Frame|null=null,selected:FabricObject|null=null;
    let drag:{object:FabricObject;dx:number;dy:number;moved:boolean}|null=null;
    let buttons:Button[]=[],writes=Promise.resolve(),version=0;
    const today=()=>new Intl.DateTimeFormat('sv-SE').format(new Date());
    function draw(){
      if(abort.signal.aborted)return;
      buttons=[];
      ctx.fillStyle='#45363a';ctx.fillRect(0,0,board.width,board.height);
      ctx.fillStyle='#fff0d3';ctx.textAlign='left';ctx.font='bold 25px serif';ctx.fillText('我的看展手帳',pageX,37);
      if(ready){
        ctx.drawImage(c.lowerCanvasEl,pageX,pageY,pageWidth,pageHeight);
        if(selected){
          ctx.save();ctx.beginPath();ctx.rect(pageX,pageY,pageWidth,pageHeight);ctx.clip();
          ctx.translate(pageX,pageY);ctx.strokeStyle='#61465f';ctx.lineWidth=3;ctx.setLineDash([7,5]);ctx.beginPath();
          selected.getCoords().forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
          ctx.closePath();ctx.stroke();ctx.restore();
        }
      }
      ctx.fillStyle='#f4dfb9';ctx.font='22px sans-serif';ctx.fillText(status,20,889,960);
      const button=(x:number,y:number,w:number,h:number,label:string,run:()=>void,active=false)=>{
        ctx.fillStyle=active?'#845b4f':'#59474c';ctx.fillRect(x,y,w,h);
        ctx.lineWidth=2;ctx.strokeStyle=active?'#f4cc83':'#a18a73';ctx.strokeRect(x+1,y+1,w-2,h-2);
        ctx.textAlign='center';ctx.font='23px serif';ctx.fillStyle='#fff1da';ctx.fillText(label,x+w/2,y+h/2+8,w-10);
        buttons.push({x,y,w,h,run});
      };
      if(!ready)return painted(board);
      const index=pages.indexOf(page);
      if(index>0)button(292,5,90,43,'上一頁',()=>open(index-1));
      ctx.textAlign='center';ctx.fillStyle='#fff0d3';ctx.fillText((index+1)+' / '+pages.length,441,35);
      if(index+1<pages.length)button(504,5,90,43,'下一頁',()=>open(index+1));
      ctx.fillStyle='#efdbc1';ctx.textAlign='left';ctx.font='25px serif';ctx.fillText('收藏圖卡',647,42);
      if(!tray.length){ctx.font='20px sans-serif';ctx.fillText('拿起展品後按兩次扳機收圖卡',647,112,338);}
      tray.slice(offset,offset+4).forEach(([id,src],i)=>{
        const x=647+i%2*166,y=62+Math.floor(i/2)*103;
        button(x,y,155,92,thumbs.has(id)?'':collection[id].title,()=>edit(async()=>{
          const photo=await loadPhoto(src,abort.signal);abort.signal.throwIfAborted();
          placePhotos(c,[photo]);select(photo);stamp=null;
        }));
        const img=thumbs.get(id);
        if(img){const scale=Math.min(143/img.width,80/img.height);ctx.drawImage(img,x+(155-img.width*scale)/2,y+(92-img.height*scale)/2,img.width*scale,img.height*scale);}
      });
      if(tray.length>4){
        button(647,270,150,42,'上一組',()=>{offset=Math.max(0,offset-4);draw();});
        button(810,270,150,42,'下一組',()=>{if(offset+4<tray.length)offset+=4;draw();});
      }
      ctx.textAlign='left';ctx.font='25px serif';ctx.fillStyle='#efdbc1';ctx.fillText('紀念印章',647,351);
      stampTypes.forEach((id,i)=>button(647+i%2*166,371+Math.floor(i/2)*55,155,48,frames[id].name,()=>{
        stamp=stamp===id?null:id;status=stamp?'指向紙面，按扳機蓋章':'按住圖卡拖曳';draw();
      },stamp===id));
      button(647,496,322,54,'底紙 · '+papers[currentPaper(c)],()=>edit(async()=>{
        await setPaper(c,paperTypes[(paperTypes.indexOf(currentPaper(c))+1)%paperTypes.length],abort.signal);
      }));
      button(647,571,155,54,'縮小',()=>transform(.85,0));
      button(813,571,155,54,'放大',()=>transform(1.15,0));
      button(647,634,155,54,'旋轉 15°',()=>transform(1,15));
      button(813,634,155,54,'移除選取物',()=>{if(selected){c.remove(selected);select(null);changed();}});
      button(647,737,155,64,'新增一頁',()=>edit(async()=>{
        if(dirty)await persist();
        await setPaper(c,'kraft',abort.signal);c.remove(...c.getObjects());select(null);
        page=newPage();pages.push(page);stamp=null;
      }));
      button(813,737,155,64,'儲存此頁',()=>{void persist().catch(()=>{});});
      painted(board);
    }
    async function open(index:number){
      if(busy||!pages[index])return;
      busy=true;
      try{
        if(dirty)await persist();
        const next=pages[index];
        select(null);stamp=null;c.clear();
        if(next.draft)await restorePage(c,next.draft,abort.signal);else await setPaper(c,'kraft',abort.signal);
        abort.signal.throwIfAborted();page=next;version++;dirty=false;
        try{sessionStorage.setItem(recentKey,next.id);}catch{}
        status='已開啟手帳頁';c.renderAll();
      }catch{ready=false;status='未能載入頁面，請重新進入工作室';draw();}
      finally{busy=false;}
    }
    function select(o:FabricObject|null){
      selected=o;c.discardActiveObject();
      if(o){c.setActiveObject(o);o.setCoords();}
    }
    function changed(){
      dirty=true;version++;status='已編輯';c.renderAll();
    }
    function transform(factor:number,angle:number){
      if(!selected)return;
      const scale=selected.scaleX*factor;if(scale<.025||scale>16)return;
      selected.scaleX*=factor;selected.scaleY*=factor;selected.rotate(selected.angle+angle);selected.setCoords();changed();
    }
    function persist(){
      const target=page,at=version;
      const draft:PostcardDraft={format:'kraft',workId:'',date:today(),place:'My Museo',scene:serialize(c)};
      const result=writes.then(async()=>{
        await savePage(target,draft);target.draft=draft;
        try{sessionStorage.setItem(recentKey,target.id);}catch{}
        if(page===target&&at===version){dirty=false;status='已儲存於此瀏覽器';draw();}
      });
      writes=result.catch(()=>{status='儲存失敗，請再按儲存';draw();});
      return result;
    }
    async function edit(fn:()=>Promise<void>){
      if(busy)return;busy=true;
      try{await fn();abort.signal.throwIfAborted();changed();await persist();}
      catch{if(!abort.signal.aborted){status='操作未完成，請再試一次';draw();}}
      finally{busy=false;}
    }
    c.on('after:render',draw);
    for(const [id,src] of tray){
      const img=new Image();img.onload=()=>{if(!abort.signal.aborted){thumbs.set(id,img);draw();}};img.src=src;
    }
    controls.current={
      down(p){
        if(!ready||busy)return;
        const button=buttons.find(b=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h);
        if(button){button.run();return;}
        const x=p.x-pageX,y=p.y-pageY;if(x<0||x>pageWidth||y<0||y>pageHeight)return;
        if(stamp){
          imprint(c,stamp,'#884337',stampLines('日期與地點','My Museo'),x,y);
          select(c.getObjects().at(-1)!);stamp=null;changed();void persist().catch(()=>{});return;
        }
        const object=c.getObjects().reverse().find(o=>o.selectable&&o.containsPoint(new Point(x,y)));
        select(object??null);
        if(object){drag={object,dx:x-object.left,dy:y-object.top,moved:false};status='按住扳機拖曳，鬆開放置';}
        c.renderAll();
      },
      move(p){
        if(!drag)return;
        const x=Math.max(0,Math.min(pageWidth,p.x-pageX-drag.dx)),y=Math.max(0,Math.min(pageHeight,p.y-pageY-drag.dy));
        if(Math.abs(x-drag.object.left)+Math.abs(y-drag.object.top)<1)return;
        drag.moved=true;drag.object.set({left:x,top:y});drag.object.setCoords();changed();
      },
      up(){if(drag?.moved||dirty)void persist().catch(()=>{});drag=null;},
    };
    (async()=>{
      try{
        pages=(await loadPages(null)).pages;
        let recent:string|null=null;try{recent=sessionStorage.getItem(recentKey);}catch{}
        page=pages.find(p=>p.id===recent)??pages[pages.length-1];
        abort.signal.throwIfAborted();
        if(page.draft)await restorePage(c,page.draft,abort.signal);else await setPaper(c,'kraft',abort.signal);
        abort.signal.throwIfAborted();ready=true;status='選圖卡貼上，按住扳機可移動';c.renderAll();
      }catch{status='無法開啟手帳，請重新進入工作室';draw();}
    })();
    draw();
    return ()=>{if(ready&&dirty)void persist().catch(()=>{});abort.abort();controls.current=null;c.off('after:render',draw);void c.dispose();};
  },[board,cards,collection]);
  const width=1.36,height=width*board.height/board.width;
  return <group position={[postcardDesk.x,1.59,postcardDesk.z+.16]} rotation-x={-.55}>
    <mesh position-z={-.026}><boxGeometry args={[width+.032,height+.032,.042]}/><meshStandardMaterial color="#725844" roughness={.65}/></mesh>
    <mesh position-z={-.007}><boxGeometry args={[width+.012,height+.012,.009]}/><meshStandardMaterial color="#c2a177" metalness={.45} roughness={.38}/></mesh>
    <XrPanel name="VR 手帳工作台" canvas={board} position={[0,0,0]} width={width} press={p=>controls.current?.down(p)} move={p=>controls.current?.move(p)} release={()=>controls.current?.up()}/></group>;
}
