const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/storage/controller-sessions.js'),'utf8');
function load(value){
  const context=vm.createContext({document:{querySelector:()=>({})},localStorage:{getItem:()=>value}});
  return JSON.parse(vm.runInContext(source.slice(0,source.indexOf('  function renderSessions'))+'\nJSON.stringify(sessions)',context));
}
test('invalid persisted session entries are ignored without losing valid entries',()=>{
  const valid={id:'a',name:'Game',screens:[{tracks:[]}]};
  assert.deepEqual(load(JSON.stringify([null,{},valid,{id:'b',name:'Bad',screens:[null]}])),[valid]);
});
test('invalid session storage falls back to empty list',()=>{
  for(const value of ['null','{}','{'])assert.deepEqual(load(value),[]);
});

test('malformed controller tracks cannot reach session restoration',()=>{const valid={id:'a',name:'Game',screens:[]};assert.deepEqual(load(JSON.stringify([valid,{...valid,id:'b',controller:{tracks:'bad'}}])),[valid]);});
