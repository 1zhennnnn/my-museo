'use client';
// Who is signed in, for the client components that show it (the header).
// The root layout reads the session on the server and hands it down here, so
// the name is in the first paint rather than fetched after it.
import {createContext,useContext} from 'react';

export type SignedIn={name:string;email:string};
const AccountContext=createContext<SignedIn|null>(null);

export function AccountProvider({account,children}:{account:SignedIn|null;children:React.ReactNode}){
  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}
export const useAccount=()=>useContext(AccountContext);

export async function signOut(){
  await fetch('/api/auth/logout',{method:'POST'}).catch(()=>{});
  location.assign('/login');
}
