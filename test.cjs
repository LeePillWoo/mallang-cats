// Real installed Chrome, CDP input and screenshots. Start node serve.cjs first.
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9238',`--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(),'mallang-3d-'))}`,'--window-size=1440,1240','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
(async()=>{
 let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9238/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(m.params.entry);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Log.enable');await send('Page.navigate',{url:(process.env.TEST_URL||'http://127.0.0.1:8766')+'/?order=01234'}); // pin cat-to-shape so the checks are repeatable
 for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}assert(await ev('game.ready'),'models ready');
 const mouse=(type,p)=>send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 const key=async(key,code=key)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code});};
 const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'screenshots',name),Buffer.from(r.data,'base64'));};
 await ev(`window.audioStarts=0;const start=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){audioStarts++;return start.apply(this,a)};`);
 await delay(600);await shot('01-3d-room.png');
 // Measure rendered world-space sole/belly gaps, including articulation and springs.
 const contact=()=>ev(`game.cats.map(c=>({id:c.id,placed:c.placed,parts:c.meshes.filter(m=>/^(jelly_body|tail)/.test(m.mesh.name)).map(m=>({name:m.mesh.name,gap:Math.min(...m.mesh.geometry.attributes.position.array.filter((_,i)=>i%3===1))+c.root.position.y-game.support(c)}))}))`);
 const assertContact=rows=>{for(const c of rows)for(const p of c.parts)assert(p.gap>=-.001&&p.gap<.055,JSON.stringify({cat:c.id,...p}));};
 const floorContact=await contact();assertContact(floorContact);
 await ev('game.viewLow()');await delay(100);await shot('06-floor-contact-low.png');await ev('game.viewLow(false)');
 const motion=await ev(`game.cats.map(c=>['eye','paw','tail'].map(n=>Array.from(c.meshes.find(m=>m.mesh.name.startsWith(n)).mesh.geometry.attributes.position.array)))`);
 await mouse('mouseMoved',{x:1200,y:400});await delay(350);
 const middle=await ev(`game.cats.map(c=>['eye','paw','tail'].map(n=>Array.from(c.meshes.find(m=>m.mesh.name.startsWith(n)).mesh.geometry.attributes.position.array)))`);
 await delay(350);
 const moved=await ev(`game.cats.map(c=>['eye','paw','tail'].map(n=>Array.from(c.meshes.find(m=>m.mesh.name.startsWith(n)).mesh.geometry.attributes.position.array)))`);
 for(let i=0;i<5;i++)for(let j=0;j<3;j++)assert([middle,moved].some(sample=>sample[i][j].some((v,k)=>Math.abs(v-motion[i][j][k])>.005)),`cat ${i} articulated part ${j}`);
 const close=await ev('game.project(0,.5,.6,1.3)');
 const detail=await send('Page.captureScreenshot',{format:'png',clip:{x:close.x-90,y:close.y-150,width:220,height:340,scale:2}});
 fs.writeFileSync(path.join(__dirname,'screenshots','05-cat-close.png'),Buffer.from(detail.data,'base64'));
 await ev(`window.recording=new Promise(resolve=>{const chunks=[],r=new MediaRecorder(document.querySelector('canvas').captureStream(24),{mimeType:'video/webm'});r.ondataavailable=e=>chunks.push(e.data);r.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));};r.start();setTimeout(()=>r.stop(),8500);});true;`);
 await mouse('mouseMoved',{x:220,y:350});await delay(600);await mouse('mouseMoved',{x:1100,y:650});await delay(600);
 const p=await ev('game.project(0,.5,.86,1.45)');await mouse('mousePressed',p);assert.equal(await ev('game.drag?.c.id'),0,'raycast selection');await delay(400);
 const pressed=await ev('Math.min(...game.cats[0].meshes.find(m=>m.mesh.name==="jelly_body").d.filter((_,i)=>i%3===1))');assert(pressed<-.15,'local vertex indentation');await shot('02-3d-press.png');
 await mouse('mouseMoved',{x:p.x-70,y:p.y-60});await delay(500);assert(await ev('game.drag.moved'),'lift input');
 const sag=await ev('Math.min(...game.cats[0].meshes.find(m=>m.mesh.name==="jelly_body").d.filter((_,i)=>i%3===1))');assert(sag<-.3,'gravity sag');await shot('03-3d-lift.png');await mouse('mouseReleased',{x:p.x-70,y:p.y-60});await delay(800);
 fs.writeFileSync(path.join(__dirname,'screenshots','jelly-motion.webm'),Buffer.from(await ev('window.recording'),'base64'));
 // Drop through a real pointer movement, preserving the exact grab offset on the ground plane.
 const p2=await ev('game.project(0,.5,.86,1.45)');await mouse('mousePressed',p2);
 const dest=await ev('game.world(game.origin.x+game.drag.offset.x,.55,game.origin.z+game.drag.offset.z)');
 await mouse('mouseMoved',dest);await mouse('mouseReleased',dest);assert.equal(await ev('game.cats[0].placed'),true,'mouse drop');
 await delay(100);
 const landing=await ev('Math.max(...game.cats[0].meshes.find(m=>m.mesh.name==="jelly_body").d.map(Math.abs))');assert(landing>.03,'landing still wobbles');
 await delay(2300);const boardContact=(await contact()).filter(c=>c.placed);assertContact(boardContact);
 await ev('game.viewLow()');await delay(100);await shot('07-board-contact-low.png');await ev('game.viewLow(false)');
 await ev('document.querySelector("#reset").click()');
 assert(await ev('audioStarts>0'),'synth sound');const before=await ev('audioStarts');await ev('document.querySelector("#sound").click()');await ev('game.select(game.cats[0]);game.turn()');assert.equal(await ev('audioStarts'),before,'mute');await ev('document.querySelector("#sound").click();document.querySelector("#reset").click()');
 // Real keyboard interactions solve each level and check invalid placement.
 const choose=async i=>{const p=await ev(`(()=>{const r=document.querySelectorAll('#cat-buttons button')[${i}].getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await mouse('mousePressed',p);await mouse('mouseReleased',p);};
 await choose(0);await key(' ','Space');await key('ArrowLeft');await key(' ','Space');assert.equal(await ev('game.cats[0].placed'),false,'outside rejected');
 for(let n=0;n<4;n++){
  const targets=await ev('game.solution(game.level)');
  for(let i=0;i<5;i++){
   await choose(i);const minX=Math.min(...targets[i].map(v=>v[0])),minZ=Math.min(...targets[i].map(v=>v[1]));const target=targets[i].map(([x,z])=>[x-minX,z-minZ].join(',')).sort().join(';');
   await key(' ','Space');for(let j=0;j<4;j++){if(await ev(`game.cats[${i}].cells.map(v=>v.join(',')).sort().join(';')`)===target)break;await key('r','KeyR');}
   for(let j=0;j<minX;j++)await key('ArrowRight');for(let j=0;j<minZ;j++)await key('ArrowDown');await key(' ','Space');assert.equal(await ev(`game.cats[${i}].placed`),true,`level ${n} cat ${i}`);
   if(i===0){await choose(1);await key(' ','Space');if(n===0)assert(await ev('game.cats[0].annoy>0&&game.cats[0].expression.annoyed>0'),'napping cat complains when sat on');await key(' ','Space');assert.equal(await ev('game.cats[1].placed'),false,'overlap rejected');}
  }
  assert.equal(await ev('document.querySelector("#count").textContent'),'20 / 20');if(n===0){await delay(400);await shot('04-3d-clear.png');}if(n<3)await ev('document.querySelector("#next").click()');
 }
 await delay(2300);const allPlacedContact=await contact();assertContact(allPlacedContact);
 assert.equal(errors.length,0,JSON.stringify(errors));console.log(JSON.stringify({levelsCleared:4,pressed,sag,landing,floorContact,boardContact,allPlacedContact,errors,chrome:await ev('navigator.userAgent')},null,2));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
