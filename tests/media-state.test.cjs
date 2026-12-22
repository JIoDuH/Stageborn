const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
function setup(language='ru'){
 const notices=[];const {translate}=require('../src/ui/theme.js');
 const file={path:'/a.png',type:'image/png',missing:true,name:'a.png'};
 let resolve;
 const ctx=vm.createContext({files:[file],window:{stagebornFiles:{restore:()=>new Promise(r=>resolve=r)}},console,setTimeout,t:value=>translate(value,language),say:value=>notices.push(value),invalidateMediaCatalogIndex(){},render(){},renderScreens(){},renderPlaylist(){}});
 vm.runInContext(source.slice(source.indexOf('  const mediaStateVersions'),source.indexOf('  window.stagebornFiles?.onState')),ctx);
 return {file,ctx,notices,restore:()=>ctx.applyMediaState({path:file.path,missing:false}),finish:()=>resolve({id:'new',url:'/new'})};
}
test('automatic recovery preserves object identity',async()=>{const h=setup();const p=h.restore();h.finish();await p;assert.equal(h.ctx.files[0],h.file);assert.equal(h.file.missing,false);assert.equal(h.file.sourceId,'new');});
test('new deletion invalidates pending recovery',async()=>{const h=setup();const p=h.restore();await h.ctx.applyMediaState({path:h.file.path,missing:true});h.finish();await p;assert.equal(h.file.missing,true);});
test('removed material cannot be restored by late result',async()=>{const h=setup();const p=h.restore();h.ctx.files=[];h.finish();await p;assert.equal(h.file.missing,true);});

test('file notices report transitions only and preserve names in English',async()=>{const h=setup('en');h.file.name='Гроза.png';const p=h.restore();h.finish();await p;await h.ctx.applyMediaState({path:h.file.path,missing:true});await h.ctx.applyMediaState({path:h.file.path,missing:true});assert.deepEqual(h.notices,['Original file restored: Гроза.png','Original file unavailable: Гроза.png']);});
test('stale recovery does not emit a success notice',async()=>{const h=setup();const p=h.restore();await h.ctx.applyMediaState({path:h.file.path,missing:true});h.finish();await p;assert.deepEqual(h.notices,[]);});

test('batch reports mixed changes once and deduplicates watcher errors',()=>{const h=setup('en');let flush;let renders=0;h.ctx.render=()=>renders++;const report=h.ctx.createMediaStateReporter({schedule:fn=>{flush=fn;return 1;}});report('missing','a');report('restored','b');report('watch','c');report('watch','c');assert.equal(renders,0);flush();assert.equal(renders,1);assert.deepEqual(h.notices,['Unavailable originals: 1 · Restored originals: 1 · Files without monitoring: 1']);});
test('watcher-only batch does not redraw media',()=>{const h=setup();let flush;let renders=0;h.ctx.render=()=>renders++;const report=h.ctx.createMediaStateReporter({schedule:fn=>{flush=fn;return 1;}});report('watch','a');flush();assert.equal(renders,0);assert.deepEqual(h.notices,['Недоступно наблюдение за файлами: 1']);});

test('distinct originals with the same name are counted separately',()=>{const h=setup('en');let flush;const report=h.ctx.createMediaStateReporter({schedule:fn=>{flush=fn;return 1;}});report('missing','a.png','/one/a.png');report('missing','a.png','/two/a.png');flush();assert.deepEqual(h.notices,['Unavailable originals: 2']);});
