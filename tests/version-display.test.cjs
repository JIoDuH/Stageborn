const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('version bridge invokes only the version channel',async()=>{
  const exposed={};
  vm.runInNewContext(read('src/preload/preload.cjs'),{require:()=>({contextBridge:{exposeInMainWorld:(key,value)=>exposed[key]=value},ipcRenderer:{invoke:(...args)=>Promise.resolve(args)},webUtils:{}})});
  assert.deepEqual(await exposed.stagebornApp.version(),['stageborn-app-version']);
});
test('main version handler uses authorized Electron version',()=>{
  const source=read('src/main/main.cjs');
  const line=source.split('\n').find(s=>s.includes("ipcMain.handle('stageborn-app-version'"));
  let handler;
  vm.runInNewContext(line,{ipcMain:{handle:(_,fn)=>handler=fn},authorize:e=>{if(!e.allowed)throw Error('Unauthorized');},app:{getVersion:()=> '9.8.7'}});
  assert.equal(handler({allowed:true}),'9.8.7');
  assert.throws(()=>handler({allowed:false}),/Unauthorized/);
});
test('footer displays runtime version and keeps neutral fallback',async()=>{
  assert.match(read('index.html'),/id="buildVersion">Stageborn<\/small>/);
  const source=read('src/ui/controller-bootstrap.js');
  const code=source.slice(source.indexOf('  const versionLabel='),source.indexOf('  const stageDialog='));
  for(const bridge of [{version:()=>Promise.resolve('9.8.7')},{version:()=>Promise.reject(Error('unavailable'))},undefined]){
    const label={textContent:'Stageborn'};
    vm.runInNewContext(code,{document:{querySelector:()=>label},window:{stagebornApp:bridge}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(label.textContent,bridge&&await bridge.version().catch(()=>null)?'Stageborn 9.8.7':'Stageborn');
  }
});
