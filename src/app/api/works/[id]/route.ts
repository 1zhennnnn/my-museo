import {readAsset,readWork,updateWork} from '@/server/exhibition';
import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import type {Work} from '@/museum/collection';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const account=await currentAccount();
  if(!account)return new Response(null,{status:401});
  const {id}=await params;
  const row=readAsset(account.id,id,new URL(request.url).searchParams.get('original')==='1');
  if(!row)return new Response(null,{status:404});
  return new Response(new Uint8Array(row.bytes as Uint8Array),{headers:{'Content-Type':String(row.mime),'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=31536000, immutable'}});
}

/** The written fields a visitor may change, and how long each may be. */
const limits={title:160,english:200,artist:120,date:60,medium:120,movement:60,artistBio:1000,museum:120,exhibition:120,
  description:2000,note:2000,visited:60,place:80} as const;

/**
 * Correct or complete a work's record after it is in the collection: fix a
 * date, keep an introduction the AI drafted. Pictures are not touched here.
 */
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  const {id}=await params;
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=='object')return Response.json({error:'資料格式不正確。'},{status:400});
  const patch:Partial<Work>={};
  for(const [key,max] of Object.entries(limits) as [keyof typeof limits,number][]){
    if(!(key in body))continue;
    const value=String(body[key]??'').trim();
    if(value.length>max)return Response.json({error:`「${key}」最多 ${max} 字。`},{status:400});
    (patch as Record<string,string|undefined>)[key]=value||undefined;
  }
  if('title' in patch&&!patch.title)return Response.json({error:'作品名稱不能空白。'},{status:400});
  if('aiIntro' in body)patch.aiIntro=body.aiIntro===true;
  const work=updateWork(account.id,id,patch);
  if(!work)return Response.json({error:'找不到這件作品。'},{status:404});
  return Response.json(readWork(account.id,id));
}
