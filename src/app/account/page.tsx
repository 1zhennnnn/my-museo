import type {Metadata} from 'next';
import AccountSettings from '@/museum/AccountSettings';
import {accountSince,sessionCount} from '@/server/accounts';
import {readExhibition} from '@/server/exhibition';
import {requireAccount} from '@/server/session';
import {collection} from '@/museum/collection';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'帳號設定｜My Museo'};

export default async function Page(){
  const account=await requireAccount('/account');
  const museum=readExhibition(account.id);
  return <AccountSettings name={account.name} email={account.email} since={accountSince(account.id)}
    devices={sessionCount(account.id)}
    works={Object.keys(museum.collection).filter(id=>!collection[id]).length}
    rooms={museum.layout.rooms.length}/>;
}
