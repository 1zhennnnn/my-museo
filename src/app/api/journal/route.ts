import {currentAccount,signedOut} from '@/server/session';
import {readJournal} from '@/server/journal';
export const dynamic='force-dynamic';

/** Every page the account holds, deleted ones as markers. */
export async function GET(){
  const account=await currentAccount();if(!account)return signedOut();
  return Response.json({pages:readJournal(account.id)},{headers:{'Cache-Control':'private, no-store'}});
}
