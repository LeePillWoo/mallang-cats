// Optional local preview. The game also opens directly from index.html.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  const files={'/':'index.html','/index.html':'index.html','/game.js':'game.js','/style.css':'style.css'};
  if(!files[name]){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8');
  fs.createReadStream(path.join(__dirname,files[name])).pipe(res);
}).listen(8765,'127.0.0.1',()=>console.log('Open http://127.0.0.1:8765 — Ctrl+C to stop'));
