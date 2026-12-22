const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
function setup(){
 const file={path:'/a.png',type:'image/png',missing:true,name:'a.png'};
 let resolve;
 const ctx=vm.createContext({files:[file],window:{stagebornFiles:{restore:()=>new Promise(r=>resolve=r)}},console,invalidateMediaCatalogIndex(){},render(){},renderScreens(){},renderPlaylist(){}});
 vm.runInContext(source.slice(source.indexOf('  const mediaStateVersions'),source.indexOf('  window.stagebornFiles?.onState')),ctx);
 return {file,ctx,restore:()=>ctx.applyMediaState({path:file.path,missing:false}),finish:()=>resolve({id:'new',url:'/new'})};
}
test('automatic recovery preserves object identity',async()=>{const h=setup();const p=h.restore();h.finish();await p;assert.equal(h.ctx.files[0],h.file);assert.equal(h.file.missing,false);assert.equal(h.file.sourceId,'new');});
test('new deletion invalidates pending recovery',async()=>{const h=setup();const p=h.restore();await h.ctx.applyMediaState({path:h.file.path,missing:true});h.finish();await p;assert.equal(h.file.missing,true);});
test('removed material cannot be restored by late result',async()=>{const h=setup();const p=h.restore();h.ctx.files=[];h.finish();await p;assert.equal(h.file.missing,true);});
