const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseSource,allowedRequest}=require('../src/main/web-source.cjs');
test('reject privileged schemes, credentials and Stageborn port',()=>{
  for(const url of ['file:///etc/passwd','javascript:alert(1)','http://a:b@localhost:30000','http://localhost:8765','http://192.168.1.2:8765'])assert.throws(()=>parseSource(url));
});
test('allow configured origin including websocket',()=>{
  const origin='http://localhost:30000';
  assert.equal(allowedRequest(origin+'/game',origin),true);
  assert.equal(allowedRequest('ws://localhost:30000/socket.io',origin),true);
  for(const url of ['http://localhost:8765','https://example.org','http://localhost:30001','file:///tmp/a'])assert.equal(allowedRequest(url,origin),false);
});

const {EventEmitter}=require('node:events');
const {createWebSources}=require('../src/main/web-source.cjs');
function fixture(fail=false,snapshot=false){
  const popups=[];
  class Popup extends EventEmitter{constructor(){super();this.contentView={addChildView:v=>{this.view=v;},removeChildView:v=>{if(this.view===v)this.view=null;}};popups.push(this);}isDestroyed(){return !!this.dead;}getContentSize(){return [800,600];}show(){}focus(){}close(){this.emit('close');this.destroy();}destroy(){this.dead=true;this.emit('closed');}}
  const views=[];
  class View{
    constructor(options){this.options=options;this.webContents=new EventEmitter();const wc=this.webContents;wc.setWindowOpenHandler=()=>{};wc.executeJavaScript=async code=>{(this.scripts??=[]).push(code);(this.layers??=[]).push([...win.children]);};wc.focus=()=>{};wc.getZoomFactor=()=>this.zoom??1;wc.setZoomFactor=value=>{this.zoom=value;};wc.capturePage=async()=>({isEmpty:()=>!snapshot,toDataURL:()=> 'data:image/png;base64,AA=='});wc.setAudioMuted=v=>this.muted=v;wc.loadURL=async()=>{this.loads=(this.loads||0)+1;if(fail)throw Error('offline');};wc.isDestroyed=()=>!!this.closed;wc.close=()=>{this.closed=true;};views.push(this);}
    setVisible(v){this.visible=v;}setBounds(){}setBackgroundColor(){}
  }
  const ses=new EventEmitter();ses.setPermissionRequestHandler=()=>{};ses.setPermissionCheckHandler=()=>{};ses.webRequest={onBeforeRequest(){}};
  const win=new EventEmitter();win.isDestroyed=()=>false;win.getContentSize=()=>[960,540];win.children=new Set();win.contentView={addChildView(v){win.children.delete(v);win.children.add(v);},removeChildView(v){win.children.delete(v);}};
  win.webContents={capturePage:async()=>({isEmpty:()=>!snapshot,toDataURL:()=> 'data:image/png;base64,AA=='})};
  const parent=new EventEmitter();parent.isDestroyed=()=>false;parent.getBounds=()=>({x:0,y:0,width:1200,height:800});parent.getContentSize=()=>[1200,800];parent.children=new Set();parent.contentView={addChildView:v=>parent.children.add(v),removeChildView:v=>parent.children.delete(v)};return {win,views,popups,parent,api:createWebSources({WebContentsView:View,session:{fromPartition:()=>ses},BrowserWindow:Popup,getController:()=>parent})};
}
test('switching preserves the live page and closes it with its screen',async()=>{
  const {win,views,api}=fixture();
  await api.command(win,'battle','http://localhost:30000',{transition:'none'});
  await api.command(win,'world',undefined,{transition:'none'});
  assert.equal(views[0].visible,false);assert.equal(views[0].muted,true);
  await api.command(win,'battle','http://localhost:30000',{transition:'none'});
  assert.equal(views.length,1);assert.equal(views[0].loads,1);
  win.emit('closed');assert.equal(views[0].closed,true);
});
test('failed load disposes view and reports World',async()=>{
  const {win,views,api}=fixture(true);
  await assert.rejects(api.command(win,'battle','http://localhost:30000',{transition:'none'}));
  assert.equal(views[0].closed,true);assert.equal((await api.command(win,'status')).mode,'world');
});
test('renderer crash returns to World',async()=>{
  const {win,views,api}=fixture();
  await api.command(win,'battle','http://localhost:30000',{transition:'none'});
  views[0].webContents.emit('render-process-gone');
  assert.equal((await api.command(win,'status')).mode,'world');
});

test('control reuses existing view and restores Battle without reload',async()=>{
  const {win,views,popups,api}=fixture();
  await api.command(win,'battle','http://localhost:30000',{transition:'none'});
  await api.command(win,'control','http://localhost:30000');
  assert.equal(popups[0].view,views[0]);assert.equal(views[0].muted,true);
  await assert.rejects(api.command(win,'world',undefined,{transition:'none'}));
  popups[0].close();
  assert.equal(views[0].visible,true);assert.equal(views[0].muted,false);assert.equal(views[0].loads,1);
});
test('control from World returns to hidden state',async()=>{
  const {win,views,popups,api}=fixture();
  await api.command(win,'control','http://localhost:30000');
  assert.equal((await api.command(win,'status')).mode,'world');
  popups[0].close();assert.equal(views[0].visible,false);
  await api.command(win,'battle','http://localhost:30000',{transition:'none'});assert.equal(views[0].loads,1);
});

test('hidden Web Source detaches without reload and enables Chromium throttling',async()=>{
 const {win,views,api}=fixture();
 await api.command(win,'battle','http://localhost:30000',{transition:'none'});
 assert.equal(views[0].options.webPreferences.backgroundThrottling,true);
 assert.equal(win.children.has(views[0]),true);
 await api.command(win,'world',undefined,{transition:'none'});assert.equal(win.children.has(views[0]),false);
 await api.command(win,'battle','http://localhost:30000',{transition:'none'});assert.equal(win.children.has(views[0]),true);assert.equal(views[0].loads,1);
 await api.command(win,'reset');assert.equal(win.children.size,0);
});
test('control from World leaves no attached hidden view',async()=>{
 const {win,views,popups,api}=fixture();
 await api.command(win,'control','http://localhost:30000');assert.equal(win.children.size,0);
 popups[0].close();assert.equal(win.children.size,0);assert.equal(views[0].loads,1);
});

const {normalizeTransition}=require('../src/main/web-source.cjs');
test('normalize all six UI effects and legacy fog alias',()=>{
  for(const [input,mode] of [['fade','fade'],['shadow','shadow'],['radiance','radiance'],['mist','fog'],['sunblind','sunblind'],['none','none'],['fog','fog']]){
    assert.deepEqual(normalizeTransition({transition:input,duration:2}),{mode,duration:2000});
  }
});
test('missing or invalid settings use fade and three seconds',()=>{
  for(const settings of [undefined,null,{}, {transition:'unknown',duration:NaN},{duration:Infinity},{duration:-1}])assert.deepEqual(normalizeTransition(settings),{mode:'fade',duration:3000});
  assert.equal(normalizeTransition({duration:.1}).duration,500);
  assert.equal(normalizeTransition({duration:99}).duration,8000);
});
test('mist reaches native fog animation in both directions',async()=>{
  const {win,views,api}=fixture();
  const settings={transition:'mist',duration:2};
  await api.command(win,'battle','http://localhost:30000',settings);
  await api.command(win,'world',undefined,settings);
  for(const curtain of views.slice(1)){
    assert.deepEqual(curtain.scripts.filter(code=>code.startsWith('phase(')),['phase("fog",0,.5,1000)','phase("fog",.5,1,1000)']);
    assert.equal(curtain.closed,true);
  }
  assert.equal(views.length,3);
  assert.equal(win.children.size,0);
});
test('missing settings animate with default duration and fade capture fallback',async()=>{
  const {win,views,api}=fixture();
  await api.command(win,'battle','http://localhost:30000');
  assert.deepEqual(views[1].scripts.filter(code=>code.startsWith('phase(')),['phase("shadow",0,.5,1500)','phase("shadow",.5,1,1500)']);
  assert.equal((await api.command(win,'status')).mode,'battle');
});

for(const mode of ['shadow','radiance','mist','sunblind','fade'])test('curtain stays topmost in both directions: '+mode,async()=>{
 const {win,views,api}=fixture(false,mode==='fade');
 const settings={transition:mode,duration:.5};
 await api.command(win,'battle','http://localhost:30000',settings);
 const live=views[0],incoming=views[1];
 assert.equal(incoming.layers.at(-1).at(-1),incoming);
 assert.equal(incoming.layers.at(-1).includes(live),true);
 assert.deepEqual([...win.children],[live]);
 await api.command(win,'world',undefined,settings);
 const outgoing=views[2];
 assert.equal(outgoing.layers.at(-1).at(-1),outgoing);
 assert.equal(outgoing.layers.at(-1).includes(live),false);
 assert.equal(win.children.size,0);
 assert.equal(incoming.closed,true);assert.equal(outgoing.closed,true);
 if(mode==='fade')for(const curtain of [incoming,outgoing]){const fade=curtain.scripts.find(code=>code.includes('opacity 500ms linear'));assert.match(fade,/requestAnimationFrame/);assert.match(fade,/opacity 500ms linear/);}
});

for(const mode of ['fade','shadow','radiance','mist','sunblind'])test('frame barriers surround source swap and cleanup: '+mode,async()=>{
 const {win,views,api}=fixture(false,mode==='fade');
 const settings={transition:mode,duration:.5};
 await api.command(win,'battle','http://localhost:30000',settings);
 await api.command(win,'world',undefined,settings);
 const barrier='new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))';
 for(const curtain of views.slice(1)){
  const scripts=curtain.scripts;
  assert.equal(scripts.filter(code=>code===barrier).length,4);
  assert.equal(scripts.at(-1),barrier);
  const reveal=scripts.findIndex(code=>mode==='fade'?code.includes('opacity 500ms linear'):code.includes(', .5,1,')||code.includes(',.5,1,'));
  assert.ok(reveal>0);assert.equal(scripts[reveal-1],barrier);
  if(mode==='fade')assert.equal(scripts[0],"document.getElementById('veil').decode()");
  else {const cover=scripts.findIndex(code=>code.includes(',0,.5,'));assert.equal(scripts[cover+1],barrier);}
  assert.equal(curtain.closed,true);
 }
 assert.equal(win.children.size,0);
});

test('explicit prepare reconnects in World without exposing or unmuting the source',async()=>{
 const {win,views,api}=fixture();await api.command(win,'prepare','http://localhost:30000');assert.equal((await api.command(win,'status')).mode,'world');assert.equal(views[0].visible,false);assert.equal(views[0].muted,true);assert.equal(win.children.size,0);
 await api.command(win,'reset');await api.command(win,'prepare','http://localhost:30000');assert.equal(views[0].closed,true);assert.equal(views[1].visible,false);assert.equal(views[1].muted,true);assert.equal(win.children.size,0);
 await api.command(win,'battle','http://localhost:30000',{transition:'none'});assert.equal(views[1].loads,1);assert.equal(views[1].visible,true);
});

test('embedded controller preserves the native view and restores it without reload',async()=>{const {win,views,api,parent}=fixture();await api.command(win,'battle','http://localhost:30000',{transition:'none'});await api.command(win,'control','http://localhost:30000',{bounds:{x:20,y:50,width:700,height:400}});assert.equal(parent.children.has(views[0]),true);assert.equal(win.children.has(views[0]),false);await api.command(win,'control-bounds',null,{bounds:{x:0,y:0,width:0,height:0}});assert.equal(views[0].visible,false);await api.command(win,'control-close');assert.equal(parent.children.size,0);assert.equal(win.children.has(views[0]),true);assert.equal(views[0].loads,1);assert.equal(views[0].muted,false);});

test('closing a player screen while Foundry is embedded removes the native view without destroying the controller',async()=>{const {win,views,api,parent}=fixture();await api.command(win,'control','http://localhost:30000',{bounds:{x:20,y:50,width:700,height:400}});win.emit('closed');assert.equal(parent.children.size,0);assert.equal(views[0].closed,true);assert.equal((await api.command(win,'status')).control,false);});

test('control zoom fits the minimum CSS viewport without enlarging large docks',()=>{
 const {controlZoom}=require('../src/main/web-source.cjs');
 assert.equal(controlZoom(1024,768),1);
 assert.equal(controlZoom(1600,900),1);
 assert.equal(controlZoom(1029,630),630/768);
 assert.equal(controlZoom(370,630),370/1024);
 assert.equal(controlZoom(0,0),1);
 assert.equal(controlZoom(1,1),0.25);
});
test('docked control zoom responds to bounds, survives hiding, and restores player zoom',async()=>{
 const {win,views,api}=fixture();
 await api.command(win,'battle','http://localhost:30000',{transition:'none'});
 views[0].zoom=0.9;
 await api.command(win,'control','http://localhost:30000',{bounds:{x:10,y:10,width:1029,height:630}});
 assert.equal(views[0].zoom,630/768);
 await api.command(win,'control-bounds',null,{bounds:{x:10,y:10,width:370,height:630}});
 assert.equal(views[0].zoom,370/1024);
 await api.command(win,'control-bounds',null,{bounds:{x:0,y:0,width:0,height:0}});
 assert.equal(views[0].visible,false);assert.equal(views[0].zoom,370/1024);
 await api.command(win,'control-close');
 assert.equal(views[0].zoom,0.9);assert.equal(views[0].visible,true);
});
