import {changeEmail,signupProblem} from '@/server/accounts';
import {problem,signedRequest,text} from '@/server/accountRoute';
export const dynamic='force-dynamic';

/** JSON `{email,password}`: a new sign-in address, confirmed with the password. */
export async function PUT(request:Request){
  const s=await signedRequest(request);
  if(s instanceof Response)return s;
  const email=text(s.body,'email');
  const invalid=signupProblem(s.account.name,email,'x'.repeat(8));
  if(invalid)return problem(invalid);
  const result=await changeEmail(s.account.id,email,text(s.body,'password',200));
  if(result==='wrong-password')return problem('密碼不正確。',403);
  if(result==='taken')return problem('這個電子郵件已經有別的帳號在用。',409);
  return Response.json({ok:true,email:email.trim().toLowerCase()});
}
