const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../src/audio', name), 'utf8');
const source = read('playlist-state.js') + '\n' + read('controller-playlist.js');
function setup({ ready = true, missing = false, empty = false } = {}) {
  const track = { id: 1, name: 'test.wav', file: { missing } };
  const screen = { ready, playlist: empty ? [] : [track], playlistMode: 'sequence',
    currentTrackId: null, shuffleBag: [], playing: false, paused: false };
  const messages = [], notices = [];
  const context = vm.createContext({
    screens: new Map([['controller', screen]]), musicId: 'controller',
    selectedPlaylistIndex: 0, getScreenName: () => 'Controller',
    sendToScreen: (id, message) => messages.push({ id, ...message }),
    say: message => notices.push(message),
    document: { querySelector: () => ({ replaceChildren() {} }) }
  });
  const api = vm.runInContext(source + '\nrenderPlaylist = () => {}; renderMusicTargets = () => {};\n;({startPlaylist, playNextTrack, pausePlaylist, resumePlaylist, stopPlaylist})', context);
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
