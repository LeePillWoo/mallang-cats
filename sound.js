import {cats} from "./puzzle.js";
// Everything is synthesised: no audio files. The first sound (a user gesture) also starts the quiet room ambience.
let muted=false,ctx,bus;
export function toggleSound(){muted=!muted;if(bus)bus.gain.value=muted?0:1;return muted;}
function tone(f0,f1,dur,vol=.1,type='sine',at=0){const t=ctx.currentTime+at,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+Math.min(.03,dur*.3));g.gain.exponentialRampToValueAtTime(.0005,t+dur);o.connect(g).connect(bus);o.start(t);o.stop(t+dur+.02);}
function hush(dur,freq,vol=.05,at=0,q=.8){const t=ctx.currentTime+at,n=ctx.createBufferSource(),b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*dur),ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0005,t+dur);n.buffer=b;n.connect(f).connect(g).connect(bus);n.start(t);}
function ambience(){let k=0; // a clock, a far-off bird now and then, and a low purr
 setInterval(()=>hush(.03,k++%2?1900:2500,.012,0,6),1000);
 (function bird(){setTimeout(()=>{const n=2+Math.floor(Math.random()*3),f=2600+Math.random()*1200;for(let i=0;i<n;i++)tone(f,f*1.25,.09,.008,'sine',i*.13);bird();},5000+Math.random()*9000);})();
 const o=ctx.createOscillator(),l=ctx.createOscillator(),lg=ctx.createGain(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.type='sawtooth';o.frequency.value=27;f.type='lowpass';f.frequency.value=170;g.gain.value=.03;l.frequency.value=.4;lg.gain.value=.02;
 l.connect(lg).connect(g.gain);o.connect(f).connect(g).connect(bus);o.start();l.start();}
export function sound(type,i=0){if(muted)return;if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();bus=ctx.createGain();bus.connect(ctx.destination);ambience();}ctx.resume();const f=cats[i].pitch;
 if(type==='clear')[523,659,784,1047].forEach((hz,j)=>tone(hz,hz*.8,.32,.1,'sine',j*.14));
 else if(type==='press')tone(f*.45,f*.3,.25,.1,'triangle');
 else if(type==='pick')tone(f*.7,f*1.2,.2,.08);
 else if(type==='drop'){tone(f*.65,f*.4,.3,.1);hush(.12,160,.12);}
 else if(type==='meow'){tone(f,f*1.4,.12,.1);tone(f*1.4,f*.8,.25,.09,'sine',.1);}
 else if(type==='chatter')for(let j=0;j<5;j++)tone(f*(1.1+j%2*.25),f*.9,.08,.07,'triangle',j*.1);      // 살구: talkative protest
 else if(type==='grumble')tone(f*.28,f*.2,.7,.09,'sawtooth');                                            // 모카: low "mrrr"
 else if(type==='whine'){tone(f*1.5,f*1.1,.5,.06);tone(f*1.6,f*1.0,.4,.05,'sine',.45);}                    // 후추: wavering whimper
 else if(type==='hiss')hush(.5,5200,.09,0,.6);                                                             // 밤
 else if(type==='trill')for(let j=0;j<3;j++)tone(f*(1+j*.2),f*(1.3+j*.2),.09,.07,'sine',j*.09);          // 토리: playful chirrup
 else if(type==='pop'){tone(320,110,.16,.12);hush(.08,300,.08);}
 else if(type==='yawn')tone(f*.8,f*.45,.9,.035);}
