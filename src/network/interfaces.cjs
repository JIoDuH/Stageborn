// SPDX-License-Identifier: AGPL-3.0-only
const os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {codeForToken}=require('./screen-links.cjs');
function classify(name,platform=process.platform,wireless=false){
 const n=name.toLowerCase();
 if (/docker|^br-[a-f0-9]+$/.test(n)) return ['docker','Виртуальная сеть Docker',3];
 if (/vpn|wireguard|tailscale|zerotier|^tun\d|^tap\d|^wg\d|^ppp\d/.test(n)) return ['vpn','VPN-подключение',4];
 if (/virbr|veth|vbox|virtualbox|vmware|vmnet|hyper-v|vethernet|wsl|host.only|^br\d|^bridge/.test(n)) return ['virtual','Виртуальный интерфейс / мост',5];
 if (wireless||/wi[ -]?fi|wireless|wlan|^wl|беспровод/.test(n)) return ['wifi','Беспроводное подключение (Wi-Fi)',1];
 if (/ethernet|^eth\d|^en[opsx]|^em\d|^eno|^ens|проводное/.test(n)) return ['ethernet','Проводное подключение (Ethernet)',0];
 return ['other','Другой сетевой интерфейс',6];
}
function addresses(id,token,interfaces=os.networkInterfaces(),alias=null){
 return Object.entries(interfaces).flatMap(([name,entries])=>{
 const wireless=process.platform==='linux'&&fs.existsSync(path.join('/sys/class/net',name,'wireless'));
 const [type,label,rank]=classify(name,process.platform,wireless);
 return (entries||[]).filter(x=>(x.family==='IPv4'||x.family===4)&&!x.internal&&!/^169\.254\./.test(x.address)&&x.address!=='0.0.0.0').map(x=>({name,type,label,rank,ip:x.address,url:`http://${x.address}:8766/${alias?'s/'+alias:codeForToken(token)}`}));
 }).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name)||a.ip.localeCompare(b.ip));
}
module.exports={classify,addresses};
