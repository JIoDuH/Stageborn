const test=require('node:test');
const assert=require('node:assert/strict');
const {readSettings,translate,normalizeTheme,normalizeLanguage}=require('../src/ui/theme.js');
test('legacy theme preference is preserved and Russian remains default',()=>{
  assert.deepEqual(readSettings({getItem:key=>key==='stageborn-ui-theme'?'relic':null}),{theme:'relic',language:'ru'});
});
test('invalid or inaccessible preferences use safe defaults',()=>{
  assert.deepEqual(readSettings({getItem(){throw Error('denied');}}),{theme:'classic',language:'ru'});
  assert.equal(normalizeTheme('unknown'),'classic');
  assert.equal(normalizeLanguage('unknown'),'ru');
});
test('translations are reversible and unknown strings remain unchanged',()=>{
  assert.equal(translate('Настройки','en'),'Settings');
  assert.equal(translate('Настройки','ru'),'Настройки');
  assert.equal(translate('custom filename.png','en'),'custom filename.png');
  assert.equal(translate('constructor','en'),'constructor');
});
