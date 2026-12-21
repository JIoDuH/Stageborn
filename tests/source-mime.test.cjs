const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sourceMime}=require('../src/media/source-mime.cjs');
test('valid supplied media MIME takes precedence',()=>{
  assert.equal(sourceMime('file.png','image/webp'),'image/webp');
});
test('extension fallback is case insensitive',()=>{
  assert.equal(sourceMime('file.MP4',''),'video/mp4');
  assert.equal(sourceMime('file.FLAC'),'audio/flac');
  assert.equal(sourceMime('file.JPEG','text/plain'),'image/jpeg');
});
test('unknown extension uses binary fallback',()=>{
  assert.equal(sourceMime('file.unknown','text/plain'),'application/octet-stream');
});
test('malformed MIME falls back to extension',()=>{
  assert.equal(sourceMime('file.ogg','audio/ogg; charset=utf-8'),'audio/ogg');
});
