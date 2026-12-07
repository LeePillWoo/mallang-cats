// The cats' voices are real recordings (CC0, Freesound: see sounds/CREDITS.md; built by scripts/make-sounds.py), each cat with its own.
// The room around them (a clock, a far-off bird) and the chime for a finished rug are still synthesised.
// Nothing loads until the first sound, which is a user gesture: that also starts the room ambience.
let muted=false,ctx,bus;const buf={};
const FILES=['salgu-meow','salgu-chatter','moka-meow','moka-grumble','huchu-meow','huchu-whine','bam-meow','bam-grumble','tori-meow','tori-trill','trill','yawn','purr','land','bump'];
const NAME=['salgu','moka','huchu','bam','tori'],DISLIKE=['chatter','grumble','whine','grumble','trill'],PICK=[1.12,.84,1.28,.78,1.36]; // pitch of the little "mrrp" on being picked up
export function toggleSound(){muted=!muted;if(bus)bus.gain.value=muted?0:1;return muted;}
function tone(f0,f1,dur,vol=.1,type='sine',at=0){const t=ctx.currentTime+at,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+Math.min(.03,dur*.3));g.gain.exponentialRampToValueAtTime(.0005,t+dur);o.connect(g).connect(bus);o.start(t);o.stop(t+dur+.02);}
function hush(dur,freq,vol=.05,at=0,q=.8){const t=ctx.currentTime+at,n=ctx.createBufferSource(),b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*dur),ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0005,t+dur);n.buffer=b;n.connect(f).connect(g).connect(bus);n.start(t);}
// a recording, a little higher or lower each time so the same cat never says it quite the same way twice
function play(name,vol,rate=1,at=0,loop=false){const b=buf[name];if(!b)return null;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;s.loop=loop;s.playbackRate.value=rate*(loop?1:.96+Math.random()*.08);g.gain.value=vol;s.connect(g).connect(bus);s.start(ctx.currentTime+at);return g;}
function ambience(){let k=0; // a clock, a far-off bird now and then, and somebody purring very softly (all silent while muted)
 setInterval(()=>{if(!muted)hush(.03,k++%2?1900:2500,.012,0,6);},1000);
 (function bird(){setTimeout(()=>{if(!muted){const n=2+Math.floor(Math.random()*3),f=2600+Math.random()*1200;for(let i=0;i<n;i++)tone(f,f*1.25,.09,.008,'sine',i*.13);}bird();},5000+Math.random()*9000);})();
 (function purr(){if(!play('purr',.12,.92,0,true))setTimeout(purr,500);})();}
export function sound(type,i=0){if(muted)return;if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();bus=ctx.createGain();bus.connect(ctx.destination);
  for(const f of FILES)fetch(`./sounds/${f}.mp3`).then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).then(b=>{buf[f]=b;}).catch(()=>{});ambience();}
 ctx.resume();const who=NAME[i];
 if(type==='clear')[523,659,784,1047].forEach((hz,j)=>tone(hz,hz*.995,.6,.045,'triangle',j*.16)); // a soft music-box run
 else if(type==='press')play('land',.22,1.5);                      // a soft squish under the finger
 else if(type==='pick')play('trill',.4,PICK[i]);                    // "mrrp?"
 else if(type==='drop')play('land',.5,1);                           // set down on something soft
 else if(type==='place'){play('land',.5,1);play('purr',.28,1,.15);} // and on the rug: content
 else if(type==='meow')play(who+'-meow',.6);
 else if(type==='dislike')play(who+'-'+DISLIKE[i],.5,i===3?.94:1);
 else if(type==='pop')play('bump',.5);
 else if(type==='yawn')play('yawn',.22,PICK[i]*.95);}
