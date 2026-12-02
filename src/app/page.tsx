import Entrance from '../museum/Entrance';
import { readExhibition } from '@/server/exhibition';
export const dynamic='force-dynamic';
export default function Page() { const {layout,collection}=readExhibition(); return <Entrance layout={layout} collection={collection}/>; }
