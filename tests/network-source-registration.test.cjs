const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const network=require('../src/network/network.cjs');
test('source registration reuses identical paths and types but refreshes metadata',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stageborn-register-test-'));
  try{
    const file=path.join(dir,'sample.png');
    fs.writeFileSync(file,'a');
    const first=await network.register(file,'image/png');
    fs.writeFileSync(file,'abc');
    const second=await network.register(file,'image/png');
    assert.equal(first.id,second.id);
    assert.equal(second.size,3);
    const different=await network.register(file,'image/webp');
    assert.notEqual(first.id,different.id);
    const other=path.join(dir,'other.png');
    fs.writeFileSync(other,'abc');
    assert.notEqual((await network.register(other,'image/png')).id,first.id);
  }finally{
    network.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
