// Look a photo up among the Met's open-access collection by picture, not by
// name: embed it with CLIP and find the nearest Met exhibit images in the index
// built by scripts/met/index.mjs. Runs on this machine and costs no AI quota.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {CLIP_MODEL, embed, readImage} from './clip.ts';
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
 * The numbers come from scripts/met/eval.mjs (CLIP B/16, mini Met index):
 * of 1,003 visitor photos it accepts 114 and gets 112 right, and of 78
 * photos of works the Met does not hold it accepts none. The margin does
 * most of the work; closeness alone lets through a wrong answer for every
 * right one. Everything it turns down goes to the AI instead.
 */
export const SURE = {score: Number(process.env.MUSEO_MET_SCORE) || 0.8, margin: Number(process.env.MUSEO_MET_MARGIN) || 0.05};

export function isSure(hits: MetHit[]): boolean {
  const [a, b] = hits;
  return !!a && a.score >= SURE.score && (!b || a.score - b.score >= SURE.margin);
}

type Index = {vectors: Float32Array; ids: Uint32Array; dim: number; model: string};
let index: Promise<Index | null> | undefined;

export function indexDir(model = CLIP_MODEL): string {
  return join(process.cwd(), '.data', 'met', model.replace(/[^\w.-]+/g, '_'));
}

/** The built index, or null when scripts/met/index.mjs has not been run. */
export function loadIndex(): Promise<Index | null> {
  index ??= (async () => {
    const dir = indexDir();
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
      index = undefined; // look again next time; it may get built meanwhile
      return null;
    }
  })();
  return index;
}

export async function matchMet(image: Uint8Array, k = 5): Promise<MetHit[] | null> {
  const ix = await loadIndex();
  if (!ix) return null;
  const [q] = await embed([await readImage(image)], ix.model);
  return nearest(ix.vectors, ix.ids, ix.dim, q, k);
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
 * The photo's record straight from the Met, when the picture match is sure.
 * No AI is asked, so it costs no quota; the visitor can still ask the AI for
 * an introduction afterwards. Null means "not sure", and the AI reads it.
 */
export async function recognizeFromMet(image: Uint8Array): Promise<{result: Recognition; check: Check} | null> {
  const hits = await matchMet(image, 2);
  if (!hits || !isSure(hits)) return null;
  const [hit] = hits;
  const met = await metRecord(hit.id);
  if (!met) return null;
  const zh = await metNames(hit.id).catch(() => ({} as Awaited<ReturnType<typeof metNames>>));
  const result: Recognition = {
    recognized: true,
    confidence: 'high',
    title: zh.title || met.title,
    original_title: met.title,
    artist: zh.artist || met.artist,
    artist_original: met.artist,
    date: met.date,
    medium: met.medium,
    movement: '',
    signature: '',
    museum: MET_ZH,
    kind: flat.test(`${met.classification} ${met.department}`) ? 'flat' : 'sculpture',
    introduction: '',
    evidence: `照片與大都會藝術博物館館藏第 ${hit.id} 號的館方照片相符（相似度 ${hit.score.toFixed(2)}）。`,
    by: 'Met 館藏比對',
  };
  const check: Check = {
    status: 'confirmed',
    note: `大都會藝術博物館館藏：${met.title}${met.artist ? `，${met.artist}` : ''}。`,
    url: met.url,
    ...(met.image ? {image: met.image} : {}),
    ...(zh.qid ? {qid: zh.qid} : {}),
  };
  return {result, check};
}
