'use client';
import {useEffect,useRef,useState} from 'react';
import type {Work} from './collection';
import {mediaUrl} from './exhibitMedia';
export function ExhibitPlayback({work,automatic,level,onScreen}:{work:Work;automatic:boolean;level:number;onScreen:(id:string,el:HTMLVideoElement|null)=>void}){
  const video=useRef<HTMLVideoElement>(null),audio=useRef<HTMLAudioElement>(null);
  const movie=work.media?.find(m=>m.kind==='video'),sound=work.media?.find(m=>m.kind==='audio');
  const [subtitle,setSubtitle]=useState(''),[error,setError]=useState('');
  const caption=work.media?.find(m=>m.kind==='caption');
  useEffect(()=>{
    const film=video.current,speaker=audio.current;
    if(film)onScreen(work.id,film);
    if(automatic)for(const el of [film,speaker])if(el)void el.play().catch(()=>{});
    return ()=>{film?.pause();speaker?.pause();if(film)onScreen(work.id,null);};
  },[work.id,movie?.id,sound?.id,automatic,onScreen]);
  useEffect(()=>{for(const el of [video.current,audio.current])if(el)el.volume=level;},[level,movie?.id,sound?.id]);
  function captions(){
    const track=video.current?.textTracks[0];
    if(track)setSubtitle(Array.from(track.activeCues??[]).map(c=>(c as VTTCue).text).join(' '));
  }
  return <div className="rounded-lg bg-background/95 p-2 text-sm text-foreground shadow" aria-label="展品播放控制">
    <strong>{work.title}</strong>
    {movie&&<video ref={video} onTimeUpdate={captions} controls playsInline preload="metadata" loop={automatic} aria-label={'播放'+work.title} className="block max-h-24 w-full" src={mediaUrl(movie.id)} onError={()=>setError('此瀏覽器無法播放這段影片。')}>
      {caption&&<track kind="captions" default srcLang="zh-Hant" label={caption.name} src={mediaUrl(caption.id)}/>}</video>}
    {sound&&<audio ref={audio} controls preload="metadata" loop={automatic} className="max-w-full" src={mediaUrl(sound.id)} onError={()=>setError('此瀏覽器無法播放這段錄音。')}/>}
    {subtitle&&<div aria-live="off">{subtitle}</div>}{error&&<p role="status">{error}</p>}
  </div>;
}
