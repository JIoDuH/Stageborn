const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../src/battlemap/map-document.js');
const layers=require('../src/battlemap/map-layers.js');
const layer=id=>({id,name:id,assetId:id,bounds:{x:2,y:3,width:10,height:20}});
test('layer edits preserve source and stable order',()=>{
  const original=model.createMapDocument();
  const a=layers.add(original,layer('a')),b=layers.add(a,layer('b'));
  assert.equal(original.layers.length,0);
  const moved=layers.move(b,'b',-1);
  assert.deepEqual(moved.layers.map(l=>l.id),['b','a']);
  assert.deepEqual(moved.layers.map(l=>l.order),[0,1]);
  assert.equal(layers.change(moved,'a',{opacity:.4}).layers[1].opacity,.4);
  assert.deepEqual(layers.remove(moved,'b').layers.map(l=>l.id),['a']);
});
test('locked layers cannot be edited, removed or reordered',()=>{
  let doc=layers.add(model.createMapDocument(),layer('a'));
  doc=layers.add(doc,layer('b'));doc=layers.change(doc,'a',{locked:true});
  for(const fn of [()=>layers.change(doc,'a',{opacity:.2}),()=>layers.remove(doc,'a'),()=>layers.move(doc,'b',-1)])assert.throws(fn,/locked/);
  assert.equal(layers.change(doc,'a',{locked:false}).layers[0].locked,false);
});
test('layer painter skips hidden images and preserves alpha and order',()=>{
  let doc=layers.add(model.createMapDocument(),layer('a'));
  doc=layers.add(doc,layer('b'));doc=layers.add(doc,layer('c'));
  doc=layers.change(doc,'b',{visible:false});doc=layers.change(doc,'c',{opacity:.25});
  const calls=[],ctx={save(){},restore(){},drawImage(...args){calls.push([this.globalAlpha,...args]);}};
  layers.paint(ctx,doc,new Map([['a','A'],['c','C']]));
  assert.deepEqual(calls,[[1,'A',2,3,10,20],[.25,'C',2,3,10,20]]);
  assert.throws(()=>layers.paint(ctx,doc,new Map()),/missing/);
});

test('layer changes reject malformed patches without modifying the document',()=>{
 const doc=layers.add(model.createMapDocument(),layer('a'));
 for(const patch of [null,undefined,42,true,'',[]])assert.throws(()=>layers.change(doc,'a',patch),/invalid layer patch/);
 assert.equal(doc.layers[0].opacity,1);
});
test('layer painter restores context after a drawing failure',()=>{
 const doc=layers.add(model.createMapDocument(),layer('a'));let depth=0;
 const ctx={save(){depth++;},restore(){depth--;},drawImage(){throw Error('draw failed');}};
 assert.throws(()=>layers.paint(ctx,doc,new Map([['a',{}]])),/draw failed/);assert.equal(depth,0);
});
