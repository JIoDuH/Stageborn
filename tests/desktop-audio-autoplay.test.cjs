const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const main=fs.readFileSync(require.resolve('../src/main/main.cjs'),'utf8');
const messages=fs.readFileSync(require.resolve('../src/core/renderer-messages.js'),'utf8');
test('desktop autoplay policy is configured before app readiness and inherited by player windows',()=>{
 const policy="app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')";
 assert.ok(main.indexOf(policy)>=0&&main.indexOf(policy)<main.indexOf('app.whenReady()'));
 assert.ok(main.includes("autoplayPolicy:'no-user-gesture-required'"));
 assert.ok(main.includes('webPreferences:prefs'));
});
test('local screen starts its shared audio mixer without a pointer or keyboard event',async()=>{
 const calls=[],ctx={state:'suspended',resume(){calls.push('resume');this.state='running';return Promise.resolve();}};
 const sandbox=vm.createContext({window:{},routeEpoch:0,ensureMixer(){calls.push('mixer');return {ctx};},routeOutput(){calls.push('route');}});
 vm.runInContext(messages.slice(messages.indexOf('function unlockBattlemapAudio()'),messages.indexOf("document.addEventListener('pointerdown',unlockBattlemapAudio")),sandbox);
 const startup=messages.slice(messages.indexOf('/* Initialize local screen audio'),messages.indexOf('/* Сообщаем панели о готовности */'));
 vm.runInContext(startup,sandbox);
 assert.deepEqual(calls,['mixer','route','resume']);assert.equal(ctx.state,'running');
 calls.length=0;sandbox.window.stagebornNetwork={token:'remote'};vm.runInContext(startup,sandbox);assert.deepEqual(calls,[]);
});
