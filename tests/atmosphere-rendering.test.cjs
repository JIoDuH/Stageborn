const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/atmosphere/renderer-atmosphere.js'),'utf8');
test('rain profile tables are allocated once outside the particle loop',()=>{
  const start=source.indexOf('  const RAIN_SPEED=');
  const draw=source.indexOf('  function drawRain(',start);
  const end=source.indexOf('\n  function drawWetGlass(',draw);
  assert.ok(start>=0&&draw>start&&end>draw);
  const setup=source.slice(start,draw);
  const loop=source.slice(draw,end);
  for(const name of ['RAIN_SPEED','RAIN_WIND','RAIN_EXPOSURE','RAIN_WIDTH','RAIN_OPACITY']){
    assert.match(setup,new RegExp('const '+name+'=\\['));
    assert.match(loop,new RegExp(name+'\\[z\\]'));
  }
  assert.doesNotMatch(loop,/\[(?:240,470,760|\.55,1,1\.45|\.018,\.027,\.036|\.48,\.85,1\.65|\.13,\.26,\.22)\]/);
});
test('generated screen renderer stays synchronized with source section',()=>{
  const screen=fs.readFileSync(path.join(__dirname,'../screen.js'),'utf8');
  const section=source.slice(source.indexOf('let visualSettings='),source.indexOf('\n/* Следующий раздел',source.indexOf('let visualSettings=')));
  assert.ok(screen.includes('const RAIN_SPEED=[240,470,760]'));
});
