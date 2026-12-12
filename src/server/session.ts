// The signed-in account, as pages and API routes ask for it. Kept apart from
// accounts.ts because it needs Next's request context; that file does not.
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {accountForSession,sessionCookie,type Account} from './accounts.ts';

export async function currentAccount():Promise<Account|null>{
  return accountForSession((await cookies()).get(sessionCookie)?.value);
}
/** For a page: the account, or off to sign in and back here afterwards. */
export async function requireAccount(path:string):Promise<Account>{
  const account=await currentAccount();
  if(!account)redirect('/login?next='+encodeURIComponent(path));
  return account;
}
/** What an API route answers when nobody is signed in. */
export function signedOut(){
  return Response.json({ok:false,code:'signed-out',error:'請先登入。'},{status:401});
}
/** Only a path on this site, so a crafted link cannot send a visitor elsewhere after signing in. */
export function safeNext(value:unknown){
  return typeof value==='string'&&/^\/(?![/\\])/.test(value)?value:'/';
}
