import {aboutArtist} from '@/server/ai';
import {readWork} from '@/server/exhibition';
import {failed,foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
export const dynamic='force-dynamic';
export const maxDuration=90;

/**
 * 「關於作者」, drafted for a work in the collection (JSON `{workId}`). Nothing is
 * saved here: the panel shows the draft and the visitor decides whether to
 * keep it, which is an ordinary PATCH of the work's `artistBio`.
 */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  try{
    const body=await request.json().catch(()=>null);
    const work=typeof body?.workId==='string'?readWork(account.id,body.workId):null;
    if(!work)return Response.json({ok:false,code:'unreadable',error:'找不到這件作品。'},{status:404});
    return Response.json({ok:true,note:await aboutArtist(work)});
  }catch(error){return failed(error);}
}
