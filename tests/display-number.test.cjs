const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('display numbers reuse the first gap without reusing message routing IDs',()=>{
  const source=fs.readFileSync(require.resolve('../src/screens/controller-windows.js'),'utf8');
  const screens=new Map([['controller',{}]]);
  const urls=[];
  const ctx=vm.createContext({screens,nextScreenNumber:1,URL,location:{origin:'http://localhost'},
    window:{open:url=>{urls.push(new URL(url));return {}; }},visualDefaults:{},selectScreen(){}});
  vm.runInContext(source.slice(source.indexOf('function freeDisplayNumber'),source.indexOf('async function showNetworkLinks')),ctx);
  const first=ctx.openScreen(),second=ctx.openScreen();
  screens.delete(first);
  const third=ctx.openScreen();
  assert.notEqual(third,first);
  assert.equal(screens.get(second).displayNumber,2);
  assert.equal(screens.get(third).displayNumber,1);
  assert.equal(urls[2].searchParams.get('number'),'1');
  screens.set('remote',{remote:{},displayNumber:3,name:'Экран 4'});
  assert.equal(ctx.freeDisplayNumber(),5);
});
