import type {Work} from './collection';

export const papers = {cream:'#f5eddc', rose:'#efdfd9', sage:'#e3e7d9'};
export const inks = {arch:'#945244', leaf:'#4f6858', star:'#6c577e'};
export type Seal = keyof typeof inks;
export interface Impression {kind:Seal; x:number; y:number}
export interface PostcardDraft {
  workId:string; message:string; signature:string; paper:keyof typeof papers;
  stamps:Impression[]; date:string;
}
export const cardWidth=1500, cardHeight=1000;
const serif='"Songti TC","Noto Serif CJK TC","PMingLiU",Georgia,serif';

function lines(ctx:CanvasRenderingContext2D, text:string, width:number) {
  return text.split(/\r?\n/).flatMap(paragraph=>{
    const result:string[]=[];
    let row='';
    for(const char of paragraph){
      if(row && ctx.measureText(row+char).width>width){result.push(row);row='';}
      row+=char;
    }
    result.push(row);
    return result;
  });
}

function seal(ctx:CanvasRenderingContext2D, stamp:Impression){
  ctx.save();
  ctx.translate(stamp.x*cardWidth,stamp.y*cardHeight);
  ctx.rotate(stamp.kind==='leaf'?.13:-.11);
  ctx.strokeStyle=inks[stamp.kind];ctx.fillStyle=ctx.strokeStyle;
  ctx.globalAlpha=.9;ctx.lineWidth=3.5;
  for(const r of [56,49]){
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
  }
  ctx.beginPath();
  if(stamp.kind==='arch'){
    ctx.rect(-25,18,50,5);
    for(const w of [19,12]){
      ctx.moveTo(-w,17);ctx.lineTo(-w,-4);ctx.arc(0,-4,w,Math.PI,2*Math.PI);ctx.lineTo(w,17);
    }
  }else if(stamp.kind==='leaf'){
    ctx.moveTo(-20,24);ctx.quadraticCurveTo(-33,-12,22,-26);ctx.quadraticCurveTo(37,10,-20,24);
    ctx.moveTo(-25,30);ctx.lineTo(17,-18);ctx.moveTo(-7,10);ctx.lineTo(-10,-7);
  }else{
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,r=i%2?10:i%4?21:30;
      if(i)ctx.lineTo(r*Math.cos(a),r*Math.sin(a));else ctx.moveTo(r,0);
    }
    ctx.closePath();
  }
  ctx.stroke();ctx.restore();
}

export function drawPostcard(canvas:HTMLCanvasElement, work:Work, draft:PostcardDraft, image:HTMLImageElement|null){
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('無法繪製明信片');
  const accent='#826e52', dark='#3c372f';
  ctx.fillStyle=papers[draft.paper];ctx.fillRect(0,0,cardWidth,cardHeight);
  ctx.strokeStyle='#baaa90';ctx.lineWidth=2;ctx.strokeRect(28,28,1444,944);
  ctx.fillStyle=dark;ctx.font='28px Georgia,serif';ctx.fillText('MY MUSEO',68,95);
  ctx.textAlign='right';ctx.font='21px Georgia,serif';ctx.fillText(draft.date,1430,95);ctx.textAlign='left';
  ctx.strokeStyle='#bcad97';ctx.beginPath();ctx.moveTo(68,120);ctx.lineTo(1432,120);ctx.stroke();
  // A mounted print keeps every aspect ratio uncropped.
  ctx.fillStyle='#fffaf0';ctx.fillRect(69,168,735,692);
  if(image){
    const scale=Math.min(687/image.naturalWidth,643/image.naturalHeight);
    const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
    ctx.drawImage(image,436-w/2,514-h/2,w,h);
  }else{
    ctx.fillStyle=dark;ctx.textAlign='center';ctx.font='44px '+serif;
    ctx.fillText(work.title,436,510,640);
    ctx.font='24px '+serif;ctx.fillText(work.medium||work.artist,436,574,640);ctx.textAlign='left';
  }
  ctx.save();ctx.translate(427,170);ctx.rotate(-.055);ctx.fillStyle='#c7b995a8';ctx.fillRect(-93,-15,186,30);ctx.restore();
  ctx.fillStyle=dark;ctx.font='36px '+serif;ctx.fillText(work.title,73,914,728);
  ctx.fillStyle=accent;ctx.font='23px '+serif;ctx.fillText([work.artist,work.date].filter(Boolean).join('　·　'),74,948,728);
  ctx.fillStyle=accent;ctx.font='italic 47px Georgia,serif';ctx.fillText('Post Card',869,238);
  ctx.strokeStyle='#c6b9a4';ctx.lineWidth=1.5;
  for(let y=375;y<=749;y+=62){ctx.beginPath();ctx.moveTo(869,y);ctx.lineTo(1422,y);ctx.stroke();}
  let size=35,rows:string[],spacing:number;
  do{
    ctx.font=size+'px '+serif;rows=lines(ctx,draft.message,550);spacing=Math.min(62,Math.max(size+3,410/rows.length));
    if(rows.length*spacing<=446 || size<=12)break;
    size-=1;
  }while(true);
  ctx.fillStyle=dark;
  rows.forEach((row,i)=>ctx.fillText(row,871,361+spacing*i,550));
  ctx.font='32px '+serif;ctx.textAlign='right';ctx.fillText(draft.signature,1420,854,540);ctx.textAlign='left';
  ctx.fillStyle=accent;ctx.font='24px '+serif;ctx.fillText(work.museum||'My Museo',870,941,550);
  draft.stamps.forEach(stamp=>seal(ctx,stamp));
}
