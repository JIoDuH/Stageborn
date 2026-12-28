const test=require('node:test');
const assert=require('node:assert/strict');
const geo=require('../src/battlemap/map-geometry.js');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
const viewport={width:800,height:500};
const view={centerX:500,centerY:400,zoom:0.005,rotation:37};
test('anchored zoom and rotation preserve map point even at small preview scales',()=>{
  const anchor={x:177,y:333},before=geo.screenToMap(anchor,view,viewport);
  const next=geo.anchoredView(view,viewport,anchor,.009,103);
  const after=geo.screenToMap(anchor,next,viewport);
  close(before.x,after.x);close(before.y,after.y);assert.equal(next.zoom,.009);
});
test('pan moves rendered map by pointer delta at arbitrary rotation',()=>{
  const point={x:100,y:200},before=geo.mapToScreen(point,view,viewport);
  const next=geo.panView(view,viewport,31,-47),after=geo.mapToScreen(point,next,viewport);
  close(after.x-before.x,31);close(after.y-before.y,-47);
});
test('measured reference produces physical square and hex cell size',()=>{
  const measured=100,pixelsPerMm=400/measured,mm=25.4;
  for(const size of [50,50*Math.sqrt(3)]){
    const zoom=geo.physicalZoom(size,mm,pixelsPerMm);
    close(size*zoom/pixelsPerMm,mm);
  }
});
