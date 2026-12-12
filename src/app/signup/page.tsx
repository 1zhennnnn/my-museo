import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import AccountForm from '@/museum/AccountForm';
import {currentAccount,safeNext} from '@/server/session';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'建立帳號｜My Museo'};

export default async function Page({searchParams}:{searchParams:Promise<{next?:string}>}){
  const next=safeNext((await searchParams).next);
  if(await currentAccount())redirect(next);
  return <AccountForm mode="signup" next={next}/>;
}
