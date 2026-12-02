// 후추 close up against her sheet: three faces (plain, startled, sleepy), the straight and the L pose lying and held.
//   node scripts/huchu.cjs <outDir> [baseUrl]      (start the server first; needs ffmpeg)
const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const [out,base='http://127.0.0.1:8791']=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms));fs.mkdirSync(out,{recursive:true});
const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9249','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-huchu-')),'--window-size=1440,1000','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9249/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval failed');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 let r;const open=async order=>{await send('Page.navigate',{url:base+`/?order=${order}&pose=00000`});for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}
  await ev("document.querySelector('.scene-label').style.visibility='hidden';1");r=await ev("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()");};
 const shot=async(name,w=420,h=640)=>fs.writeFileSync(path.join(out,name+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',clip:{x:r[0]-w/2,y:r[1]-h/2,width:w,height:h,scale:1}})).data,'base64'));
 // mood: pin her awake, startled or asleep for the picture
 const mood=m=>ev(`(()=>{const c=game.cats[2];clearInterval(window.__m);window.__m=setInterval(()=>{c.blinkAt=c.t+9;c.yawnAt=c.t+99;c.next=c.t+99;${m==='sleepy'?'c.alert=0;c.asleep=true;c.sleep=1;':'c.alert=c.t+9;c.asleep=false;c.sleep=0;'}${m==='startled'?'c.startle=1;':''}},30);})()`);
 const zoom=(k,dz=0)=>ev(`(()=>{const c=game.cats[2],p=c.root.position,w=Math.max(...c.cells.map(v=>v[0]))+1,h=Math.max(...c.cells.map(v=>v[1]))+1;game.zoom(${k},p.x+w/2,p.z+h/2+${dz});})()`);
 for(const [shape,order] of [['line','01234'],['L','12034']]){await open(order);
  if(shape==='line')for(const m of ['plain','startled','sleepy']){await mood(m);await zoom(3.6,-1.45);await delay(900);await shot("face-"+m,560,460);}
  await mood('plain');await zoom(2.1);await delay(900);await shot('lie-'+shape,shape==='L'?560:420);
  await ev("(()=>{const c=game.cats[2],p=c.root.position;clearInterval(window.__m);game.hold(2,p.x,p.z+.6);})()");await delay(1800);await shot('held-'+shape,shape==='L'?560:420);}
 console.log(JSON.stringify({errors:errors.slice(0,6)}));await send('Browser.close');
 const f=n=>path.join(out,n+'.png');
 execFileSync('ffmpeg',['-y','-loglevel','error','-i',f('face-plain'),'-i',f('face-startled'),'-i',f('face-sleepy'),'-filter_complex','hstack=inputs=3',f('faces')]);
 execFileSync('ffmpeg',['-y','-loglevel','error','-i',f('lie-line'),'-i',f('held-line'),'-i',f('lie-L'),'-i',f('held-L'),'-filter_complex','hstack=inputs=4',f('bodies')]);
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
