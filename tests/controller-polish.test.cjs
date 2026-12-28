const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=path=>fs.readFileSync(require.resolve('../src/'+path),'utf8');

test('header menus stay open on internal presses and close independently outside',()=>{
  const src=read('ui/controller-bootstrap.js');
  let press;
  const menus=[1,2].map(n=>({open:true,contains:target=>n===target}));
  const document={addEventListener(type,fn,capture){assert.equal(type,'pointerdown');assert.ok(capture);press=fn;},querySelectorAll:()=>menus};
  vm.runInNewContext(src.slice(src.indexOf("document.addEventListener('pointerdown'"),src.indexOf('let nextScreenNumber')),{document});
  press({target:1});assert.deepEqual(menus.map(m=>m.open),[true,false]);
  press({target:3});assert.ok(menus.every(m=>!m.open));
});

test('library and picker display map size using the media caption, including missing bases',()=>{
  const src=read('media/controller-catalog.js');
  const base={size:1572864};
  const ctx=vm.createContext({document:{createElement:()=>({dataset:{},style:{},setAttribute(){},append(...nodes){this.children=nodes;}})},
    files:[base],fileKeys:new Map([[base,'key']]),isImage:()=>false,isVideo:()=>false,t:x=>x,markUnavailable(){}});
  const card=vm.runInContext(src.slice(src.indexOf('function mediaCaption'),src.indexOf('function renderPreparedMaps'))+';preparedMapCard',ctx);
  ctx.mapMissing=()=>!ctx.files.length;
  const caption=()=>card({name:'Cave',map:{base:'key'}}).children[1].children[1].textContent;
  assert.equal(caption(),'Карта · 1.5 МБ');
  ctx.files=[];assert.equal(caption(),'Карта');
});
