// The title matching the Wikidata check rests on. A catalogue spells a title
// its own way — accents, articles, punctuation, "Mont" or "Mount" — and the
// check must still find it, without letting an unrelated title through.
//
//   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {likeness,normal} from './verify.ts';

test('normal() drops accents, case, punctuation and a leading article', ()=>{
  assert.equal(normal('La Montagne Sainte-Victoire'),'montagnesaintevictoire');
  assert.equal(normal('The Age of Bronze'),'ageofbronze');
  assert.equal(normal('Danaë'),'danae');
  assert.equal(normal('《神奈川沖浪裏》'),'神奈川沖浪裏');
});

test('the same title written differently still matches', ()=>{
  assert.equal(likeness('Danaë','Danae'),1);
  assert.ok(likeness('Mont Sainte-Victoire','Mount Sainte-Victoire')>=.78);
  assert.ok(likeness('Portrait of the Jester Calabazas','The Jester Calabazas')>=.78);
});

test('unrelated titles do not', ()=>{
  assert.ok(likeness('Belladonna','Morning Glory with Black')<.78);
  assert.ok(likeness('地獄太夫','美人圖')<.78);
  assert.equal(likeness('',''),0);
});

test('a telling word finds the same work under another spelling', async()=>{
  const {shares}=await import('./verify.ts');
  assert.ok(shares('The Jester Calabacillas','El bufón Calabacillas (1626-1633)')>=.78);
  assert.equal(shares('Portrait of a Young Woman','Portrait of a Young Man'),0);
});
