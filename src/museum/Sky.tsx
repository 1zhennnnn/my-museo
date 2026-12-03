'use client';
// The room on the front door. Three layers, all of them CSS: the landing is
// the one page that deliberately never mounts a canvas, so nothing here may
// cost WebGL. What it stands in for is the rotunda behind the door — a dawn
// sky, an arcade, a floor that holds it all upside down, and pieces of the
// visitor's own collection hanging in the bays.
import {useMemo} from 'react';
import type {Work} from './collection';

/** Deterministic, so the room is the same on the server and in the browser. */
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
  {seed:9131,count:60,size:1,tint:'#ffffffb3',drift:'210s',fade:.42},
  {seed:4477,count:38,size:1.5,tint:'#fff3e4',drift:'150s',fade:.5},
  {seed:2029,count:18,size:2,tint:'#ffffff',drift:'104s',fade:.62},
];

/**
 * The arcade, as a ring seen from inside it. Each bay is turned in space and
 * pushed back, so the colonnade curves away instead of lying flat across the
 * page — which is the one thing a row of rounded rectangles could never do.
 * The middle bay is left standing behind the cube.
 */
const bays=[
  {key:'l2',left:-5,width:30,height:72,turn:42,push:-50,tone:.5},
  {key:'l1',left:13,width:28,height:82,turn:20,push:-250,tone:.68},
  {key:'c', left:34,width:32,height:90,turn:0,push:-430,tone:.9},
  {key:'r1',left:59,width:28,height:82,turn:-20,push:-250,tone:.68},
  {key:'r2',left:75,width:30,height:72,turn:-42,push:-50,tone:.5},
];

export default function Sky({works}:{works:Work[]}){
  const dust=useMemo(()=>layers.map(l=>({...l,shadow:motes(l.seed,l.count,l.tint)})),[]);
  // Pictures hanging in the bays, drifting barely at all — the same idea as
  // the covers on the piers of the real rotunda.
  const hung=useMemo(()=>{
    const roll=dice(70119);
    return works.filter(w=>w.image).slice(0,6).map(w=>{
      const span=7+roll()*6;
      return {id:w.id,image:w.image!,
        left:roll()*88, top:14+roll()*42, span,
        spot:`${(roll()*100).toFixed(0)}% ${(roll()*100).toFixed(0)}%`,
        dx:(roll()-.5)*4, dy:(roll()-.5)*4, tilt:(roll()-.5)*7,
        span_s:(52+roll()*44).toFixed(0), wait:(-roll()*40).toFixed(0)};
    });
  },[works]);
  return <div className="landing-sky" aria-hidden="true">
    <i className="landing-dawn"/>
    <div className="landing-arcade">
      {bays.map(b=><i key={b.key} style={{
        left:b.left+'%', width:b.width+'%', height:b.height+'%',
        ['--tone' as string]:String(b.tone),
        transform:`translate3d(0,0,${b.push}px) rotateY(${b.turn}deg)`,
      }}/>)}
    </div>
    <div className="landing-adrift">
      {hung.map(f=><span key={f.id} style={{
        backgroundImage:`url(${f.image})`, backgroundPosition:f.spot,
        left:f.left+'%', top:f.top+'%', width:f.span+'vw', height:f.span*.76+'vw',
        ['--dx' as string]:f.dx+'vw', ['--dy' as string]:f.dy+'vh',
        ['--tilt' as string]:f.tilt+'deg',
        animationDuration:f.span_s+'s', animationDelay:f.wait+'s',
      }}/>)}
    </div>
    <i className="landing-floor"/>
    {dust.map(l=><i key={l.seed} className="landing-dust" style={{
      width:l.size+'px', height:l.size+'px', opacity:l.fade,
      boxShadow:l.shadow, animationDuration:l.drift,
    }}/>)}
  </div>;
}
