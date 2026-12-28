// SPDX-License-Identifier: AGPL-3.0-only
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const peers=new Map(),sources=new Map(),sourceIds=new Map();let lan,starting;const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stageborn-media-'));
const {reply,body}=require('./http-json.cjs');
const {emit,events,closeEvents}=require('./events.cjs');
const {serve,types}=require('../media/range-stream.cjs');
const {createMediaCleanup}=require('./media-cleanup.cjs');
const {codeForToken,shortCode,tokenForPath,createLinkLimiter,screenWithToken}=require('./screen-links.cjs');
const linkLimiter=createLinkLimiter();
const {aliasForPath,aliasToken,availableAlias,validAlias,cookie,newGrant,verifyGrant,setCookie,createPairing,pairingPage}=require('./screen-pairing.cjs');
const pairing=createPairing();
async function servePairedScreen(req,res,root,u,alias){
  if(!['GET','HEAD'].includes(req.method))return reply(res,405,{});
  const token=aliasToken(alias,peers),peer=peers.get(token);
  if(!peer)return reply(res,404,{error:'Screen link not found'});
  const poll=u.searchParams.get('pair')==='1',header=req.headers.cookie;
  const grant=cookie(header,'stageborn_access'),pending=cookie(header,'stageborn_pair');
  if(verifyGrant(token,alias,grant)){
    if(poll)return reply(res,200,{});
    return serveTokenScreen(req,res,root,token);
  }
  if(req.method==='HEAD')return reply(res,401,{});
  if(poll){
    const entry=pairing.get(token,pending);
    if(!entry||entry.state==='denied'){res.setHeader('Set-Cookie',setCookie('stageborn_pair','',alias,0));return reply(res,403,{});}
    if(entry.state==='pending')return reply(res,202,{});
    if(!pairing.consume(token,pending))return reply(res,403,{});
    res.setHeader('Set-Cookie',[setCookie('stageborn_access',newGrant(token,alias),alias,30*86400),setCookie('stageborn_pair','',alias,0)]);
    return reply(res,200,{});
  }
  const ip=req.socket.remoteAddress||'';
  const result=pairing.begin(token,peer,ip,pending);
  if(!result)return reply(res,429,{error:'Too many pending connection requests'});
  const {entry,created}=result;
  if(created)emit(peer,'in',{type:'NETWORK_PAIR_REQUEST',screenId:peer.id,requestId:entry.id,ip,alias});
  res.setHeader('Set-Cookie',setCookie('stageborn_pair',entry.id,alias,120));
  res.writeHead(202,{'Content-Type':types['.html'],'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
  res.end(pairingPage(/^ru\b/i.test(req.headers['accept-language']||'')));
}
async function serveTokenScreen(req,res,root,token){
  const html=screenWithToken(await fs.promises.readFile(path.join(root,'screen.html'),'utf8'),token);
  res.writeHead(200,{'Content-Type':types['.html'],'Content-Length':Buffer.byteLength(html),'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:html);
}
async function serveShortScreen(req,res,root,pathname){
  if(!['GET','HEAD'].includes(req.method))return reply(res,405,{});
  const ip=req.socket.remoteAddress||'';
  if(!linkLimiter.allowed(ip)){res.setHeader('Retry-After','60');return reply(res,429,{error:'Too many connection attempts'});}
  const token=tokenForPath(pathname,peers);
  if(!token){linkLimiter.fail(ip);return reply(res,404,{error:'Screen link not found'});}
  return serveTokenScreen(req,res,root,token);
}
function startLan(root){if(lan)return Promise.resolve();if(starting)return starting;starting=new Promise((resolve,reject)=>{const s=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=peers.get(u.searchParams.get('token'));if(aliasForPath(u.pathname))return await servePairedScreen(req,res,root,u,aliasForPath(u.pathname));if(shortCode(u.pathname))return await serveShortScreen(req,res,root,u.pathname);if(/^\/s\/[A-Za-z0-9_-]{24,48}$/.test(u.pathname)){if(!['GET','HEAD'].includes(req.method))return reply(res,405,{});return await serve(req,res,path.join(root,'screen.html'),types['.html'],'no-cache');}if(u.pathname.startsWith('/remote/')){if(!p){if(u.pathname==='/remote/events'){res.writeHead(200,{'Content-Type':'text/event-stream'});return res.end('data: '+JSON.stringify({type:'DISCONNECTED'})+'\n\n');}return reply(res,403,{});}if(u.pathname==='/remote/events'&&req.method==='GET')return events(req,res,p,'out');if(u.pathname==='/remote/ping'){p.lastSeen=Date.now();return reply(res,200,{});}if(u.pathname==='/remote/send'&&req.method==='POST'){const m=await body(req);if(peers.get(u.searchParams.get('token'))!==p)return reply(res,403,{});if(typeof m.type!=='string'||m.type==='NETWORK_PAIR_REQUEST'||m.file)return reply(res,400,{});p.lastSeen=Date.now();emit(p,'in',{...m,screenId:p.id});return reply(res,200,{});}if(u.pathname==='/remote/media'&&['GET','HEAD'].includes(req.method)){const f=p.media.get(u.searchParams.get('id'));if(!f)return reply(res,404,{});return await serve(req,res,f.path,f.type,'private, max-age=3600');}return reply(res,404,{});}if(!['GET','HEAD'].includes(req.method))return reply(res,405,{});if(u.pathname==='/screen.html'&&!p)return reply(res,403,{});if(!/^\/(screen\.html|network-client\.js|screen\.js|screen\.css|theme\.js|assets\/[\w./-]+)$/.test(u.pathname)||u.pathname.split('/').includes('..'))return reply(res,404,{});return await serve(req,res,path.join(root,({'/network-client.js':'src/network/network-client.js'}[u.pathname]||u.pathname)),types[path.extname(u.pathname)]||'application/octet-stream',u.pathname.startsWith('/assets/')?'public, max-age=3600':'no-cache');}catch(e){if(!res.headersSent)reply(res,400,{error:e.message});else res.destroy();}});s.once('error',reject);s.listen(8766,'0.0.0.0',()=>{lan=s;resolve();});}).finally(()=>starting=null);return starting;}
const mediaCleanup=createMediaCleanup({
  closeEvents,
  removeFile:file=>fs.rmSync(file,{force:true}),
  warn:(file,error)=>console.warn('Failed to remove temporary network media:',file,error)
});
function drop(p){mediaCleanup.drop(p);}
async function local(req,res,root){try{if(req.headers.origin&&req.headers.origin!=='http://127.0.0.1:8765')return reply(res,403,{});const u=new URL(req.url,'http://localhost');if(u.pathname==='/network/local-media'&&['GET','HEAD'].includes(req.method)){const f=sources.get(u.searchParams.get('id'));if(!f)return reply(res,404,{});return await serve(req,res,f.path,f.type,'no-cache');}if(u.pathname!=='/network/events'&&req.headers['x-stageborn-network']!=='1')return reply(res,403,{});if(u.pathname==='/network/qr'&&req.method==='POST'){const {url}=await body(req);const parsed=new URL(url);if(parsed.protocol!=='http:'||parsed.port!=='8766'||parsed.username||parsed.password||parsed.search||parsed.hash||!(tokenForPath(parsed.pathname,peers)||aliasToken(aliasForPath(parsed.pathname),peers)))return reply(res,400,{});return reply(res,200,{image:await require('qrcode').toDataURL(url,{width:320,margin:4,errorCorrectionLevel:'M'})});}if(u.pathname==='/network/create'&&req.method==='POST'){const {id,token:requested,alias:requestedAlias}=await body(req);if(!/^screen-\d+$/.test(id)||peers.size>=8|| (requested&&!/^(?:[A-Za-z0-9_-]{24}|[a-f0-9]{48})$/.test(requested))||peers.has(requested))return reply(res,400,{});await startLan(root);const token=requested||crypto.randomBytes(18).toString('base64url');if(peers.size>=8||peers.has(token)||[...peers.keys()].some(existing=>codeForToken(existing)===codeForToken(token)))return reply(res,400,{});const alias=availableAlias(requestedAlias,peers);if(!alias)return reply(res,409,{error:'Screen address is already used or invalid'});peers.set(token,{id,alias,inQueue:[],outQueue:[],media:new Map()});return reply(res,200,{token,alias,addresses:require('./interfaces.cjs').addresses(id,token,undefined,alias)});}const token=u.searchParams.get('token'),p=peers.get(token);if(!p)return reply(res,404,{});if(u.pathname==='/network/addresses'&&req.method==='GET')return reply(res,200,{addresses:require('./interfaces.cjs').addresses(p.id,token,undefined,p.alias)});if(u.pathname==='/network/alias'&&req.method==='POST'){
  const {alias}=await body(req);
  if(peers.get(token)!==p)return reply(res,404,{});
  if(!validAlias(alias))return reply(res,400,{error:'Invalid screen address'});
  const owner=aliasToken(alias,peers);
  if(owner&&owner!==token)return reply(res,409,{error:'Screen address is already used'});
  if(p.alias!==alias){p.alias=alias;pairing.drop(token);}
  return reply(res,200,{alias:p.alias});
}if(u.pathname==='/network/pair'&&req.method==='POST'){const {requestId,approved}=await body(req);if(peers.get(token)!==p||typeof approved!=='boolean'||!pairing.decide(token,requestId,approved))return reply(res,404,{});return reply(res,200,{});}if(u.pathname==='/network/events'&&req.method==='GET')return events(req,res,p,'in');if(u.pathname==='/network/reference'&&req.method==='POST'){const {source}=await body(req);if(peers.get(token)!==p)return reply(res,404,{});const f=sources.get(source);if(!f)return reply(res,404,{});p.media.set(source,f);return reply(res,200,{url:'/remote/media?token='+token+'&id='+source});}if(u.pathname==='/network/upload'&&req.method==='POST'){const id=crypto.randomBytes(16).toString('hex'),f=path.join(dir,id);const type=(req.headers['content-type']||'application/octet-stream').split(';')[0];if(!/^(image|audio|video)\/[\w.+-]+$/.test(type)&&type!=='application/octet-stream')return reply(res,400,{});try{await pipeline(req,fs.createWriteStream(f,{flags:'wx'}));if(peers.get(token)!==p)throw Error('Screen closed');p.media.set(id,{path:f,type});return reply(res,200,{url:'/remote/media?token='+token+'&id='+id});}catch(e){mediaCleanup.remove(f);throw e;}}if(u.pathname==='/network/send'&&req.method==='POST'){const m=await body(req);if(peers.get(token)!==p)return reply(res,404,{});emit(p,'out',{...m,screenId:p.id});return reply(res,200,{});}if(u.pathname==='/network/close'&&req.method==='POST'){peers.delete(token);pairing.drop(token);drop(p);return reply(res,200,{});}return reply(res,404,{});}catch(e){if(!res.headersSent)reply(res,400,{error:e.message});else res.destroy();}}
module.exports={local,async register(file,type){if(typeof file!=='string'||!path.isAbsolute(file))throw Error('Invalid path');const st=await fs.promises.stat(file);if(!st.isFile())throw Error('Not a file');const mime=require('../media/source-mime.cjs').sourceMime(file,type);const key=JSON.stringify([file,mime]);let id=sourceIds.get(key);if(!id){id=crypto.randomBytes(24).toString('hex');sources.set(id,{path:file,type:mime,original:true});sourceIds.set(key,id);}return {id,path:file,size:st.size,lastModified:st.mtimeMs,type:mime,url:'/network/local-media?id='+id};},close(){for(const p of peers.values())drop(p);peers.clear();linkLimiter.clear();pairing.clear();sources.clear();sourceIds.clear();if(lan){lan.close();lan.closeAllConnections?.();}lan=null;try{fs.rmSync(dir,{recursive:true,force:true});}catch(error){console.warn('Failed to remove temporary network media directory:',error);}const remaining=mediaCleanup.retry();if(remaining)console.warn('Temporary network media files remain pending cleanup:',remaining);}};
