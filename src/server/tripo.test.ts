import test from 'node:test';
import assert from 'node:assert/strict';
import {outputUrls,pickModel} from './tripo.ts';

test('pickModel keeps the textured GLB over the rest', ()=>{
  const output={rendered_image:'https://x.test/a/preview.webp',model:'https://x.test/a/base.glb?sig=1',pbr_model:'https://x.test/a/pbr.glb?sig=2',other:[1,'not a url']};
  assert.equal(outputUrls(output).length,3);
  assert.equal(pickModel(output),'https://x.test/a/pbr.glb?sig=2');
  assert.equal(pickModel({model:'https://x.test/b/m.glb'}),'https://x.test/b/m.glb');
  assert.equal(pickModel({rendered_image:'https://x.test/p.webp'}),undefined);
  assert.equal(pickModel(undefined),undefined);
});
