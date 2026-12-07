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
 await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:(process.env.TEST_URL||'http://127.0.0.1:8791')+'/?order=01234&pose=01010&stages=345012678'}); // pin who naps where, and how, and the rug order (the arch first: all five cats, every turn fits in its corner), so the checks are repeatable
 for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}assert(await ev('game.ready'),'models ready');
 const mouse=(type,p)=>send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 const key=async(key,code=key)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code});};
 await ev(`window.audioStarts=0;window.voices=0;for(const N of [OscillatorNode,AudioBufferSourceNode]){const start=N.prototype.start;N.prototype.start=function(...a){audioStarts++;if(this.buffer?.duration>.45&&!this.loop)voices++;return start.apply(this,a)};} // voices: the cats' recordings (the synthesised room sounds are shorter, the purr in the room loops)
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
 // Picked up again from the rug with the real mouse: lifted, it frees its cells at once; let go on other free cells, it lies there instead;
 // let go off the rug, it goes back to its own blanket turned the way it was held, and lies there that way. Then the same by finger, turned a quarter.
 const count=()=>ev('document.querySelector("#count").textContent');
 {const q=await ev('game.project(0,.5,.3,1.5)');await mouse('mouseMoved',q);await mouse('mousePressed',q);assert.equal(await ev('game.drag?.c.id'),0,'a cat on the rug can be grabbed again');
  await mouse('mouseMoved',{x:q.x+20,y:q.y-20});await delay(200);assert(await ev('!game.cats[0].placed&&game.cats[0].held')&&await count()==='0 / 20','lifted off the rug, its cells are free again');
  const to=await ev('game.world(game.origin.x+4+game.drag.offset.x,.55,game.origin.z+game.drag.offset.z)');await mouse('mouseMoved',to);await delay(150);assert.equal(await ev('game.preview'),'#58b946','other free cells are outlined in green');await mouse('mouseReleased',to);
  assert(await ev('game.cats[0].placed&&game.cats[0].gx===4&&game.cats[0].gz===0')&&await count()==='4 / 20','moved to other cells: '+await ev('JSON.stringify([game.cats[0].gx,game.cats[0].gz])'));
  assert(await ev('game.fits(game.cats[1],0,0)'),'and the cells it left are free for someone else');await delay(900);
  const r=await ev('game.project(0,.5,.3,1.5)');await mouse('mouseMoved',r);await mouse('mousePressed',r);for(let k=1;k<=10;k++){await mouse('mouseMoved',{x:r.x+(30-r.x)*k/10,y:r.y});await delay(30);}
  assert.equal(await ev('game.preview'),null,'off the rug nothing is outlined');assert.match(await ev('document.querySelector("#status").textContent'),/담요로 돌아가요/,'and it says where the cat will go');await mouse('mouseReleased',{x:30,y:r.y});
  assert(await ev('!game.cats[0].placed&&!!game.cats[0].fly')&&await count()==='0 / 20','let go off the rug, it is no longer on it');await delay(900);
  const slots0=await ev('JSON.stringify(game.cats.map(c=>game.slot(c.k)))');
  const home=k=>`(()=>{const c=game.cats[0],a=game.blanket(c),o=game.cats.filter(o=>o!==c&&!o.placed),b=game.bounds,p=c.root.position,cs=c.cells,w=Math.max(...cs.map(v=>v[0]))+1,h=Math.max(...cs.map(v=>v[1]))+1;
   return !c.fly&&!c.placed&&c.turns===${k}&&c.homeTurns===${k}&&Math.abs(c.model.rotation.y+${k}*Math.PI/2)<1e-6&&p.x>=a[0]-1e-6&&p.z>=a[1]-1e-6&&p.x+w<=a[2]+1e-6&&p.z+h<=a[3]+1e-6
    &&JSON.stringify(game.cats.map(c=>game.slot(c.k)))===${JSON.stringify(slots0)}
    &&o.every(q=>{const e=game.blanket(q);return e[0]>=a[2]||e[2]<=a[0]||e[1]>=a[3]||e[3]<=a[1]})&&a[0]>=b.x0&&a[2]<=b.x1&&a[1]>=b.z0&&a[3]<=b.z1})()`; // turned as it was, lying inside its own blanket, the blankets where they were, not overlapping, inside what the camera shows
  assert(await ev(home(0)),'and it is back on its own blanket');
  await send('Emulation.setTouchEmulationEnabled',{enabled:true});const touch=(type,pts)=>send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
  await ev('game.put(0,2,0,1)');await delay(700);const f=await ev('game.project(0,.5,.3,1.5)');await touch('touchStart',[[f.x,f.y]]);for(let k=1;k<=10;k++){await touch('touchMove',[[f.x+(30-f.x)*k/10,f.y]]);await delay(30);}await touch('touchEnd',[]);
  assert(await ev('!game.cats[0].placed&&!!game.cats[0].fly'),'by finger too');await delay(900);assert(await ev(home(1)),'home, still turned a quarter');
  {const q=await ev('game.project(0,.5,.3,1.5)');await touch('touchStart',[[q.x,q.y]]);await touch('touchMove',[[q.x+20,q.y+20]]);await delay(150);assert(await ev('game.drag?.c===game.cats[0]&&game.cats[0].turns===1'),'picked up again, it is still turned');await touch('touchEnd',[]);await delay(900);}await send('Emulation.setTouchEmulationEnabled',{enabled:false});}
 // Two cats let go off the rug one right after the other, the second turned, and a waiting cat turned on its blanket: the blankets and the
 // waiting line stay exactly where they were, and each cat lies inside its own blanket the way it was turned.
 {await ev('document.querySelector("#reset").click()');await delay(700);const before=await ev('JSON.stringify([game.cats.map(c=>game.slot(c.k)),game.cats.map(c=>game.blanket(c))])');
  await ev('game.hold(1,game.origin.x-6,game.origin.z);game.drop();game.hold(3,game.origin.x-6,game.origin.z+3);game.turn();game.drop();game.select(game.cats[2]);game.turn()');await delay(1000);
  const r=await ev(`(()=>{const w=game.cats.filter(c=>!c.placed),inside=c=>{const a=game.blanket(c),p=c.root.position,w=Math.max(...c.cells.map(v=>v[0]))+1,h=Math.max(...c.cells.map(v=>v[1]))+1;return p.x>=a[0]-1e-6&&p.z>=a[1]-1e-6&&p.x+w<=a[2]+1e-6&&p.z+h<=a[3]+1e-6};
   return{home:w.every(c=>!c.fly&&inside(c)),turned:game.cats[3].turns===1&&game.cats[2].turns===1,still:JSON.stringify([game.cats.map(c=>game.slot(c.k)),game.cats.map(c=>game.blanket(c))])===${JSON.stringify(before)}}})()`);
  assert(r.home&&r.turned&&r.still,'one after the other, both home, the turned ones turned, the blankets and the line unmoved: '+JSON.stringify(r));}
 // 모카, pushed off by being lowered onto: she squirms with short kicks, never rolling right over; every joint stays within its range of her pose.
 {await ev('document.querySelector("#reset").click()');await delay(700);await ev('game.put(1,0,0);game.hold(0,game.origin.x,game.origin.z)');await delay(300);await ev('game.drop()');
  const j=await ev(`new Promise(r=>{const c=game.cats[1];let roll=0,leg=0,moved=0;const L0=Array.from(c.A.slice(16,36));const iv=setInterval(()=>{roll=Math.max(roll,Math.abs(c.A[51]-c.S[51]),Math.abs(c.A[52]-c.S[52]));for(let i=0;i<4;i++){leg=Math.max(leg,Math.abs(c.A[16+i*5]-c.S[16+i*5]));moved=Math.max(moved,Math.abs(c.A[16+i*5]-L0[i*5]));}},16);setTimeout(()=>{clearInterval(iv);r({roll,leg,moved})},900)})`);
  assert(j.roll<=.6+1e-6&&j.roll>.1&&j.leg<=1+1e-6&&j.moved>.2,'모카 squirms and kicks, within her joints: '+JSON.stringify(j));}
 // One cat speaks at a time: two cats complaining at once take turns (or the first is faded out first), and a third right then is dropped.
 {const v=await ev(`(async()=>{const m=await import('./sound.js');m.sound('dislike',0);m.sound('dislike',3);m.sound('meow',4);const l=m.voiceLog.slice(-2);return{l,n:m.voiceLog.length}})()`);
  const [a,b]=v.l;assert(b[0]>=a[1]-1e-6||b[0]>=a[0]+.149,'the second voice waits its turn or the first is faded: '+JSON.stringify(v));assert(!v.l.some(e=>e[2]==='tori-meow'),'and a third at once is dropped');}
 await ev('document.querySelector("#reset").click()');
 assert(await ev('audioStarts>0'),'sound');assert(await ev('voices>0'),'the cats speak in their recorded voices');const before=await ev('audioStarts');await ev('document.querySelector("#sound").click()');await ev('game.select(game.cats[0]);game.turn()');assert.equal(await ev('audioStarts'),before,'mute');await ev('document.querySelector("#sound").click();document.querySelector("#reset").click()');
 // Keyboard only: a spot half off the rug is rejected, and the cat goes back where it came from.
 const choose=async i=>{const b=await ev(`(()=>{const r=document.querySelectorAll('#cat-buttons button')[${i}].getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await mouse('mousePressed',b);await mouse('mouseReleased',b);};
 await choose(0);await key(' ','Space');await key('ArrowLeft');await key(' ','Space');assert.equal(await ev('game.cats[0].placed'),false,'outside rejected');await delay(700);
 // Keyboard only: all nine rugs in this run's order, placing every cat from its blanket. On the first, a cat lowered onto another, and one taken back off the finished rug.
 const place=async(i,t)=>{await choose(i);const minX=Math.min(...t.map(v=>v[0])),minZ=Math.min(...t.map(v=>v[1])),target=t.map(([x,z])=>[x-minX,z-minZ].join(',')).sort().join(';');
  await key(' ','Space');for(let j=0;j<4;j++){if(await ev(`game.cats[${i}].cells.map(v=>v.join(',')).sort().join(';')`)===target)break;await key('r','KeyR');}
  for(let j=0;j<minX;j++)await key('ArrowRight');for(let j=0;j<minZ;j++)await key('ArrowDown');await key(' ','Space');};
 const names=[];
 for(let n=0;n<9;n++){
  const targets=await ev('game.targets()'),total=await ev('game.total');names.push(await ev('document.querySelector("#level-title").textContent'));
  assert.equal(targets.flat().length,total,'one way of filling the rug covers every cell');
  for(let i=0;i<targets.length;i++){
   await place(i,targets[i]);assert.equal(await ev(`game.cats[${i}].placed`),true,`rug ${n} cat ${i}`);
   if(i===0&&n===0){await delay(300);const face=await ev('(()=>{const c=game.cats[0],v=c.model.localToWorld(c.root.position.clone().set(c.A[10],0,c.A[11]));return[Math.floor(v.x-game.origin.x),Math.floor(v.z-game.origin.z)]})()'); // lowered right onto the face of the one lying there
    await choose(1);await key(' ','Space');for(let j=0;j<face[0];j++)await key('ArrowRight');for(let j=0;j<face[1];j++)await key('ArrowDown');await delay(500);
    assert.equal(await ev('game.preview'),'#e77b6c','a taken spot is outlined in red');assert(await ev('game.cats[0].hover===game.cats[1]&&game.cats[0].emote.visible&&game.cats[0].puff>.2'),'the cat underneath notices, puffs up and says so');
    assert(await ev('game.cats[1].over===game.cats[0]&&Math.hypot(game.drag.rx,game.drag.rz)>.5'),'the carried cat notices too and steps aside so both faces show');
    await key(' ','Space');assert.equal(await ev('game.cats[1].placed'),false,'overlap rejected');assert(await ev('game.cats[0].t-game.cats[0].shove<.2&&!!game.cats[1].fly'),'it is pushed off and bounces back');await delay(700);}
  }
  assert.equal(await count(),`${total} / ${total}`);assert(await ev('!document.querySelector("#celebration").hidden'),'finished');
  if(n===0){ // Space picks a cat up from where it lies; carried off the rug and let go, it goes home, and the rug is no longer finished
   await choose(2);await key(' ','Space');assert.equal(await count(),`${total-3} / ${total}`,'picked up by keyboard from its cells');assert(await ev('document.querySelector("#celebration").hidden'),'not finished while it is lifted');
   for(let j=0;j<12;j++)await key('ArrowLeft');await key(' ','Space');assert(await ev('!game.cats[2].placed&&!!game.cats[2].fly'),'off the rug by keyboard: home');await delay(900);
   await place(2,targets[2]);assert.equal(await count(),`${total} / ${total}`,'and put back');}
  await delay(600);sound(await ev('bodies()'));
  if(n<8)await ev('document.querySelector("#next").click()');else assert.equal(await ev('document.querySelector("#next").textContent'),'목차 보기','the last rug leads to the stage list');
 }
 // ---- The stage list: every rug of the run by difficulty, all nine stamped finished, the one we are on marked. Picked with the mouse, a rug loads; Esc closes the list.
 const card=k=>ev(`(()=>{const r=document.querySelector('#stages .stage[data-stage="${k}"]').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`),click=async p=>{await mouse('mouseMoved',p);await mouse('mousePressed',p);await mouse('mouseReleased',p);};
 const listed=()=>ev(`(()=>{const d=document.querySelector('#stages');return{open:d.open,tiers:[...d.querySelectorAll('section')].map(s=>s.querySelector('h2').textContent+':'+[...s.querySelectorAll('.stage strong')].map(e=>e.textContent).join('/')),done:d.querySelectorAll('.stage .done').length,current:d.querySelector('[aria-current]')?.dataset.stage}})()`);
 await ev('document.querySelector("#next").click()');await delay(300);const shown=await listed();
 assert.deepEqual(shown,{open:true,tiers:['이지:'+names.slice(3,6).join('/'),'미듐:'+names.slice(0,3).join('/'),'하드:'+names.slice(6).join('/')],done:9,current:'8'},'stage list: '+JSON.stringify(shown));
 await click(await card(0));await delay(300);assert(await ev('!document.querySelector("#stages").open&&game.stage===0')&&await ev('document.querySelector("#level-title").textContent')===names[0],'picked from the list, the first rug loads');
 await click(await ev('(()=>{const r=document.querySelector("#open-stages").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()'));await delay(300);assert(await ev('document.querySelector("#stages").open'),'the header button opens the list');
 for(const type of ['rawKeyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(200);assert(await ev('!document.querySelector("#stages").open&&game.stage===0'),'Esc closes it and nothing changes');
 await ev('game.openStages()');await delay(200);await click(await card(6));await delay(300);const hard=await ev('game.total');assert(await ev('game.stage===6')&&await count()===`0 / ${hard}`,'a hard rug, fresh');
 await ev('game.openStages()');await delay(200);await click(await card(0));await delay(300);
 // ---- Rooms: a rug laid in the beach, the moonlit bedroom or the toy shop shows that room (its name, its light, its things), the list says which,
 // and every room draws in a bounded number of calls.
 {const rooms=await ev(`(async()=>{const P=await import('./puzzle.js'),out=[];for(let k=0;k<game.run.length;k++){game.load(k);await new Promise(r=>setTimeout(r,250));const l=P.levels[game.level];
   out.push({want:l.room||'sunny',room:game.room,label:document.querySelector('#room-label').textContent,data:document.querySelector('#viewport').dataset.room,calls:game.calls});}return out})()`);
  for(const r of rooms)assert(r.room===r.want&&r.data===r.want&&r.label.length>3,'each rug in its own room: '+JSON.stringify(r));
  assert.deepEqual([...new Set(rooms.map(r=>r.room))].sort(),['beach','moon','sunny','toyshop'],'all four rooms are used by the rugs');assert(Math.max(...rooms.map(r=>r.calls))<700,'draw calls stay bounded: '+rooms.map(r=>r.calls));
  await ev('game.openStages()');await delay(200);const chips=await ev(`[...document.querySelectorAll('#stages .stage .room')].map(e=>e.dataset.room).sort().join()`);assert.equal(chips,'beach,moon,toyshop','the list marks the rugs in the other rooms');
  for(const type of ['rawKeyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(200);await ev('game.load(0)');await delay(300);}

 // ---- Is the body where its cells are? Torso and head are drawn from above the way the camera shows them (a point higher up shows further up the screen), 40 px to a cell, and counted against the cells:
 // Off = share of that area outside its cells, Far = how far out it reaches (in cells), emptiest = the least any one cell is covered by torso and head, stray = the spine's distance from the line through the middles of its cells.
 const FIT=`(async()=>{window.SHAPES=(await import('./puzzle.js')).shapes;
window.fit=(i,cells)=>{const c=game.cats[i],S=40,yb=game.support(c),s0=game.world(0,0,0),tilt=(game.world(0,1,0).y-s0.y)/(game.world(0,0,1).y-s0.y);
 cells=cells||c.cells.map(([a,b])=>[c.root.position.x+a,c.root.position.z+b]);const x0=Math.min(...cells.map(v=>v[0]))-2,z0=Math.min(...cells.map(v=>v[1]))-2,W=Math.round((Math.max(...cells.map(v=>v[0]))+3-x0)*S),H=Math.round((Math.max(...cells.map(v=>v[1]))+3-z0)*S);
 const V=c.root.position.clone(),seen=(m,x,y,z)=>{V.set(x,y,z).applyMatrix4(m);return[(V.x-x0)*S,(V.z+(V.y-yb)*tilt-z0)*S];};
 const paint=meshes=>{const cv=new OffscreenCanvas(W,H),g=cv.getContext('2d',{willReadFrequently:true});g.fillStyle=g.strokeStyle='#000';
  for(const m of meshes){m.updateWorldMatrix(true,false);const p=m.geometry.attributes.position.array,ix=m.geometry.index.array,q=k=>seen(m.matrixWorld,p[k*3],p[k*3+1],p[k*3+2]);
   for(let t=0;t<ix.length;t+=3){const a=q(ix[t]),b=q(ix[t+1]),d=q(ix[t+2]);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(d[0],d[1]);g.closePath();g.fill();g.stroke();}}
  return g.getImageData(0,0,W,H).data;};
 const out=(x,z)=>Math.min(...cells.map(([a,b])=>Math.hypot(Math.max(a-x,0,x-a-1),Math.max(b-z,0,z-b-1))));
 const count=d=>{let n=0,off=0,far=0;const per=cells.map(()=>0);for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>127){n++;const wx=x0+(x+.5)/S,wz=z0+(y+.5)/S,e=out(wx,wz);if(e>0){off++;if(e>far)far=e;}else per[cells.findIndex(([a,b])=>wx>=a&&wx<a+1&&wz>=b&&wz<b+1)]++;}return{n,off:off/n,far,per:per.map(v=>v/S/S)};};
 const body=c.skins.find(m=>m.body).mesh,head=c.head.children.find(m=>m.name==='head'),t=count(paint([body])),h=count(paint([head])),all=count(paint([body,head]));
 // the spine against the line through the middles of its cells (cells are listed head first; the 2×2 is a blob, lying down the line between its two columns)
 const line=c.shape===1?[[1,.5],[1,1.5]]:SHAPES[c.shape].map(([a,b])=>[a+.5,b+.5]),seg=(x,z,[ax,az],[bx,bz])=>{const dx=bx-ax,dz=bz-az,u=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-ax-dx*u,z-az-dz*u);};
 let stray=0,spineOff=0;for(let k=0;k<c.px.length;k++){let best=9;for(let j=0;j+1<line.length;j++)best=Math.min(best,seg(c.px[k],c.pz[k],line[j],line[j+1]));stray=Math.max(stray,best);V.set(c.px[k],0,c.pz[k]);c.model.localToWorld(V);spineOff=Math.max(spineOff,out(V.x,V.z));}
 const r=v=>Math.round(v*100)/100;return{id:c.id,shape:c.shape,turns:c.turns,torsoOff:r(t.off),torsoFar:r(t.far),headOff:r(h.off),headFar:r(h.far),emptiest:r(Math.min(...all.per)),per:all.per.map(r),stray:r(stray),spineOff:r(spineOff)};};
  // the cells the outline on the rug goes round, read off the outline itself: a cell is inside if an odd number of its upright edges lie to the right of it
  window.ghostCells=()=>{const e=game.ghost,v=e.filter(a=>a[2]),xs=[...new Set(e.filter(a=>!a[2]).map(a=>a[0]))],zs=[...new Set(v.map(a=>a[1]))];return xs.flatMap(x=>zs.filter(z=>v.filter(a=>Math.abs(a[1]-z)<.1&&a[0]>x).length%2).map(z=>[x-.5,z-.5]));};})()`;
 const LIMIT={torsoOff:.08,torsoFar:.2,headOff:.2,headFar:.35,stray:.3,spineOff:.02},worst={torsoOff:0,torsoFar:0,headOff:0,headFar:0,stray:0,spineOff:0,emptiest:1};let fitted=0;
 const judge=(r,what)=>{fitted++;for(const k in LIMIT){assert(r[k]<=LIMIT[k],what+': '+k+' '+JSON.stringify(r));worst[k]=Math.max(worst[k],r[k]);}assert(r.emptiest>=.25,what+': a cell it lies on is left nearly empty '+JSON.stringify(r));worst.emptiest=Math.min(worst.emptiest,r.emptiest);};
 // The outline shown while carrying and the body after the drop are the same cells — every cat, every turn, real keys, on the first rug (a plain 5×4, so every turn fits in its corner).
 await ev(FIT);
 for(let i=0;i<5;i++)for(let k=0;k<4;k++){await ev('document.querySelector("#reset").click()');await choose(i);await key(' ','Space');for(let j=0;j<k;j++)await key('r','KeyR');
  assert.equal(await ev('game.preview'),'#58b946',`cat ${i} turned ${k} fits in the corner`);const cells=await ev('ghostCells()');await key(' ','Space');await delay(900);
  const r=await ev(`fit(${i},${JSON.stringify(cells)})`);assert(await ev(`game.cats[${i}].placed&&game.cats[${i}].cells.length`)===cells.length&&r.turns===k,'dropped where the outline was: '+JSON.stringify(r));judge(r,`dropped in its outline, cat ${i} turn ${k}`);}
 const ghostFits=fitted;
 // Every cat in every shape, both poses, all four turns — and the square and the straight one lying the other way round too.
 for(const flip of [0,1])for(const pose of [0,1])for(let sh=0;sh<5;sh++){const q=`?order=${[0,1,2,3,4].map(i=>(i+sh)%5).join('')}&pose=${String(pose).repeat(5)}`+(flip?'&flip=1':'')+'&stages=345012678';
  await send('Page.navigate',{url:(process.env.TEST_URL||'http://127.0.0.1:8791')+'/'+q});for(let i=0;i<150;i++){if(await ev(`location.search==='${q}'&&window.game?.ready`))break;await delay(100);}await ev(FIT);await delay(900);
  for(let k=0;k<4;k++){for(const r of await ev('[0,1,2,3,4].map(i=>fit(i))'))if(!flip||r.shape===1||r.shape===2)judge(r,`lying ${q} turn ${k}`);await ev('for(const c of game.cats){game.select(c);game.turn();}');await delay(600);}}
 // ---- Two hands on a phone (Chrome's touch emulation, several fingers at once). One finger holds a cat over the rug; another finger taps anywhere
 // (the room, the header, another cat, the turn button) and the held cat turns a quarter in the air: smoothly, in the shape of its cells, still sagging,
 // with the outline already showing the turned shape. Quick taps queue up. The tap never picks anything up, presses a cat or zooms the page.
 await send('Emulation.setDeviceMetricsOverride',{width:412,height:880,deviceScaleFactor:2,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await send('Page.navigate',{url:(process.env.TEST_URL||'http://127.0.0.1:8791')+'/?order=01234&pose=00000&stages=345012678'});for(let i=0;i<150;i++){if(await ev("location.search.includes('pose=00000')&&window.game?.ready"))break;await delay(100);}await ev(FIT);await delay(600);
 const tp=(type,pts)=>send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id}))});
 const p0=await ev('game.project(0,.5,.3,1.5)');let f=[p0.x,p0.y,0];await tp('touchStart',[f]);for(let k=1;k<=5;k++){f=[p0.x,p0.y-6*k,0];await tp('touchMove',[f]);await delay(30);}
 const over=await ev('game.world(game.origin.x+1+game.drag.offset.x,.55,game.origin.z+game.drag.offset.z)');for(let k=1;k<=12;k++){f=[f[0]+(over.x-f[0])*k/12,f[1]+(over.y-f[1])*k/12,0];await tp('touchMove',[f]);await delay(30);}await delay(500);
 const held=`(()=>{const c=game.drag?.c;if(!c)return null;const g=new Set(ghostCells().map(([x,z])=>[Math.round(x-game.origin.x-game.drag.gx),Math.round(z-game.origin.z-game.drag.gz)].join())),own=new Set(c.cells.map(v=>v.join())),loc=SHAPES[c.shape],d=(x,z)=>Math.min(...loc.map(([a,b])=>Math.hypot(Math.max(a-x,0,x-a-1),Math.max(b-z,0,z-b-1))));
  return{id:c.id,turns:c.turns,held:c.held,sag:c.sag,ry:c.model.rotation.y,outline:g.size===own.size&&[...own].every(k=>g.has(k)),off:Math.max(...Array.from(c.px,(x,i)=>d(x,c.pz[i]))),pressed:game.cats.filter(o=>o!==c&&o.prT>0).length,zoom:visualViewport.scale}})()`;
 const h0=await ev(held);assert(h0&&h0.held&&h0.turns===0&&h0.outline&&h0.off<.25,'held over the rug by one finger: '+JSON.stringify(h0));
 const tap=async(q,wait=0)=>{await tp('touchStart',[f,[q[0],q[1],1]]);await tp('touchEnd',[[q[0],q[1],1]]);if(wait)await delay(wait);};
 // the header: watched frame by frame from the tap until it settles
 await ev(`window.turnLog=[];(function rec(){const c=game.drag?.c;if(c)turnLog.push(c.model.rotation.y);if(turnLog.length<30)requestAnimationFrame(rec)})();1`);await tap([206,30]);const h1=await ev(held);
 assert(h1.turns===1&&h1.outline&&h1.id===0,'a tap on the header turns the held cat, and the outline shows the turned shape at once: '+JSON.stringify(h1));
 const log=await ev('new Promise(r=>setTimeout(()=>r(turnLog),600))'),mid=log.filter(v=>v<-.05&&v>-Math.PI/2+.05);
 assert(mid.length>=3&&Math.abs(log.at(-1)+Math.PI/2)<1e-6,'it swings round over several frames, not in one jump: '+JSON.stringify(log.map(v=>+v.toFixed(2))));
 const h2=await ev(held);assert(h2.held&&h2.sag>.1&&h2.off<.25,'turned in the air it keeps the shape of its cells and still sags like a rice cake: '+JSON.stringify(h2));
 const other=await ev('(()=>{const p=game.project(1,.5,.3,1);return[p.x,p.y]})()');await tap(other,400);const h3=await ev(held);
 assert(h3.turns===2&&h3.id===0&&h3.pressed===0,'a tap on another cat turns the held one and does not pick up or press the other: '+JSON.stringify(h3));
 const rb=await ev('(()=>{const r=document.querySelector("#rotate").getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()');
 assert(await ev('document.body.classList.contains("holding")&&(()=>{const r=document.querySelector("#rotate").getBoundingClientRect();return r.top>=document.querySelector("#viewport").getBoundingClientRect().bottom})()'),'the turn button lights up while holding and sits below the room, out from under the holding finger');
 await tap(rb,700);const h4=await ev(held);assert(h4.turns===3,'the turn button turns it exactly once: '+JSON.stringify(h4));
 await tap([60,400]);await delay(40);await tap([90,430],600);const h5=await ev(held);
 assert(h5.turns===1&&Math.abs(h5.ry+5*Math.PI/2)<1e-6&&h5.outline&&h5.zoom===1&&h5.pressed===0,'two quick taps queue two quarter turns; no zoom, nobody pressed: '+JSON.stringify(h5));
 const cells=await ev('game.drag.c.cells.map(v=>v.join()).sort().join(";")');await tp('touchEnd',[f]);await delay(900);
 assert(await ev(`game.cats[0].placed&&game.cats[0].turns===1&&game.cats[0].cells.map(v=>v.join()).sort().join(";")==="${cells}"`)&&(await ev('fit(0)')).spineOff<=.02,'let go, it lies turned in the cells the outline showed');
 await send('Emulation.setTouchEmulationEnabled',{enabled:false});await send('Emulation.clearDeviceMetricsOverride');
 assert.equal(errors.length,0,JSON.stringify(errors));console.log(JSON.stringify({rugsCleared:9,fit:{ghostFits,lying:fitted-ghostFits,worst},pressed,lying,hung,slosh,still,landing,errors,chrome:await ev('navigator.userAgent')},null,2));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
