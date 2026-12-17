function reply(res,code,data){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let size=0,parts=[];for await(const c of req){size+=c.length;if(size>262144)throw Error('Command too large');parts.push(c);}return JSON.parse(Buffer.concat(parts));}

module.exports={reply,body};
