// Review screenshots and a motion clip from real Chrome: node scripts/shots.cjs [url] [outDir]. Start the server first.
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const url=process.argv[2]||'http://127.0.0.1:8791/?order=01234',out=process.argv[3]||path.join(__dirname,'..','screenshots');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9241',`--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(),'mallang-shots-'))}`,'--window-size=1440,1240','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
(async()=>{
 let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9241/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(m.params.entry.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Log.enable');await send('Page.navigate',{url});
 for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}
 if(!await ev('window.game?.ready')){console.log('NOT READY',errors.slice(0,5));await send('Browser.close');return;}
 const key=async(key,code=key)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code});};
 const mouse=(type,p)=>send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 const save=(name,data)=>fs.writeFileSync(path.join(out,name),Buffer.from(data,'base64'));
 const canvasShot=async(name,scale=1)=>{const r=await ev("(()=>{const r=document.querySelector('#scene').getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height}})()");save(name,(await send('Page.captureScreenshot',{format:'png',clip:{...r,scale}})).data);};
 await mouse('mouseMoved',{x:700,y:600});await delay(1200);await canvasShot('game-01-waiting.png');
 // Solve the first board with the keyboard, exactly like a player would.
 const choose=async i=>{const p=await ev("(()=>{const r=document.querySelectorAll('#cat-buttons button')["+i+"].getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()");await mouse('mousePressed',p);await mouse('mouseReleased',p);};
 const targets=await ev('game.solution(game.level)');
 for(let i=0;i<5;i++){const sh=await ev('game.cats['+i+'].shape'),tg=targets[sh],minX=Math.min(...tg.map(v=>v[0])),minZ=Math.min(...tg.map(v=>v[1])),want=tg.map(([x,z])=>[x-minX,z-minZ].join(',')).sort().join(';');
  await choose(i);await key(' ','Space');for(let j=0;j<4;j++){if(await ev("game.cats["+i+"].cells.map(v=>v.join(',')).sort().join(';')")===want)break;await key('r','KeyR');}
  for(let j=0;j<minX;j++)await key('ArrowRight');for(let j=0;j<minZ;j++)await key('ArrowDown');await key(' ','Space');}
 await ev('document.querySelector("#celebration").hidden=true');await mouse('mouseMoved',{x:720,y:560});await delay(4500);
 await canvasShot('game-02-solved.png');
 await ev('game.zoom(2.25,0,-.6)');await delay(300);await canvasShot('game-03-solved-close.png',1.5);
 // One whole-cat and one face close-up per cat. The camera really zooms, so these are full-resolution renders.
 const names=['salgu','moka','huchu','bam','tori'];
 await ev("for(const q of ['.tip','.scene-label'])document.querySelector(q).style.visibility='hidden'");
 for(let i=0;i<5;i++)for(const face of [false,true]){
  const box=await ev("(()=>{const c=game.cats["+i+"],o=game.origin,loaf=c.shape===1,xs=c.cells.map(v=>v[0]),zs=c.cells.map(v=>v[1]),hx=o.x+c.gx+(loaf?1:c.cells[0][0]+.5),hz=o.z+c.gz+(loaf?.5:c.cells[0][1]+.5);"+
   "return "+face+"?[hx-.72,hz-.80,hx+.72,hz+.62]:[o.x+c.gx+Math.min(...xs)-.3,o.z+c.gz+Math.min(...zs)-.45,o.x+c.gx+Math.max(...xs)+1.3,o.z+c.gz+Math.max(...zs)+1.15]})()");
  const k=Math.min(1272/((box[2]-box[0])*72),700/((box[3]-box[1])*72))*.92;
  await ev('game.zoom('+k+','+(box[0]+box[2])/2+','+((box[1]+box[3])/2-.6)+')');await delay(350);
  const r=await ev('(()=>{const a=game.world('+box[0]+',.3,'+box[1]+'),b=game.world('+box[2]+',.3,'+box[3]+');return{x:a.x,y:a.y,width:b.x-a.x,height:b.y-a.y}})()');
  save('cat-'+names[i]+'-'+(face?'face':'body')+'.png',(await send('Page.captureScreenshot',{format:'png',clip:{...r,scale:1}})).data);}
 // Motion clip: eyes follow the cursor, then Moka is carried over her neighbours (they complain) and dropped back.
 await ev('game.zoom(2.25,0,-.6)');
 await ev("window.recording=new Promise(resolve=>{const chunks=[],r=new MediaRecorder(document.querySelector('canvas').captureStream(30),{mimeType:'video/webm',videoBitsPerSecond:6e6});r.ondataavailable=e=>chunks.push(e.data);r.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));};r.start();setTimeout(()=>r.stop(),12500);});true;");
 for(let j=0;j<=24;j++){await mouse('mouseMoved',{x:720+420*Math.cos(j/4),y:520+230*Math.sin(j/4)});await delay(110);}
 await choose(1);await key(' ','Space');await delay(1900);await key('ArrowRight');await delay(500);await key('ArrowRight');await key('ArrowRight');await delay(1900);await key('ArrowLeft');await key('ArrowLeft');await delay(400);await key(' ','Space');await delay(2600);
 const annoyed=await ev('game.cats.map(c=>c.annoy!==undefined)');
 save('cats-motion.webm',await ev('window.recording'));
 await ev('game.zoom(1,0,0)');await ev("for(const q of ['.tip','.scene-label'])document.querySelector(q).style.visibility=''");
 console.log(JSON.stringify({errors:errors.slice(0,8),placed:await ev('game.cats.map(c=>c.placed)'),annoyed,status:await ev('document.querySelector("#status").textContent')}));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
