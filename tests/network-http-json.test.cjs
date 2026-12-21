const {test}=require('node:test');
const assert=require('node:assert/strict');
const {body}=require('../src/network/http-json.cjs');
const chunks=(...values)=>values.map(value=>Buffer.from(value));
test('JSON object can arrive in multiple chunks',async()=>{
  assert.deepEqual(await body(chunks('{"type":','"PING"}')),{type:'PING'});
});
test('non-object commands are rejected',async()=>{
  for(const value of ['null','[]','1','true','"PING"'])
    await assert.rejects(body(chunks(value)),/Command must be a JSON object/);
});
test('malformed JSON is rejected',async()=>{
  await assert.rejects(body(chunks('{')),SyntaxError);
});
test('command size limit is enforced across chunks',async()=>{
  await assert.rejects(body(chunks(' '.repeat(262144),'{}')),/Command too large/);
  assert.deepEqual(await body(chunks(' '.repeat(262142),'{}')),{});
});
