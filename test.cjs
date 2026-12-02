// Real installed Chrome driven with real mouse and keyboard input. Start the server first:
//   PORT=8791 node serve.cjs      then      TEST_URL=http://127.0.0.1:8791 node test.cjs
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9238',`--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(),'mallang-test-'))}`,'--window-size=1440,1240','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
(async()=>{
 let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9238/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:(process.env.TEST_URL||'http://127.0.0.1:8791')+'/?order=01234&pose=01010'}); // pin who naps where, and how, so the checks are repeatable
 for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}assert(await ev('game.ready'),'models ready');
 const mouse=(type,p)=>send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 const key=async(key,code=key)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code});};
 await ev(`window.audioStarts=0;const start=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){audioStarts++;return start.apply(this,a)};
  // every soft mesh of every cat: [lowest point above what it lies on, any vertex not a number]
  window.bodies=()=>game.cats.map(c=>{let low=9,bad=0;for(const m of [...c.skins,c.tail]){const a=m.mesh.geometry.attributes.position.array;for(let i=0;i<a.length;i++){if(!isFinite(a[i]))bad++;else if(i%3===1&&a[i]<low)low=a[i];}}return{id:c.id,low:low-c.fl,held:c.held,bad};});
  window.sample=i=>Array.from(game.cats[i].skins[0].mesh.geometry.attributes.position.array.slice(0,600)).concat(Array.from(game.cats[i].tail.mesh.geometry.attributes.position.array.slice(-300)));1`);
 const sound=rows=>{for(const r of rows){assert.equal(r.bad,0,'no broken vertices: cat '+r.id);assert(r.low>=0&&(r.held||r.low<.06),'lies on its surface, never through it: '+JSON.stringify(r));}};
 await delay(800);sound(await ev('bodies()'));
 // Nobody is touching anything: every cat still breathes and its tail still moves.
 const a0=await ev('[0,1,2,3,4].map(sample)');await delay(800);const a1=await ev('[0,1,2,3,4].map(sample)');await delay(800);const a2=await ev('[0,1,2,3,4].map(sample)'); // two later looks, so a breath caught at its turning point still counts
 for(let i=0;i<5;i++)assert([a1,a2].some(s=>a0[i].some((v,k)=>Math.abs(v-s[i][k])>.002)),'cat '+i+' moves while idle');
 // Press with the real mouse: it squashes under the pointer. Drag: it is picked up and keeps the shape of its cells. Release over the rug: it lands and wobbles.
 const p=await ev('game.project(0,.5,.3,1.5)');await mouse('mouseMoved',p);await mouse('mousePressed',p);assert.equal(await ev('game.drag?.c.id'),0,'raycast picks the cat under the pointer');
 await delay(400);const pressed=await ev('game.cats[0].pr');assert(pressed>.5,'pressing squashes: '+pressed);const lying=await ev('game.cats[0].L');
 await mouse('mouseMoved',{x:p.x-70,y:p.y-60});await delay(700);assert(await ev('game.drag.moved&&game.cats[0].held'),'dragging picks it up');
 // In the hand every part of the spine stays over one of its own cells, and the head stays on the shoulders. Jerked sideways, the far end trails and then springs home.
 const shape='(()=>{const c=game.cats[0],d=(x,z)=>Math.min(...c.cells.map(([a,b])=>Math.hypot(Math.max(a-x,0,x-a-1),Math.max(b-z,0,z-b-1))));return{L:c.L,off:Math.max(...Array.from(c.px,(x,i)=>d(x,c.pz[i]))),neck:Math.hypot(c.A[10]-c.px[0],c.A[11]-c.pz[0])/c.HS}})()';
 const hung=await ev(shape);assert(Math.abs(hung.L-lying)<.35&&hung.off<.25&&hung.neck<.61,'picked up, it keeps the shape of its cells: '+JSON.stringify(hung));sound(await ev('bodies()'));
 const sway='(()=>{const c=game.cats[0];return Math.hypot(c.S[8]-c.G[8],c.S[9]-c.G[9])})()';await mouse('mouseMoved',{x:p.x+130,y:p.y-60});
 const slosh=await ev(`new Promise(r=>{let m=0,o=0;const iv=setInterval(()=>{m=Math.max(m,${sway});o=Math.max(o,${shape}.off)},16);setTimeout(()=>{clearInterval(iv);r({m,o})},400)})`);assert(slosh.m>.05&&slosh.o<.6,'carried, it sloshes without losing its shape: '+JSON.stringify(slosh));
 await delay(1100);const still=await ev(sway);assert(still<.02,'and snaps back when the hand stops: '+still);
 const dest=await ev('game.world(game.origin.x+game.drag.offset.x,.55,game.origin.z+game.drag.offset.z)');await mouse('mouseMoved',dest);await delay(150);
 assert.equal(await ev('game.preview'),'#58b946','a free spot is outlined in green');await mouse('mouseReleased',dest);assert.equal(await ev('game.cats[0].placed'),true,'dropped on the rug');
 const landing=await ev('new Promise(r=>{let m=0;const iv=setInterval(()=>m=Math.max(m,Math.abs(game.cats[0].sq)),16);setTimeout(()=>{clearInterval(iv);r(m)},500)})');assert(landing>.03,'landing wobbles: '+landing);await delay(1800);assert(Math.abs(await ev('game.cats[0].L')-lying)<.15,'and settles back into its lying pose');sound(await ev('bodies()'));
 await ev('document.querySelector("#reset").click()');
 assert(await ev('audioStarts>0'),'synth sound');const before=await ev('audioStarts');await ev('document.querySelector("#sound").click()');await ev('game.select(game.cats[0]);game.turn()');assert.equal(await ev('audioStarts'),before,'mute');await ev('document.querySelector("#sound").click();document.querySelector("#reset").click()');
 // Keyboard only: reject a spot off the rug, solve all four rugs, and check what happens when one cat is lowered onto another.
 const choose=async i=>{const b=await ev(`(()=>{const r=document.querySelectorAll('#cat-buttons button')[${i}].getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await mouse('mousePressed',b);await mouse('mouseReleased',b);};
 await choose(0);await key(' ','Space');await key('ArrowLeft');await key(' ','Space');assert.equal(await ev('game.cats[0].placed'),false,'outside rejected');await delay(700);
 for(let n=0;n<4;n++){
  const targets=await ev('game.solution(game.level)');
  for(let i=0;i<5;i++){
   await choose(i);const minX=Math.min(...targets[i].map(v=>v[0])),minZ=Math.min(...targets[i].map(v=>v[1]));const target=targets[i].map(([x,z])=>[x-minX,z-minZ].join(',')).sort().join(';');
   await key(' ','Space');for(let j=0;j<4;j++){if(await ev(`game.cats[${i}].cells.map(v=>v.join(',')).sort().join(';')`)===target)break;await key('r','KeyR');}
   for(let j=0;j<minX;j++)await key('ArrowRight');for(let j=0;j<minZ;j++)await key('ArrowDown');await key(' ','Space');assert.equal(await ev(`game.cats[${i}].placed`),true,`rug ${n} cat ${i}`);
   if(i===0){await choose(1);await key(' ','Space');await delay(350);
    if(n===0){assert.equal(await ev('game.preview'),'#e77b6c','a taken spot is outlined in red');assert(await ev('game.cats[0].hover===game.cats[1]&&game.cats[0].emote.visible&&game.cats[0].puff>.2'),'the cat underneath notices, puffs up and says so');
     assert(await ev('game.cats[1].over===game.cats[0]&&Math.hypot(game.drag.rx,game.drag.rz)>.5'),'the carried cat notices too and steps aside so both faces show');}
    await key(' ','Space');assert.equal(await ev('game.cats[1].placed'),false,'overlap rejected');if(n===0)assert(await ev('game.cats[0].t-game.cats[0].shove<.2&&!!game.cats[1].fly'),'it is pushed off and bounces back');await delay(700);}
  }
  assert.equal(await ev('document.querySelector("#count").textContent'),'20 / 20');await delay(600);sound(await ev('bodies()'));if(n<3)await ev('document.querySelector("#next").click()');
 }
 assert.equal(errors.length,0,JSON.stringify(errors));console.log(JSON.stringify({rugsCleared:4,pressed,lying,hung,slosh,still,landing,errors,chrome:await ev('navigator.userAgent')},null,2));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
