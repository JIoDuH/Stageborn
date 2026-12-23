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

test('layer pixel budget rejects excessive aggregate size and invalid dimensions',()=>{
  assert.equal(assets.checkBudget([{width:4096,height:4096}],{width:4096,height:4096}),33554432);
  assert.throws(()=>assets.checkBudget([{width:8192,height:8192}],{width:1,height:1}),/budget/);
  assert.throws(()=>assets.checkBudget([],{width:Infinity,height:1}),/dimensions/);
});
test('cancellation closes a bitmap decoded after abort',async()=>{
  const abort=new AbortController();let closed=0;
  await assert.rejects(assets.bitmap(new Blob(),async()=>{abort.abort();return {close(){closed++;}};},undefined,abort.signal),{name:'AbortError'});
  assert.equal(closed,1);
});
test('local fetch receives cancellation signal and rejects redirects',async()=>{
  const abort=new AbortController();
  await assert.rejects(assets.bitmap({url:'/network/local-media?id=abc'},()=>assert.fail('decode'),async(url,opts)=>{assert.equal(opts.signal,abort.signal);assert.equal(opts.redirect,'error');abort.abort();return {ok:true,blob:async()=>new Blob()};},abort.signal),{name:'AbortError'});
});

test('asset cleanup is idempotent',()=>{
  let revoked=0;const urls={createObjectURL:()=> 'blob:test',revokeObjectURL:()=>revoked++};
  const source=assets.source(new Blob(),urls);source.close();source.close();assert.equal(revoked,1);
});
test('layer dimensions must individually be positive safe integers',()=>{
  for(const [width,height] of [[-2,-3],[0.5,4],[4,0.5],['2',3],[0,4]])assert.throws(()=>assets.checkBudget([],{width,height}),/dimensions/);
});
