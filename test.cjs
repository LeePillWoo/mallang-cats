// Real Chrome smoke test; only Node built-ins, no downloaded test dependencies.
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'mallang-chrome-'));
const proc=spawn(chrome,['--headless=new','--no-first-run','--remote-debugging-port=9227',`--user-data-dir=${profile}`,'--window-size=1440,1000','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
(async()=>{
 let tabs;
 for(let i=0;i<50;i++){try{tabs=await(await fetch('http://127.0.0.1:9227/json')).json();break;}catch{await delay(100);}}
 assert(tabs,'Chrome debugging endpoint');
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errors.push(m.params.entry);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Log.enable');
 await send('Page.navigate',{url:'file:///'+path.join(__dirname,'index.html').replaceAll('\\','/')});
 for(let i=0;i<50;i++){if(await ev('document.readyState==="complete" && typeof cats!=="undefined"'))break;await delay(100);}
 await ev(`window.audioPeaks=[];window.audioStarts=0;const baseGain=AudioContext.prototype.createGain;AudioContext.prototype.createGain=function(){const g=baseGain.call(this),a=this.createAnalyser();g.connect(a);const values=new Float32Array(a.fftSize);setTimeout(()=>{a.getFloatTimeDomainData(values);audioPeaks.push(Math.max(...values.map(Math.abs)));},80);return g;};const baseStart=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...args){audioStarts++;return baseStart.apply(this,args);};`);
 const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
 const key=async(k,code=k)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code});};
 const geometry=()=>ev(`({scale,origin,stage:(()=>{const r=$('#stage').getBoundingClientRect();return {x:r.x,y:r.y}})(),cats:cats.map(c=>({x:c.x,y:c.y,cells:c.cells,placed:c.placed}))})`);
 async function startDrag(i){const g=await geometry(),c=g.cats[i],[hx,hy]=c.cells[0];const x=g.stage.x+(c.x+hx*64+32)*g.scale,y=g.stage.y+(c.y+hy*64+32)*g.scale;await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y);assert.equal(await ev('drag?.c.id'),i);return {g,hx,hy};}
 async function moveTo(i,x,y,release=true){const {g,hx,hy}=await startDrag(i);const px=g.stage.x+(g.origin.x+x*64+hx*64+32)*g.scale,py=g.stage.y+(g.origin.y+y*64+hy*64+32)*g.scale;await mouse('mouseMoved',px,py);if(release)await mouse('mouseReleased',px,py);}
 fs.mkdirSync(path.join(__dirname,'screenshots'),{recursive:true});
 async function shot(name){await delay(130);const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'screenshots',name),Buffer.from(r.data,'base64'));}
 await shot('01-cats.png');
 await moveTo(0,0,0,false);await shot('02-stretch.png');await key('Escape');
 await moveTo(0,-2,-2);assert.equal(await ev('cats[0].placed'),false,'outside rejected');
 await moveTo(0,0,0);await moveTo(1,0,0);assert.equal(await ev('cats[1].placed'),false,'overlap rejected');
 // Click gives a squish + meow. Every rotation goes through a keyboard event.
 let g=await geometry();let x=g.stage.x+(g.cats[1].x+32)*g.scale,y=g.stage.y+(g.cats[1].y+32)*g.scale;await mouse('mousePressed',x,y);await mouse('mouseReleased',x,y);await delay(400);
 assert(await ev('audioStarts>=3 && audioPeaks.some(x=>x>0.001) && ctx.state==="running"'),'audio signal produced');
 const soundBefore=await ev('audioStarts');await ev("$('#sound').click()");await ev("sound('meow')");assert.equal(await ev('audioStarts'),soundBefore,'mute suppresses oscillators');await ev("$('#sound').click()");
 for(let n=0;n<4;n++){
  if(n===0)await ev("$('#reset').click()");
  const targets=await ev('solution(level)');
  for(let i=0;i<5;i++){
   const minX=Math.min(...targets[i].map(v=>v[0])),minY=Math.min(...targets[i].map(v=>v[1]));
   const target=targets[i].map(v=>[v[0]-minX,v[1]-minY].join(',')).sort().join(';');
   // Focus the cat by real click, then turn until its silhouette matches the fixture.
   await startDrag(i);await key('Escape');
   for(let r=0;r<4;r++){const shape=await ev(`cats[${i}].cells.map(v=>v.join(',')).sort().join(';')`);if(shape===target)break;await key('r','KeyR');}
   assert.equal(await ev(`cats[${i}].cells.map(v=>v.join(',')).sort().join(';')`),target);
   await moveTo(i,minX,minY);assert.equal(await ev(`cats[${i}].placed`),true,`level ${n+1}, cat ${i}`);
  }
  assert.equal(await ev("$('#celebration').hidden"),false);assert.equal(await ev("$('#count').textContent"),'20 / 20');
  if(n===0)await shot('03-clear.png');
  if(n<3)await ev("$('#next').click()");
 }
 assert.equal(errors.length,0,JSON.stringify(errors));
 console.log(JSON.stringify({chrome:await ev('navigator.userAgent'),levelsCleared:4,checks:['drag','rotate','invalid drop','overlap','click/meow','mute','audio signal','clear','no console errors'],audioPeak:await ev('Math.max(...audioPeaks)'),screenshots:3},null,2));
 await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
