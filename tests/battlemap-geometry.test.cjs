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
  assert.throws(() => geometry.hexCellAt({x: 0, y: 0}, {cellSize: 10, orientation: 'unknown'}), /orientation/);
  assert.throws(() => geometry.mapToScreen({x: 0, y: 0}, {centerX: 0, centerY: 0, zoom: 1, rotation: NaN}, {width: 1, height: 1}), /rotation/);
  assert.throws(() => geometry.squareCellAt({x: 0, y: 0}, {cellSize: 10, originX: NaN}), /originX/);
});

test('cell centers round-trip for negative cells and offset grids', () => {
  for (const orientation of ['pointy','flat']) {
    const grid = {type:'hex',cellSize:17,originX:9,originY:-8,orientation};
    for(let q=-4;q<=4;q++) for(let r=-4;r<=4;r++) {
      assert.deepEqual(geometry.hexCellAt(geometry.cellCenter({q,r},grid),grid),{q,r});
    }
  }
  const grid={type:'square',cellSize:10,originX:3,originY:7};
  const cell={column:-2,row:3};
  assert.deepEqual(geometry.squareCellAt(geometry.cellCenter(cell,grid),grid),cell);
});
test('grid vertices use the same geometry as hit testing', () => {
  const square={type:'square',cellSize:10};
  assert.deepEqual(geometry.cellVertices({column:0,row:0},square),[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}]);
  for(const orientation of ['pointy','flat']) {
    const grid={type:'hex',cellSize:20,orientation};
    const vertices=geometry.cellVertices({q:0,r:0},grid);
    assert.equal(vertices.length,6);
    for(let i=0;i<6;i++) assert.ok(Math.abs(geometry.distanceBetween(vertices[i],vertices[(i+1)%6])-20)<1e-9);
  }
});
test('map distances and physical display calibration are independent', () => {
  assert.deepEqual(geometry.calibratedDistance({x:0,y:0},{x:30,y:40},{mapDistance:10,realDistance:5,unit:'ft'}),{value:25,unit:'ft'});
  assert.equal(geometry.physicalZoom(100,25.4,4),1.016);
  assert.throws(()=>geometry.physicalZoom(0,25.4,4),/mapLength/);
  assert.throws(()=>geometry.hexCellAt({x:0,y:0},{cellSize:10,originX:NaN}),/originX/);
});

test('large accumulated rotations retain equivalent camera geometry',()=>{
 const viewport={width:800,height:600},map={width:1000,height:700},point={x:123,y:456};
 for(const rotation of [360*1e12+37,-360*1e12-37,Number.MAX_VALUE]){
  const view={centerX:500,centerY:350,zoom:2,rotation},normal={...view,rotation:rotation%360};
  assert.deepEqual(geometry.mapToScreen(point,view,viewport),geometry.mapToScreen(point,normal,viewport));
  assert.deepEqual(geometry.screenToMap(point,view,viewport),geometry.screenToMap(point,normal,viewport));
  assert.equal(geometry.fitMapView(map,viewport,rotation).zoom,geometry.fitMapView(map,viewport,normal.rotation).zoom);
 }
});

test('grid ruler honors square diagonal rules, origin and calibration',()=>{const g=require('../src/battlemap/map-geometry.js'),grid={type:'square',visible:true,cellSize:50,originX:10,originY:20},a={x:11,y:21},b={x:161,y:121},c={mapDistance:50,realDistance:5,unit:'ft'};for(const [measurement,cells] of [['auto',3],['equal',3],['alternating',4],['orthogonal',5],['euclidean',Math.sqrt(13)]]){const result=g.gridMeasurement(a,b,grid,{...c,measurement});assert.ok(Math.abs(result.cells-cells)<1e-9);assert.ok(Math.abs(result.value-cells*5)<1e-9);assert.deepEqual(result.a,{x:35,y:45});assert.deepEqual(result.b,{x:185,y:145});}assert.equal(g.gridMeasurement(a,b,{...grid,visible:false},c).cells,undefined);assert.equal(g.gridMeasurement(a,b,grid,{...c,measurement:'free'}).cells,undefined);});
test('hex ruler counts axial steps regardless of orientation',()=>{const g=require('../src/battlemap/map-geometry.js');for(const orientation of ['pointy','flat']){const grid={type:'hex',visible:true,cellSize:20,originX:30,originY:40,orientation},a=g.cellCenter({q:0,r:0},grid),b=g.cellCenter({q:2,r:1},grid);const result=g.gridMeasurement(a,b,grid,{mapDistance:20*Math.sqrt(3),realDistance:5,unit:'ft'});assert.equal(result.cells,3);assert.ok(Math.abs(result.value-15)<1e-9);}});
