import {createAccount,signupProblem} from '@/server/accounts';
import {beginSession} from '@/server/signin';
import {foreign} from '@/server/http';
export const dynamic='force-dynamic';

/** A new account with a museum of its own, signed in at once. JSON `{name,email,password}`. */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const body=await request.json().catch(()=>null);
  const text=(key:string)=>typeof body?.[key]==='string'?body[key]:'';
  const name=text('name'),email=text('email'),password=text('password');
  const problem=signupProblem(name,email,password);
  if(problem)return Response.json({error:problem},{status:400});
  const account=await createAccount(name,email,password);
  if(account==='taken')return Response.json({error:'這個電子郵件已經註冊過了，請直接登入。'},{status:409});
  await beginSession(request,account.id);
  return Response.json({ok:true,name:account.name},{status:201});
}
