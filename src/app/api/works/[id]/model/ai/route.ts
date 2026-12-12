import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {database,readAsset,readWork} from '@/server/exhibition';
import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import {PAID_ONLY,paidAllowed} from '@/server/paidAi';
import {isPlainGlb} from '@/server/glb';
import {TRIPO_COST,TripoError,tripoBalance,tripoModel,tripoReady} from '@/server/tripo';
export const dynamic='force-dynamic';
export const maxDuration=600;

// The paid model: one Tripo task per press, never two at once for one work,
// so a double click cannot be charged twice.
const running=new Set<string>();

/** Whether AI models can be made here, what one costs and what is left. Free: no task is started. */
export async function GET(){
  const account=await currentAccount();if(!account)return signedOut();
  if(!paidAllowed(account))return Response.json({ready:false,cost:TRIPO_COST,message:PAID_ONLY});
  if(!tripoReady())return Response.json({ready:false,cost:TRIPO_COST});
  const balance=await tripoBalance().catch(()=>null);
  if(!balance)return Response.json({ready:false,cost:TRIPO_COST,message:'目前無法驗證 Tripo 帳號連線，請稍後再試。'});
  return Response.json({ready:true,cost:TRIPO_COST,balance:balance.balance});
}

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();if(!account)return signedOut();
  if(!paidAllowed(account))return Response.json({error:PAID_ONLY},{status:403});
  const choice=await request.json().catch(()=>null);
  if(choice?.confirmGeneration!==true)return Response.json({error:'請先確認以 Tripo 扣點生成。'},{status:400});
  const {id}=await params,work=readWork(account.id,id);
  if(work?.kind!=='sculpture')return Response.json({error:'只有立體作品可以產生模型。'},{status:404});
  // The visitor's own photo, never a museum's replacement picture: the model
  // is of what they stood in front of.
  const row=readAsset(account.id,id,true)??readAsset(account.id,id,false);
  if(!row)return Response.json({error:'找不到這件作品的照片。'},{status:404});
  const key=account.id+'/'+id;
  if(running.has(key))return Response.json({error:'這件作品的模型正在產生中。'},{status:409});
  running.add(key);
  try{
    // Upright and at most 2048 px: what Tripo needs, and a small upload.
    const photo=await sharp(Buffer.from(row.bytes as Uint8Array),{limitInputPixels:64000000}).rotate()
      .resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer();
    const {bytes,task}=await tripoModel(photo,'image/jpeg');
    if(!isPlainGlb(bytes))return Response.json({error:'Tripo 回傳的模型格式無法在網頁顯示（任務 '+task+'）。'},{status:502});
    const db=database();
    db.prepare('INSERT INTO exhibit_media(id,owner,work,kind,name,mime,data,rank) VALUES(?,?,?,?,?,?,?,(SELECT coalesce(min(rank),1)-1 FROM exhibit_media WHERE owner=? AND work=?))')
      .run(randomUUID(),account.id,id,'model','AI 立體模型（Tripo）','model/gltf-binary',bytes,account.id,id);
    return Response.json(readWork(account.id,id),{status:201});
  }catch(error){
    if(error instanceof TripoError)return Response.json({error:error.message,code:error.code},{status:error.code==='unconfigured'?503:error.code==='balance'?402:502});
    throw error;
  }finally{running.delete(key);}
}
