const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const model=require('../src/battlemap/map-document.js');
const geometry=require('../src/battlemap/map-geometry.js');
test('map commands stay local and ordinary media clears transient assignment',()=>{
  const sent=[],remote=[],local={ready:true,battlemap:{}},network={ready:true,remote:{}},closed={ready:true,window:{closed:true}};
  const context=vm.createContext({screens:new Map([['local',local],['remote',network],['closed',closed]]),channel:{postMessage:m=>sent.push(m)},localAudio:m=>remote.push(m)});
  const source=read('src/screens/controller-routing.js');
  vm.runInContext(source.slice(source.indexOf('function sendToScreen'),source.indexOf('/* Освобождение состояния')),context);
  for(const id of ['controller','remote','closed','missing'])for(const type of ['OPEN_BATTLEMAP','BATTLEMAP_VIEWPORT_REQUEST'])context.sendToScreen(id,{type});
  assert.equal(sent.length,0);assert.equal(remote.length,0);
  context.sendToScreen('local',{type:'OPEN_BATTLEMAP'});
  assert.equal(sent.length,1);assert.ok(local.battlemap);
  context.sendToScreen('local',{type:'OPEN_FILE'});assert.equal(local.battlemap,undefined);
  local.battlemap={};context.sendToScreen('local',{type:'CLEAR_SCREEN'});assert.equal(local.battlemap,undefined);
});
test('controller fields preserve model identity and reject invalid zoom',()=>{
  const fields=new Map(),elements=new Map();
  const form={elements:{namedItem:name=>fields.get(name)},addEventListener(){}};
  elements.set('#battlemapForm',form);
  for(const name of ['#battlemapDialog','#battlemapDrawer','#battlemapOpen','#battlemapCancel','#battlemapCalibrate'])elements.set(name,{addEventListener(){}});
  const context=vm.createContext({document:{querySelector:id=>elements.get(id)},stagebornBattlemapDocument:model,stagebornBattlemapGeometry:geometry});
  vm.runInContext(read('src/battlemap/controller-battlemap.js'),context);
  const doc=model.createMapDocument();
  const values={grid:'flat',cellSize:20,originX:-4,originY:8,color:'#123456',opacity:50,zoom:125,rotation:30,centerX:200,centerY:300};
  for(const [key,value] of Object.entries(values))fields.set(key,{value,valueAsNumber:typeof value==='number'?value:NaN});
  const result=context.readBattlemapFields(doc);
  assert.equal(result.id,doc.id);assert.equal(result.grid.orientation,'flat');assert.equal(result.grid.type,'hex');assert.equal(result.view.zoom,1.25);assert.equal(result.grid.opacity,.5);
  fields.get('zoom').valueAsNumber=0;assert.throws(()=>context.readBattlemapFields(doc),/view/);
});
test('battlemap dialog static labels have English translations',()=>{
  const html=read('index.html');const start=html.search(/<dialog\b[^>]*\bid="battlemapDialog"/),end=html.indexOf('</dialog>',start);
  assert.ok(start>=0&&end>start);
  const {translate}=require('../src/ui/theme.js');
  for(const match of html.slice(start,end).matchAll(/data-i18n="([^"]+)"/g))assert.notEqual(translate(match[1],'en'),match[1],match[1]);
});

test('catalog is located in the battlemap editor and all its labels are translated',()=>{
  const html=read('index.html'),start=html.indexOf('class="battlemapCatalogControls"'),library=html.search(/<dialog\b[^>]*\bid="battlemapDialog"/),toolbar=html.indexOf('</dialog>',library);
  assert.ok(library<start&&start<toolbar);
  const {translate}=require('../src/ui/theme.js');
  for(const m of html.slice(start,toolbar).matchAll(/data-i18n="([^"]+)"/g))assert.notEqual(translate(m[1],'en'),m[1],m[1]);
});
test('preview accessibility and dynamic layer labels have translations',()=>{
  const html=read('index.html'),{translate}=require('../src/ui/theme.js');
  assert.match(html,/id="battlemapPreview"[^>]+aria-describedby="battlemapNavigationHint"/);
  for(const label of ['Предпросмотр карты','Прозрачность слоя, %','Положение слоя X','Положение слоя Y','Ширина слоя','Высота слоя','Подготовка карты без экрана'])assert.notEqual(translate(label,'en'),label);
});

test('ordinary media while a map editor is retained suspends live battle without dropping the map',()=>{
 const sent=[],screen={ready:true,battlemap:{},battlemapConfirmed:true};const edit={id:'s',thawRequested:true,closeRequested:true};
 const ctx=vm.createContext({screens:new Map([['s',screen]]),battlemapEdit:edit,channel:{postMessage:m=>sent.push(m)}});
 const source=read('src/screens/controller-routing.js');vm.runInContext(source.slice(source.indexOf('function sendToScreen'),source.indexOf('/* Освобождение состояния')),ctx);
 ctx.sendToScreen('s',{type:'OPEN_FILE'});assert.equal(screen.battlemapWorld,true);assert.ok(screen.battlemap);assert.equal(screen.battlemapConfirmed,undefined);assert.equal(edit.thawRequested,false);assert.equal(edit.closeRequested,false);assert.equal(sent.length,1);
});
