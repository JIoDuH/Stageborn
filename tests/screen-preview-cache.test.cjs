const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../src/media/controller-catalog.js'),'utf8');
test('screen preview survives card redraw and keeps previous image while replacement decodes',async()=>{
 const renders=[],pending=[],created=[];
 function canvas(){const c={width:0,height:0,isConnected:true,setAttribute(){},getContext:()=>({drawImage(image){renders.push([c,image]);}})};created.push(c);return c;}
 const env=vm.createContext({console,document:{createElement:tag=>tag==='canvas'?canvas():{className:''}},thumbnailBlob:file=>new Promise(resolve=>pending.push({file,resolve})),createImageBitmap:async blob=>({width:20,height:10,blob,close(){}})});
 vm.runInContext(source.slice(source.indexOf('const screenPreviewCache'),source.indexOf('async function runThumbQueue')),env);
 const old={name:'old'},next={name:'new'},screen={visualFile:old};
 function attach(){const node={append(c){this.child=c;}};env.attachScreenPreview(node,screen);return node.child;}
 const first=attach();await Promise.resolve();assert.equal(pending.length,1);
 first.isConnected=false;const second=attach();pending.shift().resolve('old');
 await new Promise(setImmediate);assert.ok(renders.some(([c])=>c===second));
 const third=attach();assert.ok(renders.some(([c])=>c===third));assert.equal(pending.length,0);
 screen.visualFile=next;const replacement=attach();assert.ok(renders.some(([c])=>c===replacement),'old bitmap is painted immediately');
 await new Promise(setImmediate);assert.equal(pending.length,1);pending.shift().resolve('new');
 await new Promise(setImmediate);assert.equal(renders.filter(([c])=>c===replacement).length,2);
});
