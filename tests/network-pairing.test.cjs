const test=require('node:test'),assert=require('node:assert/strict');
const {validAlias,aliasForPath,availableAlias,aliasToken,newGrant,verifyGrant,createPairing,setCookie}=require('../src/network/screen-pairing.cjs');
test('friendly aliases are validated, unique and independently allocated',()=>{
 const peers=new Map([['token',{alias:'screen-1'}]]);
 assert.equal(availableAlias(undefined,peers),'screen-2');assert.equal(availableAlias('table',peers),'table');assert.equal(availableAlias('screen-1',peers),null);
 for(const value of ['','a/b','-x','x-','a'.repeat(21),'x<script>'])assert.equal(validAlias(value),false);
 assert.equal(aliasForPath('/s/table'),'table');assert.equal(aliasToken('screen-1',peers),'token');
});
test('paired browser grants bind to alias and original token, expire and reject tampering',()=>{
 const now=Date.now(),grant=newGrant('secret','table',now);
 assert.equal(verifyGrant('secret','table',grant,now),true);
 for(const [token,alias,field,time] of [['secret2','table',grant,now],['secret','other',grant,now],['secret','table',grant+'x',now],['secret','table',grant,now+31*86400000]])assert.equal(verifyGrant(token,alias,field,time),false);
 assert.match(setCookie('stageborn_access',grant,'table',60),/Path=\/s\/table; HttpOnly; SameSite=Strict/);
});
test('only the owning screen can approve a live request, and grants are single-use',()=>{
 let time=0;const pairing=createPairing(()=>time),peer={alias:'table'};
 const {entry}=pairing.begin('token',peer,'ip','');
 assert.equal(pairing.begin('token',peer,'ip',entry.id).created,false);
 assert.equal(pairing.decide('other',entry.id,true),false);assert.equal(pairing.consume('token',entry.id),false);
 assert.equal(pairing.decide('token',entry.id,true),true);assert.equal(pairing.consume('token',entry.id),true);assert.equal(pairing.consume('token',entry.id),false);
 const denied=pairing.begin('token',peer,'ip','').entry;assert.equal(pairing.decide('token',denied.id,false),true);assert.equal(pairing.consume('token',denied.id),false);
 const stale=pairing.begin('token',peer,'ip','').entry;time+=120001;assert.equal(pairing.decide('token',stale.id,true),false);
});
