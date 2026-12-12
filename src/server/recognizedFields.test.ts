import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recognizedFields} from './recognizedFields.ts';
import type {Recognition} from './ai';

const base:Recognition={recognized:true,confidence:'high',title:'',original_title:'',artist:'',artist_original:'',date:'',
  medium:'',movement:'',signature:'',museum:'',kind:'flat',introduction:'',evidence:''};

test('nothing named, nothing filled', () => {
  assert.equal(recognizedFields({...base,recognized:false}), null);
});

test('a named work fills only what was found', () => {
  const f=recognizedFields({...base,title:'向日葵',original_title:'Sunflowers',artist:'梵谷',date:'1887',museum:'大都會藝術博物館'},
    {status:'confirmed',note:'',url:'https://www.metmuseum.org/art/collection/search/436524'});
  assert.deepEqual(f,{title:'向日葵',english:'Sunflowers',artist:'梵谷',date:'1887',museum:'大都會藝術博物館',
    source:'https://www.metmuseum.org/art/collection/search/436524'});
});

test('an English-only answer becomes the title, and odd links are dropped', () => {
  const f=recognizedFields({...base,original_title:'The Harvesters',artist_original:'Pieter Bruegel the Elder'},
    {status:'confirmed',note:'',url:'https://example.com/x'});
  assert.deepEqual(f,{title:'The Harvesters',artist:'Pieter Bruegel the Elder'});
});
