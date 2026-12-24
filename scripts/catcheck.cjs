// The twelve cats checked one by one outside the game (scripts/catview.html), as drawn and on the mirrored shape, lying and in the hand:
// no broken vertices, nothing through the floor, the spine over its own cells, the head on the shoulders, the silhouette seen from above filling its cells (70% of them or more, no cell
// under half) and all but inside them (6% of it outside at most, a quarter of a cell, nothing farther out than .16 of a cell) — also while it fidgets —,
// the mirrored pose a true mirror image, flipping there and back the same pose again, and everybody breathing.
//   node scripts/catcheck.cjs [baseUrl]      (SALGU=new: with 살구's second model; CATS=0,5: only those)
//       (start the server first: PORT=8793 node serve.cjs)
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const [base='http://127.0.0.1:8793']=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms));
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9253','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-check-')),'--window-size=1600,1200','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9253/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval failed');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:base+'/scripts/catview.html?mir=1&cols=6'+(process.env.SALGU?'&salgu='+process.env.SALGU:'')+(process.env.CATS?'&cats='+process.env.CATS:'')});for(let i=0;i<200;i++){if(await ev('window.view?.ready'))break;await delay(100);}assert(await ev('view.ready'),'viewer ready');
 // one row per cat: [name, broken vertices, lowest point above the floor, how far the spine strays off its cells, neck length in heads, share of the body outside its cells, share of its cells covered]
 const ROWS=`view.cats.map((c,i)=>{const d=(x,z)=>Math.min(...c.cells.map(([a,b])=>Math.hypot(Math.max(a-x,0,x-a-1),Math.max(b-z,0,z-b-1))));let bad=0,low=9;
  for(const m of [...c.skins,c.tail]){const a=m.mesh.geometry.attributes.position.array;for(let k=0;k<a.length;k++){if(!isFinite(a[k]))bad++;else if(k%3===1&&a[k]<low)low=a[k];}}const f=view.fit(i);
  return{n:c.name,bad,low:low-c.fl,off:Math.max(...Array.from(c.px,(x,k)=>d(x,c.pz[k]))),neck:Math.hypot(c.A[10]-c.px[0],c.A[11]-c.pz[0])/c.HS,out:f.out,cover:f.cover,least:f.least,spill:f.spill,far:f.far,sx:Array.from(c.S.slice(0,10)),W:c.W,parts:c.head.children.length}})`;
 await delay(2500);const lying=await ev(ROWS);const N=2*(process.env.CATS||'0,1,2,3,4,5,6,7,8,9,10,11').split(',').length;assert.equal(lying.length,N,'twelve cats, each as drawn and mirrored');
 // a cat may be caught mid-fidget (a paw in the air, an ear flicked): how it lies at rest is the calmest of three looks; the fidgets have their own, looser, limits below
 for(let k=0;k<2;k++){await delay(900);(await ev(ROWS)).forEach((r,i)=>{const a=lying[i];for(const f of ['out','spill','far'])a[f]=Math.min(a[f],r[f]);for(const f of ['cover','least'])a[f]=Math.max(a[f],r[f]);});}
 if(process.env.TABLE)console.log(lying.map(r=>[r.n,r.cover,r.least,r.out,r.spill,r.far].join(' ')).join('\n'));
 for(const r of lying){assert.equal(r.bad,0,r.n+': no broken vertices');assert(r.low>=0&&r.low<.06,r.n+' lies on the floor, not through it: '+r.low);assert(r.off<.02,r.n+': the spine stays over its own cells: '+r.off);
  assert(r.neck<.61,r.n+': the head is on the shoulders: '+r.neck);
  // the shape has to read from above: the silhouette fills most of its cells, every one of them, and goes over their edge only a little (a paw, an ear, a cap)
  assert(r.cover>=.7&&r.least>=.5,r.n+' fills its cells: '+JSON.stringify([r.cover,r.least]));assert(r.out<=.06&&r.spill<=.25&&r.far<=.16,r.n+' keeps inside its cells: '+JSON.stringify([r.out,r.spill,r.far]));}
 // and stays so while it fidgets (ears, tail tip, paws paddling): the worst of eight looks over six seconds
 {const worst=lying.map(r=>({n:r.n,out:0,far:0}));for(let k=0;k<8;k++){await delay(750);(await ev('view.cats.map((c,i)=>view.fit(i))')).forEach((f,i)=>{worst[i].out=Math.max(worst[i].out,f.out);worst[i].far=Math.max(worst[i].far,f.far);});}
  for(const w of worst)assert(w.out<=.08&&w.far<=.21,w.n+' fidgets inside its cells: '+JSON.stringify(w));}
 // mirrored = the same spine with every x the other way round (turned over onto its back too; one turned over onto its tummy tucks its head in and stretches, so not that)
 const readers=await ev('view.cats.map(c=>c.rolls&&Math.cos(c.lieM[51])<-.5)');
 for(let i=0;i<N;i+=2){const a=lying[i],b=lying[i+1];for(let k=0;k<10&&!readers[i];k++){const want=k%2?a.sx[k]:a.W-a.sx[k];assert(Math.abs(b.sx[k]-want)<.02,b.n+': a mirror image of '+a.n+' ('+k+': '+b.sx[k]+' vs '+want+')');}assert.equal(a.parts,b.parts,a.n+': the same cat');}
 // flipped there and back, a cat lies exactly as before; flipped in the hand it stays in the hand and keeps its shape
 assert(await ev(`view.cats.every((c,i)=>{if(i%2)return true;const was=Array.from(c.lie);view.mirror(i,true);view.mirror(i,false);return was.every((v,k)=>v===c.lie[k])&&!c.mir})`),'flipping twice gives the same pose back');
 const look=()=>ev('view.cats.map(c=>Array.from(c.skins[0].mesh.geometry.attributes.position.array.slice(0,1500)))'),a0=await look(),later=[];for(let k=0;k<3;k++){await delay(700);later.push(await look());} // three later looks, so a breath caught at its turning point still counts
 a0.forEach((s,i)=>assert(later.some(l=>s.some((v,k)=>Math.abs(v-l[i][k])>.0005)),lying[i].n+' breathes while idle'));
 await ev('view.cats.forEach((c,i)=>view.hold(i));1');await delay(2500);await ev('view.cats.forEach((c,i)=>{if(i<12)view.mirror(i,!c.mir)});1');await delay(2500);const held=await ev(ROWS);
 for(const r of held){assert.equal(r.bad,0,r.n+' held: no broken vertices');assert(r.off<.25&&r.neck<.61,r.n+' held: keeps the shape of its cells, head on: '+JSON.stringify([r.off,r.neck]));}
 assert(await ev('view.cats.every(c=>c.held)'),'flipped in the hand, still in the hand');
 await ev('view.cats.forEach((c,i)=>view.drop(i));1');await delay(2500);for(const r of await ev(ROWS)){assert.equal(r.bad,0,r.n+' set down: no broken vertices');assert(r.low>=0&&r.low<.06&&r.off<.05,r.n+' set down: lies on its cells again');}
 assert.deepEqual(errors,[],'no page errors');
 console.log(JSON.stringify({cats:N,worstOut:lying.reduce((a,r)=>r.out>a[1]?[r.n,r.out]:a,['',0]),leastCover:lying.reduce((a,r)=>r.cover<a[1]?[r.n,r.cover]:a,['',1]),emptiestCell:lying.reduce((a,r)=>r.least<a[1]?[r.n,r.least]:a,['',1]),farthest:lying.reduce((a,r)=>r.far>a[1]?[r.n,r.far]:a,['',0]),ok:true}));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
