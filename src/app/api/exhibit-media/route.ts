import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {database,readCatalog,readWork,storeWork} from '@/server/exhibition';
import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import {audioRange,soundType} from '@/server/music';
import {mediaLabels,type MediaKind} from '@/museum/exhibitMedia';
import {isPlainGlb} from '@/server/glb';

const limit=64*1024*1024;
const fail=(error:string,status=400)=>Response.json({error},{status});
async function serve(request:Request){
  const account=await currentAccount();if(!account)return signedOut();
  const id=new URL(request.url).searchParams.get('id')??'',db=database();
  const row=db.prepare('SELECT mime,length(data) AS n FROM exhibit_media WHERE owner=? AND id=?').get(account.id,id);
  if(!row)return new Response(null,{status:404});
  const size=Number(row.n),range=request.headers.get('range');
  const bounds=range?audioRange(range,size):[0,size-1];
  if(!bounds)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  const [a,b]=bounds;
  const headers=new Headers({'Content-Type':String(row.mime),'Content-Length':String(b-a+1),'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
  if(range)headers.set('Content-Range',`bytes ${a}-${b}/${size}`);
  const body=request.method==='HEAD'?null:db.prepare('SELECT substr(data,?,?) AS data FROM exhibit_media WHERE owner=? AND id=?').get(a+1,b-a+1,account.id,id)!.data as Uint8Array;
  return new Response(body?new Uint8Array(body):null,{status:range?206:200,headers});
}
export {serve as GET,serve as HEAD};
async function decode(kind:MediaKind,bytes:Buffer){
  if(kind==='view'||kind==='page'){
    const img=sharp(bytes,{limitInputPixels:64000000});
    if(!['jpeg','png','webp'].includes((await img.metadata()).format??''))return;
    return {bytes:await img.rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).webp({quality:90}).toBuffer(),mime:'image/webp'};
  }
  let mime:string|null=null;
  if(kind==='audio')mime=soundType(bytes);
  if(kind==='video'){
    if(bytes.toString('ascii',4,8)==='ftyp'&&bytes.includes(Buffer.from('vide')))mime='video/mp4';
    if(bytes.length>32&&bytes.readUInt32BE(0)===0x1a45dfa3&&bytes.subarray(0,512).includes('webm')&&['V_VP8','V_VP9','V_AV1'].some(codec=>bytes.includes(codec)))mime='video/webm';
  }
  if(kind==='caption'&&bytes.length<512000&&/^\uFEFF?WEBVTT(?:\s|$)/.test(bytes.toString('utf8')))mime='text/vtt; charset=utf-8';
  if(kind==='model'&&isPlainGlb(bytes))mime='model/gltf-binary';
  return mime?{bytes,mime}:undefined;
}
export async function POST(request:Request){
  if(foreign(request))return fail('來源無效',403);
  const account=await currentAccount();if(!account)return signedOut();
  const q=new URL(request.url).searchParams,kind=q.get('kind') as MediaKind,name=q.get('name')?.trim(),existing=q.get('work');
  if(!Object.hasOwn(mediaLabels,kind)||!name||name.length>160||!request.body)return fail('請選擇作品素材與名稱。');
  if(existing&&!Object.hasOwn(readCatalog(account.id),existing))return fail('找不到作品。',404);
  if(!existing&&kind==='caption')return fail('請先選擇字幕所屬的作品。');
  if(Number(request.headers.get('content-length'))>limit)return fail('每個檔案上限為 64 MB。',413);
  const reader=request.body.getReader(),chunks:Uint8Array[]=[];let n=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();return fail('每個檔案上限為 64 MB。',413);}chunks.push(value);}}finally{reader.releaseLock();}
  let bytes:Buffer=Buffer.concat(chunks,n),poster:Buffer|undefined;
  const contentType=request.headers.get('content-type')??'';
  if(contentType.startsWith('multipart/form-data')){
    const form=await new Response(new Uint8Array(bytes),{headers:{'content-type':contentType}}).formData().catch(()=>null);
    const file=form?.get('file'),cover=form?.get('cover');
    if(!(file instanceof File)||!(cover instanceof File)||cover.size>2*1024*1024)return fail('影片封面格式無效。');
    bytes=Buffer.from(await file.arrayBuffer());
    poster=await sharp(Buffer.from(await cover.arrayBuffer()),{limitInputPixels:4000000}).resize({width:900,withoutEnlargement:true}).webp().toBuffer().catch(()=>undefined);
  }
  const asset=await decode(kind,bytes).catch(()=>undefined);
  if(!asset)return fail('無法讀取這個格式。模型請使用內嵌材質的 GLB（支援 Draco）。',415);
  const id=randomUUID(),workId=existing??randomUUID(),db=database();
  const mark=kind==='audio'?'<path d="M195 205h22l8-13 10 35 14-97 13 133 14-87 12 35 17-70 13 119 16-99 14 48 11-29 12 32h50" fill="none" stroke="#d7ba89" stroke-width="5" stroke-linejoin="round"/>':
    kind==='model'?'<path d="m320 130 64 36v74l-64 35-64-35v-74zm0 73 64-37m-64 37-64-37m64 37v72" fill="none" stroke="#d7ba89" stroke-width="4"/>':'<path d="m293 148 86 52-86 52z" fill="#d7ba89"/>';
  const cover=existing?null:poster??(kind==='page'||kind==='view'?asset.bytes:await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#343838"/>'+mark+'</svg>')).webp().toBuffer());
  const dimensions=cover?await sharp(cover).metadata():null;
  db.exec('BEGIN IMMEDIATE');
  try{
    if(cover)storeWork(account.id,{id:workId,title:name,kind:kind==='model'?'sculpture':'flat',artist:'',date:'',description:'',english:'',medium:mediaLabels[kind],image:'/api/works/'+workId,aspect:(dimensions?.width??640)/(dimensions?.height??400)},cover,cover,'image/webp');
    if(Number(db.prepare('SELECT count(*) AS n FROM exhibit_media WHERE owner=? AND work=?').get(account.id,workId)!.n)>=64){db.exec('ROLLBACK');return fail('每件作品最多 64 個素材。');}
    const first=existing&&kind==='model'&&q.get('display')==='first';
    const rank=db.prepare(first
      ? 'SELECT coalesce(min(rank),1)-1 AS rank FROM exhibit_media WHERE owner=? AND work=?'
      : 'SELECT coalesce(max(rank),0)+1 AS rank FROM exhibit_media WHERE owner=? AND work=?').get(account.id,workId)!.rank;
    db.prepare('INSERT INTO exhibit_media(id,owner,work,kind,name,mime,data,rank) VALUES(?,?,?,?,?,?,?,?)').run(id,account.id,workId,kind,name,asset.mime,asset.bytes,rank);
    db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return Response.json(readWork(account.id,workId),{status:201});
}
export async function DELETE(request:Request){
  if(foreign(request))return fail('來源無效',403);
  const account=await currentAccount();if(!account)return signedOut();
  const id=new URL(request.url).searchParams.get('id')??'',db=database();
  const row=db.prepare('DELETE FROM exhibit_media WHERE owner=? AND id=? RETURNING work').get(account.id,id);
  return row?Response.json(readWork(account.id,String(row.work))):fail('找不到素材。',404);
}

export async function PATCH(request:Request){
  if(foreign(request))return fail('來源無效',403);
  const account=await currentAccount();if(!account)return signedOut();
  const q=new URL(request.url).searchParams,id=q.get('id')??'',step=Number(q.get('direction'));
  if(![-1,1].includes(step))return fail('排序無效。');
  const db=database();db.exec('BEGIN IMMEDIATE');
  try{
    const row=db.prepare('SELECT work FROM exhibit_media WHERE owner=? AND id=?').get(account.id,id);
    if(!row){db.exec('ROLLBACK');return fail('找不到素材。',404);}
    const ids=db.prepare('SELECT id FROM exhibit_media WHERE owner=? AND work=? ORDER BY rank,rowid').all(account.id,row.work).map(r=>String(r.id));
    const from=ids.indexOf(id),to=from+step;
    if(to>=0&&to<ids.length)[ids[from],ids[to]]=[ids[to],ids[from]];
    const update=db.prepare('UPDATE exhibit_media SET rank=? WHERE owner=? AND id=?');
    ids.forEach((key,i)=>update.run(i,account.id,key));
    db.exec('COMMIT');return Response.json(readWork(account.id,String(row.work)));
  }catch(e){db.exec('ROLLBACK');throw e;}
}
