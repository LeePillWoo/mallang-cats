// Close-up motion clips from real Chrome, plus a contact sheet of frames to check each one frame by frame.
//   node scripts/film.cjs <scene> [rug] [baseUrl] [outDir]     scenes: play | held | overlap | idle | wait (each on rug number [rug], 1..25) | twelve, life (all twelve cats, outside the game)
//                                                               flip <ids> (those cats rolled over, outside the game; one id = a close-up with every frame on the sheet) | shiver <ids> (asleep, each shuddering in turn) | gflip [rug] (rolled over in the game)
// Start the server first (PORT=8791 node serve.cjs). Needs ffmpeg on PATH for the .mp4 and the sheet.
const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const [scene='play',arg='9',base='http://127.0.0.1:8791',out=path.join(__dirname,'..','screenshots','cats12')]=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms));
const DEV=null,[W,H]=scene==='twelve'?[1600,1000]:[1280,860];fs.mkdirSync(out,{recursive:true});
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=9245','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-film-')),`--window-size=${W},${H}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9245/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval failed');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:DEV?2:1,mobile:!!DEV});if(DEV)await send('Emulation.setTouchEmulationEnabled',{enabled:true});
 // Sudden moves (a roll-over lasts a quarter of a second) are filmed frame by frame: MediaRecorder drops frames just when something jumps. The page's clock is stopped and stepped
 // a sixtieth of a second at a time, with a screenshot every other step — thirty exact frames a second.
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{let T=0,q=[];const real=performance.now.bind(performance),raf=requestAnimationFrame.bind(window);window.__auto=true;performance.now=()=>window.__auto?real():T;
  window.requestAnimationFrame=f=>window.__auto?raf(f):q.push(f);window.__freeze=()=>{T=real();window.__auto=false;};window.__step=ms=>{T+=ms;const r=q;q=[];for(const f of r)f(T);};})()`});
 const still=fs.mkdtempSync(path.join(os.tmpdir(),'mallang-frames-'));let shots=0;const freeze=async()=>{await ev('__freeze();1');await delay(150);};
 const steps=async n=>{for(let k=0;k<n;k++){await ev('__step(1000/60);__step(1000/60);1');fs.writeFileSync(path.join(still,`f${String(shots++).padStart(5,'0')}.jpg`),Buffer.from((await send('Page.captureScreenshot',{format:'jpeg',quality:92})).data,'base64'));}};
 const saveStill=(name,cols,rows,every=1,from=0)=>{const src=['-framerate','30','-start_number',String(from),'-i',path.join(still,'f%05d.jpg')];
  execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','30','-i',path.join(still,'f%05d.jpg'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','20','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2',path.join(out,name+'.mp4')]);
  execFileSync('ffmpeg',['-y','-loglevel','error',...src,'-vf',`select='not(mod(n\,${every}))',scale=${cols>4?400:640}:-1,tile=${cols}x${rows}`,'-frames:v','1','-fps_mode','passthrough',path.join(out,name+'-frames.png')]);};
 const open=async q=>{await send('Page.navigate',{url:base+'/?'+q});for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}await ev("document.querySelector('.scene-label').style.visibility='hidden';document.head.insertAdjacentHTML('beforeend','<style>#celebration{display:none!important}</style>');1");};
 const shot=async name=>fs.writeFileSync(path.join(out,name),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 const touch=(type,pts)=>send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 const rec=()=>ev("window.rec=new Promise(res=>{const ch=[],r=new MediaRecorder(document.querySelector('canvas').captureStream(30),{mimeType:'video/webm',videoBitsPerSecond:2e7});r.ondataavailable=e=>ch.push(e.data);r.onstop=()=>{const f=new FileReader();f.onload=()=>res(f.result.split(',')[1]);f.readAsDataURL(new Blob(ch,{type:'video/webm'}));};r.start();window.stopRec=()=>r.stop();});1");
 const save=async(name,cols=6,rows=4,fps=3)=>{await ev('stopRec();1');const webm=path.join(os.tmpdir(),name+'.webm');fs.writeFileSync(webm,Buffer.from(await ev('window.rec'),'base64'));
  try{execFileSync('ffmpeg',['-y','-loglevel','error','-i',webm,'-c:v','libx264','-pix_fmt','yuv420p','-crf','22','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2',path.join(out,name+'.mp4')]);
   execFileSync('ffmpeg',['-y','-loglevel','error','-i',webm,'-vf',`fps=${fps},scale=${cols>4?400:640}:-1,tile=${cols}x${rows}`,'-frames:v','1',path.join(out,name+'-frames.png')]);}catch(e){console.log('ffmpeg:',e.message);}};
 // where a cat sits right now, as canvas pixels (for real pointer input)
 const at=i=>ev(`(()=>{const c=game.cats[${i}],w=Math.max(...c.cells.map(v=>v[0]))+1,h=Math.max(...c.cells.map(v=>v[1]))+1,[x,z]=c.cells[Math.min(1,c.cells.length-1)],p=game.project(${i},x+.5,.3,z+.5);return[p.x,p.y]})()`);
 const cell=(gx,gz)=>ev(`(()=>{const o=game.origin,p=game.world(o.x+${gx},.3,o.z+${gz});return[p.x,p.y]})()`);
 const glide=async(a,b,n=18,ms=30,down=true)=>{for(let k=1;k<=n;k++){await mouse('mouseMoved',a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n);await delay(ms);}};

 const key=async(k,code)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code});};
 const tag=n=>`cats12-${scene}-${n}`;
 if(scene==='play'){ // real mouse: press, pick up, flip (F) and turn (R) in the hand as the rug needs, carry, put down — every cat of the rug in turn
  await open('stage='+arg);await ev("game.zoom(1.25,0,0);1");await delay(1500);await rec();await delay(600);const n=await ev('game.cats.length');
  for(let i=0;i<n;i++){const a=await at(i),t=await ev(`(()=>{const t=game.targets()[${i}];return{x:Math.min(...t.cells.map(v=>v[0])),z:Math.min(...t.cells.map(v=>v[1])),k:t.k,m:t.m}})()`);
   await mouse('mouseMoved',...a);await delay(250);await mouse('mousePressed',...a);await delay(600);
   const off=await ev(`(()=>{const c=game.cats[${i}],p=game.world(c.root.position.x,.3,c.root.position.z);return[${a[0]}-p.x,${a[1]}-p.y]})()`),b=await cell(t.x,t.z),to=[b[0]+off[0],b[1]+off[1]],up=[a[0],a[1]-40];
   await glide(a,up,6);await delay(700);if(t.m){await key('f','KeyF');await delay(650);}for(let k=0;k<t.k;k++){await key('r','KeyR');await delay(450);}
   await glide(up,to,26);await delay(600);await mouse('mouseReleased',...to);await delay(1900);}
  await delay(1200);await save(tag('s'+arg),6,5,2.2);
 }else if(scene==='held'){ // in the hand: lifted, shaken side to side, swung round, stopped — each cat of the rug
  await open('stage='+arg);await delay(1200);const n=await ev('game.cats.length');
  for(let i=0;i<n;i++){const nm=await ev(`game.cats[${i}].piece.id`);await ev(`(()=>{const c=game.cats[${i}],p=c.root.position;game.zoom(1.9,p.x+(p.x<0?1.6:-.4),p.z+1);})()`);await delay(900);await rec();await delay(300);
   const a=await at(i),b=[a[0],a[1]-40],go=async(x,y,k=5)=>{await glide([b[0],b[1]],[x,y],k,22);b[0]=x;b[1]=y;};
   await mouse('mouseMoved',...a);await mouse('mousePressed',...a);await delay(450);await glide(a,b,3,25);await delay(1100);await shot(tag(nm)+'.png');
   const s=a[0]<640?1:-1;await go(b[0]+s*190,b[1]);await delay(800);await go(b[0]-s*150,b[1]+60);await delay(800);await key('f','KeyF');await delay(900);
   const c0=[...b];for(let k=1;k<=22;k++)await go(c0[0]+s*80*(1-Math.cos(k/22*6.283)),c0[1]+80*Math.sin(k/22*6.283),1);await delay(900);
   await key('Escape','Escape');await mouse('mouseReleased',...b);await delay(1500);await save(tag(nm),6,4,3.6);}
 }else if(scene==='overlap'){ // the rug filled; then each cat in turn is lowered onto its neighbour and dropped on it
  await open('stage='+arg);await ev("game.solve();game.zoom(1.5,0,0);1");await delay(2500);const n=await ev('game.cats.length');
  for(let i=0;i<n;i++){const u=(i+1)%n,nm=await ev(`game.cats[${u}].piece.id`);await rec();await delay(400);
   const p=await ev(`(()=>{const u=game.cats[${u}],c=game.cats[${i}];return[u.root.position.x,u.root.position.z,c.root.position.x,c.root.position.z]})()`);
   await ev(`game.hold(${i},${p[2]},${p[3]});1`);await delay(600);for(let k=1;k<=12;k++){await ev(`game.carry((${p[2]})+((${p[0]})-(${p[2]}))*${k}/12,(${p[3]})+((${p[1]})-(${p[3]}))*${k}/12);1`);await delay(45);}
   await delay(2600);await ev('game.drop();1');await delay(2600);await ev('game.solve();1');await delay(900);await save(tag(nm),4,3,1.6);}
 }else if(scene==='idle'){ // nobody touches anything: breathing, blinking, yawns, tails, Zz
  await open('stage='+arg);await ev("game.solve();game.zoom(1.5,0,0);1");await mouse('mouseMoved',640,300);await delay(1500);await rec();
  for(let k=0;k<=34;k++){await mouse('mouseMoved',640+360*Math.cos(k/9),420+200*Math.sin(k/9));await delay(450);}
  await save(tag('s'+arg),6,4,1.3);
 }else if(scene==='wait'){ // nobody is picked up: the cats wait on their blankets and the pointer wanders among them — ears, whiskers, tail tips, paws asking to play, a shiver in a nap
  await open('stage='+arg);await delay(1500);await rec();
  for(let k=0;k<=44;k++){const a=await at(k/9%1*await ev('game.cats.length')|0);await mouse('mouseMoved',a[0]+40*Math.cos(k),a[1]+30*Math.sin(k));await delay(450);}
  await save(tag('s'+arg),4,4,.75);
 }else if(scene==='life'){ // outside the game, all twelve left alone for twenty seconds, some asleep, some awake: breathing, blinks, ears, whiskers, tail tips, paws, a shiver
  await send('Page.navigate',{url:base+'/scripts/catview.html?cols=6'});for(let i=0;i<200;i++){if(await ev('window.view?.ready'))break;await delay(100);}await delay(1500);await rec();await delay(20000);await save('cats12-life',4,4,.8);
 }else if(scene==='shiver'){ // a sleeping cat's shudder, frame by frame: the cats in [arg] asleep, each made to shudder in turn (nothing else fidgets meanwhile)
  const n=arg.split(',').length;await send('Page.navigate',{url:base+`/scripts/catview.html?asleep=1&cats=${arg}&cols=${n}`});for(let i=0;i<200;i++){if(await ev('window.view?.ready'))break;await delay(100);}await delay(2500);await freeze();await ev('view.cats.forEach(c=>c.actAt=c.t+99);1');await steps(6);
  for(let i=0;i<n;i++){await ev(`(()=>{const c=view.cats[${i}];c.act='shiver';c.act0=c.t;})()`);await steps(30);}saveStill('cats12-shiver',8,Math.ceil(shots/8),1);
 }else if(scene==='flip'){ // outside the game: the cats in [arg] (ids) rolled over where they lie and back, then lifted and rolled over in the hand. One id: a close-up, every frame on the sheet
  const ids=arg.split(',').map(Number),one=ids.length===1,n=ids.length;await send('Page.navigate',{url:base+`/scripts/catview.html?awake=1&cats=${arg}&cols=${Math.min(n,4)}`});for(let i=0;i<200;i++){if(await ev('window.view?.ready'))break;await delay(100);}await delay(1800);await freeze();await steps(one?2:8);
  for(let i=0;i<n;i++){await ev(`view.mirror(${i},true);1`);await steps(one?22:14);}if(!one){await steps(14);for(let i=0;i<n;i++){await ev(`view.mirror(${i},false);1`);await steps(14);}await steps(10);
   for(let i=0;i<n;i++)await ev(`view.hold(${i});1`);await steps(40);for(let i=0;i<n;i++){await ev(`view.mirror(${i},true);1`);await steps(14);}await steps(14);for(let i=0;i<n;i++)await ev(`view.drop(${i});1`);await steps(40);}
  saveStill('cats12-flip-'+arg.replace(/,/g,'-'),8,one?3:6,one?1:Math.ceil(shots/48));
 }else if(scene==='gflip'){ // in the game, frame by frame, close on the first cat of the rug: rolled over where it lies on its blanket (F, then Shift+F: top to bottom), picked up with the mouse,
  // rolled over in the hand (F), turned (R), rolled over again (now across its other side), and let go
  await open('stage='+arg);await ev("(()=>{const p=game.cats[0].root.position;game.zoom(2.1,p.x+1,p.z+1.2);})()");await delay(1500);const a=await at(0);
  await ev("document.querySelector('#cat-buttons button').click();1");await freeze();await steps(6);await key('f','KeyF');await steps(20);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'F',code:'KeyF',modifiers:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'F',code:'KeyF'});await steps(20);a.splice(0,2,...await at(0));
  await mouse('mouseMoved',...a);await mouse('mousePressed',...a);await steps(8);for(let k=1;k<=6;k++){await mouse('mouseMoved',a[0],a[1]-50*k/6);await steps(1);}await steps(14);
  await key('f','KeyF');await steps(20);await key('r','KeyR');await steps(14);await key('f','KeyF');await steps(20);await mouse('mouseReleased',a[0],a[1]-50);await steps(40);saveStill(tag('s'+arg),8,6,Math.ceil(shots/48));
 }else{ // twelve: outside the game (scripts/catview.html) — all twelve napping, each flipped onto its mirrored shape and back, all lifted, all set down
  await send('Page.navigate',{url:base+'/scripts/catview.html?cols=6'});for(let i=0;i<200;i++){if(await ev('window.view?.ready'))break;await delay(100);}await delay(1500);await rec();await delay(2500);
  for(let i=0;i<12;i++){await ev(`view.mirror(${i},true);1`);await delay(260);}await delay(1500);for(let i=0;i<12;i++){await ev(`view.mirror(${i},false);1`);await delay(260);}await delay(1200);
  for(let i=0;i<12;i++){await ev(`view.hold(${i});1`);await delay(160);}await delay(2200);for(let i=0;i<12;i++){await ev(`view.mirror(${i},true);1`);await delay(160);}await delay(1800);
  for(let i=0;i<12;i++){await ev(`view.drop(${i});1`);await delay(160);}await delay(2500);await save('cats12-twelve',6,5,2);}
 console.log(JSON.stringify({scene,arg,errors:errors.slice(0,6)}));await send('Browser.close');})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});