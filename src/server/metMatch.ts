// Look a photo up among the Met's open-access collection by picture, not by
// name: embed it with two models (CLIP and DINOv2) and find the nearest Met
// exhibit images in each one's index, built by scripts/met/index.mjs. Runs on
// this machine and costs no AI quota.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {CLIP_MODEL, DINO_MODEL, embed, readImage} from './clip.ts';
import {metNames, type Check} from './verify.ts';
import type {Recognition} from './ai';

export type MetHit = {id: number; score: number};

/** The k nearest Met objects, each scored by its closest image. */
export function nearest(vectors: Float32Array, ids: Uint32Array, dim: number, q: Float32Array, k = 5): MetHit[] {
  const n = ids.length;
  // Keep a small pool of the best rows, then collapse rows of the same object.
  const pool = Math.min(n, k * 8);
  const best: {row: number; score: number}[] = [];
  let floor = -Infinity;
  for (let r = 0; r < n; r++) {
    let s = 0;
    const o = r * dim;
    for (let j = 0; j < dim; j++) s += vectors[o + j] * q[j];
    if (best.length < pool) {
      best.push({row: r, score: s});
      if (best.length === pool) best.sort((a, b) => b.score - a.score), floor = best[pool - 1].score;
    } else if (s > floor) {
      let i = pool - 1;
      while (i > 0 && best[i - 1].score < s) i--;
      best.splice(i, 0, {row: r, score: s});
      best.pop();
      floor = best[pool - 1].score;
    }
  }
  best.sort((a, b) => b.score - a.score);
  const seen = new Set<number>();
  const hits: MetHit[] = [];
  for (const {row, score} of best) {
    const id = ids[row];
    if (seen.has(id)) continue;
    seen.add(id);
    hits.push({id, score});
    if (hits.length === k) break;
  }
  return hits;
}

/**
 * Whether the top hit is the work in the photo, not just something like it.
 * Two things have to hold: it is close, and it is clearly closer than the
 * next object. A series or a set of near-identical prints fails the second.
 * Each model scores on its own scale, so each has its own bars, set with
 * scripts/met/eval.mjs on the mini Met index: 1,003 visitor photos, plus 78
 * photos of works the Met does not hold, which must all be turned down.
 *  - DINOv2 base: accepts 156 visitor photos, all 156 right, no outside one.
 *  - CLIP B/16: accepts 114, 112 right, no outside one.
 * The margin does most of the work; closeness alone lets through a wrong
 * answer for every right one.
 */
const BARS: Record<string, {score: number; margin: number}> = {
  [DINO_MODEL]: {score: 0.8, margin: 0.07},
  [CLIP_MODEL]: {score: 0.8, margin: 0.05},
};
export const barsFor = (model: string) => BARS[model] ?? BARS[CLIP_MODEL];

export function isSure(hits: MetHit[], model = CLIP_MODEL): boolean {
  const [a, b] = hits;
  const bar = barsFor(model);
  return !!a && a.score >= bar.score && (!b || a.score - b.score >= bar.margin);
}

/**
 * The object both searches agree the photo shows, or null. CLIP's sure hit is
 * taken as it is; DINOv2's only when the same object is somewhere in CLIP's
 * own five. On the 1,003 visitor photos that accepts 214 (212 right) against
 * CLIP's 114 alone, still no outside photo. On the owner's own Met photos it
 * kept every right answer of both and dropped DINOv2's one confident mistake,
 * a mural it took for another. Everything it turns down goes to the AI.
 */
export function sureOf(hits: Partial<Record<string, MetHit[]>>): number | null {
  const clip = hits[CLIP_MODEL], dino = hits[DINO_MODEL];
  if (clip && isSure(clip, CLIP_MODEL)) return clip[0].id;
  if (dino && isSure(dino, DINO_MODEL) && (!clip || clip.some(h => h.id === dino[0].id))) return dino[0].id;
  return null;
}

/**
 * The best hits of several searches, taken in turn (first list first), each
 * object once. The scores are each model's own and not comparable; only the
 * order matters. DINOv2 then CLIP puts the right object in the first five for
 * 74.8% of the visitor photos, against 70.8% and 64.0% for either alone.
 */
export function mergeHits(lists: MetHit[][], k = 5): MetHit[] {
  const out: MetHit[] = [];
  for (let i = 0; out.length < k && lists.some(l => i < l.length); i++)
    for (const list of lists) {
      const h = list[i];
      if (h && out.length < k && !out.some(o => o.id === h.id)) out.push(h);
    }
  return out;
}

type Index = {vectors: Float32Array; ids: Uint32Array; dim: number; model: string};
const indexes = new Map<string, Promise<Index | null>>();

export function indexDir(model: string): string {
  return join(process.cwd(), '.data', 'met', model.replace(/[^\w.-]+/g, '_'));
}

/**
 * One model's built index, or null when scripts/met/index.mjs has not been
 * run for it. Scripts that measure one model pick it with MUSEO_IMAGE_MODEL.
 */
export function loadIndex(model = process.env.MUSEO_IMAGE_MODEL || CLIP_MODEL): Promise<Index | null> {
  let index = indexes.get(model);
  if (!index) {
    index = (async () => {
      const dir = indexDir(model);
      try {
        const meta = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'));
        const v = await readFile(join(dir, 'vectors.f32'));
        const i = await readFile(join(dir, 'ids.u32'));
        return {
          vectors: new Float32Array(v.buffer, v.byteOffset, v.byteLength / 4),
          ids: new Uint32Array(i.buffer, i.byteOffset, i.byteLength / 4),
          dim: meta.dim,
          model: meta.model,
        };
      } catch {
        indexes.delete(model); // look again next time; it may get built meanwhile
        return null;
      }
    })();
    indexes.set(model, index);
  }
  return index;
}

export type MetMatch = {
  /** The object the searches agree on, when they are sure enough to skip the AI. */
  sure: number | null;
  /** The best hits of both searches, merged: leads for the AI. */
  hits: MetHit[];
};

/** Both searches for one photo, or null when no index is built. */
export async function matchMet(image: Uint8Array, k = 5): Promise<MetMatch | null> {
  const picture = await readImage(image);
  const found: Partial<Record<string, MetHit[]>> = {};
  for (const model of [DINO_MODEL, CLIP_MODEL]) {
    const ix = await loadIndex(model);
    if (!ix) continue;
    const [q] = await embed([picture], model);
    found[model] = nearest(ix.vectors, ix.ids, ix.dim, q, k);
  }
  const lists = [found[DINO_MODEL], found[CLIP_MODEL]].filter((l): l is MetHit[] => !!l);
  if (!lists.length) return null;
  return {sure: sureOf(found), hits: mergeHits(lists, k)};
}

export type MetRecord = {
  id: number;
  title: string;
  artist: string;
  date: string;
  medium: string;
  department: string;
  classification: string;
  culture: string;
  image: string;
  /** The full-size open-access picture; empty when the Met does not share one. */
  full: string;
  url: string;
};

const records = new Map<number, Promise<MetRecord | null>>();

/** The Met's own catalogue entry for an object, from its public collection API. */
export function metRecord(id: number): Promise<MetRecord | null> {
  let r = records.get(id);
  if (!r) {
    r = (async () => {
      const res = await fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`, {
        headers: {'User-Agent': 'artwork-record-checker/1.0 (non-commercial study project)'},
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`Met ${res.status}`);
      const o = await res.json();
      return {
        id,
        title: o.title || o.objectName || '',
        artist: o.artistDisplayName || '',
        date: o.objectDate || '',
        medium: o.medium || '',
        department: o.department || '',
        classification: o.classification || o.objectName || '',
        culture: o.culture || '',
        image: o.primaryImageSmall || '',
        full: o.primaryImage || '',
        url: o.objectURL || `https://www.metmuseum.org/art/collection/search/${id}`,
      };
    })();
    r.catch(() => records.delete(id));
    records.set(id, r);
  }
  return r;
}

const MET_ZH = '大都會藝術博物館';
const flat = /paint|draw|print|photo|textile|scroll|album|calligraph|book|manuscript|fan/i;

/**
 * The photo's record straight from the Met's catalogue: when the picture match
 * is sure (no AI asked, no quota spent), or when the AI picked this object
 * from the search's leads and the pictures were compared. `ai` keeps what the
 * model wrote that a catalogue has no field for: the introduction, the
 * movement, a signature it read. Null when the Met cannot be reached.
 */
export async function metFinding(id: number, ai?: Recognition): Promise<{result: Recognition; check: Check} | null> {
  const met = await metRecord(id).catch(() => null);
  if (!met) return null;
  const zh = await metNames(id).catch(() => ({} as Awaited<ReturnType<typeof metNames>>));
  const result: Recognition = {
    recognized: true,
    confidence: 'high',
    title: zh.title || met.title,
    original_title: met.title,
    artist: zh.artist || met.artist,
    artist_original: met.artist,
    date: met.date,
    medium: met.medium,
    movement: ai?.movement ?? '',
    signature: ai?.signature ?? '',
    museum: MET_ZH,
    kind: flat.test(`${met.classification} ${met.department}`) ? 'flat' : 'sculpture',
    introduction: ai?.introduction ?? '',
    evidence: ai?.evidence || `照片與大都會藝術博物館館藏第 ${id} 號的館方照片相符。`,
    by: ai?.by ?? 'Met 館藏比對',
  };
  const check: Check = {
    status: 'confirmed',
    note: `大都會藝術博物館館藏：${met.title}${met.artist ? `，${met.artist}` : ''}。`,
    url: met.url,
    ...(met.image ? {image: met.image} : {}),
    ...(met.full ? {full: met.full} : {}),
    ...(zh.qid ? {qid: zh.qid} : {}),
  };
  return {result, check};
}

/** The catalogue records of the search's best hits, for the AI to choose from; any it cannot fetch are left out. */
export async function metLeads(hits: MetHit[]): Promise<MetRecord[]> {
  const out: MetRecord[] = [];
  // One at a time: the Met's API drops a burst of parallel requests.
  for (const h of hits) {
    const r = await metRecord(h.id).catch(() => null);
    if (r?.title) out.push(r);
  }
  return out;
}
