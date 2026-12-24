// Real installed Chrome driven with real mouse, keyboard and touch input. Start the server first:
//   PORT=8791 node serve.cjs      then      TEST_URL=http://127.0.0.1:8791 node test.cjs
// Ubongo rules: every rug comes with its own cats, each a different piece; they are turned (R) and flipped (F) to fill it without a gap.
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const PORT=process.env.CHROME_PORT||9238,sleep=ms=>new Promise(r=>setTimeout(r,ms)),URL0=process.env.TEST_URL||'http://127.0.0.1:8791';
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port='+PORT,`--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(),'mallang-test-'))}`,'--window-size=1440,1240','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
(async()=>{
 let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch(`http://127.0.0.1:${PORT}/json`)).json();break;}catch{await sleep(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 // waits, and then until the page has really been drawn again: with the machine busy Chrome can go seconds without a frame, and nothing in the game moves meanwhile
 const delay=async ms=>{await sleep(ms);await Promise.race([ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))').catch(()=>{}),sleep(20000)]);};
 const open=async q=>{await send('Page.navigate',{url:URL0+'/'+q});for(let i=0;i<150;i++){if(await ev(`location.search===${JSON.stringify(q)}&&window.game?.ready===true`).catch(()=>false))break;await sleep(100);}assert(await ev('game.ready'),'ready: '+q);await delay(300);};
 await send('Page.enable');await send('Runtime.enable');
 const mouse=(type,p,button='left',buttons)=>send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:type==='mouseMoved'&&!buttons?'none':button,buttons:buttons??(type==='mouseReleased'?0:1),clickCount:1});
 const key=async(key,code=key,shift=false)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers:shift?8:0});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers:shift?8:0});};
 const at=sel=>ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`),click=async p=>{await mouse('mouseMoved',p);await mouse('mousePressed',p);await mouse('mouseReleased',p);};
 const choose=i=>key(String(i+1),'Digit'+(i+1)), // a number key picks a cat (there are no cat buttons)
 count=()=>ev('document.querySelector("#count").textContent');
 const grip=i=>ev(`(()=>{const c=game.cats[${i}];return game.project(${i},c.A[10],.3,c.A[11])})()`); // over the cat's head, where a finger would take it
 // at home or on the rug and lying still (on a slow machine it takes longer to settle, and a press aimed at where its head was misses)
 const settle=async i=>{let p=null;for(let n=0;n<40;n++){const q=await grip(i);if(p&&Math.hypot(p.x-q.x,p.y-q.y)<.7&&!await ev(`!!game.cats[${i}].fly`))return q;p=q;await delay(200);}return p;};
 const norm=cs=>{const x=Math.min(...cs.map(v=>v[0])),z=Math.min(...cs.map(v=>v[1]));return cs.map(([a,b])=>[a-x,b-z].join()).sort().join(';');};
 const cellsOf=i=>ev(`game.cats[${i}].cells`),mirrored=cs=>norm(cs.map(([x,z])=>[-x,z])),flippedV=cs=>norm(cs.map(([x,z])=>[x,-z]));
 // every soft mesh of every 3D cat: [lowest point above what it lies on, any vertex not a number]
 const BODIES=`game.cats.filter(c=>!c.cushion).map(c=>{let low=9,bad=0;for(const m of [...c.skins,c.tail]){const a=m.mesh.geometry.attributes.position.array;for(let i=0;i<a.length;i++){if(!isFinite(a[i]))bad++;else if(i%3===1&&a[i]<low)low=a[i];}}return{id:c.id,low:low-c.fl,held:c.held,bad};})`;
 const bodiesOk=rows=>{for(const r of rows){assert.equal(r.bad,0,'no broken vertices: cat '+r.id);assert(r.low>=0&&(r.held||r.low<.06),'lies on its surface, never through it: '+JSON.stringify(r));}};
 const P=await(async()=>{await open('?stage=1');return ev(`(async()=>{const m=await import('./puzzle.js');return{levels:game.levels,hundred:m.levels.length,pieces:m.PIECES,cats:m.TIER_CATS,filled:game.levels.map(l=>m.solve(l,1).count)}})()`);})();
 const N=P.levels.length,H=P.hundred,name=id=>P.pieces.find(p=>p.id===id).name,tiers=[0,1,2,3,4].map(t=>P.levels.filter(l=>l.tier===t).length);
 // ---- The hundred rugs as the game has them: 25 easy, 30 medium, 25 hard, 20 very hard, each tier its own number of cats, never the same cat
 // twice, every one fillable by its own cats (the same solver as scripts/check-levels.mjs), every name its own.
 assert.deepEqual(tiers,[25,30,25,20,24],'rugs per tier');assert(P.filled.every(n=>n>0),'every rug can be filled: '+P.filled.flatMap((n,i)=>n?[]:[i+1]));
 assert(P.levels.every(l=>(l.wishes?l.pieces.length>=3&&l.pieces.length<=5:l.pieces.length===P.cats[l.tier])&&new Set(l.pieces).size===l.pieces.length),'3, 4, 5 and 5 cats, never the same one twice');assert.equal(new Set(P.levels.map(l=>l.name)).size,N,'every name its own');
 // ---- Only the rug's own cats wait beside it, one of each; the ones with a model are 3D, the others cushions in their colour.
 {const s=await ev(`({names:game.cats.map(c=>c.name),cats:game.cats.map(c=>[c.name,c.piece.id,!!c.cushion,c.id]),models:game.models,level:game.level,title:document.querySelector('#level-number').textContent})`);
  assert.deepEqual(s.names,P.levels[0].pieces.map(name),'the waiting cats are exactly this rug\'s: '+JSON.stringify(s));assert.equal(s.level,0,'?stage=1 opens rug 1');assert.equal(s.title,`01 / ${H}`);
  for(const [n,,cushion,id] of s.cats)assert.equal(cushion,!s.models.includes(id),`${n}: 3D when its model is there, a cushion otherwise`);assert.deepEqual(s.models.sort((a,b)=>a-b),[0,1,2,3,4,5,6,7,8,9,10,11],'all twelve cats have models');}
 await delay(500);bodiesOk(await ev(BODIES));
 // ---- Flipping. Desktop: F flips the chosen cat left to right as it lies, Shift+F top to bottom, the button flips it too; it lies on its blanket
 // flipped. Held, F flips it in the hand and the outline follows at once; let go, it lies in exactly those cells.
 {const k=P.levels.findIndex(l=>l.pieces.includes('L4')&&l.pieces.length<=4),li=P.levels[k].pieces.indexOf('L4');await open(`?stage=${k+1}`);
  await choose(li);const c0=await cellsOf(li);await key('f','KeyF');const c1=await cellsOf(li);assert.equal(norm(c1),mirrored(c0),'F flips it left to right');assert.equal(await ev(`game.cats[${li}].m`),1);
  await delay(700);assert(await ev(`(()=>{const c=game.cats[${li}],a=game.blanket(c),p=c.root.position;return !c.fly&&c.homeM===1&&p.x>=a[0]-1e-6&&p.z>=a[1]-1e-6})()`),'and lies on its blanket flipped');
  await key('F','KeyF',true);const c2=await cellsOf(li);assert.equal(norm(c2),flippedV(c1),'Shift+F flips it top to bottom');await delay(700);
  await click(await at('#flip'));await delay(800);await settle(li);const c3=await cellsOf(li);assert.equal(norm(c3),mirrored(c2),'the flip button flips it');
  // the 3D cat (살구, L4) flipped really lies mirrored over its cells: its head is over a cell it takes
  const head=await ev(`(()=>{const c=game.cats[${li}],v=c.model.localToWorld(c.root.position.clone().set(c.A[10],0,c.A[11]));const x=Math.floor(v.x-c.root.position.x),z=Math.floor(v.z-c.root.position.z);return c.cells.some(([a,b])=>a===x&&b===z)})()`);assert(head,'a flipped cat still lies over its own cells');
  await key(' ','Space');const g0=await ev('game.ghost.length');await key('f','KeyF');const held=await ev(`({m:game.cats[${li}].m,cells:game.cats[${li}].cells,drag:!!game.drag})`);assert(held.drag&&norm(held.cells)===mirrored(c3),'held, F flips it in the hand');
  // carried right in the hand: find a spot for the flipped shape and let go there
  const spot=await ev(`(()=>{const c=game.cats[${li}];for(let z=0;z<6;z++)for(let x=0;x<8;x++)if(game.fits(c,x,z))return[x,z];return null})()`);for(let j=0;j<spot[0];j++)await key('ArrowRight');for(let j=0;j<spot[1];j++)await key('ArrowDown');
  assert.equal(await ev('game.preview'),'#58b946','the flipped shape fits there: green');await key(' ','Space');await delay(300);
  assert(await ev(`game.cats[${li}].placed&&game.cats[${li}].gx===${spot[0]}&&game.cats[${li}].gz===${spot[1]}`)&&norm(await cellsOf(li))===norm(held.cells),'dropped flipped, in the cells the outline showed');
  // and with the mouse: carry it, press the right button too, and it flips in the hand
  await delay(600);const g=await settle(li);await mouse('mouseMoved',g);await mouse('mousePressed',g);await mouse('mouseMoved',{x:g.x+40,y:g.y+30});await delay(200);const m0=await ev(`game.cats[${li}].m`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',x:g.x+40,y:g.y+30,button:'right',buttons:3,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:g.x+40,y:g.y+30,button:'right',buttons:1,clickCount:1});
  assert.equal(await ev(`game.cats[${li}].m`),1-m0,'right-click while carrying with the left button flips it');await mouse('mouseReleased',{x:g.x+40,y:g.y+30});await delay(800);bodiesOk(await ev(BODIES));}
 // ---- A cat lowered onto another is pushed off; a spot half off the rug is rejected.
 {await open('?stage=1');const t=await ev('game.targets()');await ev(`game.put(0,${Math.min(...t[0].cells.map(v=>v[0]))},${Math.min(...t[0].cells.map(v=>v[1]))},${t[0].k},${t[0].m})`);
  const [x,z]=t[0].cells[0];await choose(1);await key(' ','Space');for(let j=0;j<x;j++)await key('ArrowRight');for(let j=0;j<z;j++)await key('ArrowDown');await delay(200);
  assert.equal(await ev('game.preview'),'#e77b6c','a taken spot is outlined in red');assert(await ev('game.cats[0].hover===game.cats[1]'),'the one underneath notices');await key(' ','Space');
  assert(await ev('!game.cats[1].placed&&!!game.cats[1].fly'),'overlap rejected: it bounces back');await delay(700);
  await choose(2);await key(' ','Space');await key('ArrowLeft');await key(' ','Space');assert.equal(await ev('game.cats[2].placed'),false,'half off the rug: rejected');await delay(700);}
 // ---- Neighbours (social.js): on a filled rug the cats lying edge to edge are found. A tickle that is liked: happy faces and hearts. A toy is
 // passed to a neighbour and comes home to its owner. Lifted out of a hug, the one left behind reaches after it, sad. Held over a friend:
 // hearts, no ears back. (game.social.quiet keeps anything from starting by itself meanwhile.)
 {await open('?order=list&stage=29');await ev('game.solve();game.social.quiet(true)');await delay(300);const T='performance.now()/1000';
  const pairs=await ev('game.social.pairsNow()');assert(pairs.length>=3,'neighbours found: '+JSON.stringify(pairs));
  assert(await ev(`game.social.play('tickle',game.cats[0],game.cats[3],${T},'like')`),'살구 and 소라 lie side by side');await delay(2400);
  const liked=await ev('({s:game.social.state(),f:[game.cats[0].soc?.face,game.cats[3].soc?.face],e:game.cats[3].emoShown})');assert(liked.s.like&&liked.f[1]==='happy'&&liked.e==='heart','a liked tickle: '+JSON.stringify(liked));
  // (this filling has 살구 turned over onto his tummy, his yarn put away, and 토리 onto her back, still holding her wand)
  assert(await ev(`!game.social.play('pass',game.cats[0],game.cats[3],${T})&&game.cats[0].prop.children.every(o=>!o.visible)`),'turned over onto his tummy, 살구 has put his yarn away: nothing to pass');
  await ev(`game.social.play('pass',game.cats[1],game.cats[3],${T})`);await delay(1000);assert(await ev('game.social.state().toyOut&&!game.cats[1].prop.visible'),'the wand is out with the neighbour');
  await delay(6200);assert(await ev('!game.social.state()&&game.cats[1].prop.visible'),'and back home with 토리 at the end');
  // the rug started over mid-pass: the toy out between them goes too (it used to stay on the floor for good)
  {const n0=await ev('game.cats[0].root.parent.children.length');await ev(`game.social.play('pass',game.cats[1],game.cats[3],${T})`);await delay(1000);await click(await at('#reset'));await delay(500);
   assert.equal(await ev('game.cats[0].root.parent.children.length'),n0,'restarted mid-pass: no toy left lying on the floor');await ev('game.solve()');await delay(300);}
  await ev(`game.social.play('hug',game.cats[0],game.cats[3],${T})`);await delay(1200);await choose(3);await key(' ','Space');await delay(300);
  const miss=await ev('({m:game.cats[0].soc?.mode,f:game.cats[0].soc?.face,held:game.cats[3].held})');assert(miss.held&&miss.m==='dangle'&&miss.f==='sad','lifted out of a hug, missed: '+JSON.stringify(miss));
  await key('Escape');await delay(900);await choose(3);await key(' ','Space');
  await ev('(()=>{const a=game.cats[0],b=game.cats[3],[x,z]=a.cells[0];game.carry(game.origin.x+a.gx+x-b.cells[0][0],game.origin.z+a.gz+z-b.cells[0][1]);})()');await delay(300);
  const fond=await ev('({h:game.cats[0].hover===game.cats[3],fond:game.cats[0].hoverFond,e:game.cats[0].emoShown})');assert(fond.h&&fond.fond&&fond.e==='heart','held over a friend: '+JSON.stringify(fond));
  assert(await ev('Math.abs(game.cats[3].sc-.9)<.01'),'held, a touch smaller');
  await key('Escape');await delay(800);assert(await ev('game.cats[3].sc>.995'),'let go, its own size again');bodiesOk(await ev(BODIES));await ev('localStorage.clear()');} // (the rug filled here is not one of the finished ones counted below)
 // ---- Wishes: full but with a wish not granted is not finished; granted, it is. A finished rug: a photograph for the list, everybody asleep,
 // and picking a cat up again wakes the room. A hint: the cat in the way is named; else the next one's spot, really one of a way to finish.
 {await open(`?stage=${H+20}`);const put=want=>ev(`(async()=>{const m=await import('./puzzle.js'),w=await import('./wishes.js'),l=game.levels[game.level];let s0;m.solve(l,Infinity,s=>{if(!s0&&w.allGranted(l,Object.fromEntries(s.map(p=>[p.piece,p.cells])))===${want})s0=s.map(p=>({...p}));});
   game.cats.forEach((c,i)=>{const t=s0.find(p=>p.piece===c.piece.id);game.put(i,Math.min(...t.cells.map(v=>v[0])),Math.min(...t.cells.map(v=>v[1])),t.k,t.m);});})()`);
  const seen=()=>ev(`({card:!document.querySelector('#celebration').hidden,states:[...document.querySelectorAll('#wishes li')].map(e=>e.dataset.state),done:game.cleared.length,nap:document.querySelector('#viewport').classList.contains('napping'),photo:Object.keys(localStorage).filter(k=>k.startsWith('mallang-photo:')).length,asleep:game.cats.filter(c=>c.asleep).length,help:document.querySelector('#hint').disabled})`);
  assert.deepEqual((await seen()).states,['wait','wait'],'two wishes waiting');await put(false);await delay(300);let s=await seen();assert(!s.card&&s.done===0&&s.states.includes('no'),'full, a wish not granted: not finished: '+JSON.stringify(s));
  await click(await at('#hint'));await delay(200);assert(await ev(`/잠이 안 와/.test(document.querySelector('#status').textContent)&&!game.hint`),'the hint names a cat in the way');
  await click(await at('#reset'));await delay(300);await click(await at('#hint'));await delay(200);assert(await ev(`(async()=>{const w=await import('./wishes.js');return !!game.hint&&w.fillings(game.levels[game.level]).length>0})()`),'on an empty rug: a spot to begin with');
  await put(true);await delay(5200);s=await seen();assert(s.card&&s.done===1&&s.states.every(v=>v==='yes')&&s.nap&&s.photo===1&&s.asleep>=3&&s.help,'all granted: finished, photographed, asleep: '+JSON.stringify(s));
  await choose(0);await key(' ','Space');await delay(200);s=await seen();assert(!s.card&&!s.nap,'picked up again: the light comes back');await key('Escape');await delay(800);
  await open('?stage=1');assert(await ev("document.querySelector('#wishes').hidden"),'an ordinary rug has no wishes');await ev('localStorage.clear()');}
 // ---- Keyboard only: clear rugs, turning (R) and flipping (F) each cat into the cells of one way to fill the rug (?order=list plays them in
 // list order). Three easy ones, then reload: the finished ones are remembered and it opens on the first one not finished. Then two of every
 // other tier, each one's own cats, through "next"; the very hard ones are the last two, and the last leads to the stage list.
 let flips=0,turns=0;const place=async(i,t)=>{await choose(i);const want=norm(t.cells),minX=Math.min(...t.cells.map(v=>v[0])),minZ=Math.min(...t.cells.map(v=>v[1]));await key(' ','Space');
  for(let j=0;j<8&&norm(await cellsOf(i))!==want;j++){if(j===3){await key('f','KeyF');flips++;}else{await key('r','KeyR');turns++;}}
  assert.equal(norm(await cellsOf(i)),want,'turned and flipped into shape');for(let j=0;j<minX;j++)await key('ArrowRight');for(let j=0;j<minZ;j++)await key('ArrowDown');await key(' ','Space');};
 const clear=async()=>{const n=await ev('game.level'),l=P.levels[n],t=await ev('game.targets()'),total=await ev('game.total');
  assert.deepEqual(await ev('game.cats.map(c=>c.name)'),l.pieces.map(name),`rug ${n+1}: only its own cats`);assert.equal(t.flat().length,l.pieces.length);
  for(let i=0;i<t.length;i++){await place(i,t[i]);assert.equal(await ev(`game.cats[${i}].placed`),true,`rug ${n+1} cat ${i}`);}
  assert.equal(await count(),`${total} / ${total}`);assert(await ev('!document.querySelector("#celebration").hidden'),`rug ${n+1} finished`);};
 await open('?order=list&stage=1');for(let n=0;n<3;n++){await clear();await delay(300);if(n<2)await click(await at('#next'));await delay(300);}
 await open('?order=list');
 assert.deepEqual(await ev('({level:game.level,done:game.cleared.length})'),{level:3,done:3},'reloaded: three remembered, it opens on the fourth');
 const played=[0,1,2];for(const k of [tiers[0],tiers[0]+tiers[1],H-2,N-2]){await open(`?order=list&stage=${k+1}`);for(let j=0;j<2;j++){played.push(await ev('game.level'));await clear();await delay(250);if(j<1)await click(await at('#next'));await delay(250);}}
 assert.deepEqual(played.map(k=>P.levels[k].tier),[0,0,0,1,1,2,2,3,3,4,4],'cleared rugs of every tier: '+played);
 assert(flips>0,'some rugs needed a flip');assert.equal(await ev('document.querySelector("#next").textContent'),'목차 보기','the last rug leads to the stage list');await delay(400);bodiesOk(await ev(BODIES));
 // ---- The stage list: four tabs, one per tier, each with how many of its rugs are finished; it opens on the tier of the rug we are on with that
 // rug marked; each tab shows its tier's rugs only, the finished ones stamped; the room chips show one room's rugs; picked with the mouse, a rug
 // loads, and the list opens again on that rug's tier; Esc closes it.
 await click(await at('#next'));await delay(300);
 const listed=()=>ev(`(()=>{const d=document.querySelector('#stages');return{open:d.open,done:document.querySelector('#stages-done').textContent,tabs:[...d.querySelectorAll('#tier-tabs [role=tab]')].map(b=>b.textContent),tab:d.querySelector('#tier-tabs [aria-selected=true]')?.dataset.tier,shown:d.querySelectorAll('.stage').length,tiers:[...new Set([...d.querySelectorAll('.stage')].map(b=>game.run&&+b.dataset.stage))].map(k=>k),stamped:d.querySelectorAll('.stage .done').length,current:d.querySelector('[aria-current]')?.dataset.stage,rooms:[...new Set([...d.querySelectorAll('.stage')].map(b=>b.dataset.room))]}})()`);
 const doneIn=t=>played.filter(k=>P.levels[k].tier===t).length,tabText=t=>['쉬움','보통','어려움','매우 어려움','부탁'][t]+`${doneIn(t)} / ${tiers[t]}`;let shown=await listed();
 assert.deepEqual({...shown,tiers:undefined},{open:true,done:`${played.length} / ${N} 완성`,tabs:[0,1,2,3,4].map(tabText),tab:'4',shown:tiers[4],tiers:undefined,stamped:2,current:String(N-1),rooms:shown.rooms},'stage list: '+JSON.stringify(shown));
 for(const t of [0,1,2,3,4]){await click(await at(`#tier-tabs [data-tier="${t}"]`));await delay(150);shown=await listed();
  assert(shown.tab===String(t)&&shown.shown===tiers[t]&&shown.stamped===doneIn(t)&&shown.tiers.every(k=>P.levels[k].tier===t),`tab ${t} shows its own tier: `+JSON.stringify(shown));}
 await click(await at('#tier-tabs [data-tier="0"]'));await click(await at('#room-filter [data-room=beach]'));await delay(200);shown=await listed();assert.deepEqual(shown.rooms,['beach'],'the beach chip shows beach rugs only');
 assert.equal(shown.shown,P.levels.filter(l=>l.room==='beach'&&l.tier===0).length);await click(await at('#room-filter [data-room=all]'));await delay(200);
 await click(await at('#stages .stage[data-stage="0"]'));await delay(300);assert(await ev('!document.querySelector("#stages").open&&game.level===0'),'picked from the list, the first rug loads');
 await click(await at('#open-stages'));await delay(300);assert(await ev('document.querySelector("#stages").open&&document.querySelector("#tier-tabs [aria-selected=true]").dataset.tier==="0"'),'the header button opens the list on this rug\'s tier');
 for(const type of ['rawKeyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(200);assert(await ev('!document.querySelector("#stages").open&&game.level===0'),'Esc closes it and nothing changes');
 // ---- Played normally, the rugs come tier by tier, shuffled within each, and rarely two of the same room or size in a row.
 {const runs=[];for(let i=0;i<2;i++){await open(i?'?x=1':'');runs.push(await ev('game.run'));}
  for(const all of runs){assert.deepEqual([...all].sort((a,b)=>a-b),P.levels.map((l,i)=>i),'every rug once');const r=all.filter(k=>k<H);
   const todo=all.filter(k=>!played.includes(k));assert(todo.slice(0,80).every((k,i)=>(k>=H)===(i%4===3)),'a wish rug after every three still to do');assert(r.every((k,i)=>!i||P.levels[k].tier>=P.levels[r[i-1]].tier),'easy first, very hard last');
   const twins=r.filter((k,i)=>i&&P.levels[k].tier===P.levels[r[i-1]].tier&&P.levels[k].room===P.levels[r[i-1]].room).length;assert(twins<=4,'few rugs of the same room in a row: '+twins);}
  assert.notDeepEqual(runs[0],runs[1],'a different order each time');}
 // ---- Finished rugs are kept by shape and cats, not by number: an old save's rug that is still in the game stays finished whatever its number
 // now, and one that is gone is let go of.
 {const k=await ev(`game.rugKey(${JSON.stringify(P.levels[40])})`);await ev(`localStorage.setItem('mallang-ubongo-cleared',JSON.stringify([${JSON.stringify(k)},'#.#/###|L4,T4']))`);await open('?stage=1');
  assert.deepEqual(await ev('game.cleared'),[k],'the old save: the rug still here is kept, the gone one let go of');await ev('game.openStages()');await click(await at('#tier-tabs [data-tier="'+P.levels[40].tier+'"]'));await delay(150);
  assert(await ev('!!document.querySelector(\'#stages .stage[data-stage="40"] .done\')'),'and it is stamped in the list');await ev('document.querySelector("#stages").close()');}
 // ---- Rooms: every rug in its own room, all four used about evenly, each drawn in a bounded number of calls.
 {const rooms=await ev(`(async()=>{const out=[];for(let k=0;k<game.run.length;k++){game.load(k);await new Promise(r=>setTimeout(r,150));out.push({level:game.level,room:game.room,data:document.querySelector('#viewport').dataset.room,calls:game.calls});}return out})()`);
  rooms.forEach(r=>assert(r.room===P.levels[r.level].room&&r.data===r.room,'each rug in its own room: '+JSON.stringify(r)));const per=['beach','moon','sunny','toyshop'].map(n=>rooms.filter(r=>r.room===n).length);
  assert(Math.min(...per)>=N/5,'all four rooms, none short of a fifth: '+per);assert(Math.max(...rooms.map(r=>r.calls))<700,'draw calls stay bounded: '+rooms.map(r=>r.calls));}
 // ---- No storage at all (blocked, private mode): it still plays and finishes a rug, it just remembers nothing.
 {const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:"for(const k of ['getItem','setItem'])Storage.prototype[k]=()=>{throw new DOMException('blocked','SecurityError')};"});
  await open('?stage=2');assert.equal(await ev('game.cleared.length'),0,'nothing remembered');await ev('game.solve()');assert(await ev('!document.querySelector("#celebration").hidden'),'still finishes a rug');
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});}
 // ---- Two hands on a phone (Chrome touch emulation). One finger holds a cat over the rug; another finger: a tap turns it a quarter, a slide
 // sideways flips it left to right, a slide up or down flips it top to bottom, a tap on the flip button flips it, a tap on the turn button turns
 // it — once each. The outline follows every time; nothing else is picked up or pressed, the page never zooms. Let go, it lies in those cells.
 await send('Emulation.setDeviceMetricsOverride',{width:412,height:880,deviceScaleFactor:2,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 {const k=P.levels.findIndex(l=>l.pieces.includes('L4')),li=P.levels[k].pieces.indexOf('L4');await open(`?stage=${k+1}`);await delay(400);
  const tp=(type,pts)=>send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id}))});const g=await grip(li);let f=[g.x,g.y,0];
  await tp('touchStart',[f]);for(let j=1;j<=6;j++){f=[g.x,g.y-6*j,0];await tp('touchMove',[f]);await delay(30);}
  const over=await ev('game.world(game.origin.x+game.drag.offset.x,.55,game.origin.z+game.drag.offset.z)');for(let j=1;j<=10;j++){f=[f[0]+(over.x-f[0])*j/10,f[1]+(over.y-f[1])*j/10,0];await tp('touchMove',[f]);await delay(30);}await delay(300);
  const held=`(()=>{const c=game.drag?.c,g=game.ghost;return c&&{id:c.id,m:c.m,turns:c.turns,cells:c.cells,held:c.held,outline:g.length>0,pressed:game.cats.filter(o=>o!==c&&o.prT>0).length,zoom:visualViewport.scale}})()`;
  const h0=await ev(held);assert(h0&&h0.held,'held by one finger: '+JSON.stringify(h0));
  const tap=async q=>{await tp('touchStart',[f,[q[0],q[1],1]]);await tp('touchEnd',[[q[0],q[1],1]]);await delay(350);};
  const slide=async(q,dx,dy)=>{await tp('touchStart',[f,[q[0],q[1],1]]);for(let j=1;j<=5;j++){await tp('touchMove',[f,[q[0]+dx*j/5,q[1]+dy*j/5,1]]);await delay(20);}await tp('touchEnd',[[q[0]+dx,q[1]+dy,1]]);await delay(350);};
  await tap([206,30]);const h1=await ev(held);assert(h1.turns===(h0.turns+1)%4&&h1.m===h0.m&&h1.zoom===1,'a second-finger tap turns it: '+JSON.stringify(h1));
  await slide([100,420],60,0);const h2=await ev(held);assert(h2.m!==h1.m&&norm(h2.cells)===mirrored(h1.cells),'a sideways slide flips it left to right: '+JSON.stringify(h2));
  await slide([300,300],0,70);const h3=await ev(held);assert(h3.m!==h2.m&&norm(h3.cells)===flippedV(h2.cells),'an up-down slide flips it top to bottom: '+JSON.stringify(h3));
  const fb=await at('#flip'),rb=await at('#rotate');assert(await ev('document.body.classList.contains("holding")'),'the buttons light up while holding');
  await tap([fb.x,fb.y]);await delay(400);const h4=await ev(held);assert(h4.m!==h3.m&&norm(h4.cells)===mirrored(h3.cells),'a tap on the flip button flips it once: '+JSON.stringify(h4));
  await tap([rb.x,rb.y]);await delay(400);const h5=await ev(held);assert(h5.turns===(h4.turns+1)%4&&h5.m===h4.m,'a tap on the turn button turns it once: '+JSON.stringify(h5));
  assert(h5.pressed===0&&h5.zoom===1&&h5.outline,'nobody else pressed, no zoom, the outline still shown');
  const spot=await ev(`(()=>{const c=game.drag.c;for(let z=0;z<6;z++)for(let x=0;x<8;x++)if(game.fits(c,x,z))return[x,z];return null})()`);
  if(spot){const to=await ev(`game.world(game.origin.x+${spot[0]}+game.drag.offset.x,.55,game.origin.z+${spot[1]}+game.drag.offset.z)`);for(let j=1;j<=8;j++){f=[f[0]+(to.x-f[0])*j/8,f[1]+(to.y-f[1])*j/8,0];await tp('touchMove',[f]);await delay(30);}}
  await tp('touchEnd',[]);await delay(900);if(spot)assert(await ev(`game.cats[${li}].placed&&game.cats[${li}].m===${h5.m}`)&&norm(await cellsOf(li))===norm(h5.cells),'let go, it lies flipped and turned as shown');}
 // the stage list held upright on a phone: three tiles a row, the top (close, room chips) stays in view while the list scrolls
 {await ev('game.openStages()');await delay(300);const l=await ev(`(()=>{const t=[...document.querySelectorAll('#stages .stage')].slice(0,3).map(b=>b.getBoundingClientRect());const d=document.querySelector('#stages');d.scrollTop=d.scrollHeight;const top=d.querySelector('.top').getBoundingClientRect(),r=d.getBoundingClientRect();return{row:t.every(r=>Math.abs(r.y-t[0].y)<1),fit:t[2].right<=412,top:top.top>=r.top-1&&top.bottom<r.bottom,wide:document.documentElement.scrollWidth<=412}})()`);
  assert(l.row&&l.fit&&l.top&&l.wide,'phone stage list: '+JSON.stringify(l));
  const tabs=await ev(`[...document.querySelectorAll('#tier-tabs [role=tab]')].map(b=>{const r=b.getBoundingClientRect();return[r.x,r.y,r.right,r.height]})`);assert(tabs.length===5&&tabs.every(t=>Math.abs(t[1]-tabs[0][1])<1&&t[2]<=412&&t[3]>=40),'the tier tabs in one row, big enough to tap: '+JSON.stringify(tabs));
  await click(await at('#tier-tabs [data-tier="3"]'));await delay(200);assert.equal(await ev('document.querySelectorAll("#stages .stage").length'),20,'the very hard tab on a phone');}
 await send('Emulation.setTouchEmulationEnabled',{enabled:false});await send('Emulation.clearDeviceMetricsOverride');
 assert.equal(errors.length,0,JSON.stringify(errors));console.log(JSON.stringify({rugsChecked:N,rugsCleared:played.length,tiers,keyFlips:flips,keyTurns:turns,errors,chrome:await ev('navigator.userAgent')},null,1));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
