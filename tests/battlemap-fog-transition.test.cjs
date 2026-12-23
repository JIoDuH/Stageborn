const test=require('node:test');
const assert=require('node:assert/strict');
const fog=require('../src/battlemap/map-fog.js');
test('fog transition lasts 350 ms and clamps endpoints',()=>{assert.equal(fog.transitionProgress(-1),0);assert.equal(fog.transitionProgress(175),.5);assert.equal(fog.transitionProgress(350),1);assert.equal(fog.transitionProgress(900),1);});
test('only newest fog operation is animated for reveal and hide',()=>{for(const operation of ['reveal','hide']){const calls=[];const ctx={save(){},restore(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){calls.push([this.globalAlpha,this.globalCompositeOperation]);}};const points=[{x:0,y:0},{x:10,y:0},{x:10,y:10}];fog.paintMask(ctx,{regions:[{operation:'reveal',points},{operation,points}]},{width:20,height:20},.5);assert.deepEqual(calls,[[1,'destination-out'],[.5,operation==='hide'?'source-over':'destination-out']]);}});

test('camera-only changes preserve active fog transition; undo reverses last operation',()=>{const a={enabled:true,regions:[]},b={enabled:true,regions:[{id:'r',operation:'reveal',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1}]}]};assert.equal(fog.transitionKind(a,structuredClone(a)),'unchanged');assert.equal(fog.transitionKind(a,b),'append');assert.equal(fog.transitionKind(b,a),'undo');assert.equal(fog.transitionKind(b,{...b,enabled:false}),'replace');});
