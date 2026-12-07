// Close-up motion clips from real Chrome, plus a contact sheet of frames to check each one frame by frame.
//   node scripts/film.cjs <scene> [baseUrl] [outDir]     scenes: pick | held | overlap | idle | home | carry | rooms | phone | tablet
// Start the server first (PORT=8791 node serve.cjs). Needs ffmpeg on PATH for the .mp4 and the sheet.
const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const [scene='pick',base='http://127.0.0.1:8791',out=path.join(__dirname,'..','screenshots')]=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms));
const DEV={phone:[412,880,1],tablet:[1180,820,1]}[scene],[W,H]=DEV||[1280,860];
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=9245','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-film-')),`--window-size=${W},${H}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9245/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval failed');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:DEV?2:1,mobile:!!DEV});if(DEV)await send('Emulation.setTouchEmulationEnabled',{enabled:true});
 const open=async q=>{await send('Page.navigate',{url:base+'/?'+q});for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}await ev("document.querySelector('.scene-label').style.visibility='hidden';document.head.insertAdjacentHTML('beforeend','<style>#celebration{display:none!important}</style>');1");};
 const shot=async name=>fs.writeFileSync(path.join(out,name),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 const touch=(type,pts)=>send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 const rec=()=>ev("window.rec=new Promise(res=>{const ch=[],r=new MediaRecorder(document.querySelector('canvas').captureStream(30),{mimeType:'video/webm',videoBitsPerSecond:8e6});r.ondataavailable=e=>ch.push(e.data);r.onstop=()=>{const f=new FileReader();f.onload=()=>res(f.result.split(',')[1]);f.readAsDataURL(new Blob(ch,{type:'video/webm'}));};r.start();window.stopRec=()=>r.stop();});1");
 const save=async(name,cols=6,rows=4,fps=3)=>{await ev('stopRec();1');const webm=path.join(os.tmpdir(),name+'.webm');fs.writeFileSync(webm,Buffer.from(await ev('window.rec'),'base64'));
  try{execFileSync('ffmpeg',['-y','-loglevel','error','-i',webm,'-c:v','libx264','-pix_fmt','yuv420p','-crf','22','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2',path.join(out,name+'.mp4')]);
   execFileSync('ffmpeg',['-y','-loglevel','error','-i',webm,'-vf',`fps=${fps},scale=${cols>4?400:640}:-1,tile=${cols}x${rows}`,'-frames:v','1',path.join(out,name+'-frames.png')]);}catch(e){console.log('ffmpeg:',e.message);}};
 // where a cat sits right now, as canvas pixels (for real pointer input)
 const at=i=>ev(`(()=>{const c=game.cats[${i}],w=Math.max(...c.cells.map(v=>v[0]))+1,h=Math.max(...c.cells.map(v=>v[1]))+1,[x,z]=c.cells[Math.min(1,c.cells.length-1)],p=game.project(${i},x+.5,.3,z+.5);return[p.x,p.y]})()`);
 const cell=(gx,gz)=>ev(`(()=>{const o=game.origin,p=game.world(o.x+${gx},.3,o.z+${gz});return[p.x,p.y]})()`);
 const glide=async(a,b,n=18,ms=30,down=true)=>{for(let k=1;k<=n;k++){await mouse('mouseMoved',a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n);await delay(ms);}};

 if(scene==='pick'){ // press, pick up, carry, turn, put down — twice, with different cats
  await open('order=23401&pose=01100');await ev("game.zoom(1.7,0,-.2);1");await delay(1500);await rec();await delay(600);
  for(const i of [1,3]){const a=await at(i),tg=await ev(`(()=>{const t=game.solution(0)[game.cats[${i}].shape];return[Math.min(...t.map(v=>v[0])),Math.min(...t.map(v=>v[1]))]})()`),want=await ev(`game.solution(0)[game.cats[${i}].shape].map(([x,z])=>[x-${tg[0]},z-${tg[1]}].join()).sort().join(';')`);
   await mouse('mouseMoved',...a);await delay(300);await mouse('mousePressed',...a);await delay(700);
   const off=await ev(`(()=>{const c=game.cats[${i}],p=game.world(c.root.position.x,.3,c.root.position.z);return[${a[0]}-p.x,${a[1]}-p.y]})()`),b=await cell(...tg),to=[b[0]+off[0],b[1]+off[1]];
   await glide(a,[a[0],a[1]-40],6);await delay(900);for(let k=0;k<4&&await ev(`game.cats[${i}].cells.map(v=>v.join()).sort().join(';')`)!==want;k++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'r',code:'KeyR'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'r',code:'KeyR'});await delay(450);}
   await glide([a[0],a[1]-40],to,26);await delay(700);await mouse('mouseReleased',...to);await delay(2300);}
  await save('motion-pick-drop',6,5,2.5);
 }else if(scene==='held'){ // in the hand: an L, a square and a straight one — lifted, shaken side to side, swung round, stopped
  await open('order=01423&pose=00000');
  for(const [i,name] of [[0,'L'],[1,'square'],[3,'line']]){await ev(`(()=>{const c=game.cats[${i}],p=c.root.position;game.zoom(2,p.x+(p.x<0?1.8:-.8),p.z+.9);})()`);await delay(900);await rec();await delay(300);
   const a=await ev(`(()=>{const c=game.cats[${i}],p=game.project(${i},c.A[4],.3,c.A[5]);return[p.x,p.y]})()`),b=[a[0],a[1]-40],go=async(x,y,n=5)=>{await glide([b[0],b[1]],[x,y],n,22);b[0]=x;b[1]=y;};
   await mouse('mouseMoved',...a);await mouse('mousePressed',...a);await delay(450);await glide(a,b,3,25);await delay(1100);await shot(`held-${name}.png`);
   const s=a[0]<640?1:-1;await go(b[0]+s*190,b[1]);await delay(800);await go(b[0]-s*150,b[1]+60);await delay(800);
   const c0=[...b];for(let k=1;k<=22;k++)await go(c0[0]+s*80*(1-Math.cos(k/22*6.283)),c0[1]+80*Math.sin(k/22*6.283),1);await delay(900);
   await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});await mouse('mouseReleased',...b);await delay(1500);
   await save('motion-held-'+name,6,4,3.6);}
 }else if(scene==='overlap'){ // every cat gets someone lowered onto it, then dropped on it
  await open('order=01234&pose=01010&stages=345012678');await ev("game.solve();document.querySelector('#celebration').hidden=true;game.zoom(2.2,0,-.5);1");await delay(2500);
  for(const [under,carried] of [[2,4],[1,0],[3,1],[0,3],[4,2]]){await rec();await delay(400);
   const dx=under===3?1:0; // Bam's long shape leaves a free column in its box: aim at the one he is lying in
   await ev(`(()=>{const u=game.cats[${under}].root.position;game.hold(${carried},u.x+${dx}-2.2,u.z+.3);})()`);await delay(700);
   for(let k=1;k<=10;k++){await ev(`(()=>{const u=game.cats[${under}].root.position;game.carry(u.x+${dx}-2.2+2.2*${k}/10,u.z+.3-.3*${k}/10);})()`);await delay(45);}
   await delay(2600);await ev('game.drop();1');await delay(2600);await ev('game.solve();1');await delay(900);
   await save('motion-overlap-'+['salgu','moka','huchu','bam','tori'][under],4,3,1.6);}
 }else if(scene==='rooms'){ // each theme room on its own rug, left alone for a while: the surf, the light on the water, the mobile and the lamp, the train and the balloons
  for(const [room,st] of [['beach','201345678'],['moon','801234567'],['toyshop','401235678']]){await open('order=01234&stages='+st);await delay(1500);await rec();await delay(9000);await save('room-'+room+'-motion',6,4,2.4);}
 }else if(scene==='idle'){ // nobody touches anything: breathing, blinking, yawns, tails, Zz, dust in the light
  await open('order=40312&pose=10010');await ev("game.solve();document.querySelector('#celebration').hidden=true;game.zoom(2,0,-.2);1");await mouse('mouseMoved',640,300);await delay(1500);await rec();
  for(let k=0;k<=40;k++){await mouse('mouseMoved',640+360*Math.cos(k/9),420+200*Math.sin(k/9));await delay(450);}
  await save('motion-idle',6,4,1.3);
 }else if(scene==='home'){ // turned in the air and let go off the rug: it goes home turned, its blanket follows the shape, and it is picked up again that way
  await open('order=01234&pose=01010&stages=345012678');await delay(1500);await rec();await delay(500);
  for(const [i,turns,tag] of [[3,1,'bam'],[0,2,'salgu']]){const a=await at(i),mid=await cell(2.5,1.5);await mouse('mouseMoved',...a);await mouse('mousePressed',...a);await delay(300);await glide(a,mid,20);await delay(400);
   for(let k=0;k<turns;k++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'r',code:'KeyR'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'r',code:'KeyR'});await delay(500);}
   await glide(mid,[a[0],a[1]+30],20);await delay(200);await mouse('mouseReleased',a[0],a[1]+30);await delay(1600);await shot(`home-${tag}-turned.png`);
   const b=await at(i);await mouse('mouseMoved',...b);await mouse('mousePressed',...b);await glide(b,[b[0]+10,b[1]-50],10);await delay(1100);await mouse('mouseReleased',b[0]+10,b[1]-50);await delay(1400);}
  await save('return-turned',6,4,2);
 }else if(scene==='carry'){ // 살구's yarn and 밤's book: lifted, carried over the rug, turned, let go off the rug, flown home, picked up again
  await open('order=01234&pose=01010&stages=345012678');await ev("game.put(0,4,0,0);game.put(3,0,0,1);document.querySelector('#celebration').hidden=true;game.zoom(1.35,0,.3);1");await delay(1800);
  for(const [i,tag] of [[0,'salgu'],[3,'bam']]){await rec();await delay(400);const a=await at(i),p=[a[0]+(i?140:-160),a[1]+90];
   await mouse('mouseMoved',...a);await mouse('mousePressed',...a);await delay(300);await glide(a,[a[0],a[1]-40],6);await delay(700);await glide([a[0],a[1]-40],p,22);await delay(300);
   await send('Input.dispatchKeyEvent',{type:'keyDown',key:'r',code:'KeyR'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'r',code:'KeyR'});await delay(900);await shot(`carry-${tag}-held.png`);
   const off=i?[60,p[1]]:[1220,p[1]];await glide(p,off,22);await mouse('mouseReleased',...off);await delay(1500);
   const b=await at(i);await mouse('mouseMoved',...b);await mouse('mousePressed',...b);await glide(b,[b[0],b[1]-50],10);await delay(1000);await mouse('mouseReleased',b[0],b[1]-50);await delay(1300);
   await save('carry-'+tag,6,4,2.4);}
 }else{ // phone (portrait) and tablet (landscape): the layout, then a real touch drag with a second-finger turn
  await open('order=12340&pose=10100&quality=2');await delay(1800);await shot(scene+'-01-start.png');
  const a=await at(2);await touch('touchStart',[a]);await delay(500);for(let k=1;k<=10;k++){await touch('touchMove',[[a[0]+k*6,a[1]-k*7]]);await delay(40);}
  const m=[a[0]+60,a[1]-70];await touch('touchStart',[m,[m[0]+90,m[1]+60]]);await delay(80);await touch('touchMove',[m]);await delay(700);await shot(scene+'-02-held-turned.png');
  await touch('touchEnd',[]);await delay(600);await ev("game.solve();document.querySelector('#celebration').hidden=true;1");await delay(2500);await shot(scene+'-03-solved.png');}
 console.log(JSON.stringify({scene,errors:errors.slice(0,6)}));await send('Browser.close');})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
