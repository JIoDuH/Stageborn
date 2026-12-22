const {test}=require('node:test');
const assert=require('node:assert/strict');
const {emit,closeEvents}=require('../src/network/events.cjs');
const MAX_QUEUE_BYTES=1048576;
function peer(){return {id:'screen-1',inQueue:[],outQueue:[]};}
test('offline queue retains only newest 128 messages',()=>{
  const p=peer();
  for(let i=0;i<140;i++)emit(p,'out',{i});
  assert.equal(p.outQueue.length,128);
  assert.equal(p.outQueue[0].i,12);
  assert.equal(p.outQueue.at(-1).i,139);
});
test('offline queue is bounded by bytes as well as message count',()=>{
  const p=peer();
  for(let i=0;i<6;i++)emit(p,'out',{i,payload:'x'.repeat(200000)});
  assert.equal(p.outQueue.length,5);
  assert.equal(p.outQueue[0].i,1);
  assert.equal(p.outQueue.at(-1).i,5);
  assert.ok(p.outQueueBytes<=MAX_QUEUE_BYTES);
  assert.equal(p.outQueueSizes.reduce((total,size)=>total+size,0),p.outQueueBytes);
});
test('a single oversized event is not retained in an offline queue',()=>{
  const p=peer();
  emit(p,'out',{payload:'x'.repeat(MAX_QUEUE_BYTES)});
  assert.deepEqual(p.outQueue,[]);
  assert.equal(p.outQueueBytes,0);
});
test('overloaded stream is destroyed and message queued',()=>{
  const p=peer();
  p.out={writableLength:1048577,destroy(){this.destroyed=true;},write(){assert.fail('unexpected write');}};
  emit(p,'out',{type:'PLAY'});
  assert.equal(p.out.destroyed,true);
  assert.deepEqual(p.outQueue,[{type:'PLAY'}]);
  assert.ok(p.outQueueBytes>0);
});
test('closing peer clears queues and byte accounting and ignores later commands',()=>{
  const p=peer();const sent=[];let ended=0;
  p.out={write:data=>sent.push(data),end(){ended++;}};
  emit(p,'in',{type:'PING'});
  closeEvents(p);closeEvents(p);emit(p,'out',{type:'PLAY'});
  assert.equal(ended,1);
  assert.match(sent[0],/DISCONNECTED/);
  assert.equal(p.in,null);assert.equal(p.out,null);
  assert.deepEqual(p.inQueue,[]);assert.deepEqual(p.outQueue,[]);
  assert.equal(p.inQueueBytes,0);assert.equal(p.outQueueBytes,0);
  assert.equal(p.inQueueSizes.length,0);assert.equal(p.outQueueSizes?.length||0,0);
  assert.equal(p.closing,true);
});

test('live SSE events use the required blank-line frame delimiter',()=>{
  const p=peer(),writes=[];
  p.out={writable:true,writableLength:0,write:data=>{writes.push(data);return true;}};
  emit(p,'out',{type:'PLAY'});
  assert.deepEqual(writes,['data: {"type":"PLAY"}'+String.fromCharCode(10,10)]);
});
