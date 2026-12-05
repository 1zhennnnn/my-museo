// Embed the Met exhibit images (the Met dataset, nikosips/met) into a search
// index that src/server/metMatch.ts reads.
//
//   node scripts/met/index.mjs <ground-truth json> <images root> [model]
//
// e.g. node scripts/met/index.mjs ~/met/gt/mini_MET_database.json ~/met
//
// Writes .data/met/<model>/{vectors.f32,ids.u32,index.json}. It works in parts
// of 2048 images, so a run that is stopped picks up where it left off.
import {readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync} from 'node:fs';
import {join, resolve, basename} from 'node:path';
import {CLIP_MODEL, embed, readImage} from '../../src/server/clip.ts';

const [db, root, model = CLIP_MODEL] = process.argv.slice(2);
if (!db || !root) {
  console.error('usage: node scripts/met/index.mjs <ground-truth json> <images root> [model]');
  process.exit(1);
}
const rows = JSON.parse(readFileSync(db, 'utf8'));
const out = resolve('.data/met', model.replace(/[^\w.-]+/g, '_'));
const parts = join(out, 'parts');
mkdirSync(parts, {recursive: true});

const PART = 2048, BATCH = 32;
const total = Math.ceil(rows.length / PART);
const started = Date.now();
let done = 0;
for (let p = 0; p < total; p++) {
  const file = join(parts, `${String(p).padStart(5, '0')}.f32`);
  if (existsSync(file)) continue;
  const slice = rows.slice(p * PART, (p + 1) * PART);
  const vecs = [];
  for (let i = 0; i < slice.length; i += BATCH) {
    const batch = slice.slice(i, i + BATCH);
    const images = await Promise.all(batch.map(r => readImage(join(root, r.path))));
    vecs.push(...await embed(images, model));
  }
  const buf = new Float32Array(vecs.length * vecs[0].length);
  vecs.forEach((v, i) => buf.set(v, i * v.length));
  writeFileSync(file, buf);
  done += slice.length;
  const rate = done / ((Date.now() - started) / 1000);
  const left = rows.length - (p + 1) * PART;
  console.log(`part ${p + 1}/${total}  ${rate.toFixed(0)} img/s  ~${Math.max(0, left / rate / 60).toFixed(0)} min left`);
}

// Merge. Rows stay in ground-truth order, so row i belongs to rows[i].id.
const files = readdirSync(parts).filter(f => f.endsWith('.f32')).sort();
const chunks = files.map(f => readFileSync(join(parts, f)));
const vectors = Buffer.concat(chunks);
const dim = vectors.length / 4 / rows.length;
if (!Number.isInteger(dim)) throw new Error(`vector count does not match ${rows.length} rows`);
writeFileSync(join(out, 'vectors.f32'), vectors);
writeFileSync(join(out, 'ids.u32'), new Uint32Array(rows.map(r => r.id)));
writeFileSync(join(out, 'index.json'), JSON.stringify({model, dim, count: rows.length, objects: new Set(rows.map(r => r.id)).size, source: basename(db)}, null, 1));
rmSync(parts, {recursive: true});
console.log(`wrote ${rows.length} vectors (${dim}-d) to ${out}`);
