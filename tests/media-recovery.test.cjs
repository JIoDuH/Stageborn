const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
const recovery=source.slice(source.indexOf('  // Relink a missing disk reference'));
function setup({fail=false,duplicate=false}={}){
 const file={name:'old.png',path:'/old.png',type:'image/png',missing:true}, replacement={name:'new.png',type:'image/png'};
 const files=[file,...(duplicate?[{path:'/new.png'}]:[])], writes=[];
 const ctx={t:value=>require('../src/ui/theme.js').translate(value,'ru'),syncMediaWatch(){},screens:new Map(),console,files,libraryReady:true,pendingWrites:0,invalidations:0,invalidateMediaCatalogIndex:()=>{ctx.invalidations++;},fileKeys:new WeakMap([[file,42]]),mediaKind:f=>f.type.split('/')[0],say(){},window:{stagebornFiles:{register:async()=>({id:'new',path:'/new.png',type:'image/png',size:20,lastModified:1,url:'/new'})}},mediaRecord:f=>({...f}),libraryTransaction:async(mode,fn)=>{if(fail)throw Error('disk');fn({put:(record,key)=>writes.push({record,key})});},render(){},renderScreens(){},renderPlaylist(){}};
 vm.createContext(ctx);vm.runInContext(recovery,ctx);return {ctx,file,replacement,writes};
}
test('recovery preserves key and object identity',async()=>{const {ctx,file,replacement,writes}=setup();assert.equal(await ctx.recoverMaterial(file,replacement),true);assert.equal(writes[0].key,42);assert.equal(ctx.files[0],file);assert.equal(file.path,'/new.png');assert.equal(file.missing,false);assert.equal(ctx.invalidations,1);assert.equal(ctx.pendingWrites,0);});
test('wrong media kind does not write',async()=>{const {ctx,file,writes}=setup();assert.equal(await ctx.recoverMaterial(file,{type:'audio/mpeg'}),false);assert.equal(writes.length,0);assert.equal(file.missing,true);});
test('duplicate path does not write',async()=>{const {ctx,file,replacement,writes}=setup({duplicate:true});assert.equal(await ctx.recoverMaterial(file,replacement),false);assert.equal(writes.length,0);});
test('failed transaction preserves missing reference',async()=>{const {ctx,file,replacement}=setup({fail:true});assert.equal(await ctx.recoverMaterial(file,replacement),false);assert.equal(file.path,'/old.png');assert.equal(file.missing,true);assert.equal(ctx.pendingWrites,0);});

test('cancelled selection does not write',async()=>{const {ctx,file,writes}=setup();assert.equal(await ctx.recoverMaterial(file,null),false);assert.equal(writes.length,0);});
test('registration rejection leaves record intact',async()=>{const {ctx,file,replacement,writes}=setup();ctx.window.stagebornFiles.register=async()=>{throw Error('missing');};assert.equal(await ctx.recoverMaterial(file,replacement),false);assert.equal(writes.length,0);assert.equal(file.missing,true);assert.equal(ctx.pendingWrites,0);});
test('concurrent operation blocks recovery',async()=>{const {ctx,file,replacement,writes}=setup();ctx.pendingWrites=1;assert.equal(await ctx.recoverMaterial(file,replacement),false);assert.equal(writes.length,0);});
test('playlist reference and name remain consistent',async()=>{const {ctx,file,replacement}=setup();const track={file,name:file.name};ctx.screens.set('controller',{playlist:[track]});assert.equal(await ctx.recoverMaterial(file,replacement),true);assert.equal(track.file,file);assert.equal(track.name,'new.png');});
test('render failure does not misreport committed recovery',async()=>{const {ctx,file,replacement,writes}=setup();ctx.render=()=>{throw Error('render');};assert.equal(await ctx.recoverMaterial(file,replacement),true);assert.equal(writes.length,1);assert.equal(file.missing,false);});
