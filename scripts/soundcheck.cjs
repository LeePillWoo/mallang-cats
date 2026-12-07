// The sounds checked without ears: every recording's level and peak (ffmpeg), how loud each event comes out with the gain sound.js gives it,
// what the loudest pile-up adds up to, and — in real Chrome — that the voices keep their rule: one cat speaks at a time.
//   node scripts/soundcheck.cjs [baseUrl]      (start the server first: PORT=8793 node serve.cjs; needs ffmpeg)
const {spawn,spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const [base='http://127.0.0.1:8793']=process.argv.slice(2),delay=ms=>new Promise(r=>setTimeout(r,ms)),dir=path.join(__dirname,'..','sounds'),dB=x=>20*Math.log10(x),lin=d=>10**(d/20);
// ---- the files: nothing clipped, the voices all about as loud as each other
const F={};for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.mp3'))){const r=spawnSync('ffmpeg',['-hide_banner','-i',path.join(dir,f),'-af','volumedetect','-f','null','-'],{encoding:'utf8'}).stderr;
 F[f.slice(0,-4)]={mean:+/mean_volume: (-?[\d.]+)/.exec(r)[1],max:+/max_volume: (-?[\d.]+)/.exec(r)[1],sec:(([h,m,s])=>h*3600+m*60+ +s)(/Duration: ([\d:.]+)/.exec(r)[1].split(':'))};}
const voices=Object.keys(F).filter(n=>/-(meow|chatter|grumble|whine|trill)$/.test(n)||n==='trill');
for(const [n,f] of Object.entries(F))assert(f.max<=-1,n+' is not clipped: peak '+f.max+' dB');
const means=voices.map(n=>F[n].mean);assert(Math.max(...means)-Math.min(...means)<=3,'the voices are within 3 dB of each other: '+JSON.stringify(means));
// ---- as played: [file, gain in sound.js (× the quiet bus where it applies)]
const LOW=.14,PLAY={'meow (tap)':['salgu-meow',.6],'dislike (hover)':['salgu-chatter',.5],'mrrp (pick up)':['trill',.4],yawn:['yawn',.22],'land (put down)':['land',.5],'press':['land',.22],'pushed off':['bump',.5],'purr (on the rug)':['purr',1.3*LOW],'purr (room)':['purr',.5*LOW],'waves (beach)':['waves',1.6*LOW],'crickets (night)':['crickets',1.1*LOW],'music box (toy shop)':['musicbox',.9*LOW]};
const played=Object.fromEntries(Object.entries(PLAY).map(([k,[f,g]])=>[k,{mean:+(F[f].mean+dB(g)).toFixed(1),peak:+(F[f].max+dB(g)).toFixed(1)}]));
// the loudest pile-up: the last cat set down while a voice is still speaking, the rug's chime (four tones of .045), both purrs and the loudest room
const loudestVoice=Math.max(...voices.map(n=>lin(F[n].max)*.6)),pile=loudestVoice+lin(F.land.max)*.5+4*.045+lin(F.purr.max)*(1.3+.5)*LOW+lin(F.waves.max)*1.6*LOW;
// voices against the things under them: a voice should stand at least 8 dB over the purr and the room
for(const k of ['purr (on the rug)','purr (room)','waves (beach)','crickets (night)','music box (toy shop)'])assert(played['meow (tap)'].mean-played[k].mean>=8,k+' stays under the voices: '+played[k].mean);
assert(played.yawn.mean<played['meow (tap)'].mean-8,'a yawn is much quieter than a meow');
// ---- the rule, in the page: a storm of voices from all twelve cats; no two may sound together (a cut-off voice gets .15 s to fade)
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=9257','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'mallang-sound-')),'about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;(async()=>{let tabs;for(let i=0;i<60;i++){try{tabs=await(await fetch('http://127.0.0.1:9257/json')).json();break;}catch{await delay(100);}}
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let seq=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'eval failed');return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:base+'/'});await delay(2500);
 const log=await ev(`(async()=>{const S=await import('./sound.js'),wait=ms=>new Promise(r=>setTimeout(r,ms));S.sound('press',0);await wait(2500);
  const kinds=['meow','dislike','pick','yawn'];for(let k=0;k<60;k++){S.sound(kinds[k%4],k*5%12);if(k%7===0)S.sound('place',k%12);await wait([40,130,260,520,900][k%5]);}await wait(1500);return S.voiceLog.map(v=>[+v[0].toFixed(3),+v[1].toFixed(3),v[2]]);})()`);
 assert(log.length>=15,'voices were spoken: '+log.length);let worst=0,gap=9;for(let i=1;i<log.length;i++){const over=log[i-1][1]-log[i][0];worst=Math.max(worst,over);gap=Math.min(gap,-over);}
 assert(worst<=.005,'no two voices sound together: overlap '+worst.toFixed(3)+' s');
 console.log(JSON.stringify({files:F,played,pileUp:{peak:+pile.toFixed(2),dB:+dB(pile).toFixed(1),note:pile>1?'over full scale without the limiter in sound.js':'under full scale'},voices:{spoken:log.length,worstOverlap:+worst.toFixed(3),ofSixtyAsked:60},ok:true},null,1));await send('Browser.close');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();proc.kill();});
