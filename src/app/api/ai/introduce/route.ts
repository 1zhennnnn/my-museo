import {introduce,pictureOf} from '@/server/ai';
import {readWork} from '@/server/exhibition';
import {failed,foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import type {Work} from '@/museum/collection';
export const dynamic='force-dynamic';
export const maxDuration=90;

const fields=['title','english','artist','date','movement','medium','museum','exhibition'] as const;
/**
 * An introduction, drafted. Two ways in: a work already in the collection
 * (JSON `{workId}`), or a photo still being uploaded with the fields typed so
 * far (multipart). Nothing is saved here — the page shows the draft and the
 * visitor decides whether to keep it.
 */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  try{
    if(request.headers.get('content-type')?.includes('multipart/form-data')){
      const form=await request.formData().catch(()=>null);
      if(!form)return Response.json({ok:false,code:'unreadable',error:'資料格式不正確。'},{status:400});
      const draft:Partial<Work>={};
      for(const key of fields)draft[key]=String(form.get(key)??'').slice(0,200);
      const file=form.get('image');
      const photo=file instanceof File&&file.size&&file.size<=24*1024*1024?Buffer.from(await file.arrayBuffer()):null;
      return Response.json({ok:true,introduction:await introduce(draft,photo)});
    }
    const body=await request.json().catch(()=>null);
    const work=typeof body?.workId==='string'?readWork(account.id,body.workId):null;
    if(!work)return Response.json({ok:false,code:'unreadable',error:'找不到這件作品。'},{status:404});
    return Response.json({ok:true,introduction:await introduce(work,pictureOf(account.id,work))});
  }catch(error){return failed(error);}
}
