'use client';
// The way in. There is no separate front page any more: the hall is the front
// page, as the reference has it, so this only waits for the museum's bundle
// and then hands over — the opening shot inside it is what a visitor sees
// first, and it holds a complete composition from its own first frame.
import dynamic from 'next/dynamic';
import Logo from './Logo';
import type { Catalog } from './collection';
import type { Layout } from './exhibition';

const Museum = dynamic(()=>import('./Museum'),{
  ssr:false,
  loading:()=><div className="doorway"><Logo size={58}/>
    <span className="doorway-mark">My Museo</span>
    <span className="doorway-note">正在開啟幻境大廳…</span></div>,
});

export default function Entrance({layout,collection}:{layout:Layout;collection:Catalog}){
  return <Museum layout={layout} collection={collection} startInside intro/>;
}
