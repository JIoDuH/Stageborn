const test=require('node:test');
const assert=require('node:assert/strict');
const g=require('../src/battlemap/map-geometry.js');
test('letterboxed preview preserves player map coordinates at all corners',()=>{for(const container of [{width:600,height:300},{width:300,height:600}]){const target={width:1920,height:1080},v=g.fitViewport(container,target),view={centerX:4650,centerY:3150,zoom:1,rotation:37};for(const [x,y] of [[0,0],[1,0],[0,1],[1,1],[.5,.5]]){const a=g.screenToMap({x:x*target.width,y:y*target.height},view,target),b=g.screenToMap({x:x*v.width,y:y*v.height},{...view,zoom:view.zoom*v.scale},v);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-8);}assert.ok(v.x>=0&&v.y>=0);}});
test('invalid viewport dimensions are rejected',()=>assert.throws(()=>g.fitViewport({width:0,height:100},{width:100,height:100})));
