import {deleteAccount,nameMax,renameAccount} from '@/server/accounts';
import {problem,signedRequest,text} from '@/server/accountRoute';
import {finishSession} from '@/server/signin';
export const dynamic='force-dynamic';

/** A new name. JSON `{name}`. */
export async function PATCH(request:Request){
  const s=await signedRequest(request);
  if(s instanceof Response)return s;
  const name=text(s.body,'name',200).trim();
  if(!name)return problem('名字不能空白。');
  if(name.length>nameMax)return problem(`名字最多 ${nameMax} 個字。`);
  renameAccount(s.account.id,name);
  return Response.json({ok:true,name});
}
/** The account and its museum, gone. JSON `{password}`. */
export async function DELETE(request:Request){
  const s=await signedRequest(request);
  if(s instanceof Response)return s;
  if(await deleteAccount(s.account.id,text(s.body,'password',200))!=='ok')return problem('密碼不正確。',403);
  await finishSession();
  return Response.json({ok:true});
}
