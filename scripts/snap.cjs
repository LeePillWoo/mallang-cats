// Screenshot helper: node scripts/snap.cjs <out.png> [url] [width] [height] [js-before] [wait-ms] [mobile]
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const [out,url='http://127.0.0.1:8791/?order=01234',W='1440',H='1000',js='',wait='2500',mobile='']=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms));
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--remote-debugging-port=9243','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-snap-')),'--window-size='+W+','+H,'about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9243/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});return r.exceptionDetails?{error:r.exceptionDetails.exception?.description}:r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:+W,height:+H,deviceScaleFactor:mobile?2:1,mobile:!!mobile});if(mobile)await send('Emulation.setTouchEmulationEnabled',{enabled:true});
 await send('Page.navigate',{url});for(let i=0;i<150;i++){if(await ev('window.game?.ready'))break;await delay(100);}
 let res=null;if(js)res=await ev(js);await delay(+wait);fs.writeFileSync(out,Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 console.log(JSON.stringify({res,errors:errors.slice(0,6)}));await send('Browser.close');})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
