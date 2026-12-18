const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseSource,allowedRequest}=require('../src/main/web-source.cjs');
test('reject privileged schemes, credentials and Stageborn port',()=>{
  for(const url of ['file:///etc/passwd','javascript:alert(1)','http://a:b@localhost:30000','http://localhost:8765','http://192.168.1.2:8765'])assert.throws(()=>parseSource(url));
});
test('allow configured origin including websocket',()=>{
  const origin='http://localhost:30000';
  assert.equal(allowedRequest(origin+'/game',origin),true);
  assert.equal(allowedRequest('ws://localhost:30000/socket.io',origin),true);
  for(const url of ['http://localhost:8765','https://example.org','http://localhost:30001','file:///tmp/a'])assert.equal(allowedRequest(url,origin),false);
});
