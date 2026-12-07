// The twelve cats next to their concept sheets, and the pose sheets (as drawn, mirrored, in the hand). Pictures go to screenshots/cats12/.
//   node scripts/catsheet.cjs [baseUrl] [only: 5,11 | all | poses]      (start the server first; needs ffmpeg)
// compare-<name>.png: the concept sheet | the 3D cat on its cells | its four faces (plain, startled, asleep, cross)
const {spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const [base='http://127.0.0.1:8793',only='all']=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms)),root=path.join(__dirname,'..'),out=path.join(root,'screenshots','cats12'),ref=path.join(root,'concept','cats','v3'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mallang-cats12-'));fs.mkdirSync(out,{recursive:true});
const NAMES=['salgu','moka','huchu','bam','tori','mint','sora','jadu','rosie','gyeoja','dari','kongi'];
// where each cat is on the concept sheets: [file, crop x,y,w,h] (no crop = the whole sheet)
const REF=[['poses-existing.png',40,20,460,480],['poses-existing.png',535,20,475,480],['poses-existing.png',1040,20,460,480],['poses-existing.png',160,520,535,480],['poses-existing.png',720,520,640,480],
 ['new1.png'],['var-huchu.png'],['var-salgu.png'],['var-moka.png'],['var-bam.png'],['var-tori.png'],['var-new1.png']];
const W=1520,H=760,ff=a=>execFileSync('ffmpeg',['-y','-loglevel','error',...a]);
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9251','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-sheet-')),`--window-size=${W},${H}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9251/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval failed');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');
 const open=async(q,w=W,h=H)=>{await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:base+'/scripts/catview.html?'+q});for(let i=0;i<200;i++){if(await ev('window.view?.ready'))break;await delay(100);}};
 const shot=async file=>fs.writeFileSync(file,Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 const ids=only==='all'?NAMES.map((_,i)=>i):only==='poses'?[]:only.split(',').map(Number);
 for(const id of ids){const n=NAMES[id],f=k=>path.join(tmp,`${n}-${k}.png`);
  await open(`cats=${id}&awake=1&dpr=2`,H,H);await ev('view.focus(0,.45);1');await delay(1500);await shot(f('body'));
  let k=0;for(const mood of ['plain','startle','sleep','cross']){await ev(`view.mood(0,'${mood}');view.focus(0,.66,true);1`);await delay(mood==='sleep'?2600:1100);await shot(f('face'+k++));}
  const r=REF[id],crop=r.length>1?`crop=${r[3]}:${r[4]}:${r[1]}:${r[2]},`:'';
  ff(['-i',path.join(ref,r[0]),'-i',f('body'),'-i',f('face0'),'-i',f('face1'),'-i',f('face2'),'-i',f('face3'),'-filter_complex',
   `[0]${crop}scale=-2:${H},pad=iw+16:ih:0:0:white[a];[1]scale=${H}:${H}[b];[2]scale=${H/2}:${H/2}[c];[3]scale=${H/2}:${H/2}[d];[4]scale=${H/2}:${H/2}[e];[5]scale=${H/2}:${H/2}[g];[c][d]hstack[t];[e][g]hstack[u];[t][u]vstack[fc];[a][b][fc]hstack=inputs=3`,
   path.join(out,`compare-${n}.png`)]);}
 if(only==='all'||only==='poses'){ // everyone at once: as drawn and mirrored side by side; in the hand; and the whole roster
  await open('awake=1&cols=6',1900,1150);await delay(1800);await shot(path.join(out,'roster.png'));
  await open('awake=1&cols=4',1536,1300);await delay(1800);await shot(path.join(tmp,'roster4.png')); // the roster in the concept sheet's order (four across), beside that sheet
  ff(['-i',path.join(ref,'all12.png'),'-i',path.join(tmp,'roster4.png'),'-filter_complex','[0]scale=-2:1100,pad=iw+16:ih:0:0:white[a];[1]scale=-2:1100[b];[a][b]hstack',path.join(out,'compare-all12.png')]);
  await open('awake=1&mir=1&cols=6&zoom=1',2300,1900);await delay(1800);await shot(path.join(out,'poses-mirrored.png'));
  await open('awake=1&mir=1&cols=6&held=1',2300,1900);await delay(2500);await shot(path.join(out,'poses-held.png'));}
 console.log(JSON.stringify({done:ids.map(i=>NAMES[i]),errors:errors.slice(0,6)}));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
