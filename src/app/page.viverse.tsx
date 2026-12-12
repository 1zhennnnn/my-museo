// The VIVERSE visitor edition: the museum as it was last curated, packed into
// the build by scripts/viverse/export.mjs (layout, works and their pictures).
import Entrance from '../museum/Entrance';
import snapshot from '../../viverse/snapshot.json';
import type {Layout} from '@/museum/exhibition';
import type {Catalog} from '@/museum/collection';
export default function Page(){
  return <Entrance layout={snapshot.layout as unknown as Layout} collection={snapshot.collection as unknown as Catalog}/>;
}
