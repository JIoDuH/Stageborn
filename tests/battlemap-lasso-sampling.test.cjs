const test=require('node:test');
const assert=require('node:assert/strict');
const fog=require('../src/battlemap/map-fog.js');
test('slow pointer movement accumulates from last retained sample',()=>{let trail=[];for(let x=1;x<=10;x++)trail=fog.sampleTrail(trail,{x,y:0},{x:0,y:0});assert.deepEqual(trail.map(p=>p.x),[2,4,6,8,10]);});
test('long trails remain bounded and retain latest sample',()=>{let trail=[];for(let x=2;x<=10000;x+=2)trail=fog.sampleTrail(trail,{x,y:0},{x:0,y:0});assert.ok(trail.length<=2048);assert.equal(trail.at(-1).x,10000);});
test('decimation preserves lasso endpoint',()=>{const trail=Array.from({length:1024},(_,x)=>({x,y:1}));const end={x:1025,y:5};const points=fog.selection('lasso',{x:0,y:0},end,{width:2000,height:20},trail);assert.deepEqual(points.at(-1),end);});
