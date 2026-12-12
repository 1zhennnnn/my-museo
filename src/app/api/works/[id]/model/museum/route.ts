import {randomUUID} from 'node:crypto';
import {currentAccount,signedOut} from '@/server/session';
import {foreign} from '@/server/http';
import {database,readWork} from '@/server/exhibition';
import {fetchMuseumModel,searchModels,type Museum} from '@/server/museumModels';

export const dynamic='force-dynamic';
export const maxDuration=120;
type Context={params:Promise<{id:string}>};
const fail=(error:string,status:number)=>Response.json({error},{status});
const isMuseum=(m:unknown):m is Museum=>m==='cleveland'||m==='smithsonian';

export async function GET(request:Request,{params}:Context){
  const account=await currentAccount();if(!account)return signedOut();
  const {id}=await params;
  if(!readWork(account.id,id))return fail('找不到作品。',404);
  const q=new URL(request.url).searchParams,museum=q.get('museum'),term=q.get('q')?.trim();
  if(!isMuseum(museum)||!term||term.length>200)return fail('請選擇博物館並輸入作品名或編號。',400);
  try{return Response.json({items:await searchModels(museum,term)});}
  catch{return fail('館方查詢暫時無法連線，請稍後重試。',502);}
}

export async function POST(request:Request,{params}:Context){
  if(foreign(request))return fail('來源無效。',403);
  const account=await currentAccount();if(!account)return signedOut();
  const {id}=await params;
  if(readWork(account.id,id)?.kind!=='sculpture')return fail('找不到立體作品。',404);
  const choice=await request.json().catch(()=>null);
  if(!isMuseum(choice?.museum)||typeof choice.id!=='string'||choice.id.length>60)return fail('請選擇館藏模型。',400);
  let model;
  try{model=await fetchMuseumModel(choice.museum,choice.id);}
  catch(e){return fail(e instanceof Error?e.message:'無法取得館方模型。',502);}
  if(!model)return fail('找不到可匯入的館方模型。',404);
  const db=database(),{file,bytes}=model;
  const name=(file.museum==='cleveland'?'克里夫蘭美術館':'史密森尼')+' · '+file.id+' · '+file.license;
  db.exec('BEGIN IMMEDIATE');
  try{
    const where=[account.id,id];
    const rank=db.prepare('SELECT coalesce(min(rank),1)-1 AS rank FROM exhibit_media WHERE owner=? AND work=?').get(...where)!.rank;
    const existing=db.prepare('UPDATE exhibit_media SET rank=? WHERE owner=? AND work=? AND model_source=?').run(rank,...where,file.source);
    if(!existing.changes){
      if(Number(db.prepare('SELECT count(*) AS n FROM exhibit_media WHERE owner=? AND work=?').get(...where)!.n)>=64){
        db.exec('ROLLBACK');return fail('這件作品的素材已滿。',409);
      }
      db.prepare("INSERT INTO exhibit_media(id,owner,work,kind,name,mime,data,rank,model_source) VALUES(?,?,?,'model',?,'model/gltf-binary',?,?,?)")
        .run(randomUUID(),...where,name,bytes,rank,file.source);
    }
    db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return Response.json(readWork(account.id,id));
}
