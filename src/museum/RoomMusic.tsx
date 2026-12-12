'use client';
import {useEffect,useRef,useState} from 'react';
import {audioFile,builtInMusic,isUploadId,maxAudioBytes,type RoomMusic,type TrackId,type UploadedTrack} from './music';

function canPlayFile(file:File):Promise<boolean>{
  return new Promise(resolve=>{
    const el=document.createElement('audio'),url=URL.createObjectURL(file);
    const timer=window.setTimeout(()=>finish(false),15000);
    function finish(ok:boolean){
      window.clearTimeout(timer);el.onloadedmetadata=null;el.onerror=null;
      el.removeAttribute('src');el.load();URL.revokeObjectURL(url);resolve(ok);
    }
    el.preload='metadata';el.onloadedmetadata=()=>finish(el.duration>0);el.onerror=()=>finish(false);el.src=url;
  });
}
export function MusicSettings({music,library,onUpload,onChange}:{music?:RoomMusic;library:UploadedTrack[];onUpload:(track:UploadedTrack)=>void;onChange:(music?:RoomMusic)=>void}){
  const preview=useRef<HTMLAudioElement>(null),mounted=useRef(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  // A file can finish uploading while a different edit has changed the room draft.
  const current=useRef({music,onChange});
  current.current={music,onChange};
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  useEffect(()=>{if(music&&preview.current)preview.current.volume=music.volume;},[music]);
  function choose(track:TrackId){
    current.current.onChange({volume:.45,loop:true,...current.current.music,track});
  }
  async function upload(file:File){
    setMessage('');
    if(file.size>maxAudioBytes){setMessage('每首配樂上限為 32 MB。');return;}
    setBusy(true);
    try{
      if(!await canPlayFile(file))throw Error('瀏覽器無法播放這個音檔，請試試 MP3、M4A、WAV 或 OGG。');
      const name=file.name.replace(/\.[^.]+$/,'').trim().slice(0,160)||'我的配樂';
      const res=await fetch('/api/music?'+new URLSearchParams({name}),{method:'POST',body:file});
      const result=await res.json();
      if(!res.ok)throw Error(result.error||'上傳失敗，請重試。');
      const track:UploadedTrack=result;
      onUpload(track);
      if(mounted.current){choose(track.id);setMessage('已加入我的配樂。按「儲存配置」後，訪客就能在這間展廳聽到。');}
    }catch(error){if(mounted.current)setMessage(error instanceof Error?error.message:'上傳失敗，請重試。');}
    finally{if(mounted.current)setBusy(false);}
  }
  const name=music?(isUploadId(music.track)?library.find(t=>t.id===music.track)?.name??'我的配樂':builtInMusic[music.track].name):'無配樂';
  function option(id:keyof typeof builtInMusic){
    const track=builtInMusic[id],seconds=track.seconds;
    return <option key={id} value={id}>{track.name} · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</option>;
  }
  return <details className="rounded-md border px-3 py-2">
    <summary className="cursor-pointer">展間配樂 · {name}</summary>
    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
      <label>曲目 <select aria-label="展間配樂曲目" disabled={busy} value={music?.track??''} onChange={e=>{setMessage('');if(e.target.value)choose(e.target.value as TrackId);else onChange(undefined);}}>
        <option value="">無配樂</option>
        <optgroup label="古典樂">{option('bach')}{option('satie')}{option('chopin')}</optgroup>
        <optgroup label="短篇氛圍">{option('keys')}{option('bells')}{option('drift')}</optgroup>
        {!!library.length&&<optgroup label="我的配樂">{library.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
      </select></label>
      <label className="grid gap-1">上傳自己的音樂 <small>MP3、M4A（AAC）、WAV、OGG · 每首最多 32 MB</small>
        <input type="file" aria-label="上傳自己的音樂" disabled={busy} accept=".mp3,.m4a,.wav,.ogg,.oga,audio/mpeg,audio/mp4,audio/wav,audio/ogg" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);}}/>
      </label>
      {music&&<><label>音量 <input type="range" min="0" max="1" step=".05" value={music.volume} onChange={e=>onChange({...music,volume:e.target.valueAsNumber})}/></label>
        <label><input type="checkbox" checked={music.loop} onChange={e=>onChange({...music,loop:e.target.checked})}/> 循環</label>
        <audio ref={preview} key={music.track} controls preload="metadata" loop={music.loop} src={audioFile(music.track)} aria-label="試聽展間配樂"/></>}
      <a href="/audio/credits.txt" target="_blank" rel="noreferrer">古典樂演奏與授權</a>
    </div>
    {(busy||message)&&<p role="status" className="mt-2 text-sm">{busy?'正在匯入音檔…':message}</p>}
  </details>;
}
export function VisitMusic({music}:{music:RoomMusic}){
  const player=useRef<HTMLAudioElement>(null);
  const [muted,setMuted]=useState(()=>{try{return localStorage.getItem('museo-music-muted')==='yes';}catch{return false;}});
  const [playing,setPlaying]=useState(false);
  useEffect(()=>{
    const el=player.current!;
    el.volume=music.volume;
  },[music.volume,music.track]);
  useEffect(()=>{
    const el=player.current!;
    if(!muted)void el.play().catch(()=>{});
    return ()=>el.pause();
  },[music.track,muted]);
  function toggle(){
    const el=player.current!;
    const mute=!el.paused;
    if(mute)el.pause();else void el.play().catch(()=>{});
    setMuted(mute);
    try{localStorage.setItem('museo-music-muted',mute?'yes':'no');}catch{}
  }
  return <><audio ref={player} src={audioFile(music.track)} loop={music.loop} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)}/>
    <button onClick={toggle} aria-label={playing?'靜音展間音樂':'播放展間音樂'}>{playing?'靜音':'開啟音樂'}</button></>;
}
