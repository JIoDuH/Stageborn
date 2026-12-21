const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/screens/controller-routing.js'), 'utf8');
function setup({ failType = null } = {}) {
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
      request: async (url, message) => { calls.push(['request', url, message.type]); if (message.type === failType) throw new Error('network failure'); }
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

test('failed remote command reports error and does not block the next command', async () => {
  const h = setup({ failType: 'PLAY_AUDIO' });
  h.send('remote', { type: 'PLAY_AUDIO' });
  h.send('remote', { type: 'STOP_AUDIO' });
  await h.remote.queue;
  assert.deepEqual(h.notices, ['network failure']);
  assert.deepEqual(h.calls, [
    ['encode', 'PLAY_AUDIO'], ['request', '/network/send/token', 'PLAY_AUDIO'],
    ['encode', 'STOP_AUDIO'], ['request', '/network/send/token', 'STOP_AUDIO']
  ]);
});

test('remote visual with a Blob uses the media queue', async () => {
  const h = setup();
  h.send('remote', { type: 'SET_VISUAL', file: new Blob(['image']) });
  await h.remote.queue;
  assert.deepEqual(h.calls, [
    ['encode', 'SET_VISUAL'], ['request', '/network/send/token', 'SET_VISUAL']
  ]);
});

test('previously rejected queue recovers before sending next command', async () => {
  const h = setup();
  h.remote.queue = Promise.reject(new Error('previous failure'));
  h.send('remote', { type: 'STOP_AUDIO' });
  await h.remote.queue;
  assert.deepEqual(h.calls, [
    ['encode', 'STOP_AUDIO'], ['request', '/network/send/token', 'STOP_AUDIO']
  ]);
});
