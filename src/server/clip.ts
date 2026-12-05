// CLIP image embeddings, run locally. The same code embeds the Met reference
// images (scripts/met/index.mjs) and a visitor's photo at upload time, so the
// two always come out of the same model and the same preprocessing.
//
// Models download once from Hugging Face into .data/hf-cache; after that
// nothing leaves the machine.
import {join} from 'node:path';
import {env, AutoProcessor, CLIPVisionModelWithProjection, RawImage} from '@huggingface/transformers';

export const CLIP_MODEL = process.env.MUSEO_CLIP_MODEL || 'Xenova/clip-vit-base-patch16';

env.cacheDir = join(process.cwd(), '.data', 'hf-cache');

type Loaded = {proc: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>; model: CLIPVisionModelWithProjection};
const models = new Map<string, Promise<Loaded>>();

function load(id: string): Promise<Loaded> {
  let m = models.get(id);
  if (!m) {
    m = (async () => ({
      proc: await AutoProcessor.from_pretrained(id),
      model: await CLIPVisionModelWithProjection.from_pretrained(id, {device: 'cpu', dtype: 'fp32'}),
    }))();
    m.catch(() => models.delete(id));
    models.set(id, m);
  }
  return m;
}

export function readImage(src: string | Uint8Array): Promise<RawImage> {
  return typeof src === 'string' ? RawImage.read(src) : RawImage.fromBlob(new Blob([src as Uint8Array<ArrayBuffer>]));
}

/** One unit-length vector per image, in order. */
export async function embed(images: RawImage[], id = CLIP_MODEL): Promise<Float32Array[]> {
  const {proc, model} = await load(id);
  const {image_embeds} = await model(await proc(images));
  const [n, dim] = image_embeds.dims as [number, number];
  const all = image_embeds.data as Float32Array;
  const out: Float32Array[] = [];
  for (let i = 0; i < n; i++) out.push(unit(all.slice(i * dim, (i + 1) * dim)));
  return out;
}

export function unit(v: Float32Array): Float32Array {
  let s = 0;
  for (const x of v) s += x * x;
  const k = 1 / (Math.sqrt(s) || 1);
  for (let i = 0; i < v.length; i++) v[i] *= k;
  return v;
}
