import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {PIECES,pieceById,levels as hundred,TIERS as LEVELS,TIER_CATS,ROOMS,NAGS,rotate,mirror,orient as lay,cellsOf,holesOf} from './puzzle.js';
import {sound,toggleSound,setRoom} from './sound.js';
import {shared,SUN,mesh} from './look.js';
import * as Cats from './cats.js';
import * as Cushion from './cushion.js';
import * as Social from './social.js';
import * as Naptime from './naptime.js';
import {wishRugs} from './wish-rugs.js';
import {granted,allGranted,fillings,help,wishText} from './wishes.js';
import {buildRoom,puffGeo,rugGeo,rugTex} from './room.js';

// The hundred rugs, then the ones where the cats ask for something too (wishes.js), a tab of their own in the stage list.
const levels=[...hundred,...wishRugs],WISH=LEVELS.length,TIERS=[...LEVELS,'부탁'],numberOf=k=>k<hundred.length?[k+1,hundred.length]:[k+1-hundred.length,wishRugs.length];
const SURFACE={floor:-.05,board:.1225};
// Held, a cat rides low over the rug (HOLD), and the camera's slant (CAM: up, back) is undone so it is seen right over the cells it would take.
const HOLD=.8,UNDER=.58,SHRINK=.9,CAM=[24,5.9],SLANT=CAM[1]/CAM[0];
const support=c=>c.placed?SURFACE.board:SURFACE.floor;
const $=s=>document.querySelector(s),canvas=$('#scene'),now=()=>performance.now()/1000;
const phone=matchMedia('(pointer:coarse)').matches;
const scene=new T.Scene();scene.background=new T.Color('#e0b06a');
const renderer=new T.WebGLRenderer({canvas,antialias:!phone,preserveDrawingBuffer:true,powerPreference:'high-performance'});
// Quality steps: start by device class, then step down once if the first seconds run slow (?quality=0..2 pins it).
const pinned=new URLSearchParams(location.search).get('quality');let quality=pinned?+pinned:phone?1:2;const applyQuality=()=>{renderer.setPixelRatio(Math.min(devicePixelRatio,[1,1.5,2][quality]));sun.shadow.mapSize.setScalar([1024,1024,2048][quality]);sun.shadow.map?.dispose();sun.shadow.map=null;room.setQuality(quality);resize();};
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;
const camera=new T.OrthographicCamera(-9,9,5,-5,.1,100);
const sun=new T.DirectionalLight('#fff',1);sun.position.copy(SUN).multiplyScalar(22);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:60});sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;sun.shadow.radius=5;scene.add(sun);
const room=buildRoom(scene),board=new T.Group(),preview=new T.Group(),mats=new T.Group();scene.add(board,preview,mats);
const PUFF=puffGeo(.42,20,10),RUG=puffGeo(.3,72,12);
let origin={x:-2.5,z:-2},cats=[],selected=null,drag=null,level=0,stage=0,run=[],allowed=new Set(),rug=new Set(),ready=false,portrait=false,view={k:1,x:0,z:0},slots=[],bounds=null;
const models={};
// Cats with a model are drawn by cats.js, the others as cushions (cushion.js); both answer to the same calls.
const act=c=>c.cushion?Cushion:Cats,tick=(c,...a)=>act(c).tick(c,...a),lift=(c,...a)=>act(c).lift(c,...a),land=(c,...a)=>act(c).land(c,...a),press=(c,...a)=>act(c).press(c,...a),
 unpress=c=>act(c).unpress(c),hover=(c,by,fond)=>act(c).hover(c,by,fond),shove=(c,by)=>act(c).shove(c,by),say=(c,...a)=>act(c).say(c,...a);
// The twelve-cat cats.js (makeCat(gltf,id,mirror) and mirror(c,on)) draws any cat with an assets/cat-<id>.glb. The five-cat one before it still fits
// 살구, 모카 and 후추 (their old shapes are their pieces), lying on their cells turned and, flipped, mirrored by scale like the cushions.
const TWELVE=typeof Cats.mirror==='function';
function makeBody(p){const g=models[p.cat];if(!g)return Cushion.makeCushion(p);const scene=g.scene.clone(true);
 const c=TWELVE?Cats.makeCat({scene},p.cat,false):Cats.makeCat({scene},p.cat,p.cat,false,false);c.selfMirror=TWELVE;return c;}
// Flipped, a cat lies on its cells mirrored left to right (x -> W-1-x). cats.js mirrors the twelve-cat pose itself; anything else is mirrored with
// scale.x = -1 and shifted back over its cells by shiftX (orient() turns that shift with the body).
function setMirror(c,on,zc){c.m=on?1:0;if(c.selfMirror)Cats.mirror(c,!!on,zc);else{c.model.scale.x=on?-1:1;c.shiftX=on?size(c.base)[0]:0;}}
const key=(x,y)=>`${x},${y}`,ga=n=>n+((n.charCodeAt(n.length-1)-0xAC00)%28?'이':'가'); // 밤이 / 살구가
const size=cs=>[Math.max(...cs.map(v=>v[0]))+1,Math.max(...cs.map(v=>v[1]))+1];
// Each blanket is a square its cat fits on whichever way it is turned or flipped, laid once per rug: a cat sent home turned some other way
// just lies on it that way (homeTurns, homeM), in the middle, and nothing else moves.
const homeSize=c=>{const m=Math.max(...size(c.base));return[m,m];};
const homeAt=c=>{const s=slots[c.k],m=homeSize(c)[0],[w,h]=size(c.cells);return new T.Vector3(s[0]+(m-w)/2,SURFACE.floor,s[1]+(m-h)/2);};
// Which rugs you have finished, kept in this browser only (a private window, or storage turned off, simply starts fresh and still plays).
// A rug is known by its shape and its cats, not its number or name, so making more rugs later keeps what was finished; a finished rug that is
// no longer in the game is let go of.
const STORE='mallang-ubongo-cleared',rugKey=l=>l.map.join('/')+'|'+l.pieces.join();let cleared=new Set();
try{const known=new Set(levels.map(rugKey));cleared=new Set(JSON.parse(localStorage.getItem(STORE)||'[]').filter(k=>known.has(k)));}catch{}
const isDone=l=>cleared.has(rugKey(l));

// ---- layout: the rug sits in the middle; waiting cats lie on their own blankets beside it (landscape) or above and below it (portrait),
// in columns (rows) that grow outward from the rug. A few column lengths are tried and the one that lets the camera come closest wins.
const reach=(b,aspect)=>Math.max(Math.max(b.x1-b.x0,7.5)/2,Math.max(b.z1-b.z0,portrait?0:8.5)/2*aspect); // half the width the camera must show
function arrange(extra){const l=levels[level],w=l.map[0].length/2,h=l.map.length/2,G=.75,sides=[[],[]],area=[0,0],at=[];
 cats.forEach(c=>{const s=area[0]<=area[1]?0:1,[bw,bh]=homeSize(c);sides[s].push({c,bw,bh});area[s]+=bw*bh;});
 let x0=-w-1,x1=w+1,z0=-h-1,z1=h+1;
 sides.forEach((list,s)=>{const lim=(portrait?Math.max(2*w+1.5,6):Math.max(2*h+1.5,6.5))+extra,lines=[[]];let used=0;
  for(const p of list){const along=portrait?p.bw:p.bh;if(lines.at(-1).length&&used+along>lim){lines.push([]);used=0;}lines.at(-1).push(p);used+=along+G;}
  let edge=portrait?(s?h+1.5:-h-1.5):(s?w+1.7:-w-1.7); // the first line starts this far out from the middle, past the rug's fringe
  for(const line of lines){if(!line.length)continue;const across=Math.max(...line.map(p=>portrait?p.bh:p.bw)),len=line.reduce((a,p)=>a+(portrait?p.bw:p.bh),0)+G*(line.length-1);let u=-len/2;
   const near=s?edge:edge-across; // where this line starts, across it
   for(const p of line){const pad=(across-(portrait?p.bh:p.bw))/2,sx=portrait?u:near+pad,sz=portrait?near+pad:u;at[p.c.k]=[sx,sz];u+=(portrait?p.bw:p.bh)+G;
    x0=Math.min(x0,sx);x1=Math.max(x1,sx+p.bw);z0=Math.min(z0,sz);z1=Math.max(z1,sz+p.bh);}
   edge+=s?across+G:-(across+G);}});
 return{slots:at,bounds:{x0:x0-.5,x1:x1+.5,z0:z0-1.1,z1:z1+.6}};} // a little more room at the top for what the cats say
function layout(){const r=canvas.getBoundingClientRect(),aspect=r.width?r.width/r.height:1.5;portrait=aspect<.9;let best=null;
 for(const extra of [0,1.5,3,4.5,6,8,10]){const a=arrange(extra);a.reach=reach(a.bounds,aspect);if(!best||a.reach<best.reach-.01)best=a;}({slots,bounds}=best);}
const plan=()=>slots.join(';');
function resize(){const r=canvas.getBoundingClientRect();if(!r.width)return;const aspect=r.width/r.height,old=plan();layout();
 const b=bounds,span=reach(b,aspect)/view.k,cx=view.k===1?(b.x0+b.x1)/2:view.x,cz=view.k===1?(b.z0+b.z1)/2:view.z;
 Object.assign(camera,{left:-span,right:span,top:span/aspect,bottom:-span/aspect});camera.position.set(cx,CAM[0],cz+CAM[1]);camera.lookAt(cx,0,cz);camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false);
 room.place({x0:cx-span,x1:cx+span,z0:cz-span/aspect+.4,z1:cz+span/aspect+.6},{x0:origin.x-.75,x1:-origin.x+.75,z0:origin.z-.75,z1:-origin.z+.75}); // what the camera shows, and the rug (things go round it, not over the cats)
 if(ready&&plan()!==old){layMats();cats.forEach(c=>{if(c.fly?.home)c.fly.to.copy(homeAt(c));else if(!c.placed&&drag?.c!==c&&!c.fly)home(c);});}}
// a little blanket on the floor for each waiting cat, so nobody naps on bare boards
function layMats(){clearGroup(mats);cats.forEach(c=>{const s=slots[c.k],[w,h]=homeSize(c),m=mesh(RUG,{color:room.theme.mats[c.k%5],fur:1},false);
  m.scale.set(w/2+.16,.03,h/2+.16);m.position.set(s[0]+w/2,-.065,s[1]+h/2);m.rotation.y=[.06,-.05,.04,-.07,.05][c.k%5];mats.add(m);});}
function home(c){c.turns=c.homeTurns;if(c.m!==c.homeM)setMirror(c,c.homeM);c.cells=lay(c.base,c.m,c.turns);orient(c);c.root.position.copy(homeAt(c));c.lean=0;}
// Back to its own blanket, turned (and flipped) the way it is now. The blankets and the waiting line stay as they are.
function goHome(c,h){c.homeTurns=c.turns;c.homeM=c.m;fly(c,homeAt(c),h);c.fly.home=true;}
function fits(c,x,y){return c.cells.every(([a,b])=>allowed.has(key(x+a,y+b))&&!cats.some(o=>o!==c&&o.placed&&o.cells.some(([u,v])=>o.gx+u===x+a&&o.gz+v===y+b)));}
function clearGroup(g){while(g.children.length){const m=g.children.pop();m.traverse(o=>{if(o.isMesh){if(o.geometry!==PUFF&&o.geometry!==RUG)o.geometry.dispose();o.material.uniforms?.map?.value?.dispose();o.material.dispose();}});m.parent=null;}}
// The cats on this rug and nobody else: one per piece, each a different cat (the cushions share their few shapes, so only their materials go).
function spawn(){for(const c of cats){scene.remove(c.root);c.root.traverse(o=>{if(o.isMesh&&!c.cushion)o.geometry.dispose();if(o.material)o.material.dispose();});c.ftex?.dispose();c.emote?.material.map.dispose();}
 cats=[];
 levels[level].pieces.forEach((id,k)=>{const p=pieceById[id],c=makeBody(p);
  Object.assign(c,{k,piece:p,name:p.name,base:p.cells,cells:p.cells.map(a=>[...a]),m:0,shiftX:0,turns:0,homeTurns:0,homeM:0,placed:false,gx:0,gz:0,lean:0});c.model.userData.cat=c;
  c.pivot=new T.Group();c.root.add(c.pivot);c.pivot.add(c.model);c.sc=1; // held, it shrinks a little about the middle of its cells (frame())
  scene.add(c.root);cats.push(c);});}
function load(n){if(drag)finish(true);Naptime.stop(true);hintGlow.visible=false;hint=null;stage=n;level=run[n];selected=null;$('#celebration').hidden=true;const l=levels[level];
 $('#level-number').textContent=numberOf(level).map(v=>String(v).padStart(2,'0')).join(' / ');$('#level-number').dataset.done=isDone(l);$('#level-tier').textContent=TIERS[l.tier];$('#level-tier').dataset.tier=l.tier;$('#level-title').textContent=l.name;
 // the room this rug is laid in (?room=beach shows any rug in any room)
 const th=room.use(new URLSearchParams(location.search).get('room')||l.room||'sunny');setRoom(th.name);$('#room-label').textContent=th.label;$('#viewport').dataset.room=th.name;$('#viewport').style.background=th.bg;
 clearGroup(board);clearGroup(preview);const W=l.map[0].length,H=l.map.length,at=(x,z)=>l.map[z]?.[x]==='#';origin={x:-W/2,z:-H/2};allowed=new Set(cellsOf(l).map(v=>key(...v)));
 const holes=holesOf(l); // the spots the rug closes round, each taken by one of the room's things (the rug's own kind, else a mix)
 rug=new Set([...allowed,...holes.map(v=>key(...v))]);
 // the nap rug, cut to the board's shape (fringed down both outer sides in the workshop, painted in the other rooms), with soft squares to lie on
 const M=.75,cl=[...rug].map(k=>k.split(',').map(Number)),R=th.rug,rg=rugGeo(cl,M,.08,R.scallop||0),r=mesh(rg,R.paint?{color:'#ffffff',map:rugTex(rg,cl,R.paint),fur:1}:{color:R.color,fur:1},false);r.position.set(origin.x,0,origin.z);board.add(r);
 const edge=(z,s)=>{let e=null;for(const [a,b] of cl){const dz=Math.max(b-z,0,z-b-1);if(dz>=M)continue;const v=s<0?a-(M**4-dz**4)**.25:a+1+(M**4-dz**4)**.25;if(e===null||(s<0?v<e:v>e))e=v;}return e;}; // where the rug ends, seen from that side
 if(R.fringe)for(let z=-M+.125;z<H+M;z+=.25)for(const s of [-1,1]){const e=edge(z,s);if(e===null)continue;const f=mesh(new T.BoxGeometry(.3,.03,.07),{color:R.fringe,fur:1},false);f.position.set(origin.x+e+s*.1,0,origin.z+z);board.add(f);}
 for(const k of allowed){const [x,z]=k.split(',').map(Number),t=mesh(PUFF,{color:R.tiles[(x+z)%2],fur:.8},false);t.scale.set(.47,.05,.47);t.position.set(origin.x+x+.5,SURFACE.board-.05,origin.z+z+.5);board.add(t);}
 holes.forEach(([x,z],i)=>{const n=th.nook(l.nook??(x*7+z*3+i)%3);n.scale.setScalar(1.25);n.position.set(origin.x+x+.5,SURFACE.board-.03,origin.z+z+.5);board.add(n);});
 spawn();Social.reset(now(),{scene,status:m=>{if(!drag)$('#status').textContent=m;}});layWishes(l);layout();resize();layMats();cats.forEach(c=>{home(c);c.ry=c.root.position.y;});update();$('#status').textContent=l.wishes?'부탁을 들어주면서 빈틈없이 눕혀 주세요. 변이 맞닿으면 옆자리예요.':`이 깔개는 ${cats.map(c=>c.name).join('·')} 자리예요. 끌어서 빈틈없이 눕혀 주세요.`;}
// Turn the body with its cells. A cell is a square, not a point: turned, its corner ends up on the far side of the pivot, so it is the
// cell centres that are turned and the body is pushed back until the first of them sits at (.5,.5) again — the same thing rotate() does to c.cells.
// smooth: the cells (and so the outline) turn at once, the body follows in a fifth of a second, swinging round the middle of its cells.
// The cells it lies on in its own frame are its piece's, mirrored when flipped; pose() puts that frame at P turned by a (plus the mirror shift).
const spin=(a,[x,z])=>[x*Math.cos(a)-z*Math.sin(a),x*Math.sin(a)+z*Math.cos(a)],own=c=>c.m?mirror(c.base):c.base;
function pose(c,a,x,z){const r=spin(a,[c.shiftX,0]);c.P=[x,z];c.model.rotation.y=-a;c.model.position.set(x+r[0],0,z+r[1]);}
function orient(c,smooth){const a=c.turns*Math.PI/2,L=own(c),pts=L.map(([x,z])=>spin(a,[x+.5,z+.5])),to=[Math.round(.5-Math.min(...pts.map(v=>v[0]))),Math.round(.5-Math.min(...pts.map(v=>v[1])))];
 if(!smooth){c.turning=null;c.ang=c.aim=a;pose(c,a,to[0],to[1]);return;}
 const mid=L.reduce((s,[x,z])=>[s[0]+(x+.5)/L.length,s[1]+(z+.5)/L.length],[0,0]),at=(p,b)=>{const r=spin(b,mid);return[p[0]+r[0],p[1]+r[1]];};
 c.aim+=Math.PI/2; // always a quarter turn on from wherever it was heading, so quick taps queue up instead of fighting
 c.turning={t0:now(),a0:c.ang,a1:c.aim,from:at(c.P,c.ang),to:at(to,c.aim),end:to,mid};}
function turning(c){const g=c.turning;if(!g)return;const k=Math.min(1,(now()-g.t0)/.2),e=1-(1-k)**3,a=g.a0+(g.a1-g.a0)*e,r=spin(a,g.mid);c.ang=a;
 pose(c,a,g.from[0]+(g.to[0]-g.from[0])*e-r[0],g.from[1]+(g.to[1]-g.from[1])*e-r[1]);if(k>=1){c.turning=null;pose(c,a,g.end[0],g.end[1]);}}
function select(c){selected=c;}
// ---- wishes: each one a small slip over the rug, with the faces of whom it is about, ticked as soon as it is granted.
const lying=()=>Object.fromEntries(cats.filter(c=>c.placed).map(c=>[c.piece.id,c.cells.map(([x,z])=>[c.gx+x,c.gz+z])])),catOf=id=>cats.find(c=>c.piece.id===id);
let wishState=[],faceWait=0;
function layWishes(l){const box=$('#wishes');box.hidden=!l.wishes;wishState=[];faceWait=l.wishes?15:0;
 box.replaceChildren(...(l.wishes||[]).map(w=>{const li=document.createElement('li'),mark=document.createElement('span');mark.className='mark';
  for(const id of w[0]==='nook'?[w[1]]:[w[1],w[2]]){const f=Object.assign(document.createElement('canvas'),{width:64,height:64});f.dataset.cat=id;f.style.background=pieceById[id].color;f.setAttribute('aria-hidden','true');li.append(f);
   if(w[0]!=='nook')Social.feel(catOf(w[1]),catOf(w[2]),w[0]==='near'?.5:-.5);} // (once for each of the two)
  li.append(wishText(w,l),mark);return li;}));}
// the faces: cut out of the room itself while they wait on their blankets, so they always look like the cats
function drawFaces(){const r=canvas.getBoundingClientRect(),s=canvas.width/r.width,R=.62*r.width/(camera.right-camera.left);
 for(const f of document.querySelectorAll('#wishes canvas')){const c=catOf(f.dataset.cat);if(c.cushion)continue;const p=game.project(c.k,c.A[10],.3,c.A[11]);f.getContext('2d').drawImage(canvas,(p.x-r.left-R)*s,(p.y-r.top-R)*s,2*R*s,2*R*s,0,0,64,64);}}
function checkWishes(){const l=levels[level],on=lying();(l.wishes||[]).forEach((w,i)=>{const v=granted(w,on,l),li=$('#wishes').children[i];if(v===wishState[i])return;wishState[i]=v;
  li.dataset.state=v===null?'wait':v?'yes':'no';li.lastChild.textContent=v===null?'':v?'좋아요':'아직';
  const c=catOf(w[1]);if(v!==null){say(c,v?'heart':'sweat',2);sound(v?'happy':'dislike',c.id);}});}
// ---- a hint: the cat that is in the way says so, or the next one's spot glows on the rug until it lies there.
let hint=null;
function giveHint(){if(!ready||drag||cats.some(c=>c.fly)||!$('#celebration').hidden)return;const h=help(levels[level],lying());hintGlow.visible=false;hint=null;if(!h)return;const c=catOf(h.move||h.place);select(c);c.wob=1.2;c.sqv=-2;
 if(h.move){say(c,'sweat',2.5);sound('dislike',c.id);$('#status').textContent=`${c.name}: "여기선 잠이 안 와…" 다른 자리로 옮겨 주세요.`;return;}
 hint=c;const x0=Math.min(...h.cells.map(v=>v[0])),z0=Math.min(...h.cells.map(v=>v[1])),cs=h.cells.map(([x,z])=>[x-x0,z-z0]),[w,d]=size(cs);
 paintGlow(cs,'hint',hintGlow);hintGlow.position.set(origin.x+x0+w/2,SURFACE.board+.008,origin.z+z0+d/2);hintGlow.visible=true;say(c,'!',2);sound('meow',c.id);$('#status').textContent=`${c.name}: "저기 빛나는 데가 내 자리 같아!"`;}
// The rug as it lies now, cut out of the picture on the screen, for the stage list.
function snapRug(){const r=canvas.getBoundingClientRect(),s=canvas.width/r.width,a=game.world(origin.x-.7,0,origin.z-.9),b=game.world(-origin.x+.7,0,-origin.z+.7),W=240,H=168,k=Math.max((b.x-a.x)/W,(b.y-a.y)/H)*s;
 const cv=Object.assign(document.createElement('canvas'),{width:W,height:H}),cx=((a.x+b.x)/2-r.left)*s,cy=((a.y+b.y)/2-r.top)*s;const g=cv.getContext('2d');g.fillStyle=room.theme.bg;g.fillRect(0,0,W,H);g.drawImage(canvas,cx-W*k/2,cy-H*k/2,W*k,H*k,0,0,W,H);return cv.toDataURL('image/jpeg',.75);}
function update(){checkWishes();if(hint?.placed){hint=null;hintGlow.visible=false;}const n=cats.filter(c=>c.placed).reduce((a,c)=>a+c.cells.length,0),total=allowed.size,full=n===total,done=full&&allGranted(levels[level],lying()),last=stage===run.length-1;$('#hint').disabled=done;$('#count').textContent=`${n} / ${total}`;
 if(done&&$('#celebration').hidden){cleared.add(rugKey(levels[level]));$('#level-number').dataset.done=true;try{localStorage.setItem(STORE,JSON.stringify([...cleared]));}catch{}
  $('#celebration h2').textContent=last?'오늘의 낮잠 자리를 모두 채웠어요!':'모두의 낮잠 자리 완성!';$('#next').textContent=last?'목차 보기':'다음 낮잠 자리 →';$('#celebration').hidden=false;sound('clear');Social.rest(now()+16);Naptime.start(cats,now(),rugKey(levels[level]),snapRug,m=>{if(!drag)$('#status').textContent=m;});}
 else if(!done){$('#celebration').hidden=true;Naptime.stop();if(full){Social.rest(now()+10);$('#status').textContent='빈틈은 없는데, 아직 들어주지 못한 부탁이 있어요.';}}}
function begin(c,point,start){select(c);const local=c.model.worldToLocal(point.clone());drag={c,start,local,old:{pos:c.root.position.clone(),cells:c.cells.map(a=>[...a]),turns:c.turns,m:c.m,placed:c.placed,gx:c.gx,gz:c.gz},moved:false,offset:point.clone().sub(c.root.position),px:c.root.position.x,pz:c.root.position.z,rx:0,rz:0};press(c,local);sound('press',c.id);}
function raise(){if(!drag.moved){drag.moved=true;const was=drag.c.placed;if(drag.up){drag.offset.z+=drag.up;drag.pz-=drag.up;drag.rz+=drag.up;} // a finger: the cat slides up out from under it
 document.body.classList.add("holding");drag.c.placed=false;unpress(drag.c);lift(drag.c,drag.start&&drag.local);if(was)Social.lifted(drag.c,now()); // its neighbours miss it, or go for it
 sound('pick',drag.c.id);update();}}
// Under the outline, the cells it would take glow on the rug itself: one soft shape, a faint halo just past its edge, so it shows round the cat held
// over it (and round a finger) without shouting. Painted again only when the shape or the colour changes; it breathes a little (frame()).
const glow=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false}));glow.visible=false;const hintGlow=new T.Mesh(glow.geometry,glow.material.clone());hintGlow.visible=false;scene.add(glow,hintGlow);
function paintGlow(cells,valid,glow_=glow){const glow=glow_,k=cells.join(';')+valid;if(glow.userData.k===k)return;glow.userData.k=k;
 const S=48,P=.3,[w,h]=size(cells),cv=document.createElement('canvas'),g=cv.getContext('2d'),col=valid==='hint'?'255,186,40':valid?'60,214,40':'255,70,50',far=1e4,shape=dx=>{g.beginPath();for(const [x,z] of cells)g.rect((x+P)*S+dx,(z+P)*S,S,S);};
 cv.width=(w+2*P)*S;cv.height=(h+2*P)*S;g.shadowColor=`rgb(${col})`;g.shadowBlur=S*.16;g.shadowOffsetX=far;g.fillStyle='#000';for(let n=0;n<2;n++){shape(-far);g.fill();} // drawn off the canvas: only its blurred shadow lands, a halo
 g.shadowColor='transparent';g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,.4)';shape(0);g.fill(); // the cells themselves a little lighter than the edge, the rug showing through
 g.globalCompositeOperation='source-over';g.strokeStyle=valid==='hint'?'#fff3c4':valid?'#eaffd0':'#ffe2d8';g.lineWidth=S*.07;g.lineJoin='round';const has=new Set(cells.map(v=>v.join()));g.beginPath(); // and a bright line round the edge, a lit tube
 for(const [x,z] of cells)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(!has.has([x+dx,z+dz].join())){const cx=(x+P+.5+dx*.5)*S,cz=(z+P+.5+dz*.5)*S,hx=dz?S*.5:0,hz=dx?S*.5:0;g.moveTo(cx-hx,cz-hz);g.lineTo(cx+hx,cz+hz);}g.stroke();
 glow.material.map?.dispose();glow.material.map=new T.CanvasTexture(cv);glow.material.map.colorSpace=T.SRGBColorSpace;glow.material.needsUpdate=true;glow.scale.set(w+2*P,1,h+2*P);}
const offRug=(c,gx,gz)=>c.cells.every(([a,b])=>!rug.has(key(gx+a,gz+b)));
// Outline of the cells the held cat would take: green when it fits there. Off the rug altogether there is nothing to outline: letting go sends it home.
function ghost(){clearGroup(preview);glow.visible=false;if(!drag?.moved)return;const c=drag.c;drag.gx=Math.round(drag.px-origin.x);drag.gz=Math.round(drag.pz-origin.z);const valid=fits(c,drag.gx,drag.gz),has=new Set(c.cells.map(v=>key(...v))),off=offRug(c,drag.gx,drag.gz);
 if(off!==!!drag.off){drag.off=off;$('#status').textContent=off?`여기서 놓으면 ${ga(c.name)} 자기 담요로 돌아가요.`:(phone?'든 채로 다른 손가락으로 톡: 돌리기 · 쓱 밀기: 뒤집기':'든 채로 R: 돌리기 · F 또는 오른쪽 클릭: 뒤집기');}
 const mat=new T.MeshBasicMaterial({color:valid?'#58b946':'#e77b6c',toneMapped:false});
 if(!off){for(const [x,z] of c.cells)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(!has.has(key(x+dx,z+dz))){const e=new T.Mesh(new T.BoxGeometry(dx?.11:1.11,.03,dz?.11:1.11),mat);e.position.set(origin.x+drag.gx+x+.5+dx*.5,SURFACE.board+.02,origin.z+drag.gz+z+.5+dz*.5);preview.add(e);}
  paintGlow(c.cells,valid);const [w,h]=size(c.cells);glow.position.set(origin.x+drag.gx+w/2,SURFACE.board+.01,origin.z+drag.gz+h/2);glow.visible=true;}
 // A napping cat notices who is hovering over it, and the one being carried notices back.
 const o=valid?null:cats.find(o=>o!==c&&o.placed&&o.cells.some(([u,v])=>c.cells.some(([x,z])=>o.gx+u===drag.gx+x&&o.gz+v===drag.gz+z)));
 if(o!==drag.over){if(drag.over)hover(drag.over,null);c.over=null;drag.over=o;if(o){const fond=Social.friends(o,c);hover(o,c,fond);if(!fond)Social.minded(o,c,.3);$('#status').textContent=fond?`${o.name}: "어, 너구나! 그래도 여긴 내 자리야~"`:NAGS[o.id];}}}
function fly(c,to,h,quiet){c.fly={from:c.root.position.clone(),to,t0:now(),h,quiet};}
function finish(cancel=false){if(!drag)return;document.body.classList.remove("holding");const {c,old,moved,over,gx,gz}=drag;drag=null;clearGroup(preview);glow.visible=false;c.bump=null;unpress(c);if(over)hover(over,null);c.over=null;
 if(moved&&!cancel&&fits(c,gx,gz)){c.placed=true;c.gx=gx;c.gz=gz;c.root.position.x=origin.x+c.gx;c.root.position.z=origin.z+c.gz+c.lean;land(c);
  $('#status').textContent=c.name+'의 낮잠 자리를 찾았어요.';sound('place',c.id);for(const o of cats)if(o!==c&&o.placed){o.wob=.7;o.sqv=1.5;if(o.id===2)o.startle=.8;}}
 else if(moved&&!cancel&&!over&&offRug(c,gx,gz)){ // let go off the rug: back to its own blanket, turned as it is, whether it came from there or from the rug
  c.placed=false;goHome(c,.8);$('#status').textContent=`${ga(c.name)} 자기 담요로 돌아갔어요.`;}
 else if(moved){Object.assign(c,{cells:old.cells,turns:old.turns,placed:old.placed,gx:old.gx,gz:old.gz});if(c.m!==old.m)setMirror(c,old.m);
  if(over&&!cancel){shove(over,c);if(!Social.friends(over,c))Social.minded(over,c,.6);$('#status').textContent=NAGS[over.id];say(c,'!',.8);}else if(!cancel)$('#status').textContent='빈칸에 맞춰 주세요. 겹치는 자리에는 누울 수 없어요.';
  fly(c,old.pos,over?1.6:.5);} // bounced (or carried) back to where it came from
 else if(!cancel){sound('meow',c.id);c.wob=1;c.sqv=-2.5;}
 update();}
function turn(){if(!selected||selected.fly)return;const c=selected,old=c.cells;c.cells=rotate(c.cells);if(c.placed&&!fits(c,c.gx,c.gz)){c.cells=old;return;}c.turns=(c.turns+1)%4;orient(c,true);c.wob=.8;ghost();if(c.placed)update();if(!c.placed&&drag?.c!==c)goHome(c,.3);sound('press',c.id);}
// Flip it over left to right as it lies on the screen (or top to bottom): mirrored, and turned back the other way so it is mirrored about the screen's
// up-down line, not its own. The cells are the flipped ones at once (outline, fitting, letting go); the body is seen to roll over in a quarter of a second (cats.js mirror()),
// across its own x or its own z, whichever lies left to right on the screen (top to bottom for a vertical flip). Held or lying, as long as the flipped shape still fits where it lies.
function flip(vertical=false){if(!selected||selected.fly)return;const c=selected,old=c.cells,m=1-c.m,k=((vertical?6:4)-c.turns)%4;c.cells=lay(c.base,m,k);
 if(c.placed&&!fits(c,c.gx,c.gz)){c.cells=old;return;}c.turns=k;setMirror(c,m,(k&1)!==+vertical?size(c.base)[1]/2:null);orient(c);if(!c.selfMirror){c.wob=1.3;c.sqv=-3;}ghost();if(c.placed)update();if(!c.placed&&drag?.c!==c)goHome(c,.3);sound('press',c.id);}
// ---- input: one pointer drags (mouse or finger); a second finger tapping while you hold a cat turns it. A cat already on the rug is picked up the same way.
const LIFT_PX=64; // how far above a finger the held cat rides, in CSS pixels, so the finger does not hide it or its outline
const gaze=new T.Vector3(),ray=new T.Raycaster(),mouse=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),-.55);let pid=null,hasGaze=false;
function pointer(e){const r=canvas.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);}
// Two hands on a phone: while one finger holds a cat, another finger anywhere (the room, the header, the buttons) does one thing per touch:
// a tap turns it a quarter, a short slide flips it over — sideways flips it left to right, up or down flips it top to bottom. A tap on the flip
// button flips it too. The second finger is caught on the window before anything else sees it, so it never picks up, presses or zooms; its
// touchstart is cancelled so the browser makes no pinch and no click out of it either (and the buttons ignore the click that follows).
let tapTurn=-1e9,second=null;
window.addEventListener('pointerdown',e=>{if(!drag||e.pointerId===pid)return;e.preventDefault();e.stopPropagation();if(!drag.moved)raise();second={id:e.pointerId,x:e.clientX,y:e.clientY,done:false,flip:!!e.target.closest?.('#flip')};tapTurn=performance.now();},true);
window.addEventListener('mousedown',e=>{if(drag&&e.button===2)flip();}); // a mouse: the right button pressed while the left one carries
window.addEventListener('pointermove',e=>{if(!second||e.pointerId!==second.id)return;e.stopPropagation();const dx=e.clientX-second.x,dy=e.clientY-second.y;if(!second.done&&Math.hypot(dx,dy)>28){second.done=true;if(drag)flip(Math.abs(dy)>Math.abs(dx));}},true);
const lift2=e=>{if(!second||e.pointerId!==second.id)return;e.stopPropagation();if(!second.done&&drag&&e.type==='pointerup')second.flip?flip():turn();second=null;tapTurn=performance.now();};
window.addEventListener('pointerup',lift2,true);window.addEventListener('pointercancel',lift2,true);
document.addEventListener('touchstart',e=>{if(drag&&e.touches.length>1)e.preventDefault();},{passive:false});
canvas.onpointerdown=e=>{if(!ready||drag||(e.pointerType==='mouse'&&e.button!==0))return;pointer(e);
 const hit=ray.intersectObjects(cats.filter(c=>!c.fly).map(c=>c.model),true)[0];if(!hit)return;let o=hit.object;while(o&&!o.userData.cat)o=o.parent;const c=o.userData.cat;
 pid=e.pointerId;begin(c,hit.point,{x:e.clientX,y:e.clientY});const p=ray.ray.intersectPlane(plane,new T.Vector3());drag.offset=p.clone().sub(c.root.position);
 if(e.pointerType!=='mouse')drag.up=LIFT_PX*(camera.right-camera.left)/canvas.getBoundingClientRect().width*Math.hypot(...CAM)/CAM[0];canvas.setPointerCapture(e.pointerId);};
window.addEventListener('pointermove',e=>{if(drag&&e.pointerId!==pid)return;pointer(e);ray.ray.intersectPlane(plane,gaze);hasGaze=true;if(!drag?.start)return;
 if(drag.moved||Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y)>(e.pointerType==='mouse'?7:12)){raise();const p=ray.ray.intersectPlane(plane,new T.Vector3());drag.px=p.x-drag.offset.x;drag.pz=p.z-drag.offset.z;ghost();}});
// moves and the release are heard on the window, so a cat carried past the edge of the room and let go there still lands
window.addEventListener('pointerup',e=>{if(e.pointerId===pid)finish();});window.addEventListener('pointercancel',e=>{if(e.pointerId===pid)finish(true);});canvas.onpointerleave=()=>{hasGaze=false;};window.addEventListener('blur',()=>finish(true));
canvas.addEventListener('contextmenu',e=>e.preventDefault());
// Keyboard: Space picks up the chosen cat (from its own cell if it is on the rug), arrows carry it, Space lets go; off the rug, it goes home.
document.addEventListener('keydown',e=>{if($('#stages').open)return;if(e.key==='Escape'){finish(true);return;}const n=+e.key;if(n>=1&&n<=cats.length&&!drag){select(cats[n-1]);$('#status').textContent=`${ga(cats[n-1].name)} 골랐어요. Space로 들어 올려요.`;return;} // a number picks a cat
 if(!selected)return;if(e.key.toLowerCase()==='r'){e.preventDefault();turn();}if(e.key.toLowerCase()==='f'){e.preventDefault();flip(e.shiftKey);}
 if(e.code==='Space'){e.preventDefault();if(drag)finish();else if(!selected.fly){const c=selected,p=c.root.position.clone(),at=c.placed?[p.x,p.z]:[origin.x,origin.z];p.y=.5;begin(c,p,null);raise();drag.px=at[0];drag.pz=at[1];ghost();}}
 if(drag&&e.key.startsWith('Arrow')){e.preventDefault();raise();drag.px+=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;drag.pz+=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;ghost();}});
// (a second-finger tap on the turn button has already turned the cat; its click is not counted again)
$('#rotate').onclick=()=>{if(performance.now()-tapTurn>700)turn();};$('#flip').onclick=()=>{if(performance.now()-tapTurn>700)flip();};$('#reset').onclick=()=>load(stage);$('#hint').onclick=()=>{if(performance.now()-tapTurn>700)giveHint();};$('#next').onclick=()=>stage<run.length-1?load(stage+1):openStages();$('#sound').onclick=()=>{$('#sound').textContent=toggleSound()?'소리 꺼짐':'소리 켜짐';};

// ---- the stage list, made for a hundred rugs: one tab per tier (each with how many are finished), the tier's rugs as small tiles (number,
// the rug's shape, its cats' colours, its room's colour along the top) that wrap to the screen's width, the finished ones stamped. The room
// chips show one room's rugs only. Opens on the tier of the rug you are on, scrolled to it.
const stages=$('#stages');let only='all',tab=0;
function openStages(){if(drag)finish(true);tab=levels[level].tier;showStages();}
function showStages(){const done=levels.filter(isDone).length;$('#stages-done').textContent=`${done} / ${levels.length} 완성`;
 $('#tier-tabs').replaceChildren(...TIERS.map((name,t)=>{const b=document.createElement('button'),mine=levels.filter(l=>l.tier===t);b.dataset.tier=t;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(t===tab));
  b.innerHTML=`<span></span><span class="n">${mine.filter(isDone).length} / ${mine.length}</span>`;b.firstChild.textContent=name;b.onclick=()=>{tab=t;showStages();stages.scrollTop=0;};return b;}));
 $('#room-filter').replaceChildren(...['all',...Object.keys(ROOMS)].map(r=>{const b=document.createElement('button');b.dataset.room=r;b.textContent=r==='all'?'모든 방':ROOMS[r];b.setAttribute('aria-pressed',String(only===r));b.onclick=()=>{only=r;showStages();};return b;}));
 $('#stage-list').replaceChildren(...[tab].map(t=>{const name=TIERS[t],sec=document.createElement('section'),h=document.createElement('h2'),ol=document.createElement('ol'),mine=levels.flatMap((l,k)=>l.tier===t?[k]:[]);
  sec.dataset.tier=t;sec.setAttribute('role','tabpanel');h.innerHTML=`<span></span><span class="n">${t===WISH?'고양이가 바라는 이웃까지 맞추기':`고양이 ${TIER_CATS[t]}마리${t===3?' · 채우는 길은 하나뿐':''}`} · ${mine.filter(k=>isDone(levels[k])).length} / ${mine.length}</span>`;h.firstChild.textContent=name;sec.append(h,ol);
  for(const k of mine){const l=levels[k];if(only!=='all'&&l.room!==only)continue;const item=document.createElement('li'),b=document.createElement('button'),mini=document.createElement('span'),W=l.map[0].length,ok=isDone(l);
   b.className='stage';b.dataset.stage=k;b.dataset.room=l.room;if(k===level)b.setAttribute('aria-current','true');mini.className='mini';mini.style.gridTemplateColumns=`repeat(${W},1fr)`;mini.style.aspectRatio=`${W}/${l.map.length}`;mini.setAttribute('aria-hidden','true');
   const hs=new Set(holesOf(l).map(v=>key(...v)));l.map.forEach((row,z)=>[...row].forEach((ch,x)=>mini.append(Object.assign(document.createElement('i'),{className:ch==='#'?'c':hs.has(key(x,z))?'h':''}))));
   b.innerHTML=`<span class="no">${String(numberOf(k)[0]).padStart(2,'0')}</span><strong></strong><span class="cats" aria-hidden="true">${l.pieces.map(id=>`<i style="background:${pieceById[id].color}"></i>`).join('')}</span>${ok?'<span class="done">완성</span>':''}`;
   b.querySelector('strong').textContent=l.name;const pic=ok&&Naptime.photo(rugKey(l));b.prepend(pic?Object.assign(new Image(),{className:'photo',src:pic,alt:''}):mini);b.setAttribute('aria-label',`${numberOf(k)[0]}번 ${l.name}, ${name}, ${ROOMS[l.room]}, ${l.pieces.map(id=>pieceById[id].name).join(' ')}${ok?', 완성':''}${k===level?', 지금 판':''}`);
   b.onclick=()=>{stages.close();load(run.indexOf(k));};item.append(b);ol.append(item);}
  if(!ol.children.length)ol.replaceWith(Object.assign(document.createElement('p'),{className:'empty',textContent:'이 방에는 이 단계 깔개가 없어요.'}));return sec;}));
 if(!stages.open)stages.showModal();stages.querySelector('[aria-current]')?.scrollIntoView({block:'center'});}
$('#open-stages').onclick=openStages;
// light dismiss where <dialog closedby> is not supported yet (Safari): a press and a release both outside the panel close it
if(!('closedBy' in HTMLDialogElement.prototype)){const out=e=>{const r=stages.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};let down=false;
 stages.addEventListener('pointerdown',e=>{down=out(e);});stages.addEventListener('pointerup',e=>{if(down&&out(e))stages.close();});}

// The rugs come easy, then medium, hard and very hard, shuffled within each tier, and no two of the same room or the same size in a row where
// that can be helped (?order=list keeps levels.js order).
const shuffle=a=>{for(let i=a.length;i>1;){const j=Math.random()*i--|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
const alike=(a,b)=>a.room===b.room||a.map.length===b.map.length&&a.map[0].length===b.map[0].length;
function playOrder(){const out=[];for(let t=0;t<WISH;t++){const ks=shuffle(levels.flatMap((l,i)=>l.tier===t?[i]:[]));
  while(ks.length){const last=out.at(-1),i=Math.max(0,ks.findIndex(k=>last===undefined||!alike(levels[k],levels[last])));out.push(...ks.splice(i,1));}}
 // The hundred go as they always have; after every three still to do comes a wish rug, the easier ones first, for a change of pace.
 const wishes=levels.flatMap((l,i)=>l.tier===WISH?[i]:[]),todo=wishes.filter(k=>!isDone(levels[k])),mixed=wishes.filter(k=>isDone(levels[k]));let n=0;
 for(const k of out){mixed.push(k);if(!isDone(levels[k])&&++n%3===0&&todo.length)mixed.push(todo.shift());}return[...mixed,...todo];}
async function init(){const loader=new GLTFLoader(),q=new URLSearchParams(location.search);
 // every model there is; a cat whose file is missing is a cushion for now. The cats are the second models (scripts/build_v2.py); ?models=old brings the first ones back, to compare
 const MODELS=q.get('models')==='old'?'./assets':'./assets/v2';
 await Promise.all((TWELVE?PIECES.map(p=>p.cat):[0,1,2]).map(id=>loader.loadAsync(`${MODELS}/cat-${id}.glb`).then(g=>{models[id]=g;},()=>{})));
 // It opens on rug ?stage=n (its number in the list, from 1), else the first one in the run not finished yet.
 run=q.get('order')==='list'?levels.map((l,i)=>i):playOrder();
 const first=run.findIndex(k=>!isDone(levels[k]));load(q.has('stage')?run.indexOf(Math.max(0,Math.min(levels.length-1,+q.get('stage')-1))):Math.max(0,first));ready=true;}
new ResizeObserver(resize).observe(canvas);
let last=performance.now(),frames=0,slow=0;const env={gaze:null,look:null},_p=new T.Vector3(),_q=new T.Vector3();
// The cats' clock runs three times wall time: their springs were tuned at a fixed .05 a frame on a 60 Hz screen. Capped so a slow frame cannot blow a spring up.
function frame(ms){const dt=Math.max(0,Math.min((ms-last)*.003,.05)),t=ms/1000; // never negative: a frame stamped earlier than the last one would run every spring backwards
 last=ms;shared.uT.value=t;
 if(ready){if(!pinned&&++frames<150&&frames>30&&dt>.03&&++slow===40&&quality>0){quality--;applyQuality();} // step quality down once on slow devices
  Social.update(cats,t,drag?.moved?drag.c:null,origin); // who is getting on with whom next door (c.soc for each)
  Naptime.update(t);if(faceWait&&!--faceWait)drawFaces(); // (a few frames in, once they have been drawn)
  for(const c of cats){turning(c);
   if(c.fly){const k=Math.min(1,(now()-c.fly.t0)/.55);c.root.position.lerpVectors(c.fly.from,c.fly.to,k*k*(3-2*k));c.root.position.y=c.fly.to.y+Math.sin(k*Math.PI)*c.fly.h+(1-k)*(c.fly.from.y-c.fly.to.y);c.ry=c.root.position.y;c.lean=0;if(k>=1){const q=c.fly.quiet;c.fly=null;orient(c);land(c);if(!q)sound('drop',c.id);}}
   else{const held=drag?.c===c&&drag.moved,ty=held?SURFACE.board+HOLD:support(c);c.ry+=(ty-c.ry)*Math.min(1,dt*14);c.root.position.y=c.ry;
    const lean=Math.max(0,c.ry-(held?SURFACE.board:support(c)))*SLANT; // pushed back by as much as it is raised, so from the slanted camera it is seen right over its cells
    if(held){ // it stays right over the cells it would take; where they are taken, it rides up over whoever lies there
     if(!c.cushion){const pts=[];for(const o of cats)if(o!==c&&o.placed)for(const [u,v] of o.cells){c.model.worldToLocal(_q.set(origin.x+o.gx+u+.5,0,origin.z+o.gz+v+.5));pts.push(_q.x,_q.z);}
      c.bump={pts,h:SURFACE.board+UNDER-c.ry};} // the cells others lie on, in its own frame: the part of it over them rides up over their backs (cats.js)
     drag.rx-=drag.rx*Math.min(1,dt*9);drag.rz-=drag.rz*Math.min(1,dt*9); // (a finger's slide up out from under it, eased)
     c.root.position.x=drag.px+drag.rx;c.root.position.z=drag.pz+drag.rz+lean;}else c.root.position.z+=lean-c.lean;c.lean=lean;}
   // Held, it is drawn a touch smaller (SHRINK) so it reads as going into its place, not looming over it: scaled about the middle of the cells it lies on
   // (root-local [0,w]×[0,h], seen over the cells it would take thanks to the lean), so it never slides off them. Let go, it eases back.
   {const s=c.sc+=((drag?.c===c&&drag.moved?SHRINK:1)-c.sc)*Math.min(1,dt*4),[w,h]=size(c.cells);c.pivot.scale.setScalar(s);c.pivot.position.set((1-s)*w/2,0,(1-s)*h/2);}
   env.gaze=hasGaze?gaze:null;env.look=c.soc?.look||(drag&&drag.c!==c&&drag.moved?_p.copy(drag.c.root.position).setY(0).add({x:1,y:0,z:1}):c.over?c.over.model.localToWorld(_p.set(c.over.A[10],0,c.over.A[11])):hasGaze?gaze:null);
   env.floor=support(c);tick(c,t,dt,env);}
  if(glow.visible)glow.material.opacity=.6+.06*Math.sin(t*5.5);if(hintGlow.visible)hintGlow.material.opacity=.8+.15*Math.sin(t*3);room.update(t);}
 renderer.render(scene,camera);requestAnimationFrame(frame);}
applyQuality();requestAnimationFrame(frame);
init().catch(e=>{$('#status').textContent='모델을 불러오지 못했어요. node serve.cjs로 실행해 주세요.';console.error(e);});
// Read-only QA measurements and projections; input tests still use real mouse/keyboard events.
// targets(): how each cat lies in one way of filling the rug — {cells, m: flipped, k: quarter turns} (the same solver as scripts/check-levels.mjs), its wishes granted.
const targets=()=>{const l=levels[level],f=fillings(l,l.wishes?Infinity:1)[0];return cats.map(c=>f[c.piece.id]);};
window.game={support,levels,giveHint,get hint(){return hint?.piece.id??null},get wishes(){return wishState},hold(i,wx,wz){const c=cats[i],p=c.root.position.clone();p.y=.5;begin(c,p,null);raise();drag.px=wx;drag.pz=wz;ghost();},carry(wx,wz){drag.px=wx;drag.pz=wz;ghost();},drop(){finish();},put(i,gx,gz,turns=0,m=0){const c=cats[i];c.turns=turns;setMirror(c,m);c.cells=lay(c.base,m,turns);orient(c);c.placed=true;c.gx=gx;c.gz=gz;c.root.position.set(origin.x+gx,support(c),origin.z+gz);c.ry=support(c);c.lean=0;land(c);update();},
 solve(){targets().forEach((t,i)=>this.put(i,Math.min(...t.cells.map(v=>v[0])),Math.min(...t.cells.map(v=>v[1])),t.k,t.m));},zoom(k=1,x=0,z=0){view={k,x,z};resize();},get ready(){return ready},get preview(){return preview.children[0]?'#'+preview.children[0].material.color.getHexString():null},get ghost(){return preview.children.map(e=>[e.position.x,e.position.z,e.geometry.parameters.width<.5])},get cats(){return cats},get drag(){return drag},get level(){return level},get stage(){return stage},get run(){return run},get total(){return allowed.size},get portrait(){return portrait},get quality(){return quality},get models(){return Object.keys(models).map(Number)},get room(){return room.theme.name},get calls(){return renderer.info.render.calls},get bounds(){return bounds},targets,load,select,turn,flip,fits,get cleared(){return [...cleared]},rugKey,slot:k=>slots[k],blanket:c=>{const s=slots[c.k],m=homeSize(c)[0];return[s[0],s[1],s[0]+m,s[1]+m];},openStages,
 project(id,x=.5,y=.85,z=.5){const p=cats[id].model.localToWorld(new T.Vector3(x,y,z)).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},
 world(x,y,z){const p=new T.Vector3(x,y,z).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},get origin(){return origin},social:Social};
