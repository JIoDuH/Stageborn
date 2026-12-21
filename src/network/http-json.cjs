function reply(res,code,data){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let size=0,parts=[];for await(const c of req){size+=c.length;if(size>262144)throw Error('Command too large');parts.push(c);}const value=JSON.parse(Buffer.concat(parts));if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Command must be a JSON object');return value;}

module.exports={reply,body};
