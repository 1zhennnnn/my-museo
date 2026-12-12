import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {storeWork} from '@/server/exhibition';
import {isOfficial,officialImage} from '@/server/officialImage';
import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import {queueIntros} from '@/server/autoIntro';
import {recognizeCapture,UNTITLED} from '@/server/captureRecognition';
import {paidAllowed} from '@/server/paidAi';
import type {Work} from '@/museum/collection';
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  const max=24*1024*1024;
  const bad=(error:string)=>Response.json({error},{status:400});
  if(Number(request.headers.get('content-length'))>max+65536)return bad('單張照片上限為 24 MB。');
  const form=await request.formData().catch(()=>null);
  if(!form)return bad('請選擇照片。');
  const text=(key:string)=>String(form.get(key)??'').trim();
  const title=text('title'),kind=text('kind'),file=form.get('image');
  if(!title||title.length>160||!['flat','sculpture'].includes(kind)||!(file instanceof File)||!file.size||file.size>max)return bad('請填寫作品名稱、類型，並選擇 24 MB 以內的照片。');
  const original=Buffer.from(await file.arrayBuffer());
  let display,format;
  try{
    const input=sharp(original,{limitInputPixels:64000000});
    format=(await input.metadata()).format;
    if(!['jpeg','png','webp'].includes(format??''))return bad('請使用 JPEG、PNG 或 WebP。');
    display=await input.rotate().resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer({resolveWithObject:true});
  }catch{return bad('無法解碼照片，請檢查格式與尺寸。');}
  // The museum's own open picture, when the visitor chose to hang it: it
  // becomes what is shown, and their photo stays the original ("我拍的照片").
  // If it cannot be fetched or decoded, their photo is shown as before.
  let credit:string|undefined;
  const officialUrl=text('official');
  if(officialUrl&&isOfficial(officialUrl)){
    const got=await officialImage(officialUrl);
    if(got)try{
      display=await sharp(got.bytes,{limitInputPixels:200_000_000}).rotate()
        .resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer({resolveWithObject:true});
      credit=got.credit;
    }catch{/* keep the visitor's photo */}
  }
  // The catalogue page the check found, for 「查看館藏資料」.
  const sourceUrl=text('source');
  const source=/^https:\/\/(www\.metmuseum\.org|www\.wikidata\.org)\/[\w/.%?=&-]*$/.test(sourceUrl)?sourceUrl:undefined;
  // The visitor's own note. Nothing but they may ever write this field, which
  // is why it is stored on the work rather than on where the work happens to
  // hang: moving a piece must not lose what they remember of seeing it.
  const note=text('note');
  if(note.length>2000)return bad('個人筆記最多 2000 字。');
  // When and where they saw it. Free text on purpose: a visit is remembered
  // as "去年秋天" as often as it is as a date, and the record should not
  // force one into the other.
  const visited=text('visited'), place=text('place');
  if(visited.length>60||place.length>80)return bad('參觀時間或地點太長。');
  const captureKey=text('captureKey');
  if(captureKey&&!/^[0-9a-f]{32}$/.test(captureKey))return bad('無法辨認這次拍攝，請重新選取照片。');
  const id=captureKey?'capture-'+captureKey:randomUUID(),image='/api/works/'+id;
  const description=text('description'), english=text('english');
  if(description.length>2000||english.length>200)return bad('作品介紹或原文名稱太長。');
  const work:Work={id,title,kind:kind as Work['kind'],english,artist:text('artist'),date:text('date'),medium:text('medium'),movement:text('movement').slice(0,60)||undefined,description,
    // Set by the upload page when the introduction started as an AI draft.
    aiIntro:description&&text('aiIntro')==='1'?true:undefined,
    museum:text('museum'),exhibition:text('exhibition'),note:note||undefined,
    visited:visited||undefined,place:place||undefined,
    image,original:image+'?original=1',aspect:display.info.width/display.info.height,
    ...(credit?{credit}:{}),...(source?{source}:{})};
  const saved=storeWork(account.id,work,original,display.data,'image/'+format);
  if(!saved)return Response.json({error:'這次拍攝已經存過了，請重新選取照片。'},{status:409});
  // 拍照即收藏 asks for recognition: it runs in the background and fills the
  // record while it is still untitled; the page polls /api/works/[id]/recognition.
  const recognizing=text('recognize')==='1'&&saved===work&&title===UNTITLED;
  if(recognizing)recognizeCapture(account.id,id,original,paidAllowed(account));
  // A named work saved without an introduction gets one written in the background.
  queueIntros(account.id);
  return Response.json({...saved,...(recognizing?{recognizing:true}:{})},{status:saved===work?201:200});
}
