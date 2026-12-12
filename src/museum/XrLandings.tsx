'use client';
import {useMemo} from 'react';
import type {Vec3} from './collection';
import {hallLandings as landings} from './petalHall';
import {XrPanel,panelCanvas} from './XrPanel';

function Station({index,travel}:{index:number;travel:(at:Vec3,yaw:number)=>void}){
  const current=landings[index],destinations=landings.filter(p=>p!==current);
  const canvas=useMemo(()=>{
    const c=panelCanvas(520,260),g=c.getContext('2d')!;
    g.fillStyle='#43343b';g.fillRect(0,0,c.width,c.height);
    g.textAlign='center';g.fillStyle='#e6ce9c';g.font='28px serif';g.fillText(current.name+' · 樓層傳送',260,46);
    destinations.forEach((p,i)=>{g.strokeStyle='#b49a74';g.strokeRect(20,66+i*88,480,76);
      g.fillStyle='#fff4df';g.font='36px serif';g.fillText(p.name,260,116+i*88);});return c;
  },[current]);
  const [x,y,z]=current.at;
  return <XrPanel name={'樓層傳送 · '+current.name} canvas={canvas} position={[x+.48,y+1.28,z-.98]} width={.72} reach={3.7}
    press={({x,y})=>{const i=Math.floor((y-66)/88);if(x<20||x>500||y<66||(y-66)%88>76)return;
      const dest=destinations[i];if(dest)travel(dest.at,dest.yaw);}}/>;
}
export function XrLandings({travel}:{travel:(at:Vec3,yaw:number)=>void}){
  return landings.map((p,i)=><Station key={p.name} index={i} travel={travel}/>);
}
