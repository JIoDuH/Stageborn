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
