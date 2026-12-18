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
function fixture(fail=false){
  const views=[];
  class View{
    constructor(){this.webContents=new EventEmitter();const wc=this.webContents;wc.setWindowOpenHandler=()=>{};wc.setAudioMuted=v=>this.muted=v;wc.loadURL=async()=>{this.loads=(this.loads||0)+1;if(fail)throw Error('offline');};wc.isDestroyed=()=>!!this.closed;wc.close=()=>{this.closed=true;};views.push(this);}
    setVisible(v){this.visible=v;}setBounds(){}
  }
  const ses=new EventEmitter();ses.setPermissionRequestHandler=()=>{};ses.setPermissionCheckHandler=()=>{};ses.webRequest={onBeforeRequest(){}};
  const win=new EventEmitter();win.isDestroyed=()=>false;win.getContentSize=()=>[960,540];win.contentView={addChildView(){},removeChildView(){}};
  return {win,views,api:createWebSources({WebContentsView:View,session:{fromPartition:()=>ses}})};
}
test('switching preserves the live page and closes it with its screen',async()=>{
  const {win,views,api}=fixture();
  await api.command(win,'battle','http://localhost:30000');
  await api.command(win,'world');
  assert.equal(views[0].visible,false);assert.equal(views[0].muted,true);
  await api.command(win,'battle','http://localhost:30000');
  assert.equal(views.length,1);assert.equal(views[0].loads,1);
  win.emit('closed');assert.equal(views[0].closed,true);
});
test('failed load disposes view and reports World',async()=>{
  const {win,views,api}=fixture(true);
  await assert.rejects(api.command(win,'battle','http://localhost:30000'));
  assert.equal(views[0].closed,true);assert.equal((await api.command(win,'status')).mode,'world');
});
test('renderer crash returns to World',async()=>{
  const {win,views,api}=fixture();
  await api.command(win,'battle','http://localhost:30000');
  views[0].webContents.emit('render-process-gone');
  assert.equal((await api.command(win,'status')).mode,'world');
});
