const test=require('node:test');
const assert=require('node:assert/strict');
const {preview}=require('../src/battlemap/map-video.js');

function fixture({decodeError=false,cleanupError=false}={}){
  let released=0,paused=0;
  const listeners=new Map();
  const video={readyState:0,videoWidth:640,videoHeight:480,
    addEventListener(name,fn){listeners.set(name,fn);},
    removeEventListener(name){listeners.delete(name);},
    pause(){paused++;if(cleanupError)throw Error('pause failed');},
    removeAttribute(){delete this.src;},
    load(){if(this.src)listeners.get(decodeError?'error':'loadeddata')?.();}
  };
  const previous=globalThis.stagebornBattlemapAssets;
  globalThis.stagebornBattlemapAssets={source:()=>({url:'blob:test',close(){released++;}})};
  return {video,doc:{createElement:()=>video},listeners,released:()=>released,paused:()=>paused,restore(){globalThis.stagebornBattlemapAssets=previous;}};
}
test('preview releases its asset once even if pause throws',async()=>{
  const f=fixture({cleanupError:true});
  try{
    const result=await preview({},f.doc);
    assert.equal(result.width,640);
    assert.throws(result.close,/pause failed/);
    result.close();
    assert.equal(f.released(),1);
    assert.equal(f.paused(),1);
    assert.equal(f.video.src,undefined);
    assert.equal(f.listeners.size,0);
  }finally{f.restore();}
});
test('decode error survives cleanup failure and releases asset',async()=>{
  const f=fixture({decodeError:true,cleanupError:true});
  try{
    await assert.rejects(preview({},f.doc),/video decode failed/);
    assert.equal(f.released(),1);
    assert.equal(f.listeners.size,0);
  }finally{f.restore();}
});

test('synchronous video setup failure clears listeners and releases asset',async()=>{
  const f=fixture();
  f.video.load=function(){if(this.src)throw Error('setup failed');};
  try{
    await assert.rejects(preview({},f.doc),/setup failed/);
    assert.equal(f.listeners.size,0);
    assert.equal(f.released(),1);
  }finally{f.restore();}
});
