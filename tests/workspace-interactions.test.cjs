const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
test('playlist row does not swallow library drops',()=>{
 const source=read('audio/controller-playlist.js');
 const start=source.indexOf('row.ondrop=e=>{'),end=source.indexOf('};',start);
 assert.ok(start>=0&&end>start);
 const handler=vm.runInNewContext('('+source.slice(start+'row.ondrop='.length,end+1)+')');
 let consumed=0;
 handler({dataTransfer:{types:['application/x-stageborn-items']},preventDefault(){consumed++},stopPropagation(){consumed++}});
 assert.equal(consumed,0);
});
test('native web view hides only for overlapping playlist or open battlemap',()=>{
 const source=read('screens/controller-inspector.js');
 const start=source.indexOf('  function rectanglesOverlap('),end=source.indexOf('  async function closeWebDock(',start);
 assert.ok(start>=0&&end>start);
 const rect={left:0,top:0,right:500,bottom:400,width:500,height:400};
 const playlist={hidden:false,getBoundingClientRect:()=>({left:600,top:0,right:700,bottom:300})};
 const map={open:false};
 const bounds=vm.runInNewContext(source.slice(start,end)+'\nwebDockBounds',{document:{querySelector:id=>id==='#inspectorPlaylist'?playlist:map}});
 const node={getBoundingClientRect:()=>rect};
 assert.equal(bounds(node).width,500);
 playlist.getBoundingClientRect=()=>({left:100,top:100,right:200,bottom:200});
 assert.equal(bounds(node).width,0);
 playlist.hidden=true;assert.equal(bounds(node).width,500);
 map.open=true;assert.equal(bounds(node).width,0);
});

test('mixer is in the right inspector before the player, sharing the overlay drawer height',()=>{
 const html=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
 const css=require('node:fs').readFileSync(require.resolve('../src/ui/controller.css'),'utf8');
 const inspector=html.indexOf('class="screensPane inspector"'),mixer=html.indexOf('id="mixerDock"'),player=html.indexOf('id="playerDock"'),playlist=html.indexOf('id="inspectorPlaylist"');
 assert.ok(inspector<mixer&&mixer<player&&player<playlist);
 assert.equal((html.match(/id="mixerDock"/g)||[]).length,1);
 assert.match(css,/#mixerPanel\{height:var\(--player-drawer-height\)/);
 assert.match(css,/#playerDock>#inspectorPlaylist\{height:var\(--player-drawer-height\)/);
 assert.match(css,/#inspectorPlaylist\{position:absolute;bottom:100%/);
});
