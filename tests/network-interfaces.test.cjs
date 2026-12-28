const test=require('node:test'),assert=require('node:assert/strict');const {addresses,classify}=require('../src/network/interfaces.cjs');
test('Windows virtual adapters are not ranked ahead of physical LAN interfaces',()=>{for(const name of ['VirtualBox Host-Only Network','vEthernet (WSL)','VMware Network Adapter VMnet8'])assert.equal(classify(name,'win32')[0],'virtual');const results=addresses('screen-1','token',{'VirtualBox Host-Only Network':[{family:'IPv4',address:'192.168.56.1'}],'Wi-Fi':[{family:4,address:'192.168.1.5'}],'Ethernet':[{family:'IPv4',address:'169.254.1.2'}],'Loopback':[{family:'IPv4',address:'127.0.0.1',internal:true}]});assert.deepEqual(results.map(x=>x.ip),['192.168.1.5','192.168.56.1']);assert.match(results[0].url,/^http:\/\/192\.168\.1\.5:8766\/[2-9A-HJ-NP-Z]{10}$/);assert.equal(new URL(results[0].url).pathname,new URL(results[1].url).pathname);});

test('friendly URL uses manually assigned alias and never exposes the token',()=>{
 const [entry]=addresses('screen-1','secret',{'eth0':[{family:'IPv4',address:'192.168.1.5'}]},'table');
 assert.equal(entry.url,'http://192.168.1.5:8766/s/table');
});
