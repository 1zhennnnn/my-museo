import {readWork} from '@/server/exhibition';
import {captureState} from '@/server/captureRecognition';
import {currentAccount,signedOut} from '@/server/session';
export const dynamic='force-dynamic';

/** How the background recognition of a quick capture is going, and the work as it now stands. */
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const account=await currentAccount();
  if(!account)return signedOut();
  const {id}=await params;
  const work=readWork(account.id,id);
  if(!work)return Response.json({error:'找不到這件作品。'},{status:404});
  return Response.json({recognition:captureState(account.id,id)??null,work});
}
