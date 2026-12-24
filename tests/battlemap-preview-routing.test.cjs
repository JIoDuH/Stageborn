const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/battlemap/controller-battlemap.js'),'utf8');
test('video and resize callbacks use paint-only preview path',()=>{assert.match(source,/watch\(battlemapBitmap,paintBattlemapPreview\)/);assert.match(source,/new ResizeObserver\(paintBattlemapPreview\)/);assert.match(source,/function redrawBattlemapPreview\(\)\{\s*scheduleBattlemapLive\(\);\s*paintBattlemapPreview\(\);/);});

test('GM camera navigation is transient and player rectangle uses document view',()=>{const vm=require('node:vm');const geometry=require('../src/battlemap/map-geometry.js');const doc={map:{width:1000,height:500},view:{centerX:100,centerY:200,zoom:2,rotation:0}};let paints=0;const edit={doc,gmView:null,screen:{battlemapViewport:{width:1920,height:1080}}};const ctx=vm.createContext({battlemapEdit:edit,battlemapPreview:{clientWidth:800,clientHeight:600},stagebornBattlemapGeometry:geometry,paintBattlemapPreview:()=>paints++});vm.runInContext(source.slice(source.indexOf('function previewViewport'),source.indexOf('function drawBattlemapMinimap')),ctx);const before=JSON.stringify(doc);const gm=ctx.previewView(doc);ctx.setGmView({...gm,centerX:700,zoom:3});assert.equal(ctx.previewView(doc).centerX,700);assert.equal(JSON.stringify(doc),before);assert.equal(paints,1);assert.match(source,/viewportCorners\(doc\.view,battlemapEdit\.screen\?\.battlemapViewport\|\|doc\.map\)/);});
