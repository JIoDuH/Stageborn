const test=require('node:test');
const assert=require('node:assert/strict');
const fog=require('../src/battlemap/map-fog.js');
test('slow pointer movement accumulates from last retained sample',()=>{let trail=[];for(let x=1;x<=10;x++)trail=fog.sampleTrail(trail,{x,y:0},{x:0,y:0});assert.deepEqual(trail.map(p=>p.x),[2,4,6,8,10]);});
test('long trails remain bounded and retain latest sample',()=>{let trail=[];for(let x=2;x<=10000;x+=2)trail=fog.sampleTrail(trail,{x,y:0},{x:0,y:0});assert.ok(trail.length<=2048);assert.equal(trail.at(-1).x,10000);});
test('decimation preserves lasso endpoint',()=>{const trail=Array.from({length:1024},(_,x)=>({x,y:1}));const end={x:1025,y:5};const points=fog.selection('lasso',{x:0,y:0},end,{width:2000,height:20},trail);assert.deepEqual(points.at(-1),end);});

test('missing or invalid samples leave the retained trail unchanged',()=>{
  const start={x:0,y:0},trail=[{x:2,y:0}];
  for(const point of [null,undefined,{x:NaN,y:0},{x:4,y:Infinity}])assert.equal(fog.sampleTrail(trail,point,start),trail);
  assert.deepEqual(fog.sampleTrail([],start,null),[]);
  assert.deepEqual(trail,[{x:2,y:0}]);
});
test('invalid map bounds cannot produce fog selections',()=>{
  for(const map of [null,undefined,{width:0,height:100},{width:100,height:-1},{width:Infinity,height:100}]){
    for(const shape of ['rectangle','ellipse','lasso'])assert.deepEqual(fog.selection(shape,{x:0,y:0},{x:20,y:20},map,[{x:10,y:0}]),[]);
  }
});
