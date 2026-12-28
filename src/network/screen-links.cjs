// SPDX-License-Identifier: AGPL-3.0-only
const crypto=require('node:crypto');
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const shortPattern=/^\/([2-9A-HJ-NP-Z]{10})$/i;
const longPattern=/^\/s\/([A-Za-z0-9_-]{24,48})$/;

// 50 bits, derived from the original bearer token, not from a screen number.
// A restored token reproduces its address without a second persisted secret.
function codeForToken(token){
  const hash=crypto.createHash('sha256').update('Stageborn screen link v1\0').update(token).digest();
  let bits=hash.readBigUInt64BE(0)>>14n,code='';
  for(let i=0;i<10;i++){code=alphabet[Number(bits&31n)]+code;bits>>=5n;}
  return code;
}
function shortCode(pathname){return shortPattern.exec(pathname)?.[1].toUpperCase()||null;}
function isScreenPath(pathname){return !!(shortCode(pathname)||longPattern.test(pathname));}
function tokenForPath(pathname,peers){
  const long=longPattern.exec(pathname)?.[1];
  if(long)return peers.has(long)?long:null;
  const code=shortCode(pathname);
  if(!code)return null;
  for(const token of peers.keys())if(codeForToken(token)===code)return token;
  return null;
}
// Only short-link lookups are throttled; existing media streams and long
// authenticated URLs are independent. Bound both memory and guessing rate.
function createLinkLimiter(now=Date.now){
  let windowStart=now(),total=0;
  const failures=new Map();
  function rotate(){if(now()-windowStart>=60000){windowStart=now();total=0;failures.clear();}}
  return {
    allowed(ip){rotate();return total<100&&(failures.get(ip)||0)<10;},
    fail(ip){rotate();total++;failures.set(ip,(failures.get(ip)||0)+1);},
    clear(){windowStart=now();total=0;failures.clear();}
  };
}
function screenWithToken(html,token){
  if(!/^(?:[A-Za-z0-9_-]{24}|[a-f0-9]{48})$/.test(token))throw Error('Invalid screen token');
  return html.replace('</head>',`<meta name="stageborn-network-token" content="${token}">\n</head>`);
}
module.exports={codeForToken,shortCode,isScreenPath,tokenForPath,createLinkLimiter,screenWithToken};
