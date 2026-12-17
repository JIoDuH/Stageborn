// Copyright (c) 2026 JIoDuH
// SPDX-License-Identifier: AGPL-3.0-only
const network=require('./network.cjs');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.ogg':'audio/ogg','.mp3':'audio/mpeg','.mp4':'video/mp4','.webm':'video/webm','.jpg':'image/jpeg','.svg':'image/svg+xml','.css':'text/css'};
function startServer(root, port=8765) {
  const server = http.createServer((req,res)=>{
    const fail = code => {res.writeHead(code);res.end();};
    if (req.headers.host !== `127.0.0.1:${port}`) return fail(403);
    if(req.url.startsWith('/network/'))return network.local(req,res,root);
    if (!['GET','HEAD'].includes(req.method)) return fail(405);
    let name;
    try {name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);} catch {return fail(400);}
    if(name==='/') name='/index.html';
    if(!/^\/(?:index\.html|screen\.html|controller\.js|controller\.css|theme\.js|screen\.js|screen\.css|local-audio\.js|network-client\.js|Stageborn\.ico|assets\/[\w./-]+)$/.test(name) || name.split('/').includes('..')) return fail(404);
    const file=path.join(root,({'/local-audio.js':'src/audio/local-audio.js','/network-client.js':'src/network/network-client.js'}[name]||name));
    fs.stat(file,(err,stat)=>{
      if(err||!stat.isFile()) return fail(404);
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':stat.size,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});
      if(req.method==='HEAD') return res.end();
      const stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
    });
  });
  return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server));});
}
module.exports={startServer};
