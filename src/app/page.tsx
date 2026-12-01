import Museum from '../museum/Museum';
import { readExhibition } from '@/server/exhibition';
export const dynamic='force-dynamic';
export default function Page() { const {layout,collection}=readExhibition(); return <Museum layout={layout} collection={collection}/>; }
