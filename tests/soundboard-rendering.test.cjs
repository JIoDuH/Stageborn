const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const soundboard=fs.readFileSync(
  path.join(__dirname,'../src/audio/controller-soundboard.js'),
  'utf8'
);
const glyphs=fs.readFileSync(path.join(__dirname,'../src/audio/effect-glyphs.js'),'utf8');
const inspector=fs.readFileSync(
  path.join(__dirname,'../src/screens/controller-inspector.js'),
  'utf8'
);

const {translate}=require('../src/ui/theme.js');
function runEffects(screen,items,language='ru',width=520,height=400,page=0){
  const children=[];
  const list={
    clientWidth:width,clientHeight:height,style:{},
    replaceChildren(){children.length=0;},
    append(node){children.push(node);}
  };
  const elements={
    '#effectList':list,
    '#effectPage':{textContent:''},
    '#effectPrev':{disabled:false},
    '#effectNext':{disabled:false}
  };
  const document={
    querySelector(selector){return elements[selector];},
    getElementById(id){return elements['#'+id];},
    createElement(){
      return {
        classList:{toggle(){}},
        append(){},
        style:{}
      };
    }
  };
  const context=vm.createContext({
    document,
    t: value=>translate(value,language),
    activeScreenId:'screen-1',
    effects:new Map([['screen-1',items]]),
    activeEffects:new Map(),
    effectPages:new Map([['screen-1',page]]),
    screens:new Map([['screen-1',screen]]),
    sendToScreen(){},
    editEffect(){}
  });
  const start=soundboard.indexOf('  function renderEffects(){');
  const end=soundboard.indexOf('  function editEffect(',start);
  assert.ok(start>=0&&end>start);
  vm.runInContext(glyphs+soundboard.slice(start,end)+'\nrenderEffects()',context);
  return Object.assign(children,{grid:list.style,page:elements['#effectPage'].textContent,prev:elements['#effectPrev'].disabled,next:elements['#effectNext'].disabled});
}

test('soundboard checks screen availability once instead of pruning for every pad',()=>{
  const items=Array.from({length:64},(_,id)=>({
    id:'effect-'+id,name:'Effect '+id,icon:'♫',file:{name:'effect.ogg'},volume:80,loop:false
  }));
  const pads=runEffects({ready:true,window:{closed:false}},items);
  assert.equal(pads.length,64);
  assert.ok(pads.every(pad=>pad.disabled===false));
});

test('soundboard disables pads for disconnected and closed screens',()=>{
  const items=[{id:'effect-1',name:'Effect',icon:'♫',file:{name:'effect.ogg'}}];
  assert.equal(runEffects({ready:false,window:{closed:false}},items)[0].disabled,true);
  assert.equal(runEffects({ready:true,window:{closed:true}},items)[0].disabled,true);
});

test('soundboard rendering does not invoke screen-pruning side effects',()=>{
  const items=[{id:'effect-1',name:'Effect',icon:'♫',file:{name:'effect.ogg'}}];
  const pads=runEffects({ready:true},items);
  assert.equal(pads.length,1);
});

test('effect pads refresh only when active screen or connection state changes',()=>{
  const start=soundboard.indexOf('  let renderedEffectsScreen=null;');
  const end=soundboard.indexOf('  function renderEffects(){',start);
  assert.ok(start>=0&&end>start);
  let renders=0;
  const screens=new Map([
    ['screen-1',{ready:true,window:{closed:false}}],
    ['screen-2',{ready:true,window:{closed:false}}]
  ]);
  const context=vm.createContext({screens,renderEffects:()=>{renders++;}});
  const renderForScreen=vm.runInContext(
    soundboard.slice(start,end)+'\nrenderEffectsForScreen',
    context
  );
  assert.equal(renderForScreen('screen-1'),true);
  assert.equal(renderForScreen('screen-1'),false);
  screens.get('screen-1').ready=false;
  assert.equal(renderForScreen('screen-1'),true);
  screens.get('screen-1').window.closed=true;
  assert.equal(renderForScreen('screen-1'),true);
  assert.equal(renderForScreen('screen-1'),false);
  assert.equal(renderForScreen('screen-2'),true);
  assert.equal(renderForScreen('screen-2'),false);
  assert.equal(renders,4);
});
test('screen list rendering delegates effect refresh to the active-screen cache',()=>{
  const start=inspector.indexOf('  function renderScreens()');
  const end=inspector.indexOf('  function selectScreen(',start);
  assert.ok(start>=0&&end>start);
  const render=inspector.slice(start,end);
  assert.match(render,/renderEffectsForScreen\(activeScreenId\)/);
  assert.doesNotMatch(render,/renderEffects\(\)/);
});

test('English soundboard tooltip preserves effect name',()=>{
  const pads=runEffects({ready:true},[{id:'effect-1',name:'Гроза',icon:'♫'}],'en');
  assert.equal(pads[0].title,'Гроза · Right click: settings');
});

test('sound icons preserve legacy keys and render distinct scalable drawings',()=>{
  const {effectIcons,effectGlyph}=vm.runInNewContext(glyphs+'\n;({effectIcons,effectGlyph})',{
    document:{createElement:()=>({})}
  });
  const drawings=Array.from(effectIcons,key=>effectGlyph(key).innerHTML);
  assert.equal(effectIcons.length,100);
  assert.equal(new Set(drawings).size,100);
  assert.equal(effectIcons[40],"axe");
  assert.equal(effectIcons[99],"heart");
  for(const svg of drawings) assert.match(svg,/viewBox="0 0 32 32"/);
  assert.notEqual(effectGlyph('🪤').innerHTML,drawings[0]);
  assert.equal(effectGlyph('<unknown>').innerHTML,drawings[0]);
});

test('one, two and three pads fill the screenshot-width row rather than reserving empty cells',()=>{
 for(const count of [1,2,3]){
  const items=Array.from({length:count},(_,id)=>({id:'effect-'+id,name:'Effect '+id,icon:'♫'}));
  const pads=runEffects({ready:true},items,'ru',450,122);
  assert.equal(pads.grid.gridTemplateColumns,`repeat(${count},minmax(0,1fr))`);
  assert.equal(pads.grid.gridTemplateRows,'repeat(1,160px)');
  assert.ok(pads.every(pad=>pad.style.gridColumn==='span 1'));
 }
});
test('balanced rows span the entire grid even when there are fewer pads in the final row',()=>{
 for(const [count,w,h] of [[5,450,280],[7,320,320],[11,500,300],[13,450,400],[60,520,400]]){
  const items=Array.from({length:count},(_,id)=>({id:'effect-'+id,name:'Effect '+id,icon:'♫'}));
  const pads=runEffects({ready:true},items,'ru',w,h);
  const tracks=Number(pads.grid.gridTemplateColumns.match(/repeat\((\d+)/)[1]);
  const rows=Number(pads.grid.gridTemplateRows.match(/repeat\((\d+)/)[1]);
  let used=0,filled=0;
  for(const pad of pads){used+=Number(pad.style.gridColumn.split(' ')[1]);assert.ok(used<=tracks);if(used===tracks){filled++;used=0;}}
  assert.equal(used,0);assert.equal(filled,rows);
 }
});
test('resizing and paginating retains all pads and fills the last short page',()=>{
 const items=Array.from({length:22},(_,id)=>({id:'effect-'+id,name:'Effect '+id,icon:'♫'}));
 const first=runEffects({ready:true},items,'ru',260,120,0);
 const second=runEffects({ready:true},items,'ru',260,120,1);
 assert.equal(first.length,16);assert.equal(first.page,'1 / 2');
 assert.equal(second.length,6);assert.equal(second.page,'2 / 2');assert.equal(second.next,true);
 const resized=runEffects({ready:true},items,'ru',520,400,1);
 assert.equal(resized.length,22);assert.equal(resized.page,'1 / 1');
});

test('opening and closing adjacent inspector controls does not resize sound pads or change pagination',()=>{
 const items=Array.from({length:22},(_,id)=>({id:'effect-'+id,name:'Effect '+id,icon:'♫'}));
 for(const page of [0,1]){
  const full=runEffects({ready:true},items,'ru',260,400,page);
  const cramped=runEffects({ready:true},items,'ru',260,90,page);
  assert.deepEqual(full.grid,cramped.grid);assert.equal(full.page,cramped.page);assert.equal(full.length,cramped.length);
 }
});
