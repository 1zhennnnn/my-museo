import {endOtherSessions} from '@/server/accounts';
import {signedRequest} from '@/server/accountRoute';
export const dynamic='force-dynamic';

/** Sign out everywhere but here. */
export async function DELETE(request:Request){
  const s=await signedRequest(request);
  if(s instanceof Response)return s;
  return Response.json({ok:true,ended:endOtherSessions(s.account.id,s.token)});
}
