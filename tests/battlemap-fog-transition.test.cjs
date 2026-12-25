const test=require('node:test');
const assert=require('node:assert/strict');
const fog=require('../src/battlemap/map-fog.js');
test('fog transition lasts 350 ms and clamps endpoints',()=>{assert.equal(fog.transitionProgress(-1),0);assert.equal(fog.transitionProgress(175),.5);assert.equal(fog.transitionProgress(350),1);assert.equal(fog.transitionProgress(900),1);});
test('only newest fog operation is animated for reveal and hide',()=>{for(const operation of ['reveal','hide']){const calls=[];const ctx={save(){},restore(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){calls.push([this.globalAlpha,this.globalCompositeOperation]);}};const points=[{x:0,y:0},{x:10,y:0},{x:10,y:10}];fog.paintMask(ctx,{regions:[{operation:'reveal',points},{operation,points}]},{width:20,height:20},.5);assert.deepEqual(calls,[[1,'destination-out'],[.5,operation==='hide'?'source-over':'destination-out']]);}});

test('camera-only changes preserve active fog transition; undo reverses last operation',()=>{const a={enabled:true,regions:[]},b={enabled:true,regions:[{id:'r',operation:'reveal',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1}]}]};assert.equal(fog.transitionKind(a,structuredClone(a)),'unchanged');assert.equal(fog.transitionKind(a,b),'append');assert.equal(fog.transitionKind(b,a),'undo');assert.equal(fog.transitionKind(b,{...b,enabled:false}),'replace');});

test('reset of multiple regions fades toward opaque fog',()=>{const points=[{x:0,y:0},{x:10,y:0},{x:10,y:10}],before={enabled:true,regions:[{operation:'reveal',points},{operation:'hide',points}]};assert.equal(fog.transitionKind(before,{enabled:true,regions:[]}),'reset');const fills=[];const ctx={save(){},restore(){},fillRect(){fills.push([this.globalAlpha,this.globalCompositeOperation]);},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}};fog.paintMask(ctx,before,{width:20,height:20},1,.5);assert.deepEqual(fills,[[1,'source-over'],[.5,'source-over']]);});

require('node:test')('interrupted transitions retain weighted mask states and bounded history',()=>{
 const assert=require('node:assert/strict'),fog=require('../src/battlemap/map-fog.js');
 const a={enabled:false,regions:[]},b={enabled:true,regions:[]};
 const first=fog.blendStates(null,a);
 const next=fog.blendStates({from:first,progress:.25},b);
 assert.deepEqual(next,[{fog:a,weight:.75},{fog:b,weight:.25}]);
 let states=next;for(let i=0;i<100;i++)states=fog.blendStates({from:states,progress:.2},{enabled:true,regions:[{id:String(i)}]});
 assert.ok(states.length<=8);assert.ok(Math.abs(states.reduce((sum,s)=>sum+s.weight,0)-1)<1e-12);
});
