import test from 'node:test';
import assert from 'node:assert/strict';
import {mergePages} from './journalSync.ts';

const page=(id:string,created:number,updated:number,draft:string|null='d')=>({id,created,updated,revision:1,draft});
const remote=(id:string,created:number,updated:number,deleted=false,draft:string|null='r')=>({id,created,updated,deleted,draft});

test('a page only on this device is sent up; one only on the account is brought down', ()=>{
  const m=mergePages([page('a',1,1)],[remote('b',2,2)]);
  assert.deepEqual(m.pages.map(p=>p.id),['a','b']);
  assert.deepEqual(m.push,['a']);assert.deepEqual(m.take,['b']);assert.deepEqual(m.drop,[]);
});

test('the later edit wins, either way', ()=>{
  const newerHere=mergePages([page('a',1,9,'mine')],[remote('a',1,5,false,'theirs')]);
  assert.equal(newerHere.pages[0].draft,'mine');assert.deepEqual(newerHere.push,['a']);
  const newerThere=mergePages([page('a',1,5,'mine')],[remote('a',1,9,false,'theirs')]);
  assert.equal(newerThere.pages[0].draft,'theirs');assert.equal(newerThere.pages[0].updated,9);assert.deepEqual(newerThere.take,['a']);
  const same=mergePages([page('a',1,5)],[remote('a',1,5)]);
  assert.deepEqual([same.push,same.take,same.drop],[[],[],[]]);
});

test('a page deleted elsewhere stays deleted, unless edited here after the deletion', ()=>{
  const gone=mergePages([page('a',1,5)],[remote('a',1,7,true,null)]);
  assert.deepEqual(gone.pages,[]);assert.deepEqual(gone.drop,['a']);
  const revived=mergePages([page('a',1,8)],[remote('a',1,7,true,null)]);
  assert.deepEqual(revived.pages.map(p=>p.id),['a']);assert.deepEqual(revived.push,['a']);
  const neverHere=mergePages([],[remote('z',1,7,true,null)]);
  assert.deepEqual(neverHere.pages,[]);
});

test('pages come back in the order they were started', ()=>{
  const m=mergePages([page('c',30,30),page('a',10,10)],[remote('b',20,20)]);
  assert.deepEqual(m.pages.map(p=>p.id),['a','b','c']);
});
