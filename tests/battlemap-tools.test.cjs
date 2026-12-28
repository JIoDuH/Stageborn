const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../src/battlemap/map-document.js');
const tools=require('../src/battlemap/map-tools.js');
test('tools validate and copy map coordinates without modifying the document',()=>{
  const doc=model.createMapDocument();
  const raw={kind:'measure',a:{x:0,y:0},b:{x:30,y:40}};
  const tool=tools.normalize(raw,doc);raw.a.x=100;
  assert.deepEqual(tool,{kind:'measure',a:{x:0,y:0},b:{x:30,y:40}});
  assert.equal(tools.normalize(null,doc),null);
  assert.throws(()=>tools.normalize({kind:'pointer',a:{x:NaN,y:1}},doc),/invalid/);
  assert.throws(()=>tools.normalize({kind:'pointer',a:{x:1001,y:1}},doc),/invalid/);
  assert.equal(doc.tool,undefined);
});
test('measure label is calibrated and independent of zoom and rotation',()=>{
  const doc=model.createMapDocument();doc.calibration={mapDistance:10,realDistance:5,unit:'ft'};
  const labels=[],ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},strokeText(){},fillText(label){labels.push(label);}};
  const tool=tools.normalize({kind:'measure',a:{x:0,y:0},b:{x:30,y:40}},doc);
  tools.paint(ctx,tool,doc,{width:800,height:600});
  doc.view.zoom=2;doc.view.rotation=90;
  tools.paint(ctx,tool,doc,{width:800,height:600});
  assert.deepEqual(labels,['25 ft','25 ft']);
});

test('measurement label stays inside a tiny preview viewport',()=>{
 const doc=model.createMapDocument(),positions=[];
 const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},strokeText(){},fillText(label,x,y){positions.push([x,y]);}};
 const tool=tools.normalize({kind:'measure',a:{x:0,y:0},b:{x:30,y:40}},doc);
 tools.paint(ctx,tool,doc,{width:20,height:10});
 assert.deepEqual(positions,[[10,5]]);
});

test('pointer sonar expands rings over time',()=>{const doc=model.createMapDocument(),radii=[];const ctx={save(){},restore(){},beginPath(){},arc(x,y,r){radii.push(r);},stroke(){},fill(){}};const tool={kind:'pointer',a:{x:50,y:50},startedAt:1000};tools.paint(ctx,tool,doc,{width:800,height:600},'en',1000);const first=radii.splice(0);tools.paint(ctx,tool,doc,{width:800,height:600},'en',1300);assert.equal(first.length,5);assert.equal(radii.length,5);assert.notDeepEqual(first,radii);radii.length=0;tools.paint(ctx,tool,doc,{width:800,height:600},'en',2350);assert.equal(radii.length,4);radii.length=0;tools.paint(ctx,tool,doc,{width:800,height:600},'en',6000);assert.deepEqual(radii,[9,3]);assert.equal(tools.pointerAnimating(tool,5999),true);assert.equal(tools.pointerAnimating(tool,6000),false);});

test('grid ruler paints snapped endpoints and cell count',()=>{const doc=model.createMapDocument();doc.grid={...doc.grid,type:'square',visible:true,cellSize:50};doc.calibration={mapDistance:50,realDistance:5,unit:'ft',measurement:'alternating'};const labels=[],ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},strokeText(){},fillText(label){labels.push(label);}};tools.paint(ctx,{kind:'measure',a:{x:1,y:1},b:{x:101,y:101}},doc,{width:800,height:600});assert.deepEqual(labels,['15 ft · 3 cells']);});

test('initial pointer burst expands with the first sonar wave and peaks brightly at mid-cycle',()=>{const doc=model.createMapDocument(),arcs=[],alphas=[];const ctx={save(){},restore(){},beginPath(){},arc(x,y,r){arcs.push(r);},stroke(){},fill(){alphas.push(this.globalAlpha);}};const tool={kind:'pointer',a:{x:50,y:50},startedAt:1000};tools.paint(ctx,tool,doc,{width:800,height:600},'en',1675);assert.equal(arcs[0],arcs[1]);assert.ok(alphas[0]>.85);});
