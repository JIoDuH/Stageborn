const test = require('node:test');
const assert = require('node:assert/strict');
const geometry = require('../src/battlemap/map-geometry.js');

test('map and screen transforms round-trip with pan, zoom and rotation', () => {
  const transform = {centerX: 420, centerY: 310, zoom: 1.75, rotation: 37};
  const viewport = {width: 1920, height: 1080};
  const point = {x: 123.5, y: 987.25};
  const screen = geometry.mapToScreen(point, transform, viewport);
  const restored = geometry.screenToMap(screen, transform, viewport);
  assert.ok(Math.abs(restored.x - point.x) < 1e-9);
  assert.ok(Math.abs(restored.y - point.y) < 1e-9);
});

test('zero rotation preserves expected centered coordinates', () => {
  const screen = geometry.mapToScreen({x: 150, y: 250}, {centerX: 100, centerY: 200, zoom: 2, rotation: 0}, {width: 800, height: 600});
  assert.deepEqual(screen, {x: 500, y: 400});
});

test('distance uses map-space units and handles diagonal measurements', () => {
  assert.equal(geometry.distanceBetween({x: 0, y: 0}, {x: 3, y: 4}), 5);
});

test('square grid returns stable cells for negative coordinates and origins', () => {
  assert.deepEqual(geometry.squareCellAt({x: 9, y: -1}, {cellSize: 10, originX: 10, originY: 0}), {column: -1, row: -1});
});

test('hex grid supports pointy-top and flat-top axial coordinates', () => {
  assert.deepEqual(geometry.hexCellAt({x: 0, y: 0}, {cellSize: 10, orientation: 'pointy'}), {q: 0, r: 0});
  assert.deepEqual(geometry.hexCellAt({x: 0, y: 0}, {cellSize: 10, orientation: 'flat'}), {q: 0, r: 0});
  assert.deepEqual(geometry.hexCellAt({x: 10 * Math.sqrt(3), y: 0}, {cellSize: 10, orientation: 'pointy'}), {q: 1, r: 0});
  assert.deepEqual(geometry.hexCellAt({x: 15, y: 10 * Math.sqrt(3) / 2}, {cellSize: 10, orientation: 'flat'}), {q: 1, r: 0});
});

test('invalid transforms and grid sizes fail explicitly', () => {
  assert.throws(() => geometry.mapToScreen({x: 0, y: 0}, {centerX: 0, centerY: 0, zoom: 0, rotation: 0}, {width: 1, height: 1}), /zoom/);
  assert.throws(() => geometry.squareCellAt({x: 0, y: 0}, {cellSize: 0}), /cellSize/);
  assert.throws(() => geometry.hexCellAt({x: 0, y: 0}, {cellSize: 10, orientation: 'unknown'}), /orientation/);\n  assert.throws(() => geometry.mapToScreen({x: 0, y: 0}, {centerX: 0, centerY: 0, zoom: 1, rotation: NaN}, {width: 1, height: 1}), /rotation/);\n  assert.throws(() => geometry.squareCellAt({x: 0, y: 0}, {cellSize: 10, originX: NaN}), /originX/);
});
