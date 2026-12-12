'use client';
import {useLayoutEffect,useRef} from 'react';

interface Grain {
  x:number; y:number;
  startX:number; startY:number;
  bend:number; delay:number; size:number; ink:string;
  dx:number; dy:number;
}

const padding=46;
const duration=1420;
const gold=['#fff7d2','#f7d99b','#ffe9b6','#ecc386','#fffbea'];

// Use the browser's actual line breaks, including for mixed CJK and Latin
// titles. The same text remains in the document for assistive technology.
function sampleTitle(title:HTMLElement,width:number,height:number):Grain[]{
  const mask=document.createElement('canvas');
  mask.width=width;mask.height=height;
  const ctx=mask.getContext('2d');
  const node=title.firstChild;
  if(!ctx||!node?.textContent)return [];
  const style=getComputedStyle(title);
  ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
  ctx.letterSpacing=style.letterSpacing;
  ctx.textAlign='center';ctx.fillStyle='#fff';
  const range=document.createRange(),lines:string[]=[];
  let previousY=-Infinity,offset=0;
  for(const char of node.textContent){
    range.setStart(node,offset);offset+=char.length;range.setEnd(node,offset);
    const top=range.getBoundingClientRect().top;
    if(Math.abs(top-previousY)>2){lines.push('');previousY=top;}
    lines[lines.length-1]+=char;
  }
  const lineHeight=parseFloat(style.lineHeight);
  lines.forEach((line,index)=>{
    const text=line.trim();
    const metrics=ctx.measureText(text);
    const middle=padding+(index+.5)*lineHeight;
    ctx.fillText(text,width/2,middle+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2);
  });
  const pixels=ctx.getImageData(0,0,width,height).data;
  const step=Math.max(1.4,parseFloat(style.fontSize)/32,Math.sqrt(title.offsetWidth*title.offsetHeight/15500));
  const grains:Grain[]=[];
  for(let row=0,y=padding;y<height-padding;row++,y+=step){
    for(let x=padding+(row%2)*step/2;x<width-padding;x+=step){
      const alpha=pixels[(Math.floor(y)*width+Math.floor(x))*4+3]/255;
      if(alpha<.18)continue;
      const edge=Math.floor(Math.random()*4),along=Math.random();
      grains.push({x,y,startX:edge===0?2:edge===1?width-2:along*width,
        startY:edge===2?2:edge===3?height-2:along*height,
        bend:(Math.random()-.5)*57,delay:.19*x/width+.12*Math.random(),
        size:step*(.48+.28*alpha+.08*Math.random()),ink:gold[Math.floor(Math.random()*gold.length)],dx:0,dy:0});
    }
  }
  return grains;
}

export function ParticleTitle({text}:{text:string}){
  const titleRef=useRef<HTMLElement>(null),canvasRef=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const title=titleRef.current!,canvas=canvasRef.current!;
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let grains:Grain[]=[],frame=0,start=0,last=0,width=0,height=0,disposed=false;
    let cursor:{x:number;y:number}|null=null;
    function wake(){if(!frame&&grains.length)frame=requestAnimationFrame(draw);}
    function draw(now:number){
      frame=0;
      if(!start)start=now;
      const elapsed=Math.min(1,(now-start)/duration);
      const damping=1-Math.exp(-Math.min(60,now-last)/52);
      last=now;
      ctx!.clearRect(0,0,width,height);
      let settling=false;
      for(const g of grains){
        const t=Math.max(0,Math.min(1,(elapsed-g.delay)/(1-g.delay)));
        const left=(1-t)**3;
        const arc=Math.sin(t*Math.PI)*left;
        let dx=0,dy=0;
        if(cursor&&t>.8){
          const ax=g.x-cursor.x,ay=g.y-cursor.y,d=Math.hypot(ax,ay);
          if(d>0&&d<31){const force=15*(1-d/31)**2;dx=ax/d*force;dy=ay/d*force;}
        }
        g.dx+=(dx-g.dx)*damping;g.dy+=(dy-g.dy)*damping;
        if(Math.abs(dx-g.dx)+Math.abs(dy-g.dy)>.06)settling=true;
        const x=g.x+(g.startX-g.x)*left+arc*g.bend+g.dx;
        const y=g.y+(g.startY-g.y)*left-arc*22+g.dy;
        ctx!.fillStyle=g.ink;
        ctx!.globalAlpha=Math.min(1,t*6);
        ctx!.fillRect(x-g.size/2,y-g.size/2,g.size,g.size);
      }
      ctx!.globalAlpha=1;
      if(elapsed<1||settling)wake();
    }
    function rebuild(){
      if(disposed)return;
      cancelAnimationFrame(frame);frame=0;cursor=null;
      title.classList.remove('woven');grains=[];
      if(motion.matches||!title.offsetWidth||!title.offsetHeight)return;
      width=title.offsetWidth+2*padding;height=title.offsetHeight+2*padding;
      grains=sampleTitle(title,width,height);
      if(!grains.length)return;
      const scale=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
      canvas.style.width=width+'px';canvas.style.height=height+'px';
      ctx!.setTransform(scale,0,0,scale,0,0);
      title.classList.add('woven');wake();
    }
    function leave(){if(cursor){cursor=null;wake();}}
    function move(e:PointerEvent){
      if(!grains.length||e.pointerType==='touch'||e.buttons){leave();return;}
      const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      if(x<padding-31||x>width-padding+31||y<padding-31||y>height-padding+31){leave();return;}
      cursor={x,y};wake();
    }
    const size=new ResizeObserver(rebuild);size.observe(title);
    motion.addEventListener('change',rebuild);
    document.fonts.ready.then(rebuild);
    document.fonts.addEventListener('loadingdone',rebuild);
    window.addEventListener('pointermove',move,{passive:true});
    window.addEventListener('blur',leave);
    document.addEventListener('pointerleave',leave);
    rebuild();
    return ()=>{
      disposed=true;cancelAnimationFrame(frame);size.disconnect();
      motion.removeEventListener('change',rebuild);document.fonts.removeEventListener('loadingdone',rebuild);
      window.removeEventListener('pointermove',move);window.removeEventListener('blur',leave);
      document.removeEventListener('pointerleave',leave);
      title.classList.remove('woven');
    };
  },[text]);
  return <span className="visit-lettering"><strong ref={titleRef}>{text}</strong><canvas aria-hidden="true" ref={canvasRef}/></span>;
}
