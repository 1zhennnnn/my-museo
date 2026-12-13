import test from 'node:test';
import assert from 'node:assert/strict';
import {groupWorks,matches} from './workGroups.ts';
import type {Work} from './collection.ts';

const work=(id:string,more:Partial<Work>={}):Work=>({id,title:id,english:'',artist:'',date:'',medium:'',description:'',image:'/x.jpg',...more});

test('search needs every word, across title, artist, movement and museum', ()=>{
  const w=work('星夜',{artist:'梵谷',movement:'後印象派',museum:'紐約現代藝術博物館'});
  assert.ok(matches(w,''));
  assert.ok(matches(w,'梵谷'));
  assert.ok(matches(w,'梵谷 現代'));
  assert.ok(!matches(w,'梵谷 莫內'));
});

test('grouping by artist puts the biggest pile first and the unknown last', ()=>{
  const g=groupWorks([work('a',{artist:'莫內'}),work('b'),work('c',{artist:'秀拉'}),work('d',{artist:'秀拉'})],'artist');
  assert.deepEqual(g.map(x=>[x.title,x.works.length]),[['秀拉',2],['莫內',1],['作者不詳',1]]);
});

test('grouping by place keeps museum and exhibition apart', ()=>{
  const g=groupWorks([work('a',{museum:'大都會'}),work('b',{museum:'大都會',exhibition:'雕塑'}),work('c')],'place');
  assert.deepEqual(g.map(x=>[x.title,x.subtitle??null]),[['大都會',null],['大都會','雕塑'],['尚未分類',null]]);
});

test('grouping by kind splits flat works from sculpture', ()=>{
  const g=groupWorks([work('a',{kind:'sculpture'}),work('b',{kind:'flat'}),work('c',{kind:'sculpture'})],'kind');
  assert.deepEqual(g.map(x=>[x.title,x.works.length]),[['立體作品',2],['平面作品',1]]);
});

test('an artist written with different dots is one pile', ()=>{
  const g=groupWorks([work('a',{artist:'文森・梵谷'}),work('b',{artist:'文森．梵谷'}),work('c',{artist:'莫內'})],'artist');
  assert.deepEqual(g.map(x=>[x.title,x.works.length]),[['文森・梵谷',2],['莫內',1]]);
});
