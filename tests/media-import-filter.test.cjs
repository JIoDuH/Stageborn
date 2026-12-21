const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../src/media', name), 'utf8');
const stub = { addEventListener() {} };
const ctx = vm.createContext({
  input: stub, mediaPanel: stub, window: stub,
  document: { querySelector: () => ({}) }
});
vm.runInContext(read('media-kind.js') + '\n' + read('controller-import.js'), ctx);
const filter = items => Array.from(ctx.supportedMediaFiles(items));

test('media import preserves supported file order and identity', () => {
  const files = [{name:'a.MP3'}, {name:'b.txt'}, {name:'c.PNG'}, {name:'d.webm'}];
  assert.deepEqual(filter(files), [files[0], files[2], files[3]]);
});
test('media import recognizes MIME types and rejects unsupported images', () => {
  const files = [{name:'a',type:'audio/ogg'}, {name:'b',type:'image/webp'},
    {name:'c',type:'video/mp4'}, {name:'d.gif',type:'image/gif'}];
  assert.deepEqual(filter(files), files.slice(0,3));
});
test('media import handles absent and empty file lists', () => {
  assert.deepEqual(filter(null), []);
  assert.deepEqual(filter([]), []);
});
