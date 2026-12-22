const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const read=relative=>fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
const routing=read('src/screens/controller-routing.js');
const actions=read('src/screens/controller-actions.js');
const playlist=read('src/audio/controller-playlist.js');
const soundboard=read('src/audio/controller-soundboard.js');
const inspector=read('src/screens/controller-inspector.js');
const windows=read('src/screens/controller-windows.js');

function between(source,start,end){
  const first=source.indexOf(start);
  const last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first,'source section boundaries must exist');
  return source.slice(first,last);
}

test('screen cleanup releases module-owned references but preserves saved audio preferences',()=>{
  const context=vm.createContext({
    selectedScreenIds:new Set(['screen-1','screen-2']),
    screenAnchor:'screen-1',
    activeScreenId:'screen-1',
    musicSelections:new Map([['screen-1',4],['screen-2',2]]),
    musicId:'screen-1',
    selectedPlaylistIndex:4,
    effects:new Map([['screen-1',[{file:{name:'large-effect.ogg'}}]],['screen-2',[]]]),
    activeEffects:new Map([['screen-1',new Set(['effect-1'])],['screen-2',new Set()]]),
    effectPages:new Map([['screen-1',3],['screen-2',0]]),
    renderedEffectsScreen:{id:'screen-1'},
    audioPreferences:{'screen-1':{output:'speaker-1'}}
  });
  const functions=[
    between(actions,'function forgetScreenSelection(', '  function screenSelection('),
    between(playlist,'function forgetScreenPlaylistState(', '  /* Отрисовка плейлиста */'),
    between(soundboard,'function forgetScreenEffects(', '  function renderEffectsForScreen('),
    between(routing,'function releaseScreenState(', '  /* Нормализуем'),
    between(routing,'function closeScreenWindow(', '  /* Учёт закрытых окон')
  ];
  vm.runInContext(functions.join('\n'),context);
  context.releaseScreenState('screen-1');
  context.releaseScreenState('screen-1');
  assert.deepEqual([...context.selectedScreenIds],['screen-2']);
  assert.equal(context.screenAnchor,null);
  assert.equal(context.activeScreenId,'controller');
  assert.deepEqual([...context.musicSelections.keys()],['screen-2']);
  assert.equal(context.musicId,'controller');
  assert.equal(context.selectedPlaylistIndex,-1);
  assert.deepEqual([...context.effects.keys()],['screen-2']);
  assert.deepEqual([...context.activeEffects.keys()],['screen-2']);
  assert.deepEqual([...context.effectPages.keys()],['screen-2']);
  assert.equal(context.renderedEffectsScreen,null);
  assert.deepEqual(context.audioPreferences['screen-1'],{output:'speaker-1'});
});

test('pruning a closed window releases its state exactly once',()=>{
  const released=[],calls=[];
  const context=vm.createContext({
    screens:new Map([
      ['screen-1',{window:{closed:true}}],
      ['screen-2',{window:{closed:false}}]
    ]),
    activeScreenId:'screen-1',
    releaseScreenState:id=>released.push(id),
    renderScreens:()=>calls.push('screens'),
    renderPlaylist:()=>calls.push('playlist'),
    say:message=>calls.push(message)
  });
  vm.runInContext(routing.slice(routing.indexOf('function pruneClosedScreens()')),context);
  context.pruneClosedScreens();
  context.pruneClosedScreens();
  assert.deepEqual(released,['screen-1']);
  assert.deepEqual([...context.screens.keys()],['screen-2']);
  assert.deepEqual(calls,['screens','playlist','Список экранов обновлён.']);
});

test('closeScreenWindow normalizes synchronous and asynchronous close implementations',async()=>{
  const context=vm.createContext({});
  vm.runInContext(between(routing,'function closeScreenWindow(', '  /* Учёт закрытых окон'),context);
  let calls=0;
  await context.closeScreenWindow({window:{close(){calls++;}}});
  assert.equal(calls,1);
  await assert.rejects(context.closeScreenWindow({window:{close(){return Promise.reject(new Error('network offline'));}}}),/network offline/);
  await assert.rejects(context.closeScreenWindow({window:{close(){throw new Error('window unavailable');}}}),/window unavailable/);
});

test('manual close releases state immediately and handles a failed remote close request',async()=>{
  const released=[],calls=[];
  const screen={window:{closed:false}};
  const context=vm.createContext({
    screens:new Map([['screen-1',screen]]),
    activeScreenId:'screen-1',
    t:value=>require('../src/ui/theme.js').translate(value,'ru'),
    askDialog:async()=>true,
    getScreenName:()=> 'Remote screen',
    closeScreenWindow:()=>Promise.reject(new Error('network offline')),
    releaseScreenState:id=>released.push(id),
    renderScreens:()=>calls.push('screens'),
    renderPlaylist:()=>calls.push('playlist'),
    say:message=>calls.push(message)
  });
  vm.runInContext(inspector.slice(inspector.indexOf('async function closeScreen(')),context);
  await context.closeScreen('screen-1');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(released,['screen-1']);
  assert.equal(context.screens.has('screen-1'),false);
  assert.deepEqual(calls.slice(0,3),['screens','playlist','Remote screen закрыт.']);
  assert.match(calls.at(-1),/отключение не подтверждено: network offline/);
});

test('controller pagehide catches asynchronous remote close failures',()=>{
  assert.match(windows,/closeScreenWindow\(screen\)\.catch\(error =>/);
  assert.doesNotMatch(windows,/screen\.window\.close\(\)/);
});
