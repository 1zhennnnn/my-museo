'use client';
// BRINGING MEMORIES IN. After the reference: choose the photos, check what we
// think they are, put them in the collection.
//
// Many at once, because a trip comes home as forty photos, not one. Each photo
// is read by the AI as it arrives — three at a time, so a long batch does not
// flood the service — and each result is a DRAFT: the fields fill in only
// where the visitor has not already typed, nothing is saved until they say
// so, and a photo the AI cannot identify is left blank to fill rather than
// filled with a confident guess.
//
// Without an AI key the page still works. It says the AI is not set up, falls
// back to what the file name honestly tells it, and every field is the
// visitor's to fill.
import {asPhotos,isHeicFile,photoAccept} from './heic';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import SiteHeader from './SiteHeader';
import QuickCapture from './QuickCapture';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Card,CardContent,CardDescription,CardFooter,CardHeader,CardTitle} from '@/components/ui/card';
import {Field,FieldContent,FieldDescription,FieldGroup,FieldLabel} from '@/components/ui/field';
import {Checkbox} from '@/components/ui/checkbox';
import {Alert,AlertAction,AlertDescription,AlertTitle} from '@/components/ui/alert';
import {Progress} from '@/components/ui/progress';
import {Separator} from '@/components/ui/separator';
import {ToneBadge,type Tone} from '@/components/ui/tone-badge';
import {AiBadge} from '@/components/ui/ai-badge';
import {AiButton} from '@/components/ui/ai-button';
import {AiThinking} from '@/components/ui/ai-thinking';
import {Breadcrumb,BreadcrumbItem,BreadcrumbLink,BreadcrumbList,BreadcrumbPage,BreadcrumbSeparator} from '@/components/ui/breadcrumb';
import {categories,UNFILED,type Catalog,type Work} from './collection';
import type {Recognition} from '@/server/ai';
import type {Check} from '@/server/verify';
import {BLURRY,sharpness} from './sharpness';

type Step=0|1|2;
const steps=['選擇照片','確認資料','加入收藏'];
/**
 * Recognitions in flight at once. The server shares them between whichever
 * backends have keys — three at a time to Gemini, two to OpenRouter, one to
 * Groq; see chat() in src/server/ai.ts — so six keeps them all busy.
 */
const PARALLEL=6;
/** A trip's worth, with room to spare. */
const MOST=40;
const BIGGEST=24*1024*1024;

interface Fields{title:string;english:string;artist:string;date:string;movement:string;medium:string;
  museum:string;description:string;note:string;kind:'flat'|'sculpture'}
type FieldKey=keyof Fields;
type AiState='waiting'|'working'|'done'|'failed'|'off';
interface Item{
  key:string; file:File; preview:string;
  ai:AiState; aiError?:string; result?:Recognition;
  /** The recognition checked against Wikidata; 'checking' while that runs. */
  check?:Check|'checking';
  fields:Fields;
  /** Fields the visitor has typed in. The AI never writes over these. */
  touched:FieldKey[];
  /** The introduction began as an AI draft. */
  aiIntro:boolean;
  /** Hang the museum's open picture (check.full) instead of the photo, which is kept. */
  official?:boolean;
  /** The photo measured as blurry (see sharpness.ts). */
  blurry?:boolean;
  writing?:boolean;
  save:'no'|'saving'|'saved'|'failed'; saveError?:string; saved?:Work;
}
interface Shared{visited:string;place:string;exhibition:string;museum:string}

const blank:Fields={title:'',english:'',artist:'',date:'',movement:'',medium:'',museum:'',description:'',note:'',kind:'flat'};

/**
 * What the file name honestly says, when there is no AI to ask. Only a name
 * that matches something already in the collection counts.
 */
function guessFrom(name:string,catalog:Catalog):Partial<Fields>|null{
  const stem=name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim().toLowerCase();
  if(stem.length<2)return null;
  const hit=Object.values(catalog).find(w=>
    (w.title&&stem.includes(w.title.toLowerCase()))||
    (w.english&&stem.includes(w.english.toLowerCase()))||
    (w.artist&&stem.includes(w.artist.toLowerCase())));
  return hit?{title:hit.title,english:hit.english,artist:hit.artist,date:hit.date,movement:hit.movement??'',museum:hit.museum??''}:null;
}

/**
 * A smaller copy to send for reading. A phone photo is several megabytes and
 * the AI reads nothing past about 1568 px, so forty of them at full size would
 * be minutes of upload for no gain. If the browser cannot decode the file
 * (HEIC on most desktops), the original goes and the server copes.
 */
async function forReading(file:File):Promise<Blob>{
  try{
    const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
    const scale=Math.min(1,1568/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    return await new Promise<Blob>((ok,bad)=>canvas.toBlob(b=>b?ok(b):bad(new Error('encode')),'image/jpeg',.86));
  }catch{return file;}
}

const confidenceText={high:'辨識到可能的作品',medium:'可能是這件作品，請確認',low:'不太確定，請仔細確認'} as const;

export default function AddArtwork({collection,rooms}:{
  collection:Catalog; rooms:{id:string;name:string}[];
}){
  const [step,setStep]=useState<Step>(0);
  const [items,setItems]=useState<Item[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [shared,setShared]=useState<Shared>({visited:'',place:'',exhibition:'',museum:''});
  const [aiReady,setAiReady]=useState<boolean|null>(null);
  const [rejected,setRejected]=useState<string[]>([]);
  const [dragging,setDragging]=useState(false);
  const [busy,setBusy]=useState(false);
  // A phone can take the photo here and now; a desktop browser would only
  // open the same file picker again, so the camera button is for touch.
  const [camera,setCamera]=useState(false);
  useEffect(()=>{setCamera(window.matchMedia('(pointer:coarse)').matches);},[]);
  const picker=useRef<HTMLInputElement>(null), shooter=useRef<HTMLInputElement>(null);
  const live=useRef<Item[]>([]); live.current=items;
  const sharedNow=useRef(shared); sharedNow.current=shared;
  const running=useRef(0);

  const groups=useMemo(()=>categories(collection),[collection]);
  const museums=useMemo(()=>[...new Set(groups.map(g=>g.museum).filter(m=>m!==UNFILED))],[groups]);

  useEffect(()=>{
    fetch('/api/ai/status').then(r=>r.json()).then(s=>setAiReady(Boolean(s.configured))).catch(()=>setAiReady(false));
  },[]);
  // Object URLs belong to the page; let them go with it.
  useEffect(()=>()=>{for(const it of live.current)URL.revokeObjectURL(it.preview);},[]);
  // Leaving with unsaved photos loses them. Ask first.
  const unsaved=items.some(it=>it.save!=='saved');
  useEffect(()=>{
    if(!unsaved||step===0)return;
    const hold=(e:BeforeUnloadEvent)=>{e.preventDefault();};
    window.addEventListener('beforeunload',hold);
    return ()=>window.removeEventListener('beforeunload',hold);
  },[unsaved,step]);

  const patch=useCallback((key:string,change:(it:Item)=>Partial<Item>)=>{
    setItems(list=>list.map(it=>it.key===key?{...it,...change(it)}:it));
  },[]);

  /** Lay AI or guessed values over an item, leaving alone whatever was typed. */
  const fill=useCallback((it:Item,values:Partial<Fields>):Fields=>{
    const next={...it.fields};
    for(const [k,v] of Object.entries(values) as [FieldKey,string][]){
      if(v===undefined||it.touched.includes(k))continue;
      (next as Record<string,string>)[k]=v;
    }
    return next;
  },[]);

  /**
   * The introduction, written by a free model once the paid recognition has
   * named the work (or failed to: then it describes what the photo shows).
   * Anything the visitor typed in the meantime is left alone.
   */
  const draft=useCallback(async(key:string,r:Recognition)=>{
    const it=live.current.find(x=>x.key===key);
    if(!it||it.touched.includes('description'))return;
    patch(key,()=>({writing:true}));
    try{
      const body=new FormData();
      body.set('image',await forReading(it.file),'photo.jpg');
      const known={title:r.title,english:r.original_title,artist:r.artist,date:r.date,movement:r.movement,medium:r.medium,museum:r.museum||sharedNow.current.museum};
      for(const [k,v] of Object.entries(known))body.set(k,v??'');
      body.set('exhibition',sharedNow.current.exhibition);
      const data=await (await fetch('/api/ai/introduce',{method:'POST',body})).json().catch(()=>({ok:false}));
      patch(key,cur=>data.ok&&!cur.touched.includes('description')
        ?{writing:false,aiIntro:true,fields:{...cur.fields,description:data.introduction}}
        :{writing:false,...(data.ok?{}:{aiError:data.error||'介紹暫時無法撰寫，可稍後按「AI 撰寫介紹」。'})});
    }catch{patch(key,()=>({writing:false}));}
  },[patch]);

  /** Read one photo. Called by the pump, never more than PARALLEL at a time. */
  const read=useCallback(async(key:string)=>{
    const it=live.current.find(x=>x.key===key);if(!it)return;
    patch(key,()=>({ai:'working',aiError:undefined}));
    try{
      const body=new FormData();
      body.set('image',await forReading(it.file),'photo.jpg');
      body.set('museum',sharedNow.current.museum);body.set('place',sharedNow.current.place);
      const response=await fetch('/api/ai/recognize',{method:'POST',body});
      const data=await response.json().catch(()=>({ok:false,error:'AI 回覆無法解讀。'}));
      if(!data.ok){
        if(data.code==='unconfigured'||data.code==='auth')setAiReady(false);
        patch(key,()=>({ai:'failed',aiError:data.error||'辨識失敗。'}));
        return;
      }
      const r=data.result as Recognition;
      patch(key,cur=>({ai:'done',result:r,
        fields:fill(cur,{
          title:r.title,english:r.original_title,artist:r.artist,date:r.date,movement:r.movement,medium:r.medium,
          museum:r.museum||sharedNow.current.museum,description:r.introduction,kind:r.kind,
        }),
        aiIntro:cur.touched.includes('description')?cur.aiIntro:Boolean(r.introduction),
        check:data.check??(r.title||r.original_title?'checking':undefined)}));
      void draft(key,r);
      // A match by picture against the Met's collection arrives already
      // checked: the record is the museum's own. Nothing more to ask.
      if(data.check)return;
      // Then the check, without holding up the draft: Wikidata says whether a
      // work by that name and artist exists, and if it does, its catalogue
      // title, original title and museum fill whatever nobody has typed.
      if(r.title||r.original_title)void (async()=>{
        let check:Check={status:'skipped',note:'目前無法核對，請自行確認。'};
        try{
          const res=await fetch('/api/ai/verify',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({title:r.title,original_title:r.original_title,artist:r.artist,
              artist_original:r.artist_original,museum:r.museum,hint:sharedNow.current.museum})});
          const data=await res.json().catch(()=>null);
          if(data?.ok)check=data.check;
        }catch{}
        patch(key,cur=>({check,
          fields:check.status==='confirmed'?fill(cur,{
            ...(check.title?{title:check.title}:{}),...(check.english?{english:check.english}:{}),
            ...(check.museum?{museum:check.museum}:{}),...(!cur.fields.date&&check.date?{date:check.date}:{}),
          }):cur.fields}));
      })();
    }catch{patch(key,()=>({ai:'failed',aiError:'連線中斷，請重試。'}));}
  },[fill,patch,draft]);

  // The pump: whenever something is waiting and there is room, start it.
  useEffect(()=>{
    const waiting=items.filter(it=>it.ai==='waiting');
    const working=items.filter(it=>it.ai==='working').length;
    running.current=working;
    for(const it of waiting.slice(0,Math.max(0,PARALLEL-working))){
      it.ai='working';  // claimed now, so the next render does not start it twice
      void read(it.key);
    }
  },[items,read]);

  const take=useCallback((files:FileList|File[]|null,earlier:string[]=[])=>{
    if(!files)return;
    const list=[...files];
    const bad:string[]=[...earlier];
    const room=MOST-live.current.length;
    const added:Item[]=[];
    for(const file of list){
      if(!/^image\/(jpeg|png|webp)$/.test(file.type)){bad.push(`${file.name}：請使用 JPEG、PNG、WebP 或 HEIC`);continue;}
      if(file.size>BIGGEST){bad.push(`${file.name}：超過 24 MB`);continue;}
      if(added.length>=room){bad.push(`${file.name}：一次最多 ${MOST} 張`);continue;}
      const base:Item={key:crypto.randomUUID(),file,preview:URL.createObjectURL(file),
        ai:aiReady===false?'off':'waiting',fields:{...blank,museum:sharedNow.current.museum},
        touched:[],aiIntro:false,save:'no'};
      // With no AI, the file name is the only evidence there is.
      if(aiReady===false){const g=guessFrom(file.name,collection);if(g)base.fields={...base.fields,...g};}
      added.push(base);
    }
    setRejected(bad);
    if(!added.length)return;
    setItems(cur=>[...cur,...added]);
    // Measured here, in the browser, and only ever a hint: nothing is refused.
    for(const it of added)sharpness(it.file).then(v=>{if(v!==null&&v<BLURRY)patch(it.key,()=>({blurry:true}));});
    setSelected(s=>s??added[0].key);
    setStep(1);
  },[aiReady,collection,patch]);
  // HEIC photos become JPEGs first (heic.ts); then everything goes through take().
  const [converting,setConverting]=useState(false);
  const intake=useCallback(async(files:FileList|File[]|null)=>{
    if(!files?.length)return;
    const list=[...files];
    if(!list.some(isHeicFile)){take(list);return;}
    setConverting(true);
    try{
      const {photos,failed}=await asPhotos(list);
      take(photos,failed.map(name=>`${name}：HEIC 照片轉換失敗，請改用 JPEG`));
    }finally{setConverting(false);}
  },[take]);


  const current=items.find(it=>it.key===selected)??items[0];
  const edit=(key:FieldKey,value:string)=>{
    if(!current)return;
    patch(current.key,it=>({
      fields:{...it.fields,[key]:value},
      touched:it.touched.includes(key)?it.touched:[...it.touched,key],
    }));
  };

  /** A fresh introduction from what the visitor has confirmed so far. */
  async function rewrite(it:Item){
    patch(it.key,()=>({writing:true,aiError:undefined}));
    try{
      const body=new FormData();
      body.set('image',await forReading(it.file),'photo.jpg');
      for(const k of ['title','english','artist','date','movement','medium','museum'] as const)body.set(k,it.fields[k]);
      body.set('exhibition',sharedNow.current.exhibition);
      const response=await fetch('/api/ai/introduce',{method:'POST',body});
      const data=await response.json().catch(()=>({ok:false,error:'AI 回覆無法解讀。'}));
      if(!data.ok){patch(it.key,()=>({writing:false,aiError:data.error}));return;}
      patch(it.key,cur=>({writing:false,aiIntro:true,
        fields:{...cur.fields,description:data.introduction},
        touched:cur.touched.filter(k=>k!=='description')}));
    }catch{patch(it.key,()=>({writing:false,aiError:'連線中斷，請重試。'}));}
  }

  function remove(key:string){
    const it=live.current.find(x=>x.key===key);
    if(it)URL.revokeObjectURL(it.preview);
    const rest=live.current.filter(x=>x.key!==key);
    setItems(rest);
    if(selected===key)setSelected(rest[0]?.key??null);
    if(!rest.length)setStep(0);
  }

  /** Save one. The original file goes up, so the visitor's own photo is kept. */
  async function store(it:Item){
    if(!it.fields.title.trim()){patch(it.key,()=>({save:'failed',saveError:'請填寫作品名稱。'}));return false;}
    patch(it.key,()=>({save:'saving',saveError:undefined}));
    const body=new FormData();
    body.set('image',it.file);
    for(const [k,v] of Object.entries(it.fields))body.set(k,String(v));
    body.set('aiIntro',it.aiIntro?'1':'0');
    const check=it.check!=='checking'&&it.check?.status==='confirmed'?it.check:undefined;
    if(check?.url)body.set('source',check.url);
    if(it.official&&check?.full)body.set('official',check.full);
    body.set('exhibition',sharedNow.current.exhibition);
    body.set('visited',sharedNow.current.visited);
    body.set('place',sharedNow.current.place);
    try{
      const response=await fetch('/api/works',{method:'POST',body});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'上傳失敗。');
      patch(it.key,()=>({save:'saved',saved:data as Work}));
      return true;
    }catch(e){
      patch(it.key,()=>({save:'failed',saveError:e instanceof Error?e.message:'上傳失敗。'}));
      return false;
    }
  }
  async function storeAll(){
    if(busy)return;
    setBusy(true);
    // Exactly what the button counted: the ones with a title. The rest are
    // left for the visitor, who is taken to the first of them afterwards.
    const start=live.current;
    const todo=start.filter(it=>it.save!=='saved'&&it.fields.title.trim());
    const left=start.filter(it=>it.save!=='saved'&&!it.fields.title.trim());
    // Two at a time: uploads are the full-size originals.
    const queue=[...todo], failed:string[]=[];
    await Promise.all([0,1].map(async()=>{
      for(let it=queue.shift();it;it=queue.shift())if(!await store(it))failed.push(it.key);
    }));
    setBusy(false);
    // Decided from what the saves returned, not from state: the last update
    // has not been rendered yet, so the item list still says "saving".
    if(!failed.length&&!left.length)setStep(2);
    else setSelected(failed[0]??left[0].key);
  }

  const reading=items.filter(it=>it.ai==='waiting'||it.ai==='working').length;
  const read_=items.filter(it=>it.ai==='done').length;
  const ready=items.filter(it=>it.fields.title.trim()&&it.save!=='saved').length;
  const missing=items.filter(it=>!it.fields.title.trim()&&it.save!=='saved').length;
  const savedItems=items.filter(it=>it.save==='saved');

  const status=(it:Item):[string,Tone]=>
    it.save==='saved'?['已加入','moss']:it.save==='saving'?['儲存中','muted']:it.save==='failed'?['需要處理','terracotta']
    :it.ai==='working'?['辨識中','indigo']:it.ai==='waiting'?['等待辨識','muted']
    :it.ai==='failed'?['辨識失敗','terracotta']:it.ai==='off'?['待填寫','neutral']
    :it.check==='checking'?['核對中','indigo']
    :it.check?.status==='confirmed'?['已核對','moss']
    :it.check?.status==='ambiguous'?['系列作','gold']
    :it.check?.status==='title-unverified'||it.check?.status==='unverified'?['待確認','terracotta']
    :it.result?.recognized?['已辨識','moss']:['未能辨識','gold'];
  const recognizable=items.filter(i=>i.ai!=='off').length;

  // Quill throughout: page-header, the wizard's stepper, file-upload's
  // dropzone (a real button that opens the picker) and per-photo progress,
  // list-detail for the batch (a selectable list beside the record), field /
  // input for the record, tone-badge for each photo's state, and the AI set —
  // ai-thinking while it reads, ai-badge on its draft, ai-button to redraft.
  return <div className="quill museo-page min-h-screen text-foreground"
    onDragOver={e=>{if(step<2){e.preventDefault();setDragging(true);}}}
    onDragLeave={e=>{if(e.currentTarget===e.target)setDragging(false);}}
    onDrop={e=>{if(step<2){e.preventDefault();setDragging(false);void intake([...e.dataTransfer.files]);}}}>
    <SiteHeader current="add"/>
    <input ref={picker} type="file" multiple accept={photoAccept} className="hidden"
      onChange={e=>{const f=e.target.files?[...e.target.files]:null;e.target.value='';void intake(f);}}/>
    <input ref={shooter} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden"
      onChange={e=>{const f=e.target.files?[...e.target.files]:null;e.target.value='';void intake(f);}}/>

    <main className="mx-auto flex w-[min(1240px,94%)] flex-col gap-6 py-8">
      <div className="flex flex-col gap-3">
        <Breadcrumb><BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="/">My Museo</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator/>
          <BreadcrumbItem><BreadcrumbPage>新增作品</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList></Breadcrumb>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="fraunces-text m-0 font-heading text-3xl">把一段記憶帶進你的博物館</h1>
            <p className="m-0 text-sm text-muted-foreground">現場拍一張直接收藏，也可以批次上傳照片，逐件確認辨識資料。</p>
          </div>
          <ol aria-label="新增流程" className="flex min-w-[min(100%,420px)] items-center gap-2">
            {steps.map((label,i)=>{
              const state=i<step?'done':i===step?'current':'todo';
              return <li key={label} aria-current={state==='current'?'step':undefined}
                className={'flex items-center gap-2 '+(i<steps.length-1?'flex-1':'')}>
                <span className={'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium '+(
                  state==='done'?'bg-primary text-primary-foreground':state==='current'?'bg-primary/10 text-primary ring-1 ring-primary':'bg-muted text-muted-foreground')}>
                  {state==='done'?<Icon name="check" className="size-icon-sm"/>:i+1}</span>
                <span className={'whitespace-nowrap text-sm '+(state==='todo'?'text-muted-foreground':'text-foreground')}>{label}</span>
                {i<steps.length-1&&<span className="h-px flex-1 bg-border"/>}
              </li>;
            })}
          </ol>
        </div>
      </div>

      <div id="capture" hidden={step!==0}><QuickCapture/></div>
      {aiReady===false&&step<2&&<Alert>
        <Icon name="info"/>
        <AlertTitle>AI 服務尚未設定</AlertTitle>
        <AlertDescription>暫時無法自動辨識與撰寫介紹。照片仍可上傳，資料請自行填寫。</AlertDescription>
      </Alert>}
      {converting&&<p role="status" className="m-0 text-sm text-muted-foreground">正在把 HEIC 照片轉成 JPEG…</p>}
      {rejected.length>0&&<Alert variant="destructive">
        <Icon name="warning"/>
        <AlertTitle>{rejected.length} 張照片沒有加入</AlertTitle>
        <AlertDescription>
          <ul className="flex flex-col gap-0.5">{rejected.slice(0,6).map(r=><li key={r}>{r}</li>)}</ul>
          {rejected.length>6&&<span>…另有 {rejected.length-6} 張</span>}
        </AlertDescription>
        <AlertAction><Button variant="ghost" size="icon-sm" aria-label="關閉提示" onClick={()=>setRejected([])}><Icon name="close"/></Button></AlertAction>
      </Alert>}

      {step===0&&<Card className="mx-auto w-full max-w-thread">
        <CardHeader>
          <CardTitle>上傳與辨識照片</CardTitle>
          <CardDescription>可一次選取多張 · JPEG、PNG、WebP 或 iPhone 的 HEIC · 單張最多 24 MB · 一次最多 {MOST} 張</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <button type="button" onClick={()=>picker.current?.click()}
            className={'flex flex-col items-center gap-2 rounded-lg border border-dashed border-input bg-transparent px-6 py-16 text-center transition-colors hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none '+(dragging?'border-ring bg-muted':'')}>
            <Icon name="cloud_upload" className="size-icon-3xl text-muted-foreground" aria-hidden/>
            <span className="text-sm font-medium text-foreground">把照片拖曳到這裡，或點一下選擇照片</span>
            <span className="text-xs text-muted-foreground">照片只會存進你自己的收藏庫。</span>
          </button>
          {camera&&<Button variant="outline" size="lg" onClick={()=>shooter.current?.click()}>拍照並辨識</Button>}
        </CardContent>
      </Card>}

      {step===1&&current&&<>
        <Card>
          <CardHeader>
            <CardTitle>這批照片的共同資料</CardTitle>
            <CardDescription>填一次，就套用到這批的每一張。填了博物館，同名的系列作也能核對出是哪一件。</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field><FieldLabel htmlFor="shared-visited">參觀時間</FieldLabel>
                <Input id="shared-visited" value={shared.visited} maxLength={60} placeholder="例：2026 年 10 月"
                  onChange={e=>setShared(s=>({...s,visited:e.target.value}))}/></Field>
              <Field><FieldLabel htmlFor="shared-place">參觀地點</FieldLabel>
                <Input id="shared-place" value={shared.place} maxLength={80} placeholder="例：法國巴黎"
                  onChange={e=>setShared(s=>({...s,place:e.target.value}))}/></Field>
              <Field><FieldLabel htmlFor="shared-museum">博物館</FieldLabel>
                <Input id="shared-museum" value={shared.museum} list="add-museums" maxLength={120} placeholder="填了可幫助核對是哪一件"
                  onChange={e=>{const v=e.target.value;setShared(s=>({...s,museum:v}));
                    // Fill it in wherever nobody, human or AI, has said otherwise.
                    setItems(list=>list.map(it=>it.touched.includes('museum')||it.result?.museum?it:{...it,fields:{...it.fields,museum:v}}));}}/></Field>
              <Field><FieldLabel htmlFor="shared-room">收藏展間</FieldLabel>
                <NativeSelect id="shared-room" className="w-full" value={shared.exhibition} onChange={e=>setShared(s=>({...s,exhibition:e.target.value}))}>
                  <NativeSelectOption value="">依博物館分類</NativeSelectOption>
                  {rooms.map(r=><NativeSelectOption key={r.id} value={r.name}>{r.name}</NativeSelectOption>)}
                </NativeSelect></Field>
            </div>
            <datalist id="add-museums">{museums.map(m=><option key={m} value={m}/>)}</datalist>
          </CardContent>
        </Card>

        <Card className="gap-0 overflow-hidden py-0">
          <div className="grid lg:grid-cols-[320px_1fr]">
            <div className="flex flex-col border-border max-lg:border-b lg:border-r">
              <div className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{items.length} 張照片</span>
                  {reading>0&&<span className="text-xs tabular-nums text-muted-foreground">辨識中 {read_}/{recognizable}</span>}
                </div>
                {reading>0&&<Progress value={recognizable?read_/recognizable*100:0} aria-label="辨識進度"/>}
              </div>
              <Separator/>
              <ul aria-label="照片清單" className="flex max-h-frame flex-col overflow-auto">
                {items.map(it=>{const [label,tone]=status(it);return <li key={it.key}>
                  <button type="button" aria-pressed={it.key===current.key} onClick={()=>setSelected(it.key)}
                    className={'flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors hover:bg-accent outline-hidden focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 '+(it.key===current.key?'bg-accent':'')}>
                    <img src={it.preview} alt="" className="size-12 shrink-0 rounded-md object-cover"/>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate text-sm font-medium">{it.fields.title||it.file.name}</span>
                      <span><ToneBadge tone={tone} size="sm">{label}</ToneBadge></span>
                    </span>
                  </button></li>;})}
              </ul>
              <div className="flex flex-wrap gap-2 p-3">
                <Button variant="ghost" size="sm" onClick={()=>picker.current?.click()}><Icon name="add"/>再加入照片</Button>
                {camera&&<Button variant="ghost" size="sm" onClick={()=>shooter.current?.click()}>拍照</Button>}
              </div>
            </div>

            <form className="grid min-w-0 gap-6 p-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" onSubmit={e=>e.preventDefault()}>
              <figure className="flex flex-col gap-2">
                <img src={current.preview} alt="上傳的照片" className="max-h-frame-sm w-full rounded-lg bg-muted object-contain"/>
                {current.blurry&&<p className="m-0 flex items-start gap-2 text-sm">
                  <Icon name="warning" className="mt-0.5 shrink-0 text-warning"/>
                  <span>這張照片有點模糊，辨識和展示效果可能較差。可以的話再拍一張清楚的{current.check&&current.check!=='checking'&&current.check.full?'，或在下方改用館方照片':''}。</span>
                </p>}
                <figcaption className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate" title={current.file.name}>{current.file.name}</span>
                  <Button type="button" variant="ghost" size="sm" onClick={()=>remove(current.key)} disabled={current.save==='saving'}>
                    <Icon name="delete"/>移除這張</Button>
                </figcaption>
              </figure>

              <FieldGroup>
                <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-sm">
                  {current.ai==='working'||current.ai==='waiting'
                    ? <AiThinking status="working" label="AI 正在辨識" activity={current.ai==='waiting'?'排隊中，前面還有其他照片':'比對畫面、簽名與牆上的標籤'}/>
                    : current.ai==='done'&&current.result
                    ? <>
                        <div className="flex flex-wrap items-center gap-2">
                          {current.result.by==='Met 館藏比對'
                            ? <ToneBadge tone="moss" size="sm">館藏照片比對</ToneBadge>
                            : <AiBadge>{current.result.by?`${current.result.by} 辨識`:'AI 辨識'}</AiBadge>}
                          <span className="font-medium">{current.result.recognized?confidenceText[current.result.confidence]
                            :current.result.artist?'AI 認出作者，但無法確定是哪一件作品'
                            :'AI 未能辨識這件作品，已描述畫面內容'}</span>
                        </div>
                        {current.result.evidence&&<p className="text-muted-foreground">依據：{current.result.evidence}</p>}
                        {current.result.signature&&<p className="text-muted-foreground">畫上的簽名：<span className="text-foreground">{current.result.signature}</span></p>}
                        {current.check==='checking'
                          ? <p className="flex items-center gap-2 text-muted-foreground"><ToneBadge tone="indigo" size="sm">核對中</ToneBadge>正在 Wikidata 查這件作品…</p>
                          : current.check&&current.check.note&&<p className="flex flex-wrap items-center gap-2">
                              <ToneBadge size="sm" tone={current.check.status==='confirmed'?'moss':current.check.status==='ambiguous'?'gold':current.check.status==='skipped'?'neutral':'terracotta'}>
                                {({confirmed:'已核對',ambiguous:'系列作',['title-unverified']:'名稱未核實',unverified:'查無此作品',skipped:'未核對'} as const)[current.check.status]}</ToneBadge>
                              <span className={current.check.status==='confirmed'?'text-foreground':'text-muted-foreground'}>{current.check.note}</span>
                              {current.check.url&&<a href={current.check.url} target="_blank" rel="noreferrer" className="text-link underline underline-offset-2">
                                {current.check.url.includes('metmuseum.org')?'查看館方頁面':'查看 Wikidata'}</a>}
                            </p>}
                        {current.check&&current.check!=='checking'&&current.check.image&&<figure className="flex items-end gap-3">
                          <img src={current.check.image} alt="館方照片" className="h-area-sm w-auto rounded-lg bg-card object-contain ring-1 ring-foreground/10"/>
                          <figcaption className="fraunces-caption text-sm text-muted-foreground italic">館方照片，請和你拍的對照一下</figcaption>
                        </figure>}
                        {current.check&&current.check!=='checking'&&current.check.status==='confirmed'&&current.check.full&&
                          <Field orientation="horizontal">
                            <Checkbox id="it-official" checked={Boolean(current.official)}
                              onCheckedChange={on=>patch(current.key,()=>({official:on===true}))} disabled={current.save==='saving'||current.save==='saved'}/>
                            <FieldContent>
                              <FieldLabel htmlFor="it-official">展示時改用館方照片</FieldLabel>
                              <FieldDescription>確認是同一件作品再勾選。你拍的照片會保留在作品的「我的參觀」裡，館方照片的來源會標在作品資料下方。</FieldDescription>
                            </FieldContent>
                          </Field>}
                      </>
                    : current.ai==='failed'
                    ? <div className="flex flex-wrap items-center gap-2"><Icon name="error" className="text-destructive"/>{current.aiError}
                        <Button type="button" variant="outline" size="xs" onClick={()=>patch(current.key,()=>({ai:'waiting'}))}><Icon name="refresh"/>重試</Button></div>
                    : <div className="flex items-center gap-2 text-muted-foreground"><Icon name="info"/>沒有自動辨識，以下欄位請自行填寫</div>}
                </div>

                <Field>
                  <FieldLabel htmlFor="it-title">作品名稱</FieldLabel>
                  <Input id="it-title" value={current.fields.title} maxLength={160} required aria-invalid={current.save==='failed'&&!current.fields.title.trim()||undefined}
                    onChange={e=>edit('title',e.target.value)}/>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  {([['artist','作者'],['english','原文名稱'],['date','年代'],['movement','流派'],['medium','媒材']] as const).map(([k,label])=>
                    <Field key={k}><FieldLabel htmlFor={'it-'+k}>{label}</FieldLabel>
                      <Input id={'it-'+k} value={current.fields[k]} maxLength={k==='movement'?60:160} onChange={e=>edit(k,e.target.value)}/></Field>)}
                  <Field><FieldLabel htmlFor="it-museum">博物館</FieldLabel>
                    <Input id="it-museum" value={current.fields.museum} list="add-museums" onChange={e=>edit('museum',e.target.value)}/></Field>
                  <Field className="sm:col-span-2"><FieldLabel htmlFor="it-kind">類型</FieldLabel>
                    <NativeSelect id="it-kind" className="w-full" value={current.fields.kind} onChange={e=>edit('kind',e.target.value)}>
                      <NativeSelectOption value="flat">畫作／平面作品</NativeSelectOption>
                      <NativeSelectOption value="sculpture">雕塑／立體作品</NativeSelectOption>
                    </NativeSelect>{current.fields.kind==='sculpture'&&<FieldDescription>收藏後先展示照片。可在作品資料匯入館方模型，或選擇以 Tripo 生成。</FieldDescription>}</Field>
                </div>

                <Field>
                  <div className="flex items-center gap-2">
                    <FieldLabel htmlFor="it-description">作品介紹</FieldLabel>
                    {current.aiIntro&&<AiBadge>AI 草稿</AiBadge>}
                  </div>
                  <Textarea id="it-description" rows={6} maxLength={2000} value={current.fields.description}
                    placeholder={aiReady===false?'可以自己寫一段介紹':'AI 辨識後會在這裡草擬介紹，你可以修改'}
                    onChange={e=>edit('description',e.target.value)}/>
                  {aiReady!==false&&<div><AiButton type="button" variant="outline" size="sm"
                    disabled={current.writing||current.ai==='working'} onClick={()=>rewrite(current)}>
                    {current.writing?'正在撰寫…':current.fields.description?'依目前資料重新撰寫':'AI 撰寫介紹'}</AiButton></div>}
                </Field>

                <Field>
                  <FieldLabel htmlFor="it-note">你的記憶</FieldLabel>
                  <Textarea id="it-note" rows={3} maxLength={2000} value={current.fields.note}
                    onChange={e=>edit('note',e.target.value)} placeholder="當天看到這件作品的感覺，只有你會寫這一欄"/>
                  <FieldDescription>AI 的辨識與介紹都是草稿，儲存前請先確認；這一欄只屬於你，AI 不會改寫。</FieldDescription>
                </Field>
                {(current.saveError||(current.ai!=='failed'&&current.aiError))&&
                  <Alert variant="destructive"><Icon name="error"/><AlertDescription>{current.saveError||current.aiError}</AlertDescription></Alert>}
              </FieldGroup>
            </form>
          </div>
        </Card>

        <Card className="sticky bottom-4 z-raised py-3 shadow-lg">
          <CardContent className="flex flex-row flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground" role="status">
              {missing>0?`還有 ${missing} 張需要填寫作品名稱`:reading>0?`AI 仍在辨識 ${reading} 張，可以先儲存已確認的`:'全部資料都已填好'}</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={busy||current.save==='saved'||current.save==='saving'}
                onClick={async()=>{
                  // The last one saved finishes the batch.
                  if(await store(current)&&live.current.every(x=>x.key===current.key||x.save==='saved'))setStep(2);
                }}>只加入這一張</Button>
              <Button disabled={busy||ready===0} onClick={storeAll}>
                <Icon name="check"/>{busy?'正在加入…':`全部加入我的博物館（${ready}）`}</Button>
            </div>
          </CardContent>
        </Card>
      </>}

      {step===2&&<Card className="mx-auto w-full max-w-page">
        <CardHeader className="items-center text-center">
          <Icon name="check_circle" className="mx-auto size-icon-3xl text-muted-foreground"/>
          <CardTitle className="font-heading text-2xl">已加入 {savedItems.length} 件作品</CardTitle>
          <CardDescription>它們已經存進你的收藏庫。到布展工作室就能把它們掛上展間的牆面。</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">{savedItems.map(it=>
            <li key={it.key}><figure className="flex flex-col gap-2">
              <img src={it.saved?.image??it.preview} alt="" className="aspect-square w-full rounded-lg bg-muted object-cover"/>
              <figcaption className="truncate text-sm">{it.saved?.title}</figcaption>
            </figure></li>)}</ul>
        </CardContent>
        <CardFooter className="justify-center gap-2">
          <Button variant="outline" onClick={()=>{
            for(const it of live.current)URL.revokeObjectURL(it.preview);
            setItems([]);setSelected(null);setStep(0);
          }}><Icon name="add"/>再加一批</Button>
          <Button render={<a href="/curate"/>} nativeButton={false}>前往布展工作室<Icon name="arrow_forward"/></Button>
        </CardFooter>
      </Card>}
    </main>
  </div>;
}
