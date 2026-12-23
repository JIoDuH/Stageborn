const test=require('node:test');
const assert=require('node:assert/strict');
const assets=require('../src/battlemap/map-assets.js');
test('local library references and legacy blobs work; external URLs and missing files do not',()=>{
  assert.equal(assets.available(new Blob(['x'])),true);
  const ref={url:'/network/local-media?id=abc-123',sourceId:'abc-123'};
  assert.equal(assets.available(ref),true);
  assert.equal(assets.available({...ref,missing:true}),false);
  for(const url of ['https://evil.example/image.png','//evil.example/network/local-media?id=x','/network/local-media?id=x&other=y','/other'])assert.equal(assets.available({url}),false);
});
test('reference bitmaps are fetched locally and blob sources remain compatible',async()=>{
  const blob=new Blob(['image']);
  const decode=async value=>value;
  assert.equal(await assets.bitmap(blob,decode),blob);
  const ref={url:'/network/local-media?id=abc'};
  assert.equal(await assets.bitmap(ref,decode,async url=>{assert.equal(url,ref.url);return {ok:true,blob:async()=>blob};}),blob);
  await assert.rejects(assets.bitmap(ref,decode,async()=>({ok:false})),/unavailable/);
});
test('only owned object URLs are revoked',()=>{
  let revoked=0;const urls={createObjectURL:()=> 'blob:test',revokeObjectURL:()=>revoked++};
  const ref=assets.source({url:'/network/local-media?id=abc'},urls);ref.close();assert.equal(revoked,0);
  const blob=assets.source(new Blob(),urls);blob.close();assert.equal(revoked,1);
});
