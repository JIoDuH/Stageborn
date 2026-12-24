const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/battlemap/map-document.js');

test('new map documents use a versioned, non-destructive default structure', () => {
  const doc = model.createMapDocument({id: 'encounter-1', name: 'Ruins', width: 2400, height: 1600, assetId: 'asset-42'});
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.map.width, 2400);
  assert.deepEqual(doc.view, {centerX: 1200, centerY: 800, zoom: 1, rotation: 0});
  assert.deepEqual(doc.layers, []);
  assert.deepEqual(doc.fog, {enabled: false, regions: []});
  assert.equal(model.validateMapDocument(doc).valid, true);
});

test('document validation rejects unsupported versions and invalid map dimensions', () => {
  const doc = model.createMapDocument();
  assert.equal(model.validateMapDocument({...doc, schemaVersion: 99}).valid, false);
  assert.equal(model.validateMapDocument({...doc, map: {...doc.map, width: Infinity}}).valid, false);
  assert.equal(model.validateMapDocument({...doc, map: {...doc.map, assetId: ''}}).valid, false);
  assert.equal(model.validateMapDocument({...doc, map: {...doc.map, assetId: null}}).valid, true);
});

test('document validation rejects duplicate layer IDs and malformed fog polygons', () => {
  const doc = model.createMapDocument();
  const layer = {id: 'overlay', name: 'Overlay', visible: true, locked: false, opacity: 1, order: 0, assetId: null};
  assert.equal(model.validateMapDocument({...doc, layers: [layer, {...layer}]}).valid, false);
  assert.equal(model.validateMapDocument({...doc, fog: {enabled: true, regions: [{id: 'fog-1', points: [{x: 1, y: 2}, {x: 3, y: 4}]}]}}).valid, false);
  const region = {id: 'fog-1', points: [{x: 1, y: 2}, {x: 3, y: 4}, {x: 5, y: 6}]};
  assert.equal(model.validateMapDocument({...doc, fog: {enabled: true, regions: [region, {...region}]}}).valid, false);
});

test('normalization returns a detached document and sorts layers by explicit order', () => {
  const doc = model.createMapDocument();
  doc.layers = [
    {id: 'second', name: 'Second', visible: true, locked: false, opacity: 1, order: 2, assetId: null},
    {id: 'first', name: 'First', visible: true, locked: false, opacity: 1, order: 1, assetId: null}
  ];
  const normalized = model.normalizeMapDocument(doc);
  assert.deepEqual(normalized.layers.map(layer => layer.id), ['first', 'second']);
  normalized.layers[0].name = 'Changed';
  assert.equal(doc.layers[1].name, 'First');
});

test('new maps default to 100 map units per cell without migrating saved grids',()=>{const doc=model.createMapDocument();assert.equal(doc.grid.cellSize,100);doc.grid.cellSize=50;assert.equal(model.normalizeMapDocument(doc).grid.cellSize,50);});
