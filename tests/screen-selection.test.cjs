const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/screens/controller-actions.js'),'utf8');const ctx=vm.createContext({});vm.runInContext(source,ctx);
const order=['a','b','c','d'];const run=(ids,anchor,id,event)=>ctx.screenSelection(order,new Set(ids),anchor,id,event);
test('single and ctrl toggle',()=>{let r=run(['a'],'a','c',{});assert.deepEqual([...r.ids],['c']);r=run(r.ids,r.anchor,'a',{ctrlKey:true});assert.deepEqual([...r.ids],['c','a']);r=run(r.ids,r.anchor,'a',{ctrlKey:true});assert.equal(r.active,'c');});
test('shift range and additive range',()=>{assert.deepEqual([...run(['a'],'b','d',{shiftKey:true}).ids],['b','c','d']);assert.deepEqual([...run(['a'],'b','d',{shiftKey:true,ctrlKey:true}).ids],['a','b','c','d']);});
test('controller clears selection and stale ids are discarded',()=>{assert.equal(run(['a'],'a','controller',{}).ids.size,0);assert.deepEqual([...run(['gone','a'],'gone','c',{shiftKey:true,ctrlKey:true}).ids],['a','c']);});

test('reverse shift range retains anchor and selects clicked screen', () => {
  const result = run(['d'], 'd', 'b', { shiftKey: true });
  assert.deepEqual([...result.ids], ['b', 'c', 'd']);
  assert.equal(result.anchor, 'd');
  assert.equal(result.active, 'b');
});
test('ctrl deselecting the final screen returns to controller', () => {
  const result = run(['b'], 'b', 'b', { ctrlKey: true });
  assert.equal(result.ids.size, 0);
  assert.equal(result.active, 'controller');
});
test('selection does not mutate caller set', () => {
  const current = new Set(['a', 'gone']);
  run(current, 'a', 'c', { ctrlKey: true });
  assert.deepEqual([...current], ['a', 'gone']);
});
