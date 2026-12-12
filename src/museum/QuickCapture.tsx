'use client';
import {asJpeg,isHeicFile,photoAccept} from './heic';
import {useEffect,useRef,useState} from 'react';
import {Camera} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '@/components/ui/card';
import type {Work} from './collection';
import WorkEditor from './WorkEditor';

interface Capture {file:File; key:string; visited:string; kind:'flat'|'sculpture'}
type Recognition=
  |{state:'running'}
  |{state:'done';title:string;artist:string;checked:boolean;note:string}
  |{state:'unrecognized';note:string}
  |{state:'failed';note:string};
const POLL=2000, GIVE_UP=4*60_000;

export default function QuickCapture(){
  const input=useRef<HTMLInputElement>(null);
  const sending=useRef(false);
  const [kind,setKind]=useState<Capture['kind']>('flat');
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState<Capture|null>(null);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState<Work|null>(null);
  const [recognize,setRecognize]=useState(true);
  const [recognition,setRecognition]=useState<Recognition|null>(null);
  // Only the latest capture is followed; earlier ones still finish on the server.
  const following=useRef('');

  async function follow(id:string){
    following.current=id;
    const until=Date.now()+GIVE_UP;
    while(following.current===id&&Date.now()<until){
      await new Promise(done=>setTimeout(done,POLL));
      if(following.current!==id)return;
      try{
        const response=await fetch('/api/works/'+encodeURIComponent(id)+'/recognition',{cache:'no-store'});
        if(!response.ok)continue;
        const data=await response.json() as {recognition:Recognition|null;work:Work};
        if(following.current!==id)return;
        if(!data.recognition){setRecognition(null);return;}
        setRecognition(data.recognition);
        if(data.recognition.state!=='running'){setSaved(data.work);return;}
      }catch{/* offline for a moment: try again */}
    }
    if(following.current===id)setRecognition({state:'failed',note:'辨識還沒完成，稍後可以到作品頁查看。'});
  }

  useEffect(()=>{
    if(!pending)return;
    const hold=(event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener('beforeunload',hold);
    return ()=>window.removeEventListener('beforeunload',hold);
  },[pending]);

  async function collect(capture:Capture){
    if(sending.current)return;
    sending.current=true;setBusy(true);setPending(capture);setError('');
    try{
      const body=new FormData();
      body.set('image',capture.file);
      body.set('captureKey',capture.key);
      body.set('kind',capture.kind);
      body.set('title','未命名作品');
      body.set('visited',capture.visited);
      if(recognize)body.set('recognize','1');
      const response=await fetch('/api/works',{method:'POST',body});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'收藏失敗。');
      setSaved(data);setPending(null);
      if(data.recognizing){setRecognition({state:'running'});void follow(data.id);}
      else{following.current='';setRecognition(null);}
    }catch(err){
      setError(err instanceof TypeError?'連線中斷，照片仍在本頁，可以重試。':err instanceof Error?err.message:'收藏失敗，請重試。');
    }finally{sending.current=false;setBusy(false);}
  }

  return <Card className="mx-auto w-full max-w-thread">
    <CardHeader>
      <CardTitle>拍照即收藏</CardTitle>
      <CardDescription>拍下作品並確認照片，就會存入收藏庫，接著自動辨識作品名稱與作者。認不出來也沒關係，可以回來再補。</CardDescription>
    </CardHeader>
    <CardContent className="flex flex-col items-start gap-3">
      <label className="flex items-center gap-2 text-sm">作品類型
        <select className="rounded border p-1" value={kind} disabled={busy} onChange={e=>setKind(e.target.value as Capture['kind'])}>
          <option value="flat">平面作品</option><option value="sculpture">立體作品</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={recognize} disabled={busy} onChange={e=>setRecognize(e.target.checked)}/>
        自動辨識作品（先用免費的館藏比對，比不中才用 AI）
      </label>
      <input ref={input} type="file" accept={photoAccept} capture="environment" className="hidden"
        onChange={async e=>{
          const picked=e.target.files?.[0];e.target.value='';
          if(!picked)return;
          let file=picked;
          if(isHeicFile(picked)){
            setBusy(true);setError('');
            try{file=await asJpeg(picked);}
            catch{setBusy(false);setError('這張 HEIC 照片無法轉換，請改用 JPEG。');return;}
            setBusy(false);
          }
          if(file.size>24*1024*1024){setError('單張照片上限為 24 MB。');return;}
          const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
          void collect({file,key,kind,visited:new Date().toLocaleDateString('sv-SE')});
        }}/>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="lg" disabled={busy} onClick={()=>input.current?.click()}><Camera aria-hidden="true"/>{busy?'正在收藏…':saved?'再拍一張':'拍照即收藏'}</Button>
        {pending&&!busy&&<Button variant="outline" onClick={()=>void collect(pending)}>重試收藏</Button>}
      </div>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <div role="status" className="text-sm">{busy?'正在儲存照片…':saved&&!pending?'已存入收藏庫':''}</div>
      {saved&&<div className="grid w-full gap-3">
        <div className="flex items-center gap-3"><img src={saved.image} alt="最近收藏的作品" className="size-16 rounded-md object-cover"/><span>{saved.title}</span></div>
        {recognition&&<div role="status" className="text-sm">
          {recognition.state==='running'&&<p className="text-muted-foreground">正在辨識作品…完成後會自動填入名稱與作者。</p>}
          {recognition.state==='done'&&<p>認出：《{recognition.title}》{recognition.artist&&'　'+recognition.artist}<span className={recognition.checked?'text-success':'text-warning'}>　{recognition.checked?'已核對':'請確認'}</span><br/><span className="text-muted-foreground">{recognition.note}作品介紹會由免費 AI 接著寫好。</span></p>}
          {(recognition.state==='unrecognized'||recognition.state==='failed')&&<p className="text-muted-foreground">{recognition.note}</p>}
        </div>}
        {recognition?.state!=='running'&&<WorkEditor key={saved.id+':'+saved.title} work={saved} onSaved={setSaved}/>}
        <a href="/curate" className="text-sm underline">到布展工作室查看收藏庫</a>
      </div>}
    </CardContent>
  </Card>;
}
