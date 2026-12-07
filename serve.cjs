const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
// Local by default. HOST=0.0.0.0 node serve.cjs also serves phones and tablets on the same Wi-Fi.
const root=__dirname,port=process.env.PORT||8766,host=process.env.HOST||'127.0.0.1';
http.createServer((req,res)=>{
 let name;try{name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);return res.end();}
 const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 fs.stat(file,(err,stat)=>{if(err||!stat.isFile()){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.glb':'model/gltf-binary','.png':'image/png','.mp3':'audio/mpeg'})[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');fs.createReadStream(file).pipe(res);});
}).listen(port,host,()=>{console.log('Open http://127.0.0.1:'+port);
 if(host!=='127.0.0.1')for(const list of Object.values(os.networkInterfaces()))for(const a of list)if(a.family==='IPv4'&&!a.internal)console.log('같은 와이파이의 휴대폰·태블릿: http://'+a.address+':'+port);});
