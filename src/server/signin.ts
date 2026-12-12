// Setting and clearing the session cookie, shared by the three auth routes.
import {cookies} from 'next/headers';
import {endSession,sessionCookie,startSession} from './accounts.ts';

/** Signed in from here on: a fresh session, in a cookie scripts cannot read. */
export async function beginSession(request:Request,userId:string){
  const {token,expires}=startSession(userId);
  const secure=new URL(request.url).protocol==='https:'||request.headers.get('x-forwarded-proto')==='https';
  (await cookies()).set(sessionCookie,token,{httpOnly:true,sameSite:'lax',secure,path:'/',expires});
}
export async function finishSession(){
  const jar=await cookies();
  endSession(jar.get(sessionCookie)?.value);
  jar.delete(sessionCookie);
}
