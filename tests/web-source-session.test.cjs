const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/storage/controller-sessions.js'),'utf8');
const helper=source.slice(source.indexOf('  function reusableWebScreen('),source.indexOf("  document.querySelector('#sessionLoad')"));
const match=vm.runInNewContext(helper+'\nreusableWebScreen',{URL,getScreenName:id=>id});
const url='http://localhost:30000/';
const saved={type:'window',name:'one',webSource:{url}};
const screen={ready:true,window:{closed:false},webURL:url};
test('reuse exact local screen and consume it only once',()=>{
 const old=[['one',screen]];
 assert.equal(match(old,saved,[])[1],screen);
 assert.equal(match(old,saved,['one']),null);
});
test('do not reuse closed, busy, remote, changed URL or ambiguous screens',()=>{
 for(const change of [{window:{closed:true}},{webBusy:true},{remote:{}},{webURL:'http://localhost:30001/'},{ready:false}])assert.equal(match([['one',{...screen,...change}]],saved,[]),null);
 assert.equal(match([['one',screen],['one',{...screen}]],saved,[]),null);
 assert.equal(match([['one',screen]],{...saved,type:'network'},[]),null);
 assert.equal(match([['one',screen]],{...saved,name:'other'},[]),null);
});
