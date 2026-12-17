const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
for(const [out,parts] of Object.entries(require('./renderer-manifest.json')))fs.writeFileSync(path.join(root,out),parts.map(f=>fs.readFileSync(path.join(root,f),'utf8')).join(''));
