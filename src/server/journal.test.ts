import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// A database of its own, made before anything opens one.
process.env.MUSEO_DATA_DIR=mkdtempSync(join(tmpdir(),'museo-journal-'));
const {readJournal,writePage,removePage}=await import('./journal.ts');

const id=(n:number)=>n.toString(16).padStart(32,'0');
const draft=(scene:string)=>({format:'journal',workId:'',place:'台北',date:'2026-12-11',scene});
const now=Date.now();

test('pages are kept per account, the later edit winning', ()=>{
  assert.ok(writePage('me',{id:id(1),created:now-100,updated:now-50,draft:draft('first')}));
  assert.ok(writePage('me',{id:id(1),created:now-100,updated:now-80,draft:draft('older')}));
  assert.equal((readJournal('me')[0].draft as {scene:string}).scene,'first');
  writePage('me',{id:id(1),created:now-100,updated:now-10,draft:draft('newer')});
  assert.equal((readJournal('me')[0].draft as {scene:string}).scene,'newer');
  assert.deepEqual(readJournal('someone else'),[]);
});

test('a deleted page stays as a marker without its content', ()=>{
  writePage('me',{id:id(2),created:now-5,updated:now-5,draft:null});
  assert.ok(removePage('me',id(2),now));
  const gone=readJournal('me').find(p=>p.id===id(2))!;
  assert.equal(gone.deleted,true);assert.equal(gone.draft,null);
});

test('malformed pages are refused', ()=>{
  assert.equal(writePage('me',{id:'not-an-id',created:now,updated:now,draft:null}),null);
  assert.equal(writePage('me',{id:id(3),created:now,updated:now,draft:{scene:5}}),null);
  assert.equal(writePage('me',{id:id(3),created:now,updated:now+10*86_400_000,draft:null}),null);
  assert.equal(removePage('me','../x',now),false);
});
