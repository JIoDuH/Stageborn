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
 ctx.syncMiniVolume();const normal=mute.innerHTML;music.volume=100;ctx.syncMiniVolume();assert.notEqual(mute.innerHTML,normal);music.volume=65;
 mute.onclick();assert.equal(music.muted,true);assert.equal(check.checked,true);assert.equal(music.volume,65);
 assert.notEqual(mute.innerHTML,normal);assert.match(mute.innerHTML,/<svg/);
 mute.onclick();assert.equal(music.muted,false);assert.deepEqual(sent,[true,false]);
});

test('drag hover and direct drop both route to the indicated playlist tab',()=>{
 const source=read('src/audio/controller-soundboard.js'),added=[];
 let drop,hover,accept;
 const ctx=vm.createContext({
   musicId:'controller',document:{querySelector:()=>({})},
   bindLibraryAudioDrop:(_,ready,apply,over)=>{accept=ready;drop=apply;hover=over;},
   readyDropScreen:id=>id!=='offline',selectScreen:id=>{ctx.musicId=id;},
   addFilesToPlaylist:audio=>added.push([ctx.musicId,audio])
 });
 vm.runInContext(source.slice(source.indexOf('const playlistDropId'),source.indexOf("bindLibraryAudioDrop(document.querySelector('#soundboard')")),ctx);
 const event=id=>({target:{closest:()=>id?{musicTarget:id}:null}});
 assert.equal(accept(event('offline')),false);
 hover(event('screen-1'));
 assert.equal(ctx.musicId,'screen-1');
 drop(['a','b'],event(null));
 drop(['c'],event('controller'));
 assert.deepEqual(added,[['screen-1',['a','b']],['controller',['c']]]);
});

function tabRig(){
 const source=read('src/audio/controller-playlist.js');
 const tab={musicTarget:'screen-1',setAttribute(){}};
 const makeRow=children=>({children,insertBefore(b,current){const old=this.children.indexOf(b);if(old>=0)this.children.splice(old,1);const i=this.children.indexOf(current);this.children.splice(i<0?this.children.length:i,0,b);}});
 const screensRow=makeRow([tab]),scenesRow=makeRow([]),auto={},check={};
 const screens=new Map([['screen-1',{playlist:[]}],['screen-2',{playlist:[]}]]),screenGroups=new Map([['g',{kind:'scene',playlist:[]}]]);
 const ctx=vm.createContext({document:{querySelector:s=>({'#musicTargetsScenes':scenesRow,'#musicTargetsScreens':screensRow,'#scenePlaylistAutoplay':auto,'#scenePlaylistAutoplayCheck':check})[s],createElement:()=>({setAttribute(){}})},screens,screenGroups,
   groupFor:id=>screenGroups.get(id),musicId:'screen-1',getScreenName:id=>id});
 vm.runInContext(source.slice(source.indexOf('const musicTargetOrder'),source.indexOf('function renderPlaylist')),ctx);
 return {ctx,tab,screensRow,scenesRow,auto,check};
}
test('hovered playlist tab survives re-render until the browser delivers drop',()=>{
 const {ctx,tab,screensRow}=tabRig();ctx.renderMusicTargets();ctx.renderMusicTargets();
 assert.equal(screensRow.children[0],tab);assert.equal(tab.textContent,'screen-1 (0)');
});
test('playlist tab order is independent of screen membership and scene tabs, and survives session restoration',()=>{
 const {ctx,screensRow,scenesRow,auto,check}=tabRig();ctx.renderMusicTargets();
 assert.equal(ctx.moveMusicTarget('screens','screen-2','screen-1'),true);
 assert.equal(ctx.moveMusicTarget('screens','g','screen-1'),false);
 ctx.renderMusicTargets();assert.deepEqual(screensRow.children.map(b=>b.musicTarget),['screen-2','screen-1']);
 assert.deepEqual(scenesRow.children.map(b=>b.musicTarget),['g']);
 assert.deepEqual([...ctx.screens.keys()],['screen-1','screen-2']);
 ctx.restoreMusicTargetOrder({screens:[2,1,0],scenes:[0]},['screen-1','screen-2'],[{id:'g'}]);
 ctx.renderMusicTargets();assert.deepEqual(screensRow.children.map(b=>b.musicTarget),['screen-2','screen-1']);
 ctx.musicId='g';ctx.renderMusicTargets();assert.equal(auto.hidden,false);assert.equal(check.checked,true);check.checked=false;check.onchange();assert.equal(ctx.screenGroups.get('g').autoplay,false);
});
