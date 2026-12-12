import sharp from 'sharp';
import {readAsset,readWork,replaceDisplay} from '@/server/exhibition';
import {findOfficial} from '@/server/findOfficial';
import {isOfficial,officialImage} from '@/server/officialImage';
import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
export const dynamic='force-dynamic';

/**
 * The museum's own picture for a work already in the collection.
 *  GET    finds one (no AI is asked), or says there is none.
 *  POST   {full, source} hangs it; the visitor's photo stays the original.
 *  DELETE hangs the visitor's photo again.
 * Only works whose pictures are stored here (uploaded or seeded) take part.
 */
type Ctx={params:Promise<{id:string}>};
const display=(bytes:Buffer)=>sharp(bytes,{limitInputPixels:200_000_000}).rotate()
  .resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer({resolveWithObject:true});

async function stored(request:Request,ctx:Ctx){
  if(foreign(request))return {error:new Response(null,{status:403})};
  const account=await currentAccount();
  if(!account)return {error:signedOut()};
  const {id}=await ctx.params;
  const work=readWork(account.id,id);
  if(!work||!work.image?.startsWith('/api/works/'))return {error:Response.json({ok:false,error:'找不到這件作品。'},{status:404})};
  return {owner:account.id,id,work};
}

export async function GET(request:Request,ctx:Ctx){
  const s=await stored(request,ctx);
  if('error' in s)return s.error;
  const candidate=await findOfficial(s.owner,s.work).catch(()=>null);
  return Response.json({ok:true,candidate});
}

export async function POST(request:Request,ctx:Ctx){
  const s=await stored(request,ctx);
  if('error' in s)return s.error;
  const body=await request.json().catch(()=>null);
  const full=typeof body?.full==='string'?body.full:'', sourceUrl=typeof body?.source==='string'?body.source:'';
  if(!isOfficial(full))return Response.json({ok:false,error:'這張圖片不是可使用的館方照片。'},{status:400});
  const got=await officialImage(full);
  if(!got)return Response.json({ok:false,error:'館方照片下載失敗，請稍後再試。'},{status:502});
  let picture;
  try{picture=await display(got.bytes);}catch{return Response.json({ok:false,error:'館方照片無法讀取。'},{status:502});}
  const source=/^https:\/\/(www\.metmuseum\.org|www\.wikidata\.org)\/[\w/.%?=&-]*$/.test(sourceUrl)?sourceUrl:s.work.source;
  const work=replaceDisplay(s.owner,s.id,picture.data,{credit:got.credit,source,aspect:picture.info.width/picture.info.height});
  return work?Response.json({ok:true,work}):Response.json({ok:false,error:'找不到這件作品。'},{status:404});
}

export async function DELETE(request:Request,ctx:Ctx){
  const s=await stored(request,ctx);
  if('error' in s)return s.error;
  const original=readAsset(s.owner,s.id,true);
  if(!original)return Response.json({ok:false,error:'找不到你拍的原始照片。'},{status:404});
  let picture;
  try{picture=await display(Buffer.from(original.bytes as Uint8Array));}catch{return Response.json({ok:false,error:'原始照片無法讀取。'},{status:500});}
  const work=replaceDisplay(s.owner,s.id,picture.data,{credit:undefined,aspect:picture.info.width/picture.info.height});
  return work?Response.json({ok:true,work}):Response.json({ok:false,error:'找不到這件作品。'},{status:404});
}
