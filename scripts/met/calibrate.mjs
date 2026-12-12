// Where to set the two bars recognition uses besides the sure match:
//  - how alike a photo and a catalogue picture must be to call them the same
//    work (the check after Wikidata confirms a title), and
//  - how close the best Met hit must be before its candidates go to the AI.
//
//   node scripts/met/calibrate.mjs <testset.json> <images root> [out-of-collection dir...]
//
// For every visitor photo it prints the similarity to the right object and to
// the closest wrong one; for photos the Met does not hold, the best hit.
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {embed, readImage} from '../../src/server/clip.ts';
import {loadIndex, nearest} from '../../src/server/metMatch.ts';

const [testset, root, ...outside] = process.argv.slice(2);
const ix = await loadIndex();
if (!ix) throw new Error('no index');
const rows = new Map();
ix.ids.forEach((id, r) => { if (!rows.has(id)) rows.set(id, []); rows.get(id).push(r); });
const dot = (r, q) => { let s = 0; const o = r * ix.dim; for (let j = 0; j < ix.dim; j++) s += ix.vectors[o + j] * q[j]; return s; };

const inside = JSON.parse(readFileSync(testset, 'utf8')).filter(q => q.MET_id && rows.has(q.MET_id)).map(q => ({path: join(root, q.path), want: q.MET_id}));
const out = outside.flatMap(d => readdirSync(d).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).map(f => ({path: join(d, f), want: 0})));
const right = [], wrong = [], away = [], inTop5 = [];
const all = [...inside, ...out];
for (let i = 0; i < all.length; i += 32) {
  const batch = all.slice(i, i + 32);
  const vecs = await embed(await Promise.all(batch.map(q => readImage(q.path))), ix.model);
  batch.forEach((q, j) => {
    const hits = nearest(ix.vectors, ix.ids, ix.dim, vecs[j], 6);
    if (!q.want) { away.push(hits[0].score); return; }
    right.push(Math.max(...rows.get(q.want).map(r => dot(r, vecs[j]))));
    wrong.push(hits.find(h => h.id !== q.want).score);
    inTop5.push({top: hits[0].score, found: hits.slice(0, 5).some(h => h.id === q.want)});
  });
}
const share = (xs, t) => (xs.filter(x => x >= t).length / xs.length * 100).toFixed(1).padStart(5) + '%';
console.log(`visitor photos ${right.length}, out-of-collection ${away.length}`);
console.log('bar   right≥  closest-wrong≥  outside-best≥');
for (const t of [.6, .65, .7, .72, .75, .78, .8, .85]) console.log(t.toFixed(2), share(right, t), '     ', share(wrong, t), '       ', share(away, t));
console.log('\ncandidates: of photos whose best hit ≥ bar, how many have the right object in the top 5');
for (const t of [.6, .65, .7, .72, .75, .78]) {
  const s = inTop5.filter(x => x.top >= t);
  console.log(t.toFixed(2), `${s.length} photos, right one in top 5: ${(s.filter(x => x.found).length / Math.max(1, s.length) * 100).toFixed(1)}%`, ` outside photos let through: ${share(away, t)}`);
}
