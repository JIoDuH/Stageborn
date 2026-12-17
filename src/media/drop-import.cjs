// SPDX-License-Identifier: AGPL-3.0-only
const fs=require('node:fs/promises'),path=require('node:path');
async function scan(roots){const entries=[],folders=[];let skipped=0;
async function walk(file,parents){try{const st=await fs.lstat(file);if(st.isSymbolicLink()){skipped++;return;}if(st.isDirectory()){const parts=[...parents,path.basename(file)];folders.push(parts);const dir=await fs.opendir(file);for await(const item of dir)await walk(path.join(file,item.name),parts);}else if(st.isFile())entries.push({path:file,name:path.basename(file),parts:parents});else skipped++;}catch{skipped++;}}
for(const root of roots)if(typeof root==='string'&&path.isAbsolute(root))await walk(root,[]);return {entries,folders,skipped};}
module.exports={scan};
