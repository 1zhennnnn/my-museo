import AddArtwork from '../../museum/AddArtwork';
import { readExhibition } from '@/server/exhibition';
export const dynamic='force-dynamic';
export default function Page(){
  const {layout,collection}=readExhibition();
  return <AddArtwork collection={collection}
    rooms={layout.rooms.map(r=>({id:r.id,name:r.name}))}/>;
}
