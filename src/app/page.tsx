import Entrance from '../museum/Entrance';
import { readExhibition } from '@/server/exhibition';
import { requireAccount } from '@/server/session';
import { queueIntros } from '@/server/autoIntro';
export const dynamic='force-dynamic';
export default async function Page() {
  const account=await requireAccount('/');
  const {layout,collection}=readExhibition(account.id);
  // Works still without an introduction get one in the background (free model).
  queueIntros(account.id);
  return <Entrance layout={layout} collection={collection}/>;
}
