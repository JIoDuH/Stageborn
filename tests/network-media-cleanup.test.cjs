const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createMediaCleanup}=require('../src/network/media-cleanup.cjs');
function setup(failures=new Map()){
  const removed=[],warnings=[],attempts=new Map(),closed=[];
  const cleaner=createMediaCleanup({
    closeEvents:peer=>{peer.closing=true;closed.push(peer);},
    removeFile:file=>{
      attempts.set(file,(attempts.get(file)||0)+1);
      const remaining=failures.get(file)||0;
      if(remaining){failures.set(file,remaining-1);throw new Error('locked');}
      removed.push(file);
    },
    warn:(file,error)=>warnings.push({file,message:error.message})
  });
  const peer=media=>({media:new Map(media)});
  return {cleaner,removed,warnings,attempts,closed,peer};
}
test('peer cleanup removes temporary files but preserves originals',()=>{
  const h=setup(),p=h.peer([['a',{path:'a'}],['original',{path:'original',original:true}],['b',{path:'b'}]]);
  h.cleaner.drop(p);
  assert.deepEqual(h.removed,['a','b']);
  assert.equal(p.media.size,0);
  assert.equal(p.closing,true);
  assert.equal(h.cleaner.pendingCount,0);
});
test('failed removal remains tracked and is retried during the next cleanup',()=>{
  const h=setup(new Map([['a',1]])),first=h.peer([['a',{path:'a'}],['b',{path:'b'}]]);
  h.cleaner.drop(first);
  assert.deepEqual(h.removed,['b']);
  assert.equal(h.cleaner.pendingCount,1);
  assert.equal(h.warnings.length,1);
  const second=h.peer([['c',{path:'c'}]]);
  h.cleaner.drop(second);
  assert.deepEqual(h.removed,['b','a','c']);
  assert.equal(h.attempts.get('a'),2);
  assert.equal(h.cleaner.pendingCount,0);
});
test('failed incomplete uploads use the same retryable cleanup path',()=>{
  const h=setup(new Map([['upload',2]]));
  assert.equal(h.cleaner.remove('upload'),false);
  assert.equal(h.cleaner.pendingCount,1);
  assert.equal(h.cleaner.retry(),1);
  assert.equal(h.cleaner.retry(),0);
  assert.equal(h.attempts.get('upload'),3);
  assert.deepEqual(h.removed,['upload']);
});
test('permanent filesystem failures remain visible instead of being forgotten',()=>{
  const h=setup(new Map([['locked',10]])),p=h.peer([['locked',{path:'locked'}]]);
  h.cleaner.drop(p);
  assert.equal(h.cleaner.pendingCount,1);
  assert.equal(h.cleaner.retry(),1);
  assert.equal(h.attempts.get('locked'),2);
  assert.equal(h.warnings.length,2);
});
