'use client';
// The air on the front door. Three layers, all of them CSS: the landing is the
// one page that deliberately never touches WebGL, so nothing here may cost a
// canvas. What it is standing in for is the hall behind the door — cold light
// moving through the dark, drifting motes, and pieces of the visitor's own
// collection adrift out of focus.
import {useMemo} from 'react';
import type {Work} from './collection';

/** Deterministic, so the sky is the same on the server and in the browser. */
function dice(seed:number){
  let n=seed>>>0;
  return ()=>((n=(n*1664525+1013904223)>>>0)/4294967296);
}

/**
 * A field of motes as one element's box-shadow, rather than one node each: a
 * hundred absolutely positioned dots would be a hundred things for the
 * compositor to keep, and this is three. Laid out over two screens' height and
 * scrolled by exactly one, so the loop has no seam.
 */
function motes(seed:number,count:number,tint:string){
  const roll=dice(seed);
  return Array.from({length:count},()=>
    `${(roll()*100).toFixed(2)}vw ${(roll()*200).toFixed(2)}vh 0 0 ${tint}`).join(',');
}

const layers=[
  {seed:9131,count:70,size:1,tint:'#b9ccf5',drift:'210s',fade:.34},
  {seed:4477,count:46,size:1.5,tint:'#dbe6ff',drift:'150s',fade:.5},
  {seed:2029,count:24,size:2,tint:'#f2f5ff',drift:'104s',fade:.72},
];

export default function Sky({works}:{works:Work[]}){
  const dust=useMemo(()=>layers.map(l=>({...l,shadow:motes(l.seed,l.count,l.tint)})),[]);
  // Out-of-focus pieces of the collection, the same idea as the shards adrift
  // beyond the hall's platform: the front door is made of their museum too.
  const adrift=useMemo(()=>{
    const roll=dice(70119);
    return works.filter(w=>w.image).slice(0,9).map(w=>{
      const span=9+roll()*8;
      return {id:w.id,image:w.image!,
        left:roll()*86, top:roll()*74, span,
        spot:`${(roll()*100).toFixed(0)}% ${(roll()*100).toFixed(0)}%`,
        dx:(roll()-.5)*9, dy:(roll()-.5)*7, tilt:(roll()-.5)*16,
        span_s:(46+roll()*40).toFixed(0), wait:(-roll()*40).toFixed(0)};
    });
  },[works]);
  return <div className="landing-sky" aria-hidden="true">
    <i className="landing-aurora"/>
    <i className="landing-horizon"/>
    <div className="landing-adrift">
      {adrift.map(f=><span key={f.id} style={{
        backgroundImage:`url(${f.image})`, backgroundPosition:f.spot,
        left:f.left+'%', top:f.top+'%', width:f.span+'vw', height:f.span*.72+'vw',
        ['--dx' as string]:f.dx+'vw', ['--dy' as string]:f.dy+'vh',
        ['--tilt' as string]:f.tilt+'deg',
        animationDuration:f.span_s+'s', animationDelay:f.wait+'s',
      }}/>)}
    </div>
    {dust.map(l=><i key={l.seed} className="landing-dust" style={{
      width:l.size+'px', height:l.size+'px', opacity:l.fade,
      boxShadow:l.shadow, animationDuration:l.drift,
    }}/>)}
  </div>;
}
