'use client';
// The front door. Nothing here touches WebGL: the museum's 3D scene is only
// mounted once the visitor chooses to go in, so the first paint is immediate
// and the heavy canvas never loads for someone who is just looking.
import { useEffect, useMemo, useState } from 'react';
import Cube from './Cube';
import Sky from './Sky';
import Icon from './Icon';
import type { Catalog } from './collection';

export default function Landing({collection,count,onEnter}:{
  collection:Catalog; count:number; onEnter:()=>void;
}){
  const works=useMemo(()=>Object.values(collection),[collection]);
  const [leaving,setLeaving]=useState(false);
  // Entering blows the cube apart and flies through the gap, so the hold here
  // is the length of that shot, not an arbitrary fade.
  function enter(){
    if(leaving)return;
    setLeaving(true);
    window.setTimeout(onEnter,900);
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Enter'||e.code==='Space'){e.preventDefault();enter();}
    };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });
  return <div className={'landing'+(leaving?' leaving':'')}>
    {/* Behind the cube, and behind the veil that keeps the title legible. */}
    <Sky works={works}/>
    <Cube works={works} blown={leaving}/>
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
        <span className="landing-hint">拖曳方塊轉層　·　拖曳背景轉整顆　·　按 Enter 進入</span>
      </div>
      <button className="landing-skip" onClick={onEnter}>略過開場動畫</button>
    </main>

    <footer className="landing-foot">
      <span>WASD 行走　·　拖曳環視　·　點擊門洞進入展間</span>
      <span>需支援 WebGL 2 的瀏覽器</span>
    </footer>
  </div>;
}
