import {changePassword,passwordMax,passwordMin} from '@/server/accounts';
import {problem,signedRequest,text} from '@/server/accountRoute';
export const dynamic='force-dynamic';

/** JSON `{current,next}`. Other devices are signed out; this one stays in. */
export async function PUT(request:Request){
  const s=await signedRequest(request);
  if(s instanceof Response)return s;
  const next=text(s.body,'next',passwordMax+1);
  if(next.length<passwordMin)return problem(`新密碼至少 ${passwordMin} 個字元。`);
  if(next.length>passwordMax)return problem(`新密碼最多 ${passwordMax} 個字元。`);
  if(await changePassword(s.account.id,text(s.body,'current',200),next,s.token)!=='ok')return problem('目前的密碼不正確。',403);
  return Response.json({ok:true});
}
