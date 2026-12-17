const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
const recovery=source.slice(source.indexOf('  // Relink a missing disk reference'));
function setup({fail=false,duplicate=false}={}){
 const file={name:'old.png',path:'/old.png',type:'image/png',missing:true}, replacement={name:'new.png',type:'image/png'};
 const files=[file,...(duplicate?[{path:'/new.png'}]:[])], writes=[];
 const ctx={files,libraryReady:true,pendingWrites:0,fileKeys:new WeakMap([[file,42]]),mediaKind:f=>f.type.split('/')[0],say(){},window:{stagebornFiles:{register:async()=>({id:'new',path:'/new.png',type:'image/png',size:20,lastModified:1,url:'/new'})}},mediaRecord:f=>({...f}),libraryTransaction:async(mode,fn)=>{if(fail)throw Error('disk');fn({put:(record,key)=>writes.push({record,key})});},render(){},renderScreens(){},renderPlaylist(){}};
 vm.createContext(ctx);vm.runInContext(recovery,ctx);return {ctx,file,replacement,writes};
}
test('recovery preserves key and object identity',async()=>{const {ctx,file,replacement,writes}=setup();assert.equal(await ctx.recoverMaterial(file,replacement),true);assert.equal(writes[0].key,42);assert.equal(ctx.files[0],file);assert.equal(file.path,'/new.png');assert.equal(file.missing,false);assert.equal(ctx.pendingWrites,0);});
test('wrong media kind does not write',async()=>{const {ctx,file,writes}=setup();assert.equal(await ctx.recoverMaterial(file,{type:'audio/mpeg'}),false);assert.equal(writes.length,0);assert.equal(file.missing,true);});
test('duplicate path does not write',async()=>{const {ctx,file,replacement,writes}=setup({duplicate:true});assert.equal(await ctx.recoverMaterial(file,replacement),false);assert.equal(writes.length,0);});
test('failed transaction preserves missing reference',async()=>{const {ctx,file,replacement}=setup({fail:true});assert.equal(await ctx.recoverMaterial(file,replacement),false);assert.equal(file.path,'/old.png');assert.equal(file.missing,true);assert.equal(ctx.pendingWrites,0);});
