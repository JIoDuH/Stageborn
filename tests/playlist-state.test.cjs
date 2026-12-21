const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/audio/playlist-state.js'), 'utf8');
function setup(mode, ids = [1, 2, 3]) {
  const api = vm.runInNewContext(source + '\n;({ getNextTrack, makeShuffleBag, shuffleArray })');
  const screen = { playlist: ids.map(id => ({ id })), playlistMode: mode, currentTrackId: null, shuffleBag: [] };
  return { api, screen };
}

test('empty playlist has no next track in any mode', () => {
  for (const mode of ['sequence', 'shuffle', 'single']) {
    const { api, screen } = setup(mode, []);
    assert.equal(api.getNextTrack(screen), null);
  }
});
test('sequence starts at first track and wraps', () => {
  const { api, screen } = setup('sequence');
  for (const expected of [1, 2, 3, 1]) {
    const track = api.getNextTrack(screen);
    assert.equal(track.id, expected);
    screen.currentTrackId = track.id;
  }
});
test('single mode does not advance automatically', () => {
  const { api, screen } = setup('single');
  screen.currentTrackId = 1;
  assert.equal(api.getNextTrack(screen), null);
});
test('shuffle visits each track once per cycle without immediate boundary repeat', () => {
  const { api, screen } = setup('shuffle');
  let previous = null;
  for (let cycle = 0; cycle < 5; cycle++) {
    const seen = new Set();
    for (let i = 0; i < 3; i++) {
      const track = api.getNextTrack(screen);
      assert.notEqual(track.id, previous);
      seen.add(track.id);
      previous = screen.currentTrackId = track.id;
    }
    assert.equal(seen.size, 3);
  }
});
test('shuffle skips deleted tracks in its pending queue', () => {
  const { api, screen } = setup('shuffle', [1, 3]);
  screen.shuffleBag = [2, 3];
  assert.equal(api.getNextTrack(screen).id, 3);
});
test('single-track shuffle can repeat the only track', () => {
  const { api, screen } = setup('shuffle', [1]);
  screen.currentTrackId = 1;
  assert.equal(api.getNextTrack(screen).id, 1);
});
