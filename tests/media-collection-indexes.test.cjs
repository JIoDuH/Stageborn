const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(
  path.join(__dirname, '../src/media/controller-catalog.js'),
  'utf8'
);
const start = source.indexOf('function createFolderPathResolver');
const end = source.indexOf('function ensureFolder', start);
assert.ok(start >= 0 && end > start, 'collection helpers must remain independently testable');
const helpers = vm.runInNewContext(
  source.slice(start, end) + '\n({createFolderPathResolver, selectFilesByKeys})'
);

test('folder path resolver builds nested paths independent of storage order', () => {
  const folders = [
    {id: 'grandchild', name: 'Grandchild', parent: 'child'},
    {id: 'child', name: 'Child', parent: 'root'},
    {id: 'root', name: 'Root', parent: null}
  ];
  const pathFor = helpers.createFolderPathResolver(folders);

  assert.equal(pathFor('grandchild'), 'Root / Child / Grandchild');
  assert.equal(pathFor('child'), 'Root / Child');
  assert.equal(pathFor('root'), 'Root');
  assert.equal(pathFor('missing'), '');
});

test('folder path resolver terminates safely on cyclic or orphaned links', () => {
  const pathFor = helpers.createFolderPathResolver([
    {id: 'a', name: 'A', parent: 'b'},
    {id: 'b', name: 'B', parent: 'a'}
  ]);

  assert.equal(pathFor('a'), 'B / A');
  assert.equal(pathFor('unknown'), '');
});

test('key-based drag selection preserves file order and ignores duplicate or unknown keys', () => {
  const files = [{id: 'a'}, {id: 'b'}, {id: 'c'}];
  const selected = helpers.selectFilesByKeys(
    files,
    ['c', 'a', 'a', 'missing'],
    file => file.id
  );

  assert.deepEqual(Array.from(selected, file => file.id), ['a', 'c']);
});

test('key-based drag selection performs one key lookup per library file', () => {
  const files = Array.from({length: 5000}, (_, id) => ({id}));
  const keys = Array.from({length: 1000}, (_, id) => id * 3);
  let lookups = 0;

  const selected = helpers.selectFilesByKeys(files, keys, file => {
    lookups++;
    return file.id;
  });

  assert.equal(lookups, files.length);
  assert.equal(selected.length, keys.length);
});
