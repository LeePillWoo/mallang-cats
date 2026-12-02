import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {cats as roster,shapes,levels,rotate,solution} from './puzzle.js';
import {sound,toggleSound} from './sound.js';
import {shared,SUN,mesh,addOutline} from './look.js';
import {makeCat,tick,lift,land,press,unpress,hover,shove,say} from './cats.js';
import {buildRoom,puffGeo} from './room.js';

const SURFACE={floor:-.05,board:.1225};
const support=c=>c.placed?SURFACE.board:SURFACE.floor;
const $=s=>document.querySelector(s),canvas=$('#scene'),now=()=>performance.now()/1000;
const phone=matchMedia('(pointer:coarse)').matches;
const scene=new T.Scene();scene.background=new T.Color('#e0b06a');
const renderer=new T.WebGLRenderer({canvas,antialias:!phone,preserveDrawingBuffer:true,powerPreference:'high-performance'});
// Quality steps: start by device class, then step down once if the first seconds run slow (?quality=0..2 pins it).
const pinned=new URLSearchParams(location.search).get('quality');let quality=pinned?+pinned:phone?1:2;const applyQuality=()=>{renderer.setPixelRatio(Math.min(devicePixelRatio,[1,1.5,2][quality]));sun.shadow.mapSize.setScalar([1024,1024,2048][quality]);sun.shadow.map?.dispose();sun.shadow.map=null;room.dust.visible=quality>0;resize();};
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;
const camera=new T.OrthographicCamera(-9,9,5,-5,.1,100);
const sun=new T.DirectionalLight('#fff',1);sun.position.copy(SUN).multiplyScalar(22);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:60});sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;sun.shadow.radius=5;scene.add(sun);
const room=buildRoom(scene),board=new T.Group(),preview=new T.Group(),mats=new T.Group();scene.add(board,preview,mats);
const PUFF=puffGeo(.42,20,10),RUG=puffGeo(.3,72,12);
let origin={x:-2.5,z:-2},cats=[],selected=null,drag=null,level=0,allowed=new Set(),ready=false,portrait=false,view={k:1,x:0,z:0};
const key=(x,y)=>`${x},${y}`;

// ---- layout: the rug sits in the middle; waiting cats lie beside it (landscape) or above and below (portrait)
function slot(shape){const l=levels[level],w=l.w/2,h=l.h/2;
 return (portrait?[[-3.1,-h-4.3,0],[1.1,-h-3.6,0],[-.5,-h-4.3,0],[1.5,h+1.0,0],[-3.4,h+1.3,0]]:[[-w-3.0,-3.3,0],[w+1.7,1.0,0],[w+3.6,-3.0,0],[w+1.1,-3.6,0],[-w-4.0,.5,0]])[shape];}
function resize(){const r=canvas.getBoundingClientRect();if(!r.width)return;const aspect=r.width/r.height,l=levels[level],was=portrait;portrait=aspect<.9;
 const W=portrait?Math.max(l.w+2.6,8.2):l.w+11.6,H=portrait?l.h+12.2:Math.max(l.h+3.2,9.4),span=Math.max(W/2,H/2*aspect)/view.k,cz=portrait?.3:-.1;
 Object.assign(camera,{left:-span,right:span,top:span/aspect,bottom:-span/aspect});camera.position.set(view.x,24,cz+view.z+6.5);camera.lookAt(view.x,0,cz+view.z+.6);camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false);
 room.place({x0:-span+view.x,x1:span+view.x,z0:cz+view.z-span/aspect+.4,z1:cz+view.z+span/aspect+.6});
 if(was!==portrait&&ready){layMats();cats.forEach(c=>{if(!c.placed&&drag?.c!==c)home(c);});}}
// a little blanket on the floor for each waiting cat, so nobody naps on bare boards
function layMats(){clearGroup(mats);shapes.forEach((cs,i)=>{const s=slot(i),w=Math.max(...cs.map(v=>v[0]))+1,h=Math.max(...cs.map(v=>v[1]))+1,m=mesh(RUG,{color:['#f1c6b4','#cfe0c2','#dccff0','#f3dc9c','#c2dcea'][i]},false);
  m.scale.set(w/2+.16,.03,h/2+.16);m.position.set(s[0]+w/2,-.065,s[1]+h/2);m.rotation.y=[.06,-.05,.04,-.07,.05][i];mats.add(m);});}
function home(c){const s=slot(c.shape);c.turns=0;c.cells=shapes[c.shape].map(a=>[...a]);orient(c);c.root.position.set(s[0],support(c),s[1]);}
function fits(c,x,y){return c.cells.every(([a,b])=>allowed.has(key(x+a,y+b))&&!cats.some(o=>o!==c&&o.placed&&o.cells.some(([u,v])=>o.gx+u===x+a&&o.gz+v===y+b)));}
function clearGroup(g){while(g.children.length){const m=g.children.pop();m.traverse(o=>{if(o.isMesh&&o.geometry!==PUFF&&o.geometry!==RUG)o.geometry.dispose();});m.parent=null;}}
function load(n){if(drag)finish(true);level=n;selected=null;$('#celebration').hidden=true;$('#level-number').textContent=`0${n+1} / 04`;$('#level-title').textContent=levels[n].name;clearGroup(board);clearGroup(preview);
 const l=levels[n];origin={x:-l.w/2,z:-l.h/2};allowed=new Set(solution(n).flat().map(v=>key(...v)));
 // the nap rug: a soft sage mat with fringed ends and quilted squares to lie on
 const rug=mesh(RUG,{color:'#b9c796'},false);rug.scale.set(l.w/2+.8,.07,l.h/2+.8);rug.position.set(0,.01,0);board.add(rug);
 for(let i=0;i<l.h*4+6;i++)for(const s of [-1,1]){const f=mesh(new T.BoxGeometry(.3,.03,.07),{color:'#efe6c4'},false);f.position.set(s*(l.w/2+.9),.0,-l.h/2-.65+i*.25);board.add(f);}
 for(let z=0;z<l.h;z++)for(let x=0;x<l.w;x++)if(allowed.has(key(x,z))){const t=mesh(PUFF,{color:(x+z)%2?'#f3e6c6':'#ecdcb6'},false);t.scale.set(.47,.05,.47);t.position.set(origin.x+x+.5,SURFACE.board-.05,origin.z+z+.5);board.add(t);}
 resize();layMats();cats.forEach(c=>{c.placed=false;c.gx=c.gz=0;c.fly=null;home(c);c.ry=c.root.position.y;if(c.held)land(c,false);});update();$('#status').textContent='고양이를 꾹 눌러 보세요. 끌어서 포근한 깔개에 눕혀 주세요.';}
// Turn the body with its cells. A cell is a square, not a point: turned, its corner ends up on the far side of the pivot, so it is the
// cell centres that are turned and the body is pushed back until the first of them sits at (.5,.5) again — the same thing rotate() does to c.cells.
function orient(c){const a=c.turns*Math.PI/2,co=Math.cos(a),si=Math.sin(a),pts=shapes[c.shape].map(([x,z])=>[(x+.5)*co-(z+.5)*si,(x+.5)*si+(z+.5)*co]);
 c.model.rotation.y=-a;c.model.position.set(Math.round(.5-Math.min(...pts.map(v=>v[0]))),0,Math.round(.5-Math.min(...pts.map(v=>v[1]))));}
function select(c){selected=c;$('#cat-buttons').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===c.id)));}
function update(){const n=cats.filter(c=>c.placed).reduce((a,c)=>a+c.cells.length,0);$('#count').textContent=`${n} / 20`;if(n===20){$('#celebration').hidden=false;sound('clear');}}
function begin(c,point,start){select(c);const local=c.model.worldToLocal(point.clone());drag={c,start,local,old:{pos:c.root.position.clone(),cells:c.cells.map(a=>[...a]),turns:c.turns,placed:c.placed,gx:c.gx,gz:c.gz},moved:false,offset:point.clone().sub(c.root.position),px:c.root.position.x,pz:c.root.position.z,rx:0,rz:0};press(c,local);sound('press',c.id);}
function raise(){if(!drag.moved){drag.moved=true;drag.c.placed=false;unpress(drag.c);lift(drag.c,drag.start&&drag.local);sound('pick',drag.c.id);update();}}
// Outline of the cells the held cat would take: green when it fits there.
function ghost(){clearGroup(preview);if(!drag?.moved)return;const c=drag.c;drag.gx=Math.round(drag.px-origin.x);drag.gz=Math.round(drag.pz-origin.z);const valid=fits(c,drag.gx,drag.gz),has=new Set(c.cells.map(v=>key(...v)));
 const mat=new T.MeshBasicMaterial({color:valid?'#58b946':'#e77b6c',toneMapped:false});
 for(const [x,z] of c.cells)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(!has.has(key(x+dx,z+dz))){const e=new T.Mesh(new T.BoxGeometry(dx?.09:1.06,.03,dz?.09:1.06),mat);e.position.set(origin.x+drag.gx+x+.5+dx*.5,.2,origin.z+drag.gz+z+.5+dz*.5);preview.add(e);}
 // A napping cat notices who is hovering over it, and the one being carried notices back.
 const o=valid?null:cats.find(o=>o!==c&&o.placed&&o.cells.some(([u,v])=>c.cells.some(([x,z])=>o.gx+u===drag.gx+x&&o.gz+v===drag.gz+z)));
 if(o!==drag.over){if(drag.over)hover(drag.over,null);c.over=null;drag.over=o;if(o){hover(o,c);$('#status').textContent=roster[o.id].nag;}}}
function fly(c,to,h){c.fly={from:c.root.position.clone(),to,t0:now(),h};}
function finish(cancel=false){if(!drag)return;const {c,old,moved,over,gx,gz}=drag;drag=null;clearGroup(preview);unpress(c);if(over)hover(over,null);c.over=null;
 if(moved&&!cancel&&fits(c,gx,gz)){c.placed=true;c.gx=gx;c.gz=gz;c.root.position.x=origin.x+c.gx;c.root.position.z=origin.z+c.gz;land(c);
  $('#status').textContent=roster[c.id].name+'의 낮잠 자리를 찾았어요.';sound('drop',c.id);for(const o of cats)if(o!==c&&o.placed){o.wob=.7;o.sqv=1.5;if(o.id===2)o.startle=.8;}}
 else if(moved){Object.assign(c,{cells:old.cells,turns:old.turns,placed:old.placed,gx:old.gx,gz:old.gz});
  if(over&&!cancel){shove(over,c);$('#status').textContent=roster[over.id].nag;say(c,'!',.8);}else if(!cancel)$('#status').textContent='빈칸에 맞춰 주세요. 겹치는 자리에는 누울 수 없어요.';
  fly(c,old.pos,over?1.6:.5);} // bounced (or carried) back to where it came from
 else if(!cancel){sound('meow',c.id);c.wob=1;c.sqv=-2.5;}
 update();}
function turn(){if(!selected||selected.fly)return;const c=selected,old=c.cells;c.cells=rotate(c.cells);if(c.placed&&!fits(c,c.gx,c.gz)){c.cells=old;return;}c.turns=(c.turns+1)%4;orient(c);c.wob=.8;ghost();sound('press',c.id);}
// ---- input: one pointer drags (mouse or finger); a second finger tapping while you hold a cat turns it
const gaze=new T.Vector3(),ray=new T.Raycaster(),mouse=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),-.55);let pid=null,hasGaze=false;
function pointer(e){const r=canvas.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);}
canvas.onpointerdown=e=>{if(drag&&e.pointerId!==pid){turn();return;}if(!ready||drag||(e.pointerType==='mouse'&&e.button!==0))return;pointer(e);
 const hit=ray.intersectObjects(cats.filter(c=>!c.fly).map(c=>c.model),true)[0];if(!hit)return;let o=hit.object;while(o&&!o.userData.cat)o=o.parent;const c=o.userData.cat;
 pid=e.pointerId;begin(c,hit.point,{x:e.clientX,y:e.clientY});const p=ray.ray.intersectPlane(plane,new T.Vector3());drag.offset=p.clone().sub(c.root.position);canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{if(drag&&e.pointerId!==pid)return;pointer(e);ray.ray.intersectPlane(plane,gaze);hasGaze=true;if(!drag?.start)return;
 if(drag.moved||Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y)>(e.pointerType==='mouse'?7:12)){raise();const p=ray.ray.intersectPlane(plane,new T.Vector3());drag.px=p.x-drag.offset.x;drag.pz=p.z-drag.offset.z;ghost();}};
canvas.onpointerup=e=>{if(e.pointerId===pid)finish();};canvas.onpointercancel=e=>{if(e.pointerId===pid)finish(true);};canvas.onpointerleave=()=>{hasGaze=false;};window.addEventListener('blur',()=>finish(true));
canvas.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('keydown',e=>{if(e.key==='Escape'){finish(true);return;}if(!selected)return;if(e.key.toLowerCase()==='r'){e.preventDefault();turn();}
 if(e.code==='Space'){e.preventDefault();if(drag)finish();else if(!selected.fly){const p=selected.root.position.clone();p.y=.5;begin(selected,p,null);raise();drag.px=origin.x;drag.pz=origin.z;ghost();}}
 if(drag&&e.key.startsWith('Arrow')){e.preventDefault();raise();drag.px+=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;drag.pz+=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;ghost();}});
$('#rotate').onclick=turn;$('#reset').onclick=()=>load(level);$('#next').onclick=()=>load((level+1)%4);$('#sound').onclick=()=>{$('#sound').textContent=toggleSound()?'소리 꺼짐':'소리 켜짐';};

async function init(){const loader=new GLTFLoader(),q=new URLSearchParams(location.search),o=q.get('order');
 // Who naps in which shape — and which way round — is drawn fresh every run (?order=01234 pins it, for tests and screenshots).
 const order=o?.length===5?[...o].map(Number):[0,1,2,3,4].sort(()=>Math.random()-.5),alt=q.get('pose'); // ?pose=01011 pins each cat's pose variant too, and &flip=1 lays the two shapes that can lie either way round the other way
 for(let id=0;id<5;id++){const c=makeCat(await loader.loadAsync(`./assets/cat-${id}.glb`),id,order[id],[1,2].includes(order[id])&&(o?q.get('flip')==='1':Math.random()<.5),alt?alt[id]==='1':Math.random()<.5);
  c.model.userData.cat=c;c.cells=shapes[c.shape];c.turns=0;scene.add(c.root);cats.push(c);const b=document.createElement('button');b.textContent=roster[id].name;b.style.borderColor=roster[id].color;b.onclick=()=>select(c);$('#cat-buttons').append(b);}
 load(0);ready=true;}
new ResizeObserver(resize).observe(canvas);
let last=performance.now(),frames=0,slow=0;const env={gaze:null,look:null},_p=new T.Vector3(),_q=new T.Vector3();
// The cats' clock runs three times wall time: their springs were tuned at a fixed .05 a frame on a 60 Hz screen. Capped so a slow frame cannot blow a spring up.
function frame(ms){const dt=Math.max(0,Math.min((ms-last)*.003,.05)),t=ms/1000; // never negative: a frame stamped earlier than the last one would run every spring backwards
 last=ms;shared.uT.value=t;
 if(ready){if(!pinned&&++frames<150&&frames>30&&dt>.03&&++slow===40&&quality>0){quality--;applyQuality();} // step quality down once on slow devices
  for(const c of cats){
   if(c.fly){const k=Math.min(1,(now()-c.fly.t0)/.55);c.root.position.lerpVectors(c.fly.from,c.fly.to,k*k*(3-2*k));c.root.position.y=c.fly.to.y+Math.sin(k*Math.PI)*c.fly.h+(1-k)*(c.fly.from.y-c.fly.to.y);c.ry=c.root.position.y;if(k>=1){c.fly=null;orient(c);land(c);sound('drop',c.id);}}
   else{const held=drag?.c===c&&drag.moved,ty=held?1.35:support(c);c.ry+=(ty-c.ry)*Math.min(1,dt*14);c.root.position.y=c.ry;
    if(held){let tx=0,tz=0;const o=drag.over;
     if(o){ // step aside just far enough that the cat underneath keeps its face in view, ending up nose to nose with it
      o.model.localToWorld(_p.set(o.A[10],0,o.A[11]));const pts=[[c.A[10],c.A[11]],[c.A[4],c.A[5]],[c.A[8],c.A[9]]].map(([x,z])=>{const w=c.model.localToWorld(_q.set(x,0,z));return[w.x-drag.rx,w.z-drag.rz];}),faces=cats.filter(q=>q!==c&&q.placed).map(q=>{const w=q.model.localToWorld(_q.set(q.A[10],0,q.A[11]));return[w.x,w.z,q===o?4:2];});let best=1e9; // its face above all, but not by hiding a neighbour's
      for(let k=0;k<12;k++)for(const m of [0,.7,1.1,1.5,2]){const sx=Math.cos(k*.5236)*m,sz=Math.sin(k*.5236)*m;let cost=m*.35+.3*Math.hypot(pts[0][0]+sx-_p.x,pts[0][1]+sz-_p.z)+Math.max(0,-sz)*.5;for(const p of pts)for(const f of faces)cost+=f[2]*Math.max(0,1.05-Math.hypot(p[0]+sx-f[0],p[1]+sz-f[1]));if(cost<best-1e-6){best=cost;tx=sx;tz=sz;}}}
     drag.rx+=(tx-drag.rx)*Math.min(1,dt*9);drag.rz+=(tz-drag.rz)*Math.min(1,dt*9);c.root.position.x=drag.px+drag.rx;c.root.position.z=drag.pz+drag.rz;}}
   env.gaze=hasGaze?gaze:null;env.look=drag&&drag.c!==c&&drag.moved?_p.copy(drag.c.root.position).setY(0).add({x:1,y:0,z:1}):c.over?c.over.model.localToWorld(_p.set(c.over.A[10],0,c.over.A[11])):hasGaze?gaze:null;
   env.floor=support(c);tick(c,t,dt,env);}
  room.update(t);}
 renderer.render(scene,camera);requestAnimationFrame(frame);}
applyQuality();requestAnimationFrame(frame);
init().catch(e=>{$('#status').textContent='모델을 불러오지 못했어요. node serve.cjs로 실행해 주세요.';console.error(e);});
// Read-only QA measurements and projections; input tests still use real mouse/keyboard events.
window.game={support,hold(i,wx,wz){const c=cats[i],p=c.root.position.clone();p.y=.5;begin(c,p,null);raise();drag.px=wx;drag.pz=wz;ghost();},carry(wx,wz){drag.px=wx;drag.pz=wz;ghost();},drop(){finish();},put(i,gx,gz,turns=0){const c=cats[i];c.turns=0;c.cells=shapes[c.shape].map(a=>[...a]);for(let k=0;k<turns;k++){c.cells=rotate(c.cells);c.turns++;}orient(c);c.placed=true;c.gx=gx;c.gz=gz;c.root.position.set(origin.x+gx,support(c),origin.z+gz);c.ry=support(c);land(c);update();},
 solve(){const tg=solution(level);cats.forEach((c,i)=>{const t=tg[c.shape],mx=Math.min(...t.map(v=>v[0])),mz=Math.min(...t.map(v=>v[1])),want=t.map(([x,z])=>key(x-mx,z-mz)).sort().join(';');let cells=shapes[c.shape],k=0;while(k<4&&cells.map(v=>key(...v)).sort().join(';')!==want){cells=rotate(cells);k++;}this.put(i,mx,mz,k);});},zoom(k=1,x=0,z=0){view={k,x,z};resize();},get ready(){return ready},get preview(){return preview.children[0]?'#'+preview.children[0].material.color.getHexString():null},get ghost(){return preview.children.map(e=>[e.position.x,e.position.z,e.geometry.parameters.width<.5])},get cats(){return cats},get drag(){return drag},get level(){return level},get portrait(){return portrait},get quality(){return quality},solution,load,select,turn,fits,slot,
 project(id,x=.5,y=.85,z=.5){const p=cats[id].model.localToWorld(new T.Vector3(x,y,z)).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},
 world(x,y,z){const p=new T.Vector3(x,y,z).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},get origin(){return origin}};
