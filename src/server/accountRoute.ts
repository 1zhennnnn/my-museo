// What every account-settings route starts with: same-site, signed in, a JSON body.
import {cookies} from 'next/headers';
import {sessionCookie,type Account} from './accounts.ts';
import {currentAccount,signedOut} from './session.ts';
import {foreign} from './http.ts';

export type Signed={account:Account;token:string;body:Record<string,unknown>};
export async function signedRequest(request:Request):Promise<Signed|Response>{
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  const body=await request.json().catch(()=>({}));
  const token=(await cookies()).get(sessionCookie)?.value??'';
  return {account,token,body:body&&typeof body==='object'?body:{}};
}
export const text=(body:Record<string,unknown>,key:string,max=254)=>typeof body[key]==='string'?(body[key] as string).slice(0,max):'';
export const problem=(error:string,status=400)=>Response.json({error},{status});
