import AddArtwork from '../../museum/AddArtwork';
import { readExhibition } from '@/server/exhibition';
import { requireAccount } from '@/server/session';
export const dynamic='force-dynamic';
export default async function Page(){
  const account=await requireAccount('/add');
  const {layout,collection}=readExhibition(account.id);
  return <AddArtwork collection={collection}
    rooms={layout.rooms.map(r=>({id:r.id,name:r.name}))}/>;
}
