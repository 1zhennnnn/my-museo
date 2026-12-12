import assert from 'node:assert/strict';
import test from 'node:test';
import type {Work} from './collection.ts';
import {mediaUrl,readerItems,sculptureModelUrl} from './exhibitMedia.ts';

const work:Work={id:'clay',kind:'sculpture',title:'陶壺',english:'',artist:'',date:'',medium:'陶',description:'',
  image:'/api/works/clay',original:'/api/works/clay?original=1'};

test('a physical work with only a photo gets the photo in the reader and no model URL in the gallery',()=>{
  assert.equal(sculptureModelUrl(work),undefined);
  assert.deepEqual(readerItems(work).map(m=>m.src),[work.image]);
});

test('the reader and gallery use the same first attached model and retain the chosen photo',()=>{
  const withModels:Work={...work,media:[
    {kind:'model',name:'館方 GLB',id:'museum'},{kind:'model',name:'AI 立體模型（Tripo）',id:'tripo'},
  ]};
  assert.equal(sculptureModelUrl(withModels),mediaUrl('museum'));
  assert.deepEqual(readerItems(withModels).map(m=>m.src),[mediaUrl('museum'),work.image,mediaUrl('tripo')]);
});

test('a flat work with a video keeps its existing playback order',()=>{
  const film:Work={...work,kind:'flat',media:[{kind:'video',name:'影片',id:'film'}]};
  assert.deepEqual(readerItems(film).map(m=>m.src),[mediaUrl('film')]);
});
