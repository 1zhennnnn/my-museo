import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {audioRange,audioSlice,uploadedTracks,soundType,storeMusic,audioMetadata} from './music.ts';
import {validMusic} from '../museum/freeBuild.ts';

process.env.MUSEO_DATA_DIR=mkdtempSync(join(tmpdir(),'museo-test-audio-'));
test('an upload is reusable within its account, seekable and valid as a room track',()=>{
  const bytes=readFileSync(new URL('../../public/audio/keys.wav',import.meta.url));
  assert.equal(soundType(bytes),'audio/wav');
  const track=storeMusic('one','鋼琴','audio/wav',bytes);
  assert.deepEqual(storeMusic('one','同檔','audio/wav',bytes),track);
  assert.deepEqual(uploadedTracks('one'),[track]);
  assert.ok(validMusic({track:track.id,volume:.4,loop:true}));
  assert.deepEqual(uploadedTracks('two'),[]);
  assert.equal(audioMetadata('two',track.id),undefined);
  assert.equal(audioSlice('two',track.id,0,1),undefined);
  assert.deepEqual(Buffer.from(audioSlice('one',track.id,20,40)!),bytes.subarray(20,41));
});
test('byte ranges support seeks and unsatisfiable requests',()=>{
  assert.deepEqual(audioRange('bytes=5-',10),[5,9]);
  assert.deepEqual(audioRange('bytes=-3',10),[7,9]);
  assert.deepEqual(audioRange('bytes=6-20',10),[6,9]);
  assert.equal(audioRange('bytes=10-',10),null);
  assert.equal(audioRange('bytes=5-4',10),null);
  assert.equal(audioRange('bytes=-0',10),null);
});
test('all three classical recordings are recognizable audio files',()=>{
  for(const [filename,mime] of [['bach-prelude.ogg','audio/ogg'],['satie-gymnopedie.mp3','audio/mpeg'],['chopin-nocturne.mp3','audio/mpeg']]){
    assert.equal(soundType(readFileSync(new URL('../../public/audio/'+filename,import.meta.url))),mime);
  }
  assert.equal(soundType(Buffer.from('this is not an audio file')),null);
});
