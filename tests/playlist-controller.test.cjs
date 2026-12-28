const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../src/audio', name), 'utf8');
const source = read('playlist-state.js') + '\n' + read('controller-playlist.js');
const {translate}=require('../src/ui/theme.js');
function setup({ language='ru', ready = true, missing = false, empty = false, confirm = true } = {}) {
  const track = { id: 1, name: 'test.wav', file: { missing } };
  const screen = { ready, playlist: empty ? [] : [track], playlistMode: 'sequence',
    currentTrackId: null, shuffleBag: [], playing: false, paused: false };
  const messages = [], notices = [];
  const context = vm.createContext({
    t: value=>translate(value,language),
    screens: new Map([['controller', screen]]), musicId: 'controller',
    selectedPlaylistIndex: 0, getScreenName: () => 'Controller',
    sendToScreen: (id, message) => messages.push({ id, ...message }),
    say: message => notices.push(message),
    askDialog: async () => confirm,
    document: { querySelector: () => ({ replaceChildren() {} }) }
  });
  const api = vm.runInContext(source + '\nrenderPlaylist = () => {}; renderMusicTargets = () => {};\n;({shufflePlaylist, playlistSelection, removePlaylistTrack, startPlaylist, playNextTrack, pausePlaylist, resumePlaylist, stopPlaylist, clearPlaylist})', context);
  return { api, screen, messages, notices };
}

test('empty playlist sends no playback command', () => {
  const { api, messages, screen } = setup({ empty: true });
  api.startPlaylist();
  assert.equal(messages.length, 0);
  assert.equal(screen.playing, false);
});
test('offline target sends no playback command', () => {
  const { api, messages } = setup({ ready: false });
  api.startPlaylist();
  assert.equal(messages.length, 0);
});
test('available track sends playback command with correct identity', () => {
  const { api, messages, screen } = setup();
  api.startPlaylist();
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, 'PLAY_AUDIO');
  assert.equal(messages[0].trackId, 1);
  assert.equal(screen.currentTrackId, 1);
});
test('missing original stops playback and clears active track', () => {
  const { api, messages, screen, notices } = setup({ missing: true });
  api.playNextTrack('controller', screen.playlist[0]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, 'STOP_AUDIO');
  assert.equal(screen.playing, false);
  assert.equal(screen.currentTrackId, null);
  assert.match(notices.at(-1), /недоступен/);
});
test('pause resume and stop issue commands in order', () => {
  const { api, messages, screen } = setup();
  api.startPlaylist();
  api.pausePlaylist();
  assert.equal(screen.paused, true);
  api.resumePlaylist();
  assert.equal(screen.playing, true);
  api.stopPlaylist();
  assert.equal(screen.playing, false);
  assert.equal(screen.paused, false);
  assert.equal(screen.currentTrackId, null);
  assert.deepEqual(messages.map(m => m.type), ['PLAY_AUDIO', 'PAUSE_AUDIO', 'RESUME_AUDIO', 'STOP_AUDIO']);
});
test('starting a playlist with a missing original must not overwrite the error with a success notice', () => {
  const { api, messages, screen, notices } = setup({ missing: true });
  api.startPlaylist();
  assert.deepEqual(messages.map(m => m.type), ['STOP_AUDIO']);
  assert.equal(screen.playing, false);
  assert.equal(screen.currentTrackId, null);
  assert.equal(notices.length, 1);
  assert.match(notices[0], /недоступен/);
});

test('single mode completion resets playback without starting another track', () => {
  const { api, screen, messages } = setup();
  screen.playlistMode = 'single';
  api.startPlaylist();
  api.playNextTrack('controller');
  assert.equal(screen.playing, false);
  assert.equal(screen.paused, false);
  assert.equal(screen.currentTrackId, null);
  assert.deepEqual(messages.map(m => m.type), ['PLAY_AUDIO']);
});

test('confirmed clear resets playback, playlist and shuffle queue', async () => {
  const { api, screen, messages } = setup();
  api.startPlaylist();
  screen.shuffleBag = [1];
  await api.clearPlaylist();
  assert.equal(screen.playlist.length, 0);
  assert.equal(screen.shuffleBag.length, 0);
  assert.equal(screen.currentTrackId, null);
  assert.equal(screen.playing, false);
  assert.equal(screen.paused, false);
  assert.deepEqual(messages.map(m => m.type), ['PLAY_AUDIO', 'STOP_AUDIO']);
});

test('cancelled clear preserves playback and playlist', async () => {
  const { api, screen, messages } = setup({ confirm: false });
  api.startPlaylist();
  screen.shuffleBag = [1];
  await api.clearPlaylist();
  assert.equal(screen.playlist.length, 1);
  assert.equal(screen.shuffleBag.length, 1);
  assert.equal(screen.currentTrackId, 1);
  assert.equal(screen.playing, true);
  assert.deepEqual(messages.map(m => m.type), ['PLAY_AUDIO']);
});

test('English missing-file notice preserves original filename',()=>{
  const {api,screen,notices}=setup({missing:true,language:'en'});
  api.playNextTrack('controller',screen.playlist[0]);
  assert.equal(notices.at(-1),'Original file unavailable: test.wav');
});

test('automatic sequence skips missing tracks without deleting them',()=>{const {api,screen,messages}=setup({missing:true});screen.playlist.push({id:2,name:'available.wav',file:{missing:false}});api.playNextTrack('controller');assert.equal(messages[0].trackId,2);assert.equal(screen.playlist.length,2);});
test('shuffle skips unavailable queued tracks and allows recovered tracks next cycle',()=>{const {api,screen,messages}=setup({missing:true});screen.playlistMode='shuffle';screen.playlist.push({id:2,name:'available.wav',file:{}});screen.shuffleBag=[1,2];api.playNextTrack('controller');assert.equal(messages[0].trackId,2);screen.playlist[0].file.missing=false;api.playNextTrack('controller');assert.equal(messages[1].trackId,1);});
test('automatic selection stops when all originals are missing',()=>{const {api,screen,messages,notices}=setup({missing:true});api.playNextTrack('controller');assert.equal(screen.playing,false);assert.deepEqual(messages.map(m=>m.type),['STOP_AUDIO']);assert.equal(notices.length,1);});

test('resume refuses a track whose original disappeared during pause',()=>{const {api,screen,messages,notices}=setup();api.startPlaylist();api.pausePlaylist();screen.playlist[0].file.missing=true;api.resumePlaylist();assert.deepEqual(messages.map(m=>m.type),['PLAY_AUDIO','PAUSE_AUDIO','STOP_AUDIO']);assert.equal(screen.currentTrackId,null);assert.match(notices.at(-1),/недоступен/);});
test('empty active playlist stops the renderer',()=>{const {api,screen,messages}=setup();api.startPlaylist();screen.playlist=[];api.playNextTrack('controller');assert.deepEqual(messages.map(m=>m.type),['PLAY_AUDIO','STOP_AUDIO']);assert.equal(screen.playing,false);});

test('bulk removal keeps another track playing and prunes the shuffle queue', () => {
  const {api,screen,messages}=setup();
  screen.playlist.push({id:2,name:'second',file:{}},{id:3,name:'third',file:{}});
  screen.shuffleBag=[1,2,3];
  screen.playing=true;
  screen.currentTrackId=2;
  const selected=api.playlistSelection(screen).ids;
  selected.add(1);
  selected.add(3);
  api.removePlaylistTrack();
  assert.deepEqual(screen.playlist.map(t=>t.id),[2]);
  assert.deepEqual(screen.shuffleBag,[2]);
  assert.equal(screen.currentTrackId,2);
  assert.equal(messages.length,0);
  api.removePlaylistTrack();
  assert.equal(screen.playlist.length,1);
});

test('removing a playing single stops it without clearing the other tracks', () => {
  const {api,screen,messages}=setup();
  screen.playlist.push({id:2,name:'second',file:{}});
  screen.playlistMode='single';
  screen.currentTrackId=1;
  screen.playing=true;
  api.playlistSelection(screen).ids.add(1);
  api.removePlaylistTrack();
  assert.equal(messages.at(-1).type,'STOP_AUDIO');
  assert.equal(screen.playing,false);
  assert.equal(screen.playlist[0].id,2);
});

test('shuffle changes visible order, keeps playing track and uses the same queue',()=>{
  const {api,screen,messages}=setup();
  screen.playlist.push({id:2,file:{}},{id:3,file:{}});
  screen.playlistMode='shuffle';
  screen.playing=true;
  screen.currentTrackId=2;
  api.shufflePlaylist();
  const order=Array.from(screen.playlist,t=>t.id);
  assert.notDeepEqual(order,[1,2,3]);
  assert.deepEqual(Array.from(screen.shuffleBag),order.filter(id=>id!==2));
  assert.equal(screen.currentTrackId,2);
  assert.equal(messages.length,0);
});

test('controller effects use library URLs directly and release only owned blobs',()=>{
  const code=read('local-audio.js');
  const urls=[],freed=[];
  class Audio {
    constructor(url){urls.push(url);}
    addEventListener(){}
    removeAttribute(){}
    pause(){}
    load(){}
  }
  const ctx=vm.createContext({Audio,URL:{createObjectURL:()=> 'blob:owned',revokeObjectURL:url=>freed.push(url)},
    screenId:'controller',channel:{postMessage(){}},clampVolume:()=>1,effectPlayers:new Set(),
    detachMedia(){},routeMedia:()=>Promise.resolve()});
  const run=vm.runInContext('data=>{switch(data.type){'+code.slice(code.indexOf("case 'PLAY_EFFECT':"),code.indexOf("case 'SEEK_AUDIO':"))+'}}',ctx);
  for(const file of [{url:'/network/local-media?id=abc'},new Blob()]){
    run({type:'PLAY_EFFECT',file,effectId:'pad'});
    run({type:'STOP_EFFECT',effectId:'pad'});
  }
  assert.deepEqual(urls,['/network/local-media?id=abc','blob:owned']);
  assert.deepEqual(freed,['blob:owned']);
});
