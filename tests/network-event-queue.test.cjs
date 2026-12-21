const {test}=require('node:test');
const assert=require('node:assert/strict');
const {emit,closeEvents}=require('../src/network/events.cjs');
function peer(){return {id:'screen-1',inQueue:[],outQueue:[]};}
test('offline queue retains only newest 128 messages',()=>{
  const p=peer();
  for(let i=0;i<140;i++)emit(p,'out',{i});
  assert.equal(p.outQueue.length,128);
  assert.equal(p.outQueue[0].i,12);
  assert.equal(p.outQueue.at(-1).i,139);
});
test('overloaded stream is destroyed and message queued',()=>{
  const p=peer();
  p.out={writableLength:1048577,destroy(){this.destroyed=true;},write(){assert.fail('unexpected write');}};
  emit(p,'out',{type:'PLAY'});
  assert.equal(p.out.destroyed,true);
  assert.deepEqual(p.outQueue,[{type:'PLAY'}]);
});
test('closing peer clears queues and ignores later commands',()=>{
  const p=peer();const sent=[];let ended=0;
  p.out={write:data=>sent.push(data),end(){ended++;}};
  emit(p,'in',{type:'PING'});
  closeEvents(p);closeEvents(p);emit(p,'out',{type:'PLAY'});
  assert.equal(ended,1);
  assert.match(sent[0],/DISCONNECTED/);
  assert.equal(p.in,null);assert.equal(p.out,null);
  assert.deepEqual(p.inQueue,[]);assert.deepEqual(p.outQueue,[]);
  assert.equal(p.closing,true);
});
