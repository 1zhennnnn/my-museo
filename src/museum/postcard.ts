import {Canvas,StaticCanvas,FabricImage,FabricObject,FabricText,Group,IText,Textbox} from 'fabric';

export const pageWidth=600,pageHeight=800;
export const papers={
  kraft:'原色牛皮紙',cotton:'象牙棉紙','sage-grid':'鼠尾草方格','rose-ruled':'玫瑰橫線',
  'blue-laid':'霧藍簾紋','lilac-dots':'丁香點陣','pearl-marble':'珍珠大理石紋',herbarium:'植物標本紙',
};
export type Paper=keyof typeof papers;
export const stationery={
  'atelier-easel':'山景畫架','atelier-pans':'袖珍水彩盒','atelier-brushes':'陶罐畫筆','atelier-quill':'紅羽毛墨水瓶',
  'atelier-figure':'沉思木偶','atelier-brayer':'版畫膠輥','atelier-scissors':'鸛鳥刺繡剪','atelier-thread':'金線木軸',
  'atelier-apron':'靛藍工作圍裙','atelier-loupe':'黃銅放大鏡','atelier-sketchbook':'風景摺頁冊','atelier-pot':'青花洗筆杯',
  'field-iris':'靛紫鳶尾','field-ginkgo':'金黃銀杏','field-fig':'蜜熟無花果','field-pomegranate':'石榴剖面',
  'field-holly':'冬青紅果','field-acorns':'橡實雙果','field-kingfisher':'枝頭翠鳥','field-dragonfly':'琥珀蜻蜓',
  'field-coral':'珊瑚枝','field-amethyst':'紫晶洞','field-cowrie':'斑紋寶螺','field-feather':'藍松鴉羽毛',
  'tape-origami':'摺紙飛鶴','tape-lemons':'地中海檸檬','tape-tulips':'豆沙鬱金香','tape-swifts':'青空雨燕',
  'tape-tessera':'菱形馬賽克','tape-scales':'紫藤魚鱗紋','tape-rain':'靛夜細雨','tape-pianola':'自動琴紙捲',
  'tape-sashiko':'刺子繡菱紋','tape-berries':'漿果細枝',
  'ink-telescope':'星象望遠鏡','ink-jelly':'水母紋章','ink-beacon':'港灣燈塔','ink-cat':'月夜坐貓',
  'ink-bridge':'石拱橋印','ink-plume':'孔雀羽印','ink-strawberry':'野草莓章','ink-chalet':'山間木屋',
  'paper-nocturne':'美術館夜場票','paper-tram':'電車轉乘券','paper-library':'圖書借閱卡','paper-botany':'標本登錄籤',
  'paper-hotel':'旅館鑰匙牌','paper-music':'手寫樂譜紙','paper-cinema':'老戲院座票','paper-cargo':'行李託運籤',
  'trip-opera':'劇院望遠鏡','trip-map':'折疊城市地圖','trip-wax':'鳶尾封蠟','trip-camera':'古董蛇腹相機','trip-balloon':'條紋熱氣球','trip-nautilus':'鸚鵡螺','trip-glass':'彩繪玻璃窗','trip-case':'皮革旅行箱','trip-column':'愛奧尼柱頭',
  'mount-instant':'拍立得相紙','mount-film':'電影底片框','mount-arch':'金色拱窗框','mount-linen':'縫線布框','mount-deco':'裝飾藝術金框','mount-scallop':'莓粉蕾絲框',
  'tape-citrus':'香橙切片','tape-check':'莓紅窗格','tape-shells':'扇貝波紋','tape-keys':'古董鑰匙','tape-constellation':'星座連線','tape-olives':'橄欖枝果',
  arch:'拱廊','art-books':'緞帶畫冊',palette:'調色盤','gilt-frame':'鎏金畫框','mosaic-cube':'馬賽克方塊','ruby-glass':'紅琉璃花器',lamp:'綠罩檯燈',fan:'摺扇','gold-spiral':'金色迴旋',porcelain:'青花瓷壺',
  vine:'牽牛花',sun:'微笑太陽',lavender:'薰衣草',poppy:'虞美人',magnolia:'木蘭',swallow:'燕子',butterfly:'斑蝶',fox:'睡狐',mushrooms:'林地野菇',fern:'蕨葉',moon:'星月',
  tape:'紙膠帶','tape-gingham':'玫瑰格紋','tape-stars':'午夜星點','tape-waves':'青海波','tape-botanic':'橄欖葉','tape-checker':'紫棋盤','tape-airmail':'航空斜紋',
  'tape-morning':'牽牛花藤','tape-palmette':'孔雀金扇','tape-delft':'青花瓷紋','tape-loggia':'赤陶拱窗','tape-moonphase':'午夜月相','tape-music':'五線樂譜',
  'ink-acanthus':'莨苕頁角','ink-wreath':'橄欖葉環','ink-rosette':'玫瑰花窗','ink-butterfly':'蝴蝶拓印','ink-lily':'鈴蘭花枝','ink-shell':'貝殼花邊',
  ticket:'入場票根',bookplate:'藏書籤',tag:'牛皮吊牌',memo:'摺角便箋',film:'底片標籤',
  letter:'信封',stamp:'郵票框','stamp-scallop':'海鹽齒孔票框','stamp-arch':'拱窗票框',postmark:'郵戳',cancellation:'方形郵戳','postmark-diamond':'切角郵戳','postmark-wings':'飛翼郵戳',
};
export type Sticker=keyof typeof stationery;
export const shelves={
  '畫室日常':['atelier-easel','atelier-pans','atelier-brushes','atelier-quill','atelier-figure','atelier-brayer','atelier-scissors','atelier-thread','atelier-apron','atelier-loupe','atelier-sketchbook','atelier-pot'],
  '自然採集':['field-iris','field-ginkgo','field-fig','field-pomegranate','field-holly','field-acorns','field-kingfisher','field-dragonfly','field-coral','field-amethyst','field-cowrie','field-feather'],
  '旅行拾物':['trip-opera','trip-map','trip-wax','trip-camera','trip-balloon','trip-nautilus','trip-glass','trip-case','trip-column'],
  '相框裝裱':['mount-instant','mount-film','mount-arch','mount-linen','mount-deco','mount-scallop'],
  '館藏器物':['arch','art-books','palette','gilt-frame','mosaic-cube','ruby-glass','lamp','fan','gold-spiral','porcelain'],
  '花草生靈':['vine','lavender','poppy','magnolia','swallow','butterfly','fox','mushrooms','fern','sun','moon'],
  '紙膠帶':['tape-origami','tape-lemons','tape-tulips','tape-swifts','tape-tessera','tape-scales','tape-rain','tape-pianola','tape-sashiko','tape-berries',
    'tape-citrus','tape-check','tape-shells','tape-keys','tape-constellation','tape-olives','tape-morning','tape-palmette','tape-delft','tape-loggia','tape-moonphase','tape-music','tape','tape-gingham','tape-stars','tape-waves','tape-botanic','tape-checker','tape-airmail'],
  '花紋印章':['ink-telescope','ink-jelly','ink-beacon','ink-cat','ink-bridge','ink-plume','ink-strawberry','ink-chalet',
    'ink-acanthus','ink-wreath','ink-rosette','ink-butterfly','ink-lily','ink-shell'],
  '票券標籤':['paper-nocturne','paper-tram','paper-library','paper-botany','paper-hotel','paper-music','paper-cinema','paper-cargo',
    'ticket','bookplate','tag','memo','film'],
  '郵票郵戳':['letter','stamp','stamp-scallop','stamp-arch','postmark','cancellation','postmark-diamond','postmark-wings'],
} satisfies Record<string,Sticker[]>;
export interface PostcardDraft {format?:'journal'|'kraft';workId:string;place:string;date:string;scene:string}
export const serif='"Songti TC","Noto Serif CJK TC",Georgia,serif';
const ink='#51463b';
const fixed={selectable:false,evented:false};
const asset=(key:string)=>'/postcard/'+key+'.png';
export function serialize(c:Canvas){return JSON.stringify(c.toObject(['name','selectable','evented']));}
function named(obj:FabricObject,name:string){return Object.assign(obj,{name});}
function title(value:string,x:number,y:number,max:number,size:number,options:object={}){
  const t=new FabricText(value,{left:x,top:y,fill:ink,fontFamily:serif,fontSize:size,originX:'left',originY:'center',...fixed,...options});
  if(t.width>max)t.scaleToWidth(max);
  return t;
}
export async function loadPhoto(src:string,signal:AbortSignal){
  return FabricImage.fromURL(src,{crossOrigin:'anonymous',signal});
}

// Find room for each new batch without moving photos the visitor already arranged.
export function placePhotos(c:Canvas,photos:FabricImage[]){
  if(!photos.length)return;
  const existing=c.getObjects().filter(o=>(o as {name?:string}).name==='artwork');
  const total=existing.length+photos.length;
  const columns=Math.ceil(Math.sqrt(total*pageWidth/pageHeight));
  const rows=Math.ceil(total/columns);
  const cellWidth=(pageWidth-56)/columns,cellHeight=Math.min(360,(pageHeight-80)/rows);
  const bounds=existing.map(o=>o.getBoundingRect());
  const cells=Array.from({length:rows*columns},(_,i)=>{
    const left=28+(i%columns)*cellWidth,top=40+Math.floor(i/columns)*cellHeight;
    const overlap=bounds.reduce((area,r)=>area+
      Math.max(0,Math.min(left+cellWidth,r.left+r.width)-Math.max(left,r.left))*
      Math.max(0,Math.min(top+cellHeight,r.top+r.height)-Math.max(top,r.top)),0);
    return {x:left+cellWidth/2,y:top+cellHeight/2,overlap};
  }).sort((a,b)=>a.overlap-b.overlap).slice(0,photos.length).sort((a,b)=>a.y-b.y||a.x-b.x);
  c.discardActiveObject();
  photos.forEach((img,i)=>{
    img.scale(Math.min(cellWidth*.91/img.width,cellHeight*.91/img.height));
    img.set({left:cells[i].x,top:cells[i].y,originX:'center',originY:'center'});
    c.add(named(img,'artwork'));img.setCoords();
  });
  if(photos.length===1)c.setActiveObject(photos[0]);
  c.requestRenderAll();
}
export function currentPaper(c?:StaticCanvas):Paper{
  const key=(c?.backgroundImage as {name?:string}|undefined)?.name;
  return key&&Object.hasOwn(papers,key)?key as Paper:'kraft';
}
export async function setPaper(c:StaticCanvas,key:Paper,signal:AbortSignal){
  const paper=await FabricImage.fromURL('/journal/'+key+'.jpg',{signal});signal.throwIfAborted();
  named(paper,key);
  paper.set({left:0,top:0,originX:'left',originY:'top',scaleX:pageWidth/paper.width,scaleY:pageHeight/paper.height,...fixed});
  c.backgroundColor='#c9a575';c.backgroundImage?.dispose();c.backgroundImage=paper;c.requestRenderAll();
}
export async function restorePage(c:StaticCanvas,d:PostcardDraft,signal:AbortSignal){
  await c.loadFromJSON(d.scene,undefined,{signal});signal.throwIfAborted();
  if(d.format==='kraft')return;
  for(const o of c.getObjects()){
    const name=(o as {name?:string}).name;
    const caption=name==='artwork'&&!(o instanceof FabricImage);
    const printed=!o.selectable&&name!=='visitPlace'&&name!=='artwork';
    if(caption||printed){
      c.remove(o);continue;
    }
    if(!d.format){
      o.set({left:63+o.left*.55,top:144+o.top*.55,scaleX:o.scaleX*.55,scaleY:o.scaleY*.55});o.setCoords();
    }
  }
  await setPaper(c,'kraft',signal);
}
export function addText(c:Canvas,value:string,color:string,font:string){
  const t=new Textbox(value,{left:pageWidth/2,top:pageHeight/2,width:240,fontSize:21,lineHeight:1.5,
    fill:color,fontFamily:font,splitByGrapheme:true});
  c.add(t);c.setActiveObject(t);c.requestRenderAll();return t;
}
export async function addSticker(c:Canvas,key:Sticker,place:string,date:string,signal:AbortSignal){
  const img=await FabricImage.fromURL(asset(key),{signal});signal.throwIfAborted();
  let object:FabricObject=img;
  const dated=key.startsWith('postmark')||key==='cancellation';
  if(dated){
    img.set({left:0,top:0});
    const location=title(place.trim()||'MY MUSEO',0,-28,220,30,{originX:'center',fill:'#914e45'});
    const when=title(date,0,30,220,26,{originX:'center',fill:'#914e45'});
    object=new Group([img,location,when]);
  }
  const stamp=dated||key.startsWith('stamp');
  const tape=key.startsWith('tape');
  const label=shelves['票券標籤'].some(item=>item===key);
  const wideTrim=key==='ink-shell'||(tape&&img.width/img.height>6);
  object.scaleToWidth(key.startsWith('mount-')?250:wideTrim?208:tape?152:label?178:dated?149:stamp?108:121);
  object.set({left:stamp?487:319,top:stamp?656:387,angle:tape?-12:key==='postmark'?-8:0});
  c.add(object);c.setActiveObject(object);c.requestRenderAll();
}
// Store a sampled local photo in the visit draft so undo and reopening need no upload.
export async function localImage(file:File,signal:AbortSignal){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();signal.throwIfAborted();
    const scale=Math.min(1,2200/Math.max(img.naturalWidth,img.naturalHeight));
    const tmp=document.createElement('canvas');tmp.width=Math.max(1,Math.round(img.naturalWidth*scale));tmp.height=Math.max(1,Math.round(img.naturalHeight*scale));
    tmp.getContext('2d')!.drawImage(img,0,0,tmp.width,tmp.height);
    // JPEG, not PNG: a photo is opaque, and the page is copied to the account, where a PNG photo would be several times the size.
    return loadPhoto(tmp.toDataURL('image/jpeg',.88),signal);
  }finally{URL.revokeObjectURL(url);}
}
export {IText};
