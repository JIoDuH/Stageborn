// SPDX-License-Identifier: AGPL-3.0-only
const crypto=require('node:crypto');
const aliasPattern=/^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/;
const validAlias=value=>typeof value==='string'&&aliasPattern.test(value);
function aliasForPath(pathname){const match=/^\/s\/([^/]+)$/.exec(pathname);return match&&validAlias(match[1])?match[1]:null;}
function aliasToken(alias,peers){if(!validAlias(alias))return null;for(const [token,peer] of peers)if(peer.alias===alias)return token;return null;}
function availableAlias(preferred,peers){
 if(preferred!==undefined)return validAlias(preferred)&&!aliasToken(preferred,peers)?preferred:null;
 let n=1;while(aliasToken('screen-'+n,peers))n++;return 'screen-'+n;
}
const cookie=(header,name)=>String(header||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';
function grantSignature(token,alias,value){return crypto.createHmac('sha256',token).update('Stageborn paired browser v1\0'+alias+'\0'+value).digest('base64url');}
function newGrant(token,alias,now=Date.now()){
 const value=String(now+30*86400000)+'.'+crypto.randomBytes(18).toString('base64url');
 return value+'.'+grantSignature(token,alias,value);
}
function verifyGrant(token,alias,grant,now=Date.now()){
 const match=/^(\d{13})\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/.exec(grant);
 if(!match||Number(match[1])<=now)return false;
 const expected=grantSignature(token,alias,match[1]+'.'+match[2]);
 return crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(match[3]));
}
const setCookie=(name,value,alias,maxAge)=>`${name}=${value}; Path=/s/${alias}; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`;
function createPairing(now=Date.now){
 const pending=new Map();
 function prune(){for(const [id,entry] of pending)if(entry.expires<=now())pending.delete(id);}
 return {
  begin(token,peer,ip,existing){
   prune();
   const old=pending.get(existing);
   if(old?.token===token)return {entry:old,created:false};
   // Limit unsolicited prompts and outstanding state, independent of media traffic.
   if(pending.size>=32||[...pending.values()].filter(e=>e.token===token).length>=3)return null;
   const id=crypto.randomBytes(18).toString('base64url'),entry={id,token,alias:peer.alias,ip,expires:now()+120000,state:'pending'};
   pending.set(id,entry);return {entry,created:true};
  },
  decide(token,id,approved){prune();const e=pending.get(id);if(!e||e.token!==token||e.state!=='pending')return false;e.state=approved?'approved':'denied';return true;},
  get(token,id){prune();const e=pending.get(id);return e?.token===token?e:null;},
  consume(token,id){const e=this.get(token,id);if(e?.state!=='approved')return false;pending.delete(id);return true;},
  drop(token){for(const [id,e] of pending)if(e.token===token)pending.delete(id);},
  clear(){pending.clear();}
 };
}
function pairingPage(ru){
 const title=ru?'Подключение к Stageborn':'Connecting to Stageborn';
 const wait=ru?'Ожидаем подтверждения ведущего…':'Waiting for the host to approve…';
 const denied=ru?'Подключение не подтверждено. Обновите страницу, чтобы повторить.':'Connection not approved. Reload the page to try again.';
 return `<!doctype html><html lang="${ru?'ru':'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{background:#211810;color:#e7c68b;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;font:18px Georgia,serif}main{padding:2rem;max-width:26rem}h1{font-size:2rem;font-weight:normal;letter-spacing:.05em}p{line-height:1.6}</style><main><h1>Stageborn</h1><p id="status">${wait}</p></main><script>async function check(){try{const r=await fetch(location.pathname+'?pair=1',{cache:'no-store'});if(r.status===200){location.reload();return}if(r.status===403||r.status===404||r.status===410){document.getElementById('status').textContent=${JSON.stringify(denied)};return}}catch{}setTimeout(check,1500)}setTimeout(check,1000)</script></html>`;
}
module.exports={validAlias,aliasForPath,aliasToken,availableAlias,cookie,newGrant,verifyGrant,setCookie,createPairing,pairingPage};
