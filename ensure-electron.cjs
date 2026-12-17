// SPDX-License-Identifier: AGPL-3.0-only
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const base=path.join(__dirname,'node_modules','electron');
const exe=path.join(base,'dist',process.platform==='win32'?'electron.exe':'electron');
const env={...process.env};delete env.ELECTRON_SKIP_BINARY_DOWNLOAD;delete env.ELECTRON_RUN_AS_NODE;
function valid(){if(!fs.existsSync(exe))return false;const r=spawnSync(exe,['--version'],{timeout:20000,encoding:'utf8',env});if(r.status!==0){console.error(r.error?.message||r.stderr||`Electron exit: ${r.status}`);return false;}console.log(r.stdout.trim());return true;}
if(!valid()){
 console.log(`Repairing Electron (${process.platform}/${process.arch})`);
 if(!fs.existsSync(path.join(base,'install.js'))){console.error('Electron npm package missing. Reinstall dependencies.');process.exit(1);}
 // A stale path marker can cause Electron installer to skip extraction.
 fs.rmSync(path.join(base,'path.txt'),{force:true});
 const r=spawnSync(process.execPath,[path.join(base,'install.js')],{stdio:'inherit',env,timeout:300000});
 if(r.error||r.status!==0)console.error(r.error?.message||`Installer exit: ${r.status}`);
 if(!valid()&&process.platform==='linux'&&process.arch==='x64')spawnSync('bash',[path.join(__dirname,'repair-electron.sh')],{stdio:'inherit'});
 if(!valid()){console.error(`Electron installation failed: ${exe}. Check network, permissions, antivirus and system libraries.`);process.exit(1);}
}
fs.writeFileSync(path.join(base,'path.txt'),path.basename(exe));
console.log('Electron installation verified.');
