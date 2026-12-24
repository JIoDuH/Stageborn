const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(require.resolve('../'+p),'utf8');
test('changing mixer target selects the same independent playlist without dropping its selection',()=>{
 const source=read('src/audio/controller-playlist.js'),ctx=vm.createContext({screens:new Map([['controller',{}],['s',{}]]),musicSelections:new Map([['s',3]]),musicId:'controller',selectedPlaylistIndex:2});
 vm.runInContext(source.slice(source.indexOf('function selectMusicTarget'),source.indexOf('function renderMusicTargets')),ctx);
 ctx.selectMusicTarget('s');assert.equal(ctx.musicId,'s');assert.equal(ctx.selectedPlaylistIndex,3);assert.equal(ctx.musicSelections.get('controller'),2);
 ctx.selectMusicTarget('controller');assert.equal(ctx.selectedPlaylistIndex,2);
 assert.ok(read('src/screens/controller-inspector.js').includes('selectMusicTarget(activeScreenId)'));
});
test('player mute and mixer music mute use the same audio settings',()=>{
 const source=read('src/audio/controller-soundboard.js'),music={volume:65,muted:false},screen={ready:true},control={setAttribute(){},value:0},mute={...control},check={checked:false},sent=[];
 const ctx=vm.createContext({getMusicScreen:()=>screen,getConnectedMusicScreen:()=>screen,audioSettings:()=>({channels:{music},muted:false}),musicId:'s',activeScreenId:'s',getScreenName:()=> 'Screen',sendAudioSettings:()=>sent.push(music.muted),t:s=>s,document:{querySelector:s=>s==='#miniMute'?mute:s.includes('data-audio-mute')?check:control}});
 vm.runInContext(source.slice(source.indexOf('function syncMiniVolume'),source.indexOf("document.querySelector('#miniVolume').oninput")),ctx);
 mute.onclick();assert.equal(music.muted,true);assert.equal(check.checked,true);assert.equal(music.volume,65);
 mute.onclick();assert.equal(music.muted,false);assert.deepEqual(sent,[true,false]);
});
