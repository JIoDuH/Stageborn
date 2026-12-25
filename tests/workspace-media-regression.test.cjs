const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(require.resolve('../'+p),'utf8');
test('missing map originals are recognized without relying on the thumbnail cache',()=>{const source=read('src/media/controller-catalog.js'),start=source.indexOf('function mapMissing'),end=source.indexOf('function markUnavailable',start),file={missing:true},ctx=vm.createContext({files:[file],fileKeys:new Map([[file,'base']])});vm.runInContext(source.slice(start,end),ctx);assert.equal(ctx.mapMissing({map:{base:'base'}}),true);file.missing=false;assert.equal(ctx.mapMissing({map:{base:'base'}}),false);assert.equal(ctx.mapMissing({map:{base:'absent'}}),true);});
test('world media selection cannot supply the battlemap base',async()=>{
  const s=read('src/battlemap/controller-battlemap.js');
  const opened=[];
  const ctx=vm.createContext({battlemapOpening:false,battlemapDialog:{open:false},battlemapEdit:null,
    battlemapLocalTarget:()=>({}),chosenFiles:()=>{throw Error('read world selection');},
    openBattlemapCatalog:id=>opened.push(id)});
  vm.runInContext(s.slice(s.indexOf('async function editBattlemap'),s.indexOf('function openBattlemapCatalog')),ctx);
  await ctx.editBattlemap(null,null,null,'display');
  assert.deepEqual(opened,['display']);
});
test('workspace does not duplicate the inspector Web Source element ID',()=>{assert.ok(read('src/screens/controller-inspector.js').includes("panel.id='webSourceWorkspace'"));assert.ok(read('src/ui/controller.css').includes('grid-column:1/3;grid-row:1;position:absolute'));});
