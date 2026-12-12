// How well the Met index recognises visitor photos, and where to set the bar.
//
//   node scripts/met/eval.mjs <testset.json> <images root> [out-of-collection dir...]
//
// testset.json is the Met dataset's ground truth: photos taken by museum
// visitors, each labelled with the Met object it shows. Out-of-collection
// dirs hold photos of works the Met does not have (test-images/ is Cleveland),
// which should come back as "not sure".
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {embed, readImage} from '../../src/server/clip.ts';
import {loadIndex, nearest} from '../../src/server/metMatch.ts';

const [testset, root, ...outside] = process.argv.slice(2);
const ix = await loadIndex();
if (!ix) throw new Error('no index: run scripts/met/index.mjs first');
const known = new Set(ix.ids);

const queries = JSON.parse(readFileSync(testset, 'utf8'))
  .filter(q => q.MET_id && known.has(q.MET_id))
  .map(q => ({path: join(root, q.path), want: q.MET_id}));
for (const dir of outside)
  for (const f of readdirSync(dir)) if (/\.(jpe?g|png|webp)$/i.test(f)) queries.push({path: join(dir, f), want: 0});

const results = [];
const BATCH = 32;
for (let i = 0; i < queries.length; i += BATCH) {
  const batch = queries.slice(i, i + BATCH);
  const vecs = await embed(await Promise.all(batch.map(q => readImage(q.path))), ix.model);
  batch.forEach((q, j) => results.push({...q, hits: nearest(ix.vectors, ix.ids, ix.dim, vecs[j], 5)}));
}

const inside = results.filter(r => r.want);
const top1 = inside.filter(r => r.hits[0].id === r.want).length;
const top5 = inside.filter(r => r.hits.some(h => h.id === r.want)).length;
console.log(`model ${ix.model}, ${ix.ids.length} images`);
console.log(`visitor photos: ${inside.length}  top-1 ${(top1 / inside.length * 100).toFixed(1)}%  top-5 ${(top5 / inside.length * 100).toFixed(1)}%`);
console.log(`out-of-collection photos: ${results.length - inside.length}`);

// For each bar: of the photos it accepts, how many are right (precision), how
// many visitor photos it accepts at all (coverage), and how many outside photos
// slip through (each of those would fill in a wrong work).
// Each model scores on its own scale, so the bars to try can be given:
// MET_SCORES=0.5,0.6 MET_MARGINS=0.05,0.1 (the defaults suit CLIP B/16).
const list = (v, d) => (v ? v.split(',').map(Number) : d);
console.log('\nscore  margin  accepted  right  wrong  outside-accepted');
for (const score of list(process.env.MET_SCORES, [0.75, 0.8, 0.82, 0.85, 0.88, 0.9]))
  for (const margin of list(process.env.MET_MARGINS, [0, 0.02, 0.03, 0.05])) {
    const ok = r => r.hits[0].score >= score && r.hits[0].score - (r.hits[1]?.score ?? 0) >= margin;
    const acc = inside.filter(ok);
    const right = acc.filter(r => r.hits[0].id === r.want).length;
    const out = results.filter(r => !r.want && ok(r)).length;
    console.log(`${score.toFixed(2)}   ${margin.toFixed(2)}    ${String(acc.length).padStart(5)}   ${String(right).padStart(5)}  ${String(acc.length - right).padStart(5)}  ${String(out).padStart(5)}`);
  }
