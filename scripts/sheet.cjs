// Every cat in every shape and both poses, close up: one sheet waiting, one sheet held. For checking necks, clothes and the held shape by eye.
//   node scripts/sheet.cjs <outDir> [baseUrl] [onlyThisCat]      (start the server first; needs ffmpeg)
const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const [out,base='http://127.0.0.1:8791',only]=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms));fs.mkdirSync(out,{recursive:true});
const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9247','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-sheet-')),'--window-size=1440,1000','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9247/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval failed');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 const r=await (async()=>{await send('Page.navigate',{url:base+'/?order=01234'});for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}return ev("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()");})();
 const shot=async name=>fs.writeFileSync(path.join(out,name),Buffer.from((await send('Page.captureScreenshot',{format:'png',clip:{x:r[0]-250,y:r[1]-290,width:500,height:580,scale:.8}})).data,'base64'));
 const names=['salgu','moka','huchu','bam','tori'];let n=0;
 for(let pose=0;pose<2;pose++)for(let sh=0;sh<5;sh++){const order=[0,1,2,3,4].map(i=>(i+sh)%5).join('');
  await send('Page.navigate',{url:base+`/?order=${order}&pose=${String(pose).repeat(5)}`});for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}
  await ev("document.querySelector('.scene-label').style.visibility='hidden';1");await delay(1200);
  for(let i=0;i<5;i++){const shape=(i+sh)%5;if(only&&names[i]!==only)continue;
   await ev(`(()=>{const c=game.cats[${i}],p=c.root.position,w=Math.max(...c.cells.map(v=>v[0]))+1,h=Math.max(...c.cells.map(v=>v[1]))+1;game.zoom(1.6,p.x+w/2,p.z+h/2-.1);})()`);await delay(300);
   await shot(`wait-p${pose}-s${shape}-${names[i]}.png`);
   await ev(`(()=>{const c=game.cats[${i}],p=c.root.position;game.hold(${i},p.x,p.z+.6);})()`);await delay(1600);
   await shot(`held-p${pose}-s${shape}-${names[i]}.png`);
   await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});await delay(900);n++;}}
 console.log(JSON.stringify({n,errors:errors.slice(0,6)}));await send('Browser.close');
 const NL=String.fromCharCode(10),Q=String.fromCharCode(39);
 for(const k of ['wait','held'])for(let pose=0;pose<2;pose++){const files=fs.readdirSync(out).filter(f=>f.startsWith(k+'-p'+pose+'-')).sort();const list=path.join(out,k+pose+'.txt');fs.writeFileSync(list,files.map(f=>'file '+Q+path.join(out,f).split(path.sep).join('/')+Q+NL+'duration 1').join(NL));
  execFileSync('ffmpeg',['-y','-loglevel','error','-f','concat','-safe','0','-i',list,'-vf',only?'tile=5x1':'tile=5x5','-frames:v','1',path.join(out,'sheet-'+k+'-p'+pose+'.png')]);}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
