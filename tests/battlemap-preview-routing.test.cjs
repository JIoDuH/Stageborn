const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/battlemap/controller-battlemap.js'),'utf8');
test('video and resize callbacks use paint-only preview path',()=>{assert.match(source,/watch\(battlemapBitmap,paintBattlemapPreview\)/);assert.match(source,/new ResizeObserver\(paintBattlemapPreview\)/);assert.match(source,/function redrawBattlemapPreview\(\)\{\s*scheduleBattlemapLive\(\);\s*paintBattlemapPreview\(\);/);});
