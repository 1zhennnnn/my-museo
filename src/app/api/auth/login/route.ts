import {clearFailures,noteFailure,signIn,throttled} from '@/server/accounts';
import {beginSession} from '@/server/signin';
import {foreign} from '@/server/http';
export const dynamic='force-dynamic';

/** JSON `{email,password}`. The same answer for an unknown email as for a wrong password. */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const body=await request.json().catch(()=>null);
  const email=typeof body?.email==='string'?body.email.slice(0,254):'';
  const password=typeof body?.password==='string'?body.password.slice(0,200):'';
  if(!email||!password)return Response.json({error:'請填寫電子郵件和密碼。'},{status:400});
  if(throttled(email))return Response.json({error:'密碼錯誤次數太多，請 15 分鐘後再試。'},{status:429});
  const account=await signIn(email,password);
  if(!account){
    noteFailure(email);
    return Response.json({error:'電子郵件或密碼不正確。'},{status:401});
  }
  clearFailures(email);
  await beginSession(request,account.id);
  return Response.json({ok:true,name:account.name});
}
