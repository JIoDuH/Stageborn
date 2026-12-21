const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/media/controller-catalog.js'), 'utf8');
function setup(folders) {
  const files = [{name:'exclusive', folders:['child']}, {name:'shared', folders:['child','outside']}, {name:'unassigned', folders:[]}];
  const ctx = vm.createContext({files, catalog:{folders}, metaFor:f=>f});
  vm.runInContext(source.slice(source.indexOf('  function collectionDeletion'), source.indexOf('  function deleteCollection')), ctx);
  return mode => {
    const result = ctx.collectionDeletion('root', mode);
    return {ids:Array.from(result.ids).sort(), removed:Array.from(result.removed, f=>f.name)};
  };
}
const folders = [{id:'grandchild',parent:'child'}, {id:'child',parent:'root'}, {id:'root',parent:null}, {id:'outside',parent:null}];
test('single deletion leaves descendants and materials intact',()=>{
  assert.deepEqual(setup(folders)('single'), {ids:['root'],removed:[]});
});
test('tree deletion discovers descendants regardless of order',()=>{
  assert.deepEqual(setup(folders)('tree'), {ids:['child','grandchild','root'],removed:[]});
});
test('all deletion preserves shared and unassigned materials',()=>{
  assert.deepEqual(setup(folders)('all'), {ids:['child','grandchild','root'],removed:['exclusive']});
});
test('cyclic collection links terminate safely',()=>{
  assert.deepEqual(setup([{id:'root',parent:'child'},{id:'child',parent:'root'}])('tree'), {ids:['child','root'],removed:[]});
});
