const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/screens/controller-routing.js'), 'utf8');
function setup() {
  const calls = [], notices = [];
  const remote = { token: 'token', queue: Promise.resolve() };
  const ctx = vm.createContext({
    Blob, screens: new Map([['remote', { remote }]]),
    localAudio: message => calls.push(['audio', message.type]),
    channel: { postMessage: message => calls.push(['window', message.screenId, message.type]) },
    say: message => notices.push(message),
    window: { stagebornNetwork: {
      endpoint: (route, token) => route + '/' + token,
      encode: async message => { calls.push(['encode', message.type]); return message; },
      request: async (url, message) => { calls.push(['request', url, message.type]); }
    } }
  });
  vm.runInContext(source, ctx);
  return { send: ctx.sendToScreen, remote, calls, notices };
}

test('controller audio stays local', () => {
  const h = setup();
  h.send('controller', { type: 'PLAY_AUDIO' });
  assert.deepEqual(h.calls, [['audio', 'PLAY_AUDIO']]);
});

test('local screen receives addressed broadcast', () => {
  const h = setup();
  h.send('screen-1', { type: 'STOP_AUDIO' });
  assert.deepEqual(h.calls, [['window', 'screen-1', 'STOP_AUDIO']]);
});

test('remote settings bypass media encoding', () => {
  const h = setup();
  h.send('remote', { type: 'SET_AUDIO_OUTPUT' });
  assert.deepEqual(h.calls, [['request', '/network/send/token', 'SET_AUDIO_OUTPUT']]);
});

test('remote media commands are encoded and delivered in queue order', async () => {
  const h = setup();
  h.send('remote', { type: 'PLAY_AUDIO', file: new Blob(['audio']) });
  h.send('remote', { type: 'STOP_AUDIO' });
  await h.remote.queue;
  assert.deepEqual(h.calls, [
    ['encode', 'PLAY_AUDIO'], ['request', '/network/send/token', 'PLAY_AUDIO'],
    ['encode', 'STOP_AUDIO'], ['request', '/network/send/token', 'STOP_AUDIO']
  ]);
  assert.equal(h.notices.length, 0);
});
