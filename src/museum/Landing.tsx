'use client';
// The front door. Nothing here touches WebGL: the museum's 3D scene is only
// mounted once the visitor chooses to go in, so the first paint is immediate
// and the heavy canvas never loads for someone who is just looking.
import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import type { Catalog, Work } from './collection';
import { isFlat } from './collection';

// Three columns drifting at different speeds. Each is doubled so the loop has
// no seam, and the whole thing stops dead under prefers-reduced-motion.
function DriftingWall({works}:{works:Work[]}){
  const columns=useMemo(()=>{
    const flat=works.filter(isFlat).filter(w=>w.image);
    if(!flat.length)return [];
    const out:Work[][]=[[],[],[]];
    flat.forEach((w,i)=>out[i%3].push(w));
    return out.map(column=>column.length?column:flat.slice(0,1));
  },[works]);
  if(!columns.length)return null;
  return <div className="landing-wall" aria-hidden="true">
    {columns.map((column,i)=>
      <div className="landing-column" key={i} style={{animationDuration:`${58+i*17}s`}}>
        {[...column,...column,...column].map((w,j)=>
          <img key={w.id+'-'+j} src={w.image} alt="" loading={j<3?'eager':'lazy'} draggable={false}/>)}
      </div>)}
  </div>;
}

export default function Landing({collection,count,onEnter}:{
  collection:Catalog; count:number; onEnter:()=>void;
}){
  const works=useMemo(()=>Object.values(collection),[collection]);
  const [leaving,setLeaving]=useState(false);
  // Hold the fade long enough to read as a transition rather than a cut.
  function enter(){
    if(leaving)return;
    setLeaving(true);
    window.setTimeout(onEnter,620);
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Enter'||e.code==='Space'){e.preventDefault();enter();}
    };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });
  return <div className={'landing'+(leaving?' leaving':'')}>
    <DriftingWall works={works}/>
    <div className="landing-veil" aria-hidden="true"/>

    <header className="landing-top">
      <span className="brand"><span className="brand-mark"><Icon name="museum" size={24}/></span>My Museo</span>
      <a className="text-link" href="/curate">布展工作室 →</a>
    </header>

    <main className="landing-body">
      <p className="landing-eyebrow"><i/>THE VIRTUAL GALLERY</p>
      <h1 className="landing-title">
        {'光與形之間'.split('').map((c,i)=>
          <span key={i} style={{animationDelay:`${.22+i*.085}s`}}>{c}</span>)}
      </h1>
      <p className="landing-sub" lang="en">Between Light &amp; Form</p>
      <p className="landing-meta">常設展覽　·　幻境大廳與個別展間　·　{count} 件展品</p>
      <div className="landing-actions">
        <button className="landing-enter" onClick={enter}>
          <Icon name="walk" size={19}/>進入博物館
        </button>
        <span className="landing-hint">按 Enter 也可進入</span>
      </div>
    </main>

    <footer className="landing-foot">
      <span>WASD 行走　·　拖曳環視　·　走進門洞進入展間</span>
      <span>需支援 WebGL 2 的瀏覽器</span>
    </footer>
  </div>;
}
