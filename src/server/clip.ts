// Image embeddings, run locally. The same code embeds the Met reference images
// (scripts/met/index.mjs) and a visitor's photo at upload time, so the two
// always come out of the same model and the same preprocessing.
//
// Two models, each with its own index under .data/met, because each sees what
// the other misses (src/server/metMatch.ts uses both). DINOv2 ranks the right
// object first more often (55% against 46% of 1,003 Met visitor photos) and
// is surer of objects; CLIP still finds framed paintings photographed from
// across a room, where DINOv2's best guesses are unrelated works.
//
// Models download once from Hugging Face into .data/hf-cache; after that
// nothing leaves the machine.
import {join} from 'node:path';
import {env, AutoModel, AutoProcessor, CLIPVisionModelWithProjection, RawImage} from '@huggingface/transformers';

export const CLIP_MODEL = 'Xenova/clip-vit-base-patch16';
export const DINO_MODEL = 'Xenova/dinov2-base';

env.cacheDir = join(process.cwd(), '.data', 'hf-cache');

const isClip = (id: string) => /clip/i.test(id);
type Model = (inputs: unknown) => Promise<Record<string, {dims: number[]; data: Float32Array}>>;
type Loaded = {proc: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>; model: Model};
const models = new Map<string, Promise<Loaded>>();

function load(id: string): Promise<Loaded> {
  let m = models.get(id);
  if (!m) {
    m = (async () => ({
      proc: await AutoProcessor.from_pretrained(id),
      model: (isClip(id)
        ? await CLIPVisionModelWithProjection.from_pretrained(id, {device: 'cpu', dtype: 'fp32'})
        : await AutoModel.from_pretrained(id, {device: 'cpu', dtype: 'fp32'})) as unknown as Model,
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
  const output = await model(await proc(images));
  const out: Float32Array[] = [];
  if (isClip(id)) {
    const {dims: [n, dim], data} = output.image_embeds;
    for (let i = 0; i < n; i++) out.push(unit(data.slice(i * dim, (i + 1) * dim)));
    return out;
  }
  // DINOv2: the class token (the whole picture) beside the mean of the patch
  // tokens (its parts), each made unit length so neither outweighs the other.
  // Together they beat the class token alone at telling a sure match apart.
  const {dims: [n, tokens, dim], data} = output.last_hidden_state;
  for (let i = 0; i < n; i++) {
    const base = i * tokens * dim;
    const cls = unit(data.slice(base, base + dim));
    const mean = new Float32Array(dim);
    for (let t = 1; t < tokens; t++) for (let j = 0; j < dim; j++) mean[j] += data[base + t * dim + j];
    unit(mean);
    const both = new Float32Array(2 * dim);
    both.set(cls, 0);
    both.set(mean, dim);
    out.push(unit(both));
  }
  return out;
}

export function unit(v: Float32Array): Float32Array {
  let s = 0;
  for (const x of v) s += x * x;
  const k = 1 / (Math.sqrt(s) || 1);
  for (let i = 0; i < v.length; i++) v[i] *= k;
  return v;
}
