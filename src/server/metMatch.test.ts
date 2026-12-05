import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nearest, isSure, SURE} from './metMatch.ts';
import {unit} from './clip.ts';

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

test('sure needs a close match that stands clear of the next one', () => {
  const s = SURE.score, m = SURE.margin;
  assert.equal(isSure([{id: 1, score: s + 0.05}, {id: 2, score: s + 0.05 - m - 0.01}]), true);
  assert.equal(isSure([{id: 1, score: s - 0.01}, {id: 2, score: 0.1}]), false, 'not close enough');
  assert.equal(isSure([{id: 1, score: s + 0.05}, {id: 2, score: s + 0.05 - m / 2}]), false, 'a near twin');
  assert.equal(isSure([]), false);
});
