const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(
  path.join(__dirname,'../src/network/network-client.js'),
  'utf8'
);

test('remote heartbeat requests are single-flight across timer and EventSource errors',async()=>{
  const requests=[];
  const pending=[];
  const intervals=[];
  const streams=[];
  class FakeEventSource{
    constructor(url){this.url=url;streams.push(this);}
    close(){this.closed=true;}
  }
  const context=vm.createContext({
    window:{},
    location:{search:'?token=abcdefghijklmnopqrstuvwxyz&id=screen-2',pathname:'/s/abcdefghijklmnopqrstuvwxyz'},
    URLSearchParams,WeakMap,Map,Blob,EventSource:FakeEventSource,
    console:{warn(){}},
    fetch(url){
      requests.push(url);
      if(url.includes('/remote/ping')){
        return new Promise(resolve=>pending.push(resolve));
      }
      return Promise.resolve({ok:true,status:200,json:async()=>({})});
    },
    setInterval(callback){intervals.push(callback);return intervals.length;},
    clearInterval(){}
  });
  vm.runInContext(source,context);
  const channel=context.window.stagebornNetwork.remote();
  assert.ok(channel);
  assert.equal(intervals.length,1);
  assert.equal(streams.length,1);

  intervals[0]();
  intervals[0]();
  streams[0].onerror();
  streams[0].onerror();

  assert.equal(pending.length,1,'only one ping may remain in flight');
  assert.equal(requests.filter(url=>url.includes('/remote/ping')).length,1);

  pending[0]({ok:true,status:200,json:async()=>({})});
  await new Promise(resolve=>setImmediate(resolve));

  intervals[0]();
  assert.equal(pending.length,2,'a new heartbeat starts after the previous request settles');
  assert.equal(requests.filter(url=>url.includes('/remote/ping')).length,2);
  pending[1]({ok:true,status:200,json:async()=>({})});
  await new Promise(resolve=>setImmediate(resolve));
});

test('a stalled heartbeat aborts and releases the single-flight slot for reconnect',async()=>{
 const timers=[],intervals=[],requests=[],streams=[];const context=vm.createContext({window:{},location:{search:'?token=abcdefghijklmnopqrstuvwxyz',pathname:'/'},URLSearchParams,WeakMap,Map,Blob,AbortController,EventSource:class{constructor(){streams.push(this);}},console:{warn(){}},setInterval(fn){intervals.push(fn);},setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){},fetch(url,opts){requests.push(url);if(url.includes('/remote/ping'))return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('timeout'))));return Promise.resolve({ok:true,json:async()=>({})});}});vm.runInContext(source,context);const channel=context.window.stagebornNetwork.remote(),messages=[];channel.onmessage=e=>messages.push(e.data.type);intervals[0]();timers[0]();await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(messages,['NETWORK_RECONNECTING']);intervals[0]();assert.equal(requests.filter(x=>x.includes('/remote/ping')).length,2);timers[1]();await new Promise(resolve=>setImmediate(resolve));
});

test('a temporary transport failure keeps the same document and announces only a resume',async()=>{
 const streams=[],intervals=[],posts=[],messages=[];
 let status=200;
 const env=vm.createContext({window:{},location:{search:'?token=abcdefghijklmnopqrstuvwxyz',pathname:'/'},URLSearchParams,WeakMap,Map,Blob,AbortController,
   EventSource:class{constructor(){streams.push(this);}},console,setInterval(fn){intervals.push(fn);},setTimeout,clearTimeout,
   async fetch(url,opts){if(url.includes('/remote/send'))posts.push(JSON.parse(opts.body).type);return {ok:status===200,status,json:async()=>({})};}});
 vm.runInContext(source,env);
 const channel=env.window.stagebornNetwork.remote();channel.onmessage=e=>messages.push(e.data.type);
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 streams[0].onopen();await flush();
 assert.deepEqual(posts,['READY']);
 streams[0].onerror();streams[0].onerror();await flush();
 for(let i=0;i<3;i++){intervals[0]();await flush();}
 assert.deepEqual(messages,['NETWORK_RECONNECTING']);
 assert.deepEqual(posts,['READY']);
 streams[0].onopen();await flush();intervals[0]();await flush();
 assert.deepEqual(posts,['READY','NETWORK_RESUMED']);
 assert.deepEqual(messages,['NETWORK_RECONNECTING']);
 status=403;intervals[0]();await flush();
 streams[0].onmessage({data:JSON.stringify({type:'DISCONNECTED'})});
 assert.deepEqual(messages,['NETWORK_RECONNECTING','DISCONNECTED']);
});

test('short-link HTML provides the original token without redirecting the address bar',()=>{
 const token='abcdefghijklmnopqrstuvwx';
 const env=vm.createContext({window:{},location:{search:'',pathname:'/7K4M2R8D5X'},document:{querySelector:()=>({content:token})},URLSearchParams,Map,WeakMap});
 vm.runInContext(source,env);
 assert.equal(env.window.stagebornNetwork.token,token);
});
