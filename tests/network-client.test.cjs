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
