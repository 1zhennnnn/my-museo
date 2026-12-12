'use client';
import {useEffect,useMemo,type ReactNode} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {Furnishing} from './freeBuild';
import {sharedTexture} from './surfaces';

function Slab({width,height,depth,y,radius,children}:{width:number;height:number;depth:number;y:number;radius:number;children:ReactNode}){
  const geometry=useMemo(()=>new RoundedBoxGeometry(width,height,depth,2,radius),[width,height,depth,radius]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} position-y={y} castShadow receiveShadow>{children}</mesh>;
}

export function StudioFurniture({piece,selected}:{piece:Furnishing;selected:boolean}){
  const {width,depth,height}=piece;
  const bench=piece.kind==='bench';
  const source=useLoader(T.TextureLoader,bench?'/materials/oak.jpg':'/materials/marble_01-diff.jpg');
  const grain=useMemo(()=>{
    const map=source.clone();
    // Use a single stone slab from the paving atlas, keeping grout off the pedestal.
    if(!bench){map.offset.set(.70,.57);map.repeat.set(.28,.20);}
    map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;return map;
  },[source,bench]);
  useEffect(()=>()=>grain.dispose(),[grain]);
  const weave=sharedTexture('bench-linen',(ctx,size)=>{
    ctx.fillStyle='#999';ctx.fillRect(0,0,size,size);
    for(let x=0;x<size;x+=4){ctx.fillStyle='#bbb';ctx.fillRect(x,0,2,size);}
    for(let y=0;y<size;y+=4){ctx.fillStyle='#777';ctx.fillRect(0,y,size,1);}
  },128,[5,2],false);
  const pad=Math.min(.13,height*.28),apron=Math.min(.09,height*.17),leg=height-pad-apron;
  const foot=Math.min(width,depth)*.055;
  const lip=Math.min(.065,height*.13);
  const brass=<meshStandardMaterial color="#b48a54" metalness={.68} roughness={.33}/>;
  const stone=<meshStandardMaterial map={grain} color="#eee5d7" roughness={.46}/>;
  return <group position={[piece.p[0],0,piece.p[1]]} rotation-y={piece.angle*Math.PI/180} userData={{furniture:piece.id}}>
    {bench?<>
      <Slab width={width} height={pad} depth={depth} radius={Math.min(.055,pad*.4)} y={height-pad/2}>
        <meshStandardMaterial color="#69786d" roughness={.91} bumpMap={weave} bumpScale={.0015}/>
      </Slab>
      <Slab width={width*.99} height={.014} depth={depth*.99} radius={.006} y={height-pad+.021}>
        <meshStandardMaterial color="#536358" roughness={.86}/>
      </Slab>
      <Slab width={width*.96} height={apron} depth={depth*.91} y={leg+apron/2} radius={.018}>
        <meshStandardMaterial map={grain} color="#96765b" roughness={.52}/>
      </Slab>
      {[-1,1].flatMap(x=>[-1,1].map(z=><group key={x+','+z} position={[x*width*.397,0,z*depth*.32]}>
        <mesh position-y={leg/2} castShadow><cylinderGeometry args={[foot*1.45,foot,leg,16]}/><meshStandardMaterial color="#634b39" roughness={.56}/></mesh>
        <mesh position-y={leg*.075}><cylinderGeometry args={[foot*1.09,foot*1.02,leg*.15,16]}/>{brass}</mesh>
      </group>))}
    </>:<>
      <Slab width={width*.96} height={lip} depth={depth*.96} y={lip/2} radius={.013}>{stone}</Slab>
      <Slab width={width*.89} height={lip*.45} depth={depth*.89} y={lip*1.225} radius={.007}>{brass}</Slab>
      <Slab width={width*.92} height={height-lip*2.45} depth={depth*.92} y={(height+lip*.45)/2} radius={.018}>{stone}</Slab>
      <Slab width={width} height={lip} depth={depth} y={height-lip/2} radius={.019}>{stone}</Slab>
    </>}
    {selected&&<mesh scale={[width*.78,depth*.8,1]} position-y={.024} rotation-x={-Math.PI/2} raycast={()=>{}}>
      <ringGeometry args={[1,1.015,64]}/><meshBasicMaterial color="#bb6339"/>
    </mesh>}
  </group>;
}
