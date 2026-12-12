import {Canvas,FabricText,Group,Path} from 'fabric';
import {serif} from './postcard';

type Line={d:string;weight:number};
const line=(d:string,weight=1.5):Line=>({d,weight});
const ring=(radius:number)=>'M '+(90-radius)+' 55 a '+radius+' '+radius+' 0 1 0 '+(2*radius)+' 0 a '+radius+' '+radius+' 0 1 0 '+(-2*radius)+' 0';
const stars=line('M 84 24 L 90 21 L 96 24 L 90 27 Z M 79 87 H 101');
function perforations(){
  let d='M 16 7';
  for(let i=0;i<12;i++)d+=' q 6 9 12 0';
  d+=' h 4 v 7';
  for(let i=0;i<7;i++)d+=' q -9 6 0 12';
  d+=' v 5 h -4';
  for(let i=0;i<12;i++)d+=' q -6 -9 -12 0';
  d+=' h -4 v -5';
  for(let i=0;i<7;i++)d+=' q 9 -6 0 -12';
  return d+' v -7 Z';
}
export const frames={
  seal:{name:'雙圈紀念戳',width:122,textWidth:73,lines:[line(ring(50),3),line(ring(45)),stars]},
  arcade:{name:'拱廊郵戳',width:158,textWidth:109,lines:[line('M 15 98 V 47 Q 15 24 46 19 Q 62 6 90 6 Q 118 6 134 19 Q 165 24 165 47 V 98 Z',3),line('M 21 92 V 48 Q 21 29 49 25 Q 64 12 90 12 Q 116 12 131 25 Q 159 29 159 48 V 92 Z'),stars]},
  ticket:{name:'齒孔郵票框',width:156,textWidth:110,lines:[line(perforations(),2.8),line('M 25 21 H 151 V 89 H 25 Z'),line('M 31 33 V 27 H 42 M 145 33 V 27 H 134 M 31 77 V 83 H 42 M 145 77 V 83 H 134')]},
  wings:{name:'飛翼菱格戳',width:185,textWidth:92,lines:[line('M 26 55 L 49 17 H 131 L 154 55 L 131 93 H 49 Z',2.8),line('M 32 55 L 52 22 H 128 L 148 55 L 128 88 H 52 Z'),line('M 6 39 H 30 M 1 47 H 25 M 6 55 H 21 M 150 39 H 174 M 155 47 H 179 M 159 55 H 174',2),line('M 82 31 H 98 M 82 79 H 98')]}
};
export type Frame=keyof typeof frames;
export type Inscription='日期'|'地點'|'日期與地點'|'空白';
export function stampLines(mode:Inscription,place:string){
  const today=new Intl.DateTimeFormat('sv-SE').format(new Date()).replaceAll('-','.');
  if(mode==='空白')return [];
  if(mode==='日期')return [today];
  return mode==='地點'?[place.trim()]:[place.trim(),today];
}
export function imprint(c:Canvas,frame:Frame,ink:string,lines:string[],x:number,y:number){
  const art=frames[frame];
  const objects:(Path|FabricText)[]=art.lines.map(l=>new Path(l.d,{
    fill:'',stroke:ink,strokeWidth:l.weight,strokeLineCap:'round',strokeLineJoin:'round'
  }));
  lines.forEach((value,i)=>{
    const t=new FabricText(value,{left:90,top:lines.length===1?55:i===0?46:65,
      originX:'center',originY:'center',fontSize:lines.length===1?17:15,fontFamily:serif,fontWeight:600,fill:ink});
    if(t.width>art.textWidth)t.scaleToWidth(art.textWidth);
    objects.push(t);
  });
  const mark=new Group(objects,{left:x,top:y,originX:'center',originY:'center'});
  mark.scaleToWidth(art.width);c.add(mark);c.requestRenderAll();
}
