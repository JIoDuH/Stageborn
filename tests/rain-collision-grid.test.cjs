const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(
  path.join(__dirname, '../src/atmosphere/renderer-atmosphere.js'),
  'utf8'
);
const start = source.indexOf('function createDropCollisionGrid()');
const end = source.indexOf('\n\nlet visualSettings=', start);
assert.ok(start >= 0 && end > start, 'collision grid helper must remain independently testable');
const createDropCollisionGrid = vm.runInNewContext(
  source.slice(start, end) + '\ncreateDropCollisionGrid'
);

test('collision grid finds drops across cell boundaries and preserves first-match order', () => {
  const grid = createDropCollisionGrid();
  const first = {id: 'first', x: 15.9, y: 16.1, r: 6.5, v: 3};
  const second = {id: 'second', x: 16.1, y: 15.9, r: 6.5, v: 5};
  const incoming = {x: 15.9, y: 15.9, r: 6.5, v: 7};

  grid.add(first, 0);
  grid.add(second, 1);

  assert.equal(grid.find(incoming), first);
});

test('collision grid agrees with the original ordered scan over deterministic drops', () => {
  const grid = createDropCollisionGrid();
  const reference = [];
  let seed = 0x51a7b0;

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  }

  for (let index = 0; index < 1200; index++) {
    const drop = {
      id: index,
      x: random() * 960,
      y: random() * 552,
      r: 0.7 + random() * 5.8,
      v: random() * 110
    };
    const indexedDrop = {...drop};
    const referenceDrop = {...drop};
    const actual = grid.find(indexedDrop);
    let expected = null;

    for (const candidate of reference) {
      const dx = candidate.x - referenceDrop.x;
      const dy = candidate.y - referenceDrop.y;
      const limit = (candidate.r + referenceDrop.r) * 0.75;
      if (dx * dx + dy * dy < limit * limit) {
        expected = candidate;
        break;
      }
    }

    assert.equal(actual?.id ?? null, expected?.id ?? null, 'drop ' + index);

    if (actual) {
      actual.r = Math.min(10, Math.hypot(actual.r, indexedDrop.r));
      actual.v = Math.max(actual.v, indexedDrop.v);
    }

    if (expected) {
      expected.r = Math.min(10, Math.hypot(expected.r, referenceDrop.r));
      expected.v = Math.max(expected.v, referenceDrop.v);
      const replacement = {
        id: 'replacement-' + index,
        x: 8 + random() * 944,
        y: -15 + random() * 351,
        r: 0.7 + random() * 5.8,
        v: 0
      };
      grid.add({...replacement}, index);
      reference.push({...replacement});
    } else {
      grid.add(indexedDrop, index);
      reference.push(referenceDrop);
    }
  }
});

test('collision grid clears buckets without retaining old candidates', () => {
  const grid = createDropCollisionGrid();
  const drop = {x: 10, y: 10, r: 2, v: 1};

  grid.add(drop, 0);
  assert.equal(grid.find({x: 11, y: 10, r: 2, v: 0}), drop);

  grid.clear();
  assert.equal(grid.find({x: 11, y: 10, r: 2, v: 0}), null);
});

test('collision checks stay local as the drop count grows', () => {
  const grid = createDropCollisionGrid();
  const count = 240;
  let coordinateReads = 0;
  const positions = [];

  for (let index = 0; index < count; index++) {
    const x = 8 + (index % 20) * 40;
    const y = 8 + Math.floor(index / 20) * 40;
    positions.push({x, y});

    const drop = {id: index, r: 1, v: 0};
    Object.defineProperties(drop, {
      x: {get() { coordinateReads++; return x; }},
      y: {get() { coordinateReads++; return y; }}
    });
    grid.add(drop, index);
  }

  coordinateReads = 0;
  for (const {x, y} of positions) {
    grid.find({x: x + 4, y: y + 4, r: 1});
  }

  const naiveCoordinateReads = count * (count - 1);
  assert.ok(
    coordinateReads < naiveCoordinateReads / 10,
    'spatial lookup should inspect far fewer candidates than a full ordered scan'
  );
});
