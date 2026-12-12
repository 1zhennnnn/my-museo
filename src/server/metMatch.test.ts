import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nearest, isSure, barsFor, sureOf, mergeHits} from './metMatch.ts';
import {unit, CLIP_MODEL, DINO_MODEL} from './clip.ts';

/** Rows of a toy index: each a unit vector in 3-d. */
function index(rows: [number, number[]][]) {
  const dim = 3;
  const vectors = new Float32Array(rows.length * dim);
  rows.forEach(([, v], i) => vectors.set(unit(new Float32Array(v)), i * dim));
  return {vectors, ids: new Uint32Array(rows.map(([id]) => id)), dim};
}

test('nearest ranks objects by their closest image', () => {
  const ix = index([[1, [1, 0, 0]], [2, [0, 1, 0]], [3, [0.9, 0.1, 0]], [4, [0, 0, 1]]]);
  const hits = nearest(ix.vectors, ix.ids, ix.dim, unit(new Float32Array([1, 0.05, 0])), 3);
  assert.deepEqual(hits.map(h => h.id), [1, 3, 2]);
  assert.ok(hits[0].score > hits[1].score);
});

test('an object with several images is listed once, at its best image', () => {
  const ix = index([[7, [0, 1, 0]], [7, [1, 0, 0]], [8, [0.8, 0.2, 0]], [9, [0, 0, 1]]]);
  const hits = nearest(ix.vectors, ix.ids, ix.dim, unit(new Float32Array([1, 0, 0])), 3);
  assert.deepEqual(hits.map(h => h.id), [7, 8, 9]);
  assert.ok(Math.abs(hits[0].score - 1) < 1e-6);
});

test('nearest finds the best rows past its first pool', () => {
  const rows: [number, number[]][] = [];
  for (let i = 0; i < 200; i++) rows.push([i, [0, 1, i / 1000]]);
  rows.push([999, [1, 0, 0]]);
  const ix = index(rows);
  assert.equal(nearest(ix.vectors, ix.ids, ix.dim, unit(new Float32Array([1, 0, 0])), 1)[0].id, 999);
});

test('sure needs a close match that stands clear of the next one, by each model\'s own bars', () => {
  for (const model of [CLIP_MODEL, DINO_MODEL]) {
    const {score: s, margin: m} = barsFor(model);
    assert.equal(isSure([{id: 1, score: s + 0.05}, {id: 2, score: s + 0.05 - m - 0.01}], model), true, model);
    assert.equal(isSure([{id: 1, score: s - 0.01}, {id: 2, score: 0.1}], model), false, 'not close enough');
    assert.equal(isSure([{id: 1, score: s + 0.05}, {id: 2, score: s + 0.05 - m / 2}], model), false, 'a near twin');
    assert.equal(isSure([], model), false);
  }
});

const sure = (id: number) => [{id, score: 0.95}, {id: id + 1, score: 0.5}];
const unsure = (id: number) => [{id, score: 0.7}, {id: id + 1, score: 0.69}];

test('CLIP alone can be sure; DINOv2 only when CLIP has the same object among its hits', () => {
  assert.equal(sureOf({[CLIP_MODEL]: sure(1), [DINO_MODEL]: unsure(9)}), 1);
  assert.equal(sureOf({[CLIP_MODEL]: [...unsure(3), {id: 1, score: 0.6}], [DINO_MODEL]: sure(1)}), 1, 'CLIP agrees lower down');
  assert.equal(sureOf({[CLIP_MODEL]: unsure(3), [DINO_MODEL]: sure(1)}), null, 'CLIP never saw it');
  assert.equal(sureOf({[CLIP_MODEL]: unsure(3), [DINO_MODEL]: unsure(1)}), null);
  assert.equal(sureOf({[DINO_MODEL]: sure(1)}), 1, 'only one index built');
  assert.equal(sureOf({}), null);
});

test('merged hits take each list in turn, each object once', () => {
  const a = [{id: 1, score: 0.9}, {id: 2, score: 0.8}, {id: 3, score: 0.7}];
  const b = [{id: 2, score: 0.85}, {id: 4, score: 0.8}, {id: 5, score: 0.7}];
  assert.deepEqual(mergeHits([a, b], 5).map(h => h.id), [1, 2, 4, 3, 5]);
  assert.deepEqual(mergeHits([a], 2).map(h => h.id), [1, 2]);
  assert.deepEqual(mergeHits([], 5), []);
});
