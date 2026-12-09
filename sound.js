// The cats' voices are real recordings (CC0, Freesound: see sounds/CREDITS.md; built by scripts/make-sounds.py), each cat with its own.
// The room around them (a clock, a far-off bird) and the chime for a finished rug are still synthesised.
// Nothing loads until the first sound, which is a user gesture: that also starts the room ambience.
let muted=false,ctx,bus,low,room='sunny';const buf={};
const FILES=['waves','crickets','musicbox','salgu-meow','salgu-chatter','moka-meow','moka-grumble','huchu-meow','huchu-whine','bam-meow','bam-grumble','tori-meow','tori-trill','trill','yawn','purr','land','bump'];
const NAME=['salgu','moka','huchu','bam','tori'],DISLIKE=['chatter','grumble','whine','grumble','trill'];
// Twelve cats, five recorded voices. Each of the seven newer cats speaks with the recording of the cat it is drawn from (민트 and 콩이, a new design, borrow 밤's),
// played a little faster or slower — so higher and quicker, or lower and slower, like a tape: 소라 a baby's squeak, 겨자 an old man's rumble.
const VOICE=[0,1,2,3,4,3,2,0,1,3,4,3],RATE=[1,1,1,1,1,1.3,1.22,.88,1.15,.9,.9,1.12],PICK=[1.12,.84,1.28,.78,1.36,1,1.48,.98,.94,.7,1.2,.9]; // PICK: pitch of the little "mrrp" on being picked up
export function toggleSound(){muted=!muted;if(bus)bus.gain.value=muted?0:1;return muted;}
function tone(f0,f1,dur,vol=.1,type='sine',at=0){const t=ctx.currentTime+at,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+Math.min(.03,dur*.3));g.gain.exponentialRampToValueAtTime(.0005,t+dur);o.connect(g).connect(bus);o.start(t);o.stop(t+dur+.02);}
function hush(dur,freq,vol=.05,at=0,q=.8){const t=ctx.currentTime+at,n=ctx.createBufferSource(),b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*dur),ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0005,t+dur);n.buffer=b;n.connect(f).connect(g).connect(bus);n.start(t);}
// a recording, a little higher or lower each time so the same cat never says it quite the same way twice
function play(name,vol,rate=1,at=0,loop=false,out=bus){const b=buf[name];if(!b)return null;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;s.loop=loop;s.playbackRate.value=rate*(loop?1:.96+Math.random()*.08);g.gain.value=vol;s.connect(g).connect(out);s.start(ctx.currentTime+at);return{g,s,end:ctx.currentTime+at+b.duration/s.playbackRate.value};}
// One cat speaks at a time. A voice that comes while another is speaking waits its turn if that one is nearly done (so two cats answering
// each other take turns); otherwise the one speaking is softly faded out first. A third voice arriving while one already waits is dropped,
// and so is a yawn that would talk over anybody. Purring and the room sit underneath on their own quieter bus.
export const voiceLog=[];let voiceEnd=0,voiceG=null,queued=0;
function voice(name,vol,rate=1,minor=false){if(!buf[name])return;const now=ctx.currentTime;let at=0;
 if(now<voiceEnd){if(minor||queued>now)return;if(voiceEnd-now<.8)at=voiceEnd-now+.06;else{voiceG.gain.setTargetAtTime(0,now,.04);voiceEnd=now+.15;at=.15;voiceLog.at(-1)[1]=voiceEnd;}}
 const v=play(name,vol,rate,at);if(!v)return;voiceG=v.g;queued=at?now+at:0;voiceLog.push([now+at,v.end,name]);if(voiceLog.length>64)voiceLog.shift();voiceEnd=v.end;}
// Each room's own background, very quiet: the workshop's clock and a far-off bird, the beach's waves, crickets and a slower clock at night,
// the toy shop's music box. Recordings loop (CC0, sounds/CREDITS.md); somebody purrs very softly in every room. All silent while muted.
let bed=null;const BED={beach:['waves',1.6],moon:['crickets',1.1],toyshop:['musicbox',.9]};
export function setRoom(name){room=name;if(!ctx)return;if(bed){bed.g.gain.setTargetAtTime(0,ctx.currentTime,.4);bed.s.stop(ctx.currentTime+2);bed=null;}
 const b=BED[name];if(b){if(!buf[b[0]]){setTimeout(()=>room===name&&!bed&&setRoom(name),500);return;}bed=play(b[0],0,1,0,true,low);bed.g.gain.setTargetAtTime(b[1],ctx.currentTime,.6);}}
function ambience(){let k=0;
 setInterval(()=>{if(muted)return;if(room==='sunny')hush(.03,k++%2?1900:2500,.012,0,6);else if(room==='moon'&&k++%2)hush(.03,1500,.008,0,6);},1000);
 (function bird(){setTimeout(()=>{if(!muted&&room==='sunny'){const n=2+Math.floor(Math.random()*3),f=2600+Math.random()*1200;for(let i=0;i<n;i++)tone(f,f*1.25,.09,.008,'sine',i*.13);}bird();},5000+Math.random()*9000);})();
 (function purr(){if(!play('purr',.5,.92,0,true,low))setTimeout(purr,500);})();}
export function sound(type,i=0){if(muted)return;if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();bus=ctx.createGain();
  // everything goes out through a soft limiter: a voice, a landing, the purr and the chime for a finished rug can all sound at once, and their peaks together would clip (scripts/soundcheck.cjs adds them up)
  const lim=ctx.createDynamicsCompressor();Object.assign(lim.threshold,{value:-8});Object.assign(lim.knee,{value:6});Object.assign(lim.ratio,{value:12});Object.assign(lim.attack,{value:.003});Object.assign(lim.release,{value:.15});bus.connect(lim).connect(ctx.destination);low=ctx.createGain();low.gain.value=.14;low.connect(bus);
  for(const f of FILES)fetch(`./sounds/${f}.mp3`).then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).then(b=>{buf[f]=b;}).catch(()=>{});ambience();setRoom(room);}
 ctx.resume();const v=VOICE[i],who=NAME[v],r=RATE[i];
 if(type==='clear')[523,659,784,1047].forEach((hz,j)=>tone(hz,hz*.995,.6,.045,'triangle',j*.16)); // a soft music-box run
 else if(type==='press')play('land',.22,1.5);                      // a soft squish under the finger
 else if(type==='pick')voice('trill',.4,PICK[i]);                    // "mrrp?"
 else if(type==='drop')play('land',.5,1);                           // set down on something soft
 else if(type==='place'){play('land',.5,1);play('purr',1.3,1,.15,false,low);} // and on the rug: content
 else if(type==='meow')voice(who+'-meow',.6,r);
 else if(type==='dislike')voice(who+'-'+DISLIKE[v],.5,(v===3?.94:1)*r);
 else if(type==='pop')play('bump',.5);
 else if(type==='happy'){voice('trill',.4,PICK[i]*1.12,true);play('purr',.9,1,.1,false,low);} // pleased with a neighbour: a high little mrrp and a purr
 else if(type==='yawn')voice('yawn',.22,PICK[i]*.95,true);}
