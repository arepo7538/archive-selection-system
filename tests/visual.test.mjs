import test from 'node:test';
import assert from 'node:assert/strict';
import Vision from '../studio/live_web/visual.js';
function card(id,...values){
  const bytes=new Int8Array(512);
  bytes.set(values);
  return {id,vector:Buffer.from(bytes.buffer).toString('base64')};
}
const keep=card('a',127,-80),similar=card('b',120,-80),skip=card('c',40,90);
test('signed cosine ranking excludes own listing, repeated covers and unavailable features',()=>{
  const result=Vision.rank([keep,skip,similar,card('d',120,-80),{id:'e'}],{
    id:keep.id,v:Vision.vector(keep.vector),cover:keep.vector
  });
  assert.deepEqual(result.map(i=>i.id),['b','c']);
  assert.ok(result[0].similarity>0.99);
  assert.ok(result[1].similarity<0);
  assert.equal(similar.similarity,undefined);
});
test('taste needs a current saved image and accounts for negative feedback',()=>{
  const rows=[keep,similar,skip];
  assert.equal(Vision.preference(rows,{absent:{vote:'keep'}}),null);
  const before=Vision.preference(rows,{a:{vote:'keep'}});
  const after=Vision.preference(rows,{a:{vote:'keep'},c:{vote:'skip'}});
  assert.ok(after(similar)>after(skip));
  assert.ok(before(skip)>after(skip));
  Vision.refresh([]);
});
test('file validation runs without downloading a model',async()=>{
  await assert.rejects(Vision.describe({type:'image/svg+xml'}),/12 MB/);
  await assert.rejects(Vision.describe({type:'image/png',size:13000000}),/12 MB/);
});
