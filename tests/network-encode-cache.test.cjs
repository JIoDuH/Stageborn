const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/network/network-client.js'),'utf8');

function setup(){
  const uploads=[];
  const context=vm.createContext({
    window:{},
    location:{search:'',pathname:'/'},
    URLSearchParams,WeakMap,Map,Blob,
    console:{warn(){}},
    fetch:async(url,options)=>{
      assert.ok(url.includes('/network/upload'));
      const id=uploads.length+1;
      uploads.push({url,options});
      return {ok:true,json:async()=>({url:'/remote/media?id='+id})};
    }
  });
  vm.runInContext(source,context);
  return {network:context.window.stagebornNetwork,uploads};
}

test('one file upload is reused for repeated commands to the same peer',async()=>{
  const h=setup(),file=new Blob(['media']);
  const first=await h.network.encode({type:'OPEN_FILE',file},'peer-a');
  const second=await h.network.encode({type:'OPEN_FILE',file},'peer-a');
  assert.equal(h.uploads.length,1);
  assert.equal(first.file.url,second.file.url);
});

test('the same file is uploaded independently for different peers',async()=>{
  const h=setup(),file=new Blob(['media']);
  const a=await h.network.encode({type:'OPEN_FILE',file},'peer-a');
  const b=await h.network.encode({type:'OPEN_FILE',file},'peer-b');
  assert.equal(h.uploads.length,2);
  assert.notEqual(a.file.url,b.file.url);
});

test('recreated peer token does not reuse media IDs from its previous lifetime',async()=>{
  const h=setup(),file=new Blob(['media']);
  const first=await h.network.encode({type:'OPEN_FILE',file},'reused-token');
  h.network.invalidate('reused-token');
  const second=await h.network.encode({type:'OPEN_FILE',file},'reused-token');
  assert.equal(h.uploads.length,2);
  assert.notEqual(first.file.url,second.file.url);
});

test('failed uploads are not cached and can be retried',async()=>{
  let attempts=0;
  const context=vm.createContext({
    window:{},location:{search:'',pathname:'/'},URLSearchParams,WeakMap,Map,Blob,
    fetch:async()=>{
      attempts++;
      if(attempts===1)return {ok:false,status:503};
      return {ok:true,json:async()=>({url:'/remote/media?id=recovered'})};
    }
  });
  vm.runInContext(source,context);
  const file=new Blob(['media']),network=context.window.stagebornNetwork;
  await assert.rejects(network.encode({type:'OPEN_FILE',file},'peer-a'),/Upload HTTP 503/);
  const result=await network.encode({type:'OPEN_FILE',file},'peer-a');
  assert.equal(attempts,2);
  assert.equal(result.file.url,'/remote/media?id=recovered');
});
