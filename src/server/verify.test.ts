// The title matching the Wikidata check rests on. A catalogue spells a title
// its own way — accents, articles, punctuation, "Mont" or "Mount" — and the
// check must still find it, without letting an unrelated title through.
//
//   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {findListed,likeness,normal} from './verify.ts';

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

test('findListed() finds the lead the AI named, and only when the artist agrees', ()=>{
  const leads=[
    {title:'Spinario (boy pulling a thorn from his foot)',artist:'Antico (Pier Jacopo Alari Bonacolsi)'},
    {title:'The Companions of Rinaldo',artist:'Nicolas Poussin'},
    {title:'Marble statue of a lion',artist:''},
  ];
  assert.equal(findListed({original_title:'The Companions of Rinaldo',artist_original:'Nicolas Poussin'},leads),1);
  // The model's own wording of the title still counts.
  assert.equal(findListed({original_title:'Companions of Rinaldo',artist:'尼古拉．普桑',artist_original:'Poussin'},leads),1);
  // Same title, another artist: not that lead.
  assert.equal(findListed({original_title:'The Companions of Rinaldo',artist_original:'Jacques-Louis David'},leads),-1);
  // An anonymous object is matched by its title alone.
  assert.equal(findListed({original_title:'Marble Statue of a Lion'},leads),2);
  assert.equal(findListed({original_title:'The Thinker',artist_original:'Auguste Rodin'},leads),-1);
});
