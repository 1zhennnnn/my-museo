import {uploadedTracks} from '@/server/music';
import Curator from '@/museum/Curator';
import { readExhibition } from '@/server/exhibition';
import { requireAccount } from '@/server/session';
import { queueIntros } from '@/server/autoIntro';
export const dynamic='force-dynamic';
export default async function Page() {
  const account=await requireAccount('/curate');
  queueIntros(account.id);
  return <Curator initial={readExhibition(account.id)} initialMusic={uploadedTracks(account.id)}/>;
}
