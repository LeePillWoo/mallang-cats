// Ubongo-rule clips and pictures from real Chrome (start the server first: PORT=8791 node serve.cjs; needs ffmpeg on PATH):
//   node scripts/film-flip.cjs <scene> [baseUrl] [outDir=screenshots/ubongo]
//   flip    desktop: mouse carry + F, right-click and R in the hand, the flip button, keyboard only — then the rug finished
//   phone   two hands on a phone: one finger holds, the other taps (turn), slides sideways or up-down (flip), taps the flip button
//   list    the stage list (tier tabs), desktop and phone      sheet    every rug with one way to fill it, by tier, on one page (scripts/sheets.js)
//   shapes  every hand-drawn rug, room by room                   chart    how hard each tier measures (scripts/sheets.js)
// The whole page is filmed (screencast), with a caption for each key or click and a dot under each finger.
const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const [scene='flip',base='http://127.0.0.1:8791',out=path.join(__dirname,'..','screenshots','ubongo')]=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms));fs.mkdirSync(out,{recursive:true});
const phone=scene==='phone',[W,H,D]=phone?[412,880,2]:[1280,860,1];
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9246','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-flip-')),`--window-size=${W},${H}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
const OVERLAY=`(()=>{const css='.tdot{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:#fff7;border:3px solid #e8563f;pointer-events:none;z-index:99}.ktoast{position:fixed;left:50%;top:${phone?96:84}px;transform:translateX(-50%);padding:9px 20px;border-radius:18px;background:#3b2430e0;color:#fff;font:700 ${phone?17:20}px "Malgun Gothic",sans-serif;white-space:nowrap;pointer-events:none;z-index:99}';
 addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=css;document.head.append(s);});const dots=new Map();
 addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;const d=document.createElement('div');d.className='tdot';d.style.left=e.clientX+'px';d.style.top=e.clientY+'px';document.body.append(d);dots.set(e.pointerId,d);},true);
 addEventListener('pointermove',e=>{const d=dots.get(e.pointerId);if(d){d.style.left=e.clientX+'px';d.style.top=e.clientY+'px';}},true);
 for(const t of ['pointerup','pointercancel'])addEventListener(t,e=>{dots.get(e.pointerId)?.remove();dots.delete(e.pointerId);},true);
 let k;window.toast=t=>{document.querySelector('.ktoast')?.remove();const d=document.createElement('div');d.className='ktoast';d.textContent=t;document.body.append(d);clearTimeout(k);k=setTimeout(()=>d.remove(),1600);};})();`;
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9246/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];let frames=null;
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}
  else if(m.method==='Page.screencastFrame'){frames?.push([m.params.metadata.timestamp,m.params.data]);send('Page.screencastFrameAck',{sessionId:m.params.sessionId});}
  else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:OVERLAY});
 await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:D,mobile:phone});if(phone)await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 const open=async q=>{await send('Page.navigate',{url:base+'/'+q});for(let i=0;i<150;i++){if(await ev('window.game?.ready===true').catch(()=>false))break;await delay(100);}await delay(1200);};
 const shot=async(name,full)=>{const o={format:'png'};if(full){const h=await ev('document.documentElement.scrollHeight');o.clip={x:0,y:0,width:W,height:h,scale:1};o.captureBeyondViewport=true;}fs.writeFileSync(path.join(out,name),Buffer.from((await send('Page.captureScreenshot',o)).data,'base64'));};
 const film=async()=>{frames=[];await send('Page.startScreencast',{format:'jpeg',quality:88,everyNthFrame:1});};
 const save=async(name,cols=5,rows=4)=>{await delay(400);await send('Page.stopScreencast');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flip-frames-')),list=[];
  frames.forEach(([t,d],i)=>{const f=path.join(dir,`f${String(i).padStart(5,'0')}.jpg`);fs.writeFileSync(f,Buffer.from(d,'base64'));list.push(`file '${f.replace(/\\/g,'/')}'`,`duration ${Math.max(.01,((frames[i+1]?.[0]??t+.04)-t)).toFixed(4)}`);});
  fs.writeFileSync(path.join(dir,'list.txt'),list.join('\n'));const fps=frames.length/Math.max(1,frames.at(-1)[0]-frames[0][0]);
  execFileSync('ffmpeg',['-y','-loglevel','error','-f','concat','-safe','0','-i',path.join(dir,'list.txt'),'-vf','fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-crf','23',path.join(out,name+'.mp4')]);
  execFileSync('ffmpeg',['-y','-loglevel','error','-i',path.join(out,name+'.mp4'),'-vf',`fps=${(cols*rows/((frames.at(-1)[0]-frames[0][0])||1)).toFixed(3)},scale=${phone?240:420}:-1,tile=${cols}x${rows}`,'-frames:v','1',path.join(out,name+'-frames.png')]);
  console.log(name,frames.length,'frames',fps.toFixed(1),'fps');frames=null;};
 const key=async(k,code,shift)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code,modifiers:shift?8:0});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,modifiers:shift?8:0});};
 const mouse=(type,[x,y],button='left',buttons)=>send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'&&!buttons?'none':button,buttons:buttons??(type==='mouseReleased'?0:1),clickCount:1});
 const glide=async(a,b,n=18,ms=28)=>{for(let k=1;k<=n;k++){await mouse('mouseMoved',[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],'left',1);await delay(ms);}};
 const btn=sel=>ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()`);
 const grip=i=>ev(`(()=>{const c=game.cats[${i}],p=game.project(${i},c.A[10],.3,c.A[11]);return[p.x,p.y]})()`);
 const toast=t=>ev(`toast(${JSON.stringify(t)})`);
 // the way round one filling wants a cat: flip first if needed (left to right, which turns it back), then quarter turns
 const plan=i=>ev(`(()=>{const c=game.cats[${i}],t=game.targets()[${i}];let m=c.m,k=c.turns;const flip=m!==t.m;if(flip){m=1-m;k=(4-k)%4;}return{flip,turns:(t.k-k+4)%4,x:Math.min(...t.cells.map(v=>v[0])),z:Math.min(...t.cells.map(v=>v[1]))}})()`);
 const spot=(x,z)=>ev(`(()=>{const o=game.origin,d=game.drag.offset,p=game.world(o.x+${x}+d.x,.55,o.z+${z}+d.z);return[p.x,p.y]})()`);
 const byKeys=async(i,label)=>{await toast(label);await (async()=>{const b=await btn(`#cat-buttons button:nth-child(${i+1})`);await mouse('mouseMoved',b);await mouse('mousePressed',b);await mouse('mouseReleased',b);})();await delay(500);
  await key(' ','Space');await delay(400);const p=await plan(i);if(p.flip){await toast('F — 뒤집기');await key('f','KeyF');await delay(700);}for(let k=0;k<p.turns;k++){await toast('R — 돌리기');await key('r','KeyR');await delay(500);}
  for(let k=0;k<p.x;k++){await key('ArrowRight','ArrowRight');await delay(180);}for(let k=0;k<p.z;k++){await key('ArrowDown','ArrowDown');await delay(180);}await delay(300);await key(' ','Space');await delay(900);};
 const STAGE='?stage=14'; // 살구 (3D, L4) with 토리 S4, 자두 L3 and 다리 N5 as cushions: all four change when flipped
 if(scene==='flip'){await open(STAGE);await film();await delay(800);
  const a=await grip(0);await toast('마우스로 살구를 쏙');await mouse('mouseMoved',a);await mouse('mousePressed',a);await delay(500);const up=[a[0]+60,a[1]-90];await glide(a,up,12);await delay(700);
  await toast('F — 뒤집기');await key('f','KeyF');await delay(1100);await toast('오른쪽 클릭 — 뒤집기');await mouse('mousePressed',up,'right',3);await mouse('mouseReleased',up,'right',1);await delay(1100);
  await toast('R — 돌리기');await key('r','KeyR');await delay(1000);
  const p=await plan(0);if(p.flip){await toast('F — 뒤집기');await key('f','KeyF');await delay(800);}for(let k=0;k<p.turns;k++){await toast('R — 돌리기');await key('r','KeyR');await delay(600);}
  const to=await spot(p.x,p.z);await glide(up,to,22);await delay(500);await mouse('mouseReleased',to);await delay(1300);
  await toast('토리를 고르고 뒤집기 버튼');const tb=await btn('#cat-buttons button:nth-child(2)');await mouse('mouseMoved',tb);await mouse('mousePressed',tb);await mouse('mouseReleased',tb);await delay(500);
  const fb=await btn('#flip');await mouse('mouseMoved',fb);await mouse('mousePressed',fb);await mouse('mouseReleased',fb);await delay(1300);
  await byKeys(3,'키보드: 다리 → Space → F/R → 방향키 → Space');await byKeys(1,'키보드: 토리');await byKeys(2,'키보드: 자두');await delay(1800);await save('flip-desktop');}
 else if(scene==='phone'){await open(STAGE);await film();await delay(800);
  const tp=(type,pts)=>send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id}))});const a=await grip(0);let f=[a[0],a[1],0];
  await toast('한 손가락으로 살구를 들고');await tp('touchStart',[f]);await delay(400);for(let k=1;k<=4;k++){f=[a[0],a[1]-k*6,0];await tp('touchMove',[f]);await delay(40);}const mid=await ev(`(()=>{const o=game.origin,d=game.drag.offset,p=game.world(d.x-1,.55,d.z-1);return[p.x,p.y]})()`);for(let k=1;k<=14;k++){f=[f[0]+(mid[0]-f[0])*k/14,f[1]+(mid[1]-f[1])*k/14,0];await tp('touchMove',[f]);await delay(40);}await delay(700);
  const tap=async(q,label)=>{await toast(label);await delay(300);await tp('touchStart',[f,[q[0],q[1],1]]);await delay(120);await tp('touchEnd',[[q[0],q[1],1]]);await delay(1000);};
  const slide=async(q,dx,dy,label)=>{await toast(label);await delay(300);await tp('touchStart',[f,[q[0],q[1],1]]);for(let k=1;k<=8;k++){await tp('touchMove',[f,[q[0]+dx*k/8,q[1]+dy*k/8,1]]);await delay(30);}await tp('touchEnd',[[q[0]+dx,q[1]+dy,1]]);await delay(1000);};
  await tap([330,640],'다른 손가락 톡 — 돌리기');await slide([70,660],110,0,'옆으로 쓱 — 좌우 뒤집기');await slide([360,560],0,120,'위아래로 쓱 — 위아래 뒤집기');
  const fb=await btn('#flip');await tap(fb,'뒤집기 버튼 톡 — 뒤집기');
  const p=await plan(0);if(p.flip)await slide([70,660],110,0,'옆으로 쓱 — 좌우 뒤집기');for(let k=0;k<p.turns;k++)await tap([330,640],'톡 — 돌리기');
  const to=await spot(p.x,p.z);for(let k=1;k<=14;k++){f=[f[0]+(to[0]-f[0])*k/14,f[1]+(to[1]-f[1])*k/14,0];await tp('touchMove',[f]);await delay(40);}await delay(400);await toast('놓으면 철퍼덕');await tp('touchEnd',[[f[0],f[1],0]]);await delay(2200);
  await save('flip-phone',5,3);}
 else if(scene==='list'){await open('?order=list&stage=12');await ev(`for(const k of [0,1,2,3,4,5,8,9,16,17,30,31,60,85]){game.load(k);game.solve();}game.load(11);game.openStages();1`);await delay(700);await shot('stage-list-desktop.png');
  await ev(`document.querySelector('#tier-tabs [data-tier="3"]').click();1`);await delay(400);await shot('stage-list-veryhard.png');
  await ev(`document.querySelector('#tier-tabs [data-tier="1"]').click();document.querySelector('#room-filter [data-room=moon]').click();1`);await delay(400);await shot('stage-list-moon.png');
  await send('Emulation.setDeviceMetricsOverride',{width:412,height:880,deviceScaleFactor:2,mobile:true});await ev(`document.querySelector('#room-filter [data-room=all]').click();document.querySelector('#tier-tabs [data-tier="0"]').click();1`);await delay(600);await shot('stage-list-phone.png');
  await ev(`document.querySelector('#tier-tabs [data-tier="3"]').click();1`);await delay(400);await shot('stage-list-phone-veryhard.png');}
 else if(['sheet','shapes','chart'].includes(scene)){await open('?stage=1');await ev(`import('./scripts/sheets.js').then(m=>{m[${JSON.stringify({sheet:'levelsSheet',shapes:'shapesSheet',chart:'chartSheet'}[scene])}]();return 1})`);
  await delay(500);await shot({sheet:`levels-${await ev('document.querySelectorAll(".r").length')}.png`,shapes:'silhouettes.png',chart:'hardness-by-tier.png'}[scene],true);}
 console.log(JSON.stringify({scene,errors:errors.slice(0,6)}));await send('Browser.close');})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
