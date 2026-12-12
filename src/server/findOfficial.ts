// The museum's own open picture for a work already in the collection, where
// one can be found without asking the AI (the credit is small; see
// .data/ai-usage.jsonl). In order of how sure each way is:
//  1. the catalogue page saved with the work, or a Met id it was seeded with;
//  2. the local picture search on the visitor's own photo (metMatch), when it
//     is sure;
//  3. Wikidata by title and artist, when it confirms one work. Nothing has
//     compared the pictures then, so the visitor is told to look before
//     choosing it; they always see both side by side anyway.
import type {Work} from '@/museum/collection';
import type {Recognition} from './ai';
import {readAsset} from './exhibition';
import {matchMet, metRecord} from './metMatch.ts';
import {verify} from './verify.ts';
import {isOfficial} from './officialImage.ts';

export interface OfficialCandidate {
  /** A small copy to show beside the photo. */
  image: string;
  /** What /api/works/[id]/official fetches when the visitor chooses it. */
  full: string;
  /** The catalogue page, kept as the work's source. */
  source: string;
  /** "The Temple of Dendur — 大都會藝術博物館", for the visitor to recognise. */
  label: string;
  /** How it was found, and so how much to trust it. */
  how: 'catalogue' | 'picture' | 'title';
}

const headers = {'User-Agent': 'artwork-record-checker/1.0 (non-commercial study project)', Accept: 'application/sparql-results+json'};

async function fromMet(id: number, how: OfficialCandidate['how']): Promise<OfficialCandidate | null> {
  const met = await metRecord(id).catch(() => null);
  if (!met?.full || !isOfficial(met.full)) return null;
  return {image: met.image || met.full, full: met.full, source: met.url, how,
    label: [met.title, met.artist].filter(Boolean).join('，') + ' — 大都會藝術博物館'};
}

async function fromWikidata(qid: string): Promise<OfficialCandidate | null> {
  const query = `SELECT ?img ?label WHERE { wd:${qid} wdt:P18 ?img . OPTIONAL { wd:${qid} rdfs:label ?label FILTER(LANG(?label) IN ("zh-tw","zh-hant","en")) } } LIMIT 1`;
  try {
    const data = await (await fetch('https://query.wikidata.org/sparql?query=' + encodeURIComponent(query),
      {headers, signal: AbortSignal.timeout(15000)})).json();
    const row = data?.results?.bindings?.[0];
    if (!row?.img) return null;
    const base = String(row.img.value).replace(/^http:/, 'https:');
    const full = base + '?width=2048';
    if (!isOfficial(full)) return null;
    return {image: base + '?width=1024', full, source: `https://www.wikidata.org/wiki/${qid}`, how: 'catalogue',
      label: (row.label?.value ?? qid) + ' — 維基共享資源'};
  } catch {
    return null;
  }
}

export async function findOfficial(owner: string, work: Work): Promise<OfficialCandidate | null> {
  // 1. What the work already says it is.
  const metId = Number(work.source?.match(/metmuseum\.org\/art\/collection\/search\/(\d+)/)?.[1] ?? work.id.match(/^met-(\d+)$/)?.[1]);
  if (metId) {
    const c = await fromMet(metId, 'catalogue');
    if (c) return c;
  }
  const qid = work.source?.match(/wikidata\.org\/wiki\/(Q\d+)/)?.[1];
  if (qid) {
    const c = await fromWikidata(qid);
    if (c) return c;
  }
  // 2. The visitor's photo, searched locally.
  const photo = readAsset(owner, work.id, true);
  if (photo) {
    const match = await matchMet(new Uint8Array(photo.bytes as Uint8Array), 5).catch(() => null);
    if (match?.sure) {
      const c = await fromMet(match.sure, 'picture');
      if (c) return c;
    }
  }
  // 3. Wikidata by name: only when it settles on one work.
  if (!work.title?.trim()) return null;
  const check = await verify({title: work.title, original_title: work.english ?? '', artist: work.artist ?? '',
    artist_original: ''} as Recognition, {museum: work.museum});
  // Confirmed, or the only work of that title (the artist could not be matched,
  // as with a name kept only in Chinese): the visitor compares the pictures.
  const usable = check.status === 'confirmed' || (check.status === 'ambiguous' && check.matches === 1);
  if (!usable || !check.full || !check.image || !check.url) return null;
  return {image: check.image, full: check.full, source: check.url, how: 'title',
    label: [check.title || work.title, check.museum].filter(Boolean).join(' — ')};
}
