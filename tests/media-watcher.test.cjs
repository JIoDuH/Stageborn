const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const path=require('node:path');
const {createMediaWatcher}=require('../src/media/media-watcher.cjs');
test('watcher shares directories, debounces changes and releases subscriptions',async()=>{
 const dir=path.resolve('media'),a=path.join(dir,'a.png'),b=path.join(dir,'b.png');
 const handles=[],events=[];
 const watcher=createMediaWatcher({delay:5,notify:e=>events.push(e),watch:(dir,opts,callback)=>{const h=new EventEmitter();h.callback=callback;h.close=()=>h.closed=true;handles.push(h);return h;},stat:async()=>({isFile:()=>true,size:12,mtimeMs:34})});
 try{
 assert.deepEqual(watcher.sync([a,b]),[]);assert.equal(handles.length,1);
 handles[0].callback('rename','a.png');handles[0].callback('change','a.png');
 await new Promise(r=>setTimeout(r,50));
 assert.deepEqual(events,[{path:a,missing:false,size:12,lastModified:34}]);
 watcher.sync([]);assert.equal(handles[0].closed,true);
 }finally{watcher.close();}
});
test('watcher reports unavailable directories and missing originals separately',async()=>{
 const file=path.resolve('media','a.png');let callback;const events=[];
 const watcher=createMediaWatcher({delay:5,notify:e=>events.push(e),watch:(dir,opts,fn)=>{callback=fn;const h=new EventEmitter();h.close=()=>{};return h;},stat:async()=>{throw Object.assign(new Error('missing'),{code:'ENOENT'});}});
 try{watcher.sync([file]);callback('rename',null);await new Promise(r=>setTimeout(r,50));assert.deepEqual(events,[{path:file,missing:true}]);}finally{watcher.close();}
 const unavailable=createMediaWatcher({notify:()=>{},watch:()=>{throw Error('unavailable');}});
 try{assert.deepEqual(unavailable.sync([file]),[file]);}finally{unavailable.close();}
});

const {setTimeout:wait}=require('node:timers/promises');
async function until(predicate){
 for(let i=0;i<200;i++){if(predicate())return;await wait(10);}
 assert.fail('Timed out waiting for watcher');
}
test('unavailable directory reconnects and rechecks originals',async()=>{
 const file=path.resolve('media','a.png'),events=[];let available=false,attempts=0;
 const watcher=createMediaWatcher({delay:1,retryDelay:10,notify:e=>events.push(e),watch:()=>{attempts++;if(!available)throw Error('offline');const h=new EventEmitter();h.close=()=>{};return h;},stat:async()=>({isFile:()=>true,size:42,mtimeMs:7})});
 try{assert.deepEqual(watcher.sync([file]),[file]);available=true;await until(()=>events.length===1);assert.ok(attempts>=2);assert.deepEqual(events[0],{path:file,missing:false,size:42,lastModified:7});}finally{watcher.close();}
});
test('watcher error reconnects and close cancels retry',async()=>{
 const file=path.resolve('media','a.png'),events=[],handles=[];
 const watcher=createMediaWatcher({delay:1,retryDelay:10,notify:e=>events.push(e),watch:()=>{const h=new EventEmitter();h.close=()=>h.closed=true;handles.push(h);return h;},stat:async()=>({isFile:()=>true,size:1,mtimeMs:2})});
 try{watcher.sync([file]);handles[0].emit('error',Error('offline'));assert.equal(handles[0].closed,true);assert.equal(events[0].watchUnavailable,true);await until(()=>events.length===2);assert.equal(handles.length,2);handles[1].emit('error',Error('offline'));watcher.close();await wait(40);assert.equal(handles.length,2);}finally{watcher.close();}
});
test('late stat result cannot overwrite newer file state',async()=>{
 const file=path.resolve('media','a.png'),events=[],pending=[];let callback;
 const watcher=createMediaWatcher({delay:1,notify:e=>events.push(e),watch:(_d,_o,fn)=>{callback=fn;const h=new EventEmitter();h.close=()=>{};return h;},stat:()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))});
 try{watcher.sync([file]);callback('change','a.png');await until(()=>pending.length===1);callback('rename','a.png');await until(()=>pending.length===2);pending[1].reject(Object.assign(Error('missing'),{code:'ENOENT'}));await until(()=>events.length===1);pending[0].resolve({isFile:()=>true,size:1,mtimeMs:2});await wait(20);assert.deepEqual(events,[{path:file,missing:true}]);}finally{watcher.close();}
});
