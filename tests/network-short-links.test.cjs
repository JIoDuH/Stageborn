const test=require('node:test'),assert=require('node:assert/strict');
const {codeForToken,shortCode,isScreenPath,tokenForPath,createLinkLimiter,screenWithToken}=require('../src/network/screen-links.cjs');
const a='abcdefghijklmnopqrstuvwx',b='1234567890abcdefghijklmn';
test('short links are stable, case-insensitive and resolve only active peers',()=>{
 const code=codeForToken(a),peers=new Map([[a,{}],[b,{}]]);
 assert.match(code,/^[2-9A-HJ-NP-Z]{10}$/);
 assert.notEqual(code,codeForToken(b));
 assert.equal(shortCode('/'+code.toLowerCase()),code);
 assert.equal(tokenForPath('/'+code,peers),a);
 assert.equal(tokenForPath('/s/'+b,peers),b);
 assert.equal(isScreenPath('/'+code),true);
 assert.equal(isScreenPath('/'+code+'/extra'),false);
 peers.delete(a);assert.equal(tokenForPath('/'+code,peers),null);
 peers.set(a,{});assert.equal(tokenForPath('/'+code,peers),a);
});
test('failed guesses are bounded per address and globally, then expire',()=>{
 let time=0;const limit=createLinkLimiter(()=>time);
 for(let i=0;i<10;i++){assert.equal(limit.allowed('a'),true);limit.fail('a');}
 assert.equal(limit.allowed('a'),false);assert.equal(limit.allowed('b'),true);
 for(let i=0;i<90;i++){assert.equal(limit.allowed('b'+i),true);limit.fail('b'+i);}
 assert.equal(limit.allowed('fresh'),false);
 time+=60000;assert.equal(limit.allowed('a'),true);assert.equal(limit.allowed('fresh'),true);
});
test('only validated original tokens are embedded into the short-link HTML',()=>{
 assert.match(screenWithToken('<head></head>',a),/name="stageborn-network-token" content="abcdefghijklmnopqrstuvwx"/);
 assert.throws(()=>screenWithToken('<head></head>','"><script>'),/Invalid screen token/);
});
