'use client';
// Chooses between the landing page and the museum. The museum is a dynamic
// import so none of the three.js bundle is fetched until the visitor enters.
import dynamic from 'next/dynamic';
import { useState } from 'react';
import Landing from './Landing';
import type { Catalog } from './collection';
import type { Layout } from './exhibition';

const Museum = dynamic(()=>import('./Museum'),{ssr:false});

export default function Entrance({layout,collection}:{layout:Layout;collection:Catalog}){
  const [inside,setInside]=useState(false);
  const count=Object.values(collection).filter(w=>layout.placements.some(p=>p.work===w.id)).length;
  if(!inside) return <Landing collection={collection} count={count} onEnter={()=>setInside(true)}/>;
  return <Museum layout={layout} collection={collection} startInside/>;
}
