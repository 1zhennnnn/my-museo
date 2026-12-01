import Curator from '@/museum/Curator';
import { readExhibition } from '@/server/exhibition';
export const dynamic='force-dynamic';
export default function Page() { return <Curator initial={readExhibition()}/>; }
