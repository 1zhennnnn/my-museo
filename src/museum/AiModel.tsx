'use client';
import {useEffect,useRef,useState} from 'react';
import MuseumModelSearch from './MuseumModelSearch';
import type {Work} from './collection';
import {AiButton} from '@/components/ui/ai-button';
import {Button} from '@/components/ui/button';
import {Spinner} from '@/components/ui/spinner';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle,AlertDialogTrigger} from '@/components/ui/alert-dialog';

interface Status{ready:boolean;message?:string;cost:{credits:number;usd:number};balance?:number|null}

export default function AiModel({work,onSaved}:{work:Work;onSaved:(work:Work)=>void}){
  const [status,setStatus]=useState<Status|null>(null);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const url=`/api/works/${encodeURIComponent(work.id)}/model/ai`;
  const fileInput=useRef<HTMLInputElement>(null);
  const [checking,setChecking]=useState(true);
  const active=work.media?.find(m=>m.kind==='model');
  const has=work.media?.some(m=>m.kind==='model'&&m.name.startsWith('AI 立體模型'));
  useEffect(()=>{
    if(work.kind!=='sculpture')return;
    let live=true;setNote('');setChecking(true);setStatus(null);
    fetch(url).then(r=>r.ok?r.json():null).then(s=>{if(live)setStatus(s);}).catch(()=>{}).finally(()=>{if(live)setChecking(false);});
    return ()=>{live=false;};
  },[url,work.kind]);
  if(work.kind!=='sculpture'||!work.image?.startsWith('/api/works/'))return null;

  async function make(){
    setBusy(true);setNote('');
    try{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmGeneration:true})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'產生失敗，請再試一次。');
      onSaved(data as Work);
      setNote('已改用 Tripo 模型展示，作品照片已保留。');
      setStatus(s=>s&&{...s,balance:s.balance==null?s.balance:s.balance-s.cost.credits});
    }catch(e){setNote(e instanceof Error?e.message:'產生失敗，請再試一次。');}
    finally{setBusy(false);}
  }

  async function importFile(file:File){
    if(file.size>64*1024*1024){setNote('模型上限為 64 MB。');return;}
    setBusy(true);setNote('');
    try{
      const query=new URLSearchParams({kind:'model',work:work.id,display:'first',name:'館方模型 · '+file.name.slice(0,135)});
      const response=await fetch('/api/exhibit-media?'+query,{method:'POST',body:file});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'模型匯入失敗。');
      onSaved(data);setNote('已匯入館方模型並用於展示。');
    }catch(e){setNote(e instanceof Error?e.message:'模型匯入失敗。');}
    finally{setBusy(false);}
  }

  const cost=status?.cost;
  const short=status?.balance!=null&&cost!=null&&status.balance<cost.credits;
  return <section className="flex flex-col gap-2 rounded-lg border border-border px-4 py-3 text-sm" aria-label="立體展示">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-medium">立體展示</span>
      <span>{active?'展示中 · '+active.name:'展示中 · 作品照片'}</span>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <input ref={fileInput} type="file" accept=".glb" className="hidden" onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file)void importFile(file);
      }}/>
      <Button size="sm" variant="outline" disabled={busy} onClick={()=>fileInput.current?.click()}>匯入館方 GLB</Button>
      {status?.ready&&cost&&<AlertDialog>
        <AlertDialogTrigger render={<AiButton variant="outline" size="sm" disabled={busy||short}/>}>
          {has?'以 Tripo 重新生成':'以 Tripo 生成'}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>用 Tripo 產生立體模型？</AlertDialogTitle>
            <AlertDialogDescription>
              會把你收藏時的照片送到 Tripo，扣 {cost.credits} 點（約 US${cost.usd.toFixed(2)}）。
              {status.balance!=null&&` 目前剩 ${status.balance} 點。`}產生的背面與細節是 AI 推測，不一定和實物相同。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={()=>void make()}>扣點並產生</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
    </div>
    <p className="m-0 text-muted-foreground">
      從館方下載同一件作品可再利用的 GLB 後匯入（上限 64 MB）。
      {work.source?.startsWith('https://')&&<a className="ml-1 underline" href={work.source} target="_blank" rel="noreferrer">查看這件作品的館藏資料</a>}
    </p>
    <p className="m-0 text-muted-foreground">
      {checking?'正在確認 Tripo 設定…':!status?'暫時無法取得 Tripo 狀態。':
       !status.ready?(status.message||'Tripo 尚未設定。'):
       short?`Tripo 點數不足（剩 ${status.balance} 點，生成需 ${cost!.credits} 點）。`:
       `選用 Tripo 生成需 ${cost!.credits} 點，目前餘額 ${status.balance} 點。確認後才會送出照片。`}
    </p>
    <MuseumModelSearch key={work.id} work={work} onSaved={onSaved}/>
    {busy&&<span role="status"><Spinner/>正在處理模型…</span>}
    {note&&<p role="status" className="m-0">{note}</p>}
  </section>;
}
