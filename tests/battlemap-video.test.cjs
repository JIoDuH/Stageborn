const test=require('node:test');
const assert=require('node:assert/strict');
const {watch}=require('../src/battlemap/map-video.js');
function scheduler(){
  let serial=0;const queue=new Map();
  return {queue,requestAnimationFrame(fn){queue.set(++serial,fn);return serial;},cancelAnimationFrame(id){queue.delete(id);},tick(){const [id,fn]=queue.entries().next().value;queue.delete(id);fn();}};
}
test('fallback draws only new decoded frames and cancels exactly one callback',()=>{
  const s=scheduler(),video={readyState:2,currentTime:0};let draws=0;
  const stop=watch(video,()=>draws++,s);
  s.tick();s.tick();assert.equal(draws,1);
  video.currentTime=1;s.tick();assert.equal(draws,2);
  video.readyState=1;video.currentTime=2;s.tick();assert.equal(draws,2);
  assert.equal(s.queue.size,1);stop();stop();assert.equal(s.queue.size,0);
});
test('native video frame scheduling uses decoder callbacks',()=>{
  const s=scheduler();let draws=0;
  const video={readyState:2,currentTime:0,requestVideoFrameCallback:fn=>s.requestAnimationFrame(fn),cancelVideoFrameCallback:id=>s.cancelAnimationFrame(id)};
  const stop=watch(video,()=>draws++);
  s.tick();s.tick();assert.equal(draws,2);stop();assert.equal(s.queue.size,0);
});
test('drawing failure stops callback loop',()=>{
  const s=scheduler(),video={readyState:2,currentTime:0};
  watch(video,()=>{throw Error('draw');},s);s.tick();assert.equal(s.queue.size,0);
});

test('fallback redraws recovered frames at the same media timestamp',()=>{
 const s=scheduler(),video={readyState:2,currentTime:0};let draws=0;
 const stop=watch(video,()=>draws++,s);s.tick();video.readyState=1;s.tick();video.readyState=2;s.tick();
 assert.equal(draws,2);stop();
});
