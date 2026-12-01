import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {designs,levels,rotate,solution} from './puzzle.js';
import {sound,toggleSound} from './sound.js';
// All physical tuning lives here. Fixed timesteps keep spring stability independent of FPS.
const SURFACE={floor:-.05,board:.1225};
const support=c=>c.placed?SURFACE.board:SURFACE.floor;
const restingY=c=>support(c)-c.bellyBottom-.012;
const JELLY={spring:95,damping:5.8,neighbor:24,press:75,radius:.63,sag:.72,impact:3.3,contact:65,step:1/120};
const $=s=>document.querySelector(s),canvas=$('#scene');
const scene=new T.Scene();scene.background=new T.Color('#e5d9bf');
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
const camera=new T.OrthographicCamera(-9,9,5,-5,.1,100);camera.position.set(0,24,6.5);camera.lookAt(0,0,.6);
scene.add(new T.HemisphereLight('#ffefd4','#adb9ac',1.7));
const sun=new T.DirectionalLight('#ffdc9d',2.3);sun.position.set(-6,12,-4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-13,right:13,top:12,bottom:-12});sun.shadow.bias=-.0005;sun.shadow.normalBias=.025;sun.shadow.radius=4;scene.add(sun);
const gradient=new T.DataTexture(new Uint8Array([100,155,205,255]),4,1,T.RedFormat);gradient.needsUpdate=true;gradient.minFilter=gradient.magFilter=T.NearestFilter;
const toon=color=>new T.MeshToonMaterial({color,gradientMap:gradient});
function box(x,y,z,w,h,d,color,parent=scene){const o=new T.Mesh(new T.BoxGeometry(w,h,d),toon(color));o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function ball(x,y,z,r,color,s=[1,1,1]){const o=new T.Mesh(new T.SphereGeometry(r,24,16),toon(color));o.position.set(x,y,z);o.scale.set(...s);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;}
box(1,SURFACE.floor-.2,1,24,.4,18,'#ccad7d');
for(let i=-10;i<14;i++){box(i,-.035,1,.025,.012,18,'#b89a70');for(let z=-7;z<10;z+=3)box(i+.5,-.025,z+(i%2)*1.5,1,.01,.018,'#b89a70');}
// A quiet olive-and-oat sunroom: sewing stool, yarn, ceramic planter and little cushions.
box(-6.5,.65,-2.8,1.7,.2,1.25,'#ac7848');for(const x of [-7.1,-5.9])for(const z of [-3.2,-2.4])box(x,.27,z,.12,.7,.12,'#89603c');
ball(-6.7,.95,-2.8,.4,'#c2adcf');for(let i=0;i<5;i++){const ring=new T.Mesh(new T.TorusGeometry(.39,.012,6,40),toon('#9185a2'));ring.position.set(-6.7,.95,-2.8);ring.rotation.set(i*.24,.5,0);scene.add(ring);}
const pot=new T.Mesh(new T.CylinderGeometry(.5,.36,.65,32),toon('#e4b18e'));pot.position.set(7,.3,-2.7);pot.castShadow=true;scene.add(pot);ball(7,.65,-2.7,.42,'#685847',[1,.12,1]);
for(let i=0;i<8;i++){const a=i*Math.PI/4;const leaf=ball(7+Math.cos(a)*.3,1+Math.sin(i)*.13,-2.7+Math.sin(a)*.3,.3,i%2?'#7d9861':'#9cae6c',[.45,1.7,.75]);leaf.rotation.z=Math.cos(a)*.6;}
ball(6.8,.14,5.1,.65,'#d5ba77',[1.2,.3,.9]);ball(-6.2,.12,4.5,.5,'#b0b99a',[1.4,.3,1]);
const board=new T.Group(),preview=new T.Group();scene.add(board,preview);
const origin={x:-2.5,z:-2};const homes=[[-5.2,-2.8],[3.5,-2.8],[-4.7,1],[3.2,.2],[-1.5,2.7]];
let cats=[],selected=null,drag=null,level=0,allowed=new Set(),ready=false;
const key=(x,y)=>`${x},${y}`;
function fits(c,x,y){return c.cells.every(([a,b])=>allowed.has(key(x+a,y+b))&&!cats.some(o=>o!==c&&o.placed&&o.cells.some(([u,v])=>o.gx+u===x+a&&o.gz+v===y+b)));}
function clearGroup(g){while(g.children.length){const m=g.children.pop();m.geometry?.dispose();m.material?.dispose();m.parent=null;}}
function load(n){if(drag)finish(true);level=n;selected=null;$('#celebration').hidden=true;$('#level-number').textContent=`0${n+1} / 04`;$('#level-title').textContent=levels[n].name;clearGroup(board);clearGroup(preview);const l=levels[n];allowed=new Set(solution(n).flat().map(v=>key(...v)));
 box(origin.x+l.w/2,.035,origin.z+l.h/2,l.w+.5,.12,l.h+.5,'#8c9e78',board);
 for(let z=0;z<l.h;z++)for(let x=0;x<l.w;x++)if(allowed.has(key(x,z)))box(origin.x+x+.5,SURFACE.board-.0175,origin.z+z+.5,.96,.035,.96,(x+z)%2?'#d5d7ac':'#dedeb8',board);
 for(let x=0;x<l.w*5;x++)for(const z of [origin.z-.35,origin.z+l.h+.35])box(origin.x+x*.2,.04,z,.055,.035,.28,'#e3dfb8',board);
 cats.forEach((c,i)=>{c.cells=designs[i].cells.map(a=>[...a]);c.turns=0;c.placed=false;c.gx=c.gz=0;c.root.position.set(...[homes[i][0],restingY(c),homes[i][1]]);orient(c);for(const m of c.meshes){m.d.fill(0);m.v.fill(0);}});update();$('#status').textContent='고양이를 꾹 눌러 보세요. 끌어서 햇살 깔개에 놓을 수 있어요.';}
function orient(c){const a=c.turns*Math.PI/2; c.root.rotation.y=-a;const pts=designs[c.id].cells.map(([x,z])=>[Math.round(x*Math.cos(a)-z*Math.sin(a)),Math.round(x*Math.sin(a)+z*Math.cos(a))]);const minx=Math.min(...pts.map(v=>v[0])),minz=Math.min(...pts.map(v=>v[1]));const center=new T.Vector3(.5,0,.5).applyAxisAngle(new T.Vector3(0,1,0),-a);c.offset.position.set(-minx+.5-center.x,0,-minz+.5-center.z); // offset is world-aligned sibling transform below root
 c.root.rotation.y=0;c.model.rotation.y=-a;c.model.position.copy(c.offset.position);}
function select(c){selected=c;$('#cat-buttons').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===c.id)));}
function update(){const n=cats.filter(c=>c.placed).reduce((a,c)=>a+c.cells.length,0);$('#count').textContent=`${n} / 20`;if(n===20){$('#celebration').hidden=false;sound('clear');}}
function begin(c,point,start){select(c);drag={c,point:c.model.worldToLocal(point.clone()),start,old:{pos:c.root.position.clone(),cells:c.cells.map(a=>[...a]),turns:c.turns,placed:c.placed,gx:c.gx,gz:c.gz},moved:false,offset:point.clone().sub(c.root.position)};sound('press',c.id);}
function lift(){if(!drag.moved){drag.moved=true;drag.c.placed=false;sound('pick',drag.c.id);}drag.c.root.position.y=1.45;}
function ghost(){clearGroup(preview);if(!drag?.moved)return;const c=drag.c;drag.gx=Math.round(c.root.position.x-origin.x);drag.gz=Math.round(c.root.position.z-origin.z);const valid=fits(c,drag.gx,drag.gz);for(const [x,z] of c.cells)box(origin.x+drag.gx+x+.5,.17,origin.z+drag.gz+z+.5,.89,.02,.89,valid?'#a9cb89':'#e6a29b',preview);}
function finish(cancel=false){if(!drag)return;const {c,old,moved}=drag;if(moved&&!cancel&&fits(c,drag.gx,drag.gz)){c.placed=true;c.gx=drag.gx;c.gz=drag.gz;c.root.position.set(origin.x+c.gx,restingY(c),origin.z+c.gz);$('#status').textContent=designs[c.id].name+'의 낮잠 자리를 찾았어요.';sound('drop',c.id);}else{c.root.position.copy(old.pos);Object.assign(c,{cells:old.cells,turns:old.turns,placed:old.placed,gx:old.gx,gz:old.gz});orient(c);if(moved&&!cancel)$('#status').textContent='빈칸에 맞춰 주세요. 겹치는 자리에는 놓을 수 없어요.';}
 if(moved&&!cancel)c.landed=performance.now()/1000;if(moved&&!cancel)for(const m of c.meshes)for(let i=0;i<m.v.length;i+=3){m.v[i]+=(m.rest[i]-.9)*JELLY.impact*.5;m.v[i+1]-=JELLY.impact;m.v[i+2]+=(m.rest[i+2]-1)*JELLY.impact*.4;}
 if(!moved&&!cancel)sound('meow',c.id);drag=null;clearGroup(preview);update();}
function turn(){if(!selected)return;const c=selected,old=c.cells;c.cells=rotate(c.cells);if(c.placed&&!fits(c,c.gx,c.gz)){c.cells=old;return;}c.turns=(c.turns+1)%4;orient(c);ghost();sound('press',c.id);}
const gaze=new T.Vector3(), ray=new T.Raycaster(),mouse=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),-.55);
function pointer(e){const r=canvas.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);}
canvas.onpointerdown=e=>{if(!ready||drag||e.button!==0)return;pointer(e);const hit=ray.intersectObjects(cats.flatMap(c=>c.meshes.map(m=>m.mesh)),false)[0];if(!hit)return;const c=cats.find(c=>c.meshes.some(m=>m.mesh===hit.object));begin(c,hit.point,{x:e.clientX,y:e.clientY});const p=ray.ray.intersectPlane(plane,new T.Vector3());drag.offset=p.clone().sub(c.root.position);canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{pointer(e);ray.ray.intersectPlane(plane,gaze);if(!drag?.start)return;if(Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y)>7){lift();pointer(e);const p=ray.ray.intersectPlane(plane,new T.Vector3());drag.c.root.position.x=p.x-drag.offset.x;drag.c.root.position.z=p.z-drag.offset.z;ghost();}};
canvas.onpointerup=()=>finish();canvas.onpointercancel=()=>finish(true);window.addEventListener('blur',()=>finish(true));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){finish(true);return;}if(!selected)return;if(e.key.toLowerCase()==='r'){e.preventDefault();turn();}if(e.code==='Space'){e.preventDefault();if(drag)finish();else{const p=selected.model.localToWorld(new T.Vector3(.5,.8,.5));begin(selected,p,null);lift();selected.root.position.x=origin.x;selected.root.position.z=origin.z;ghost();}}if(drag&&e.key.startsWith('Arrow')){e.preventDefault();lift();drag.c.root.position.x+=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;drag.c.root.position.z+=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;ghost();}});
$('#rotate').onclick=turn;$('#reset').onclick=()=>load(level);$('#next').onclick=()=>load((level+1)%4);$('#sound').onclick=()=>{$('#sound').textContent=toggleSound()?'소리 꺼짐':'소리 켜짐';};
// Displacement springs per vertex + mesh-edge Laplacian propagate a poke across the surface.
// ponytail: contact uses occupied-cell spheres, not full triangle collision; five small cats only.
function physics(dt,t){for(const c of cats){const active=drag?.c===c,held=active&&drag.moved;const contacts=[];c.model.updateWorldMatrix(true,false);
 for(const o of cats)if(o!==c&&Math.abs(o.root.position.y-c.root.position.y)<.65){o.model.updateWorldMatrix(true,false);for(const [x,z] of o.cells){const p=c.model.worldToLocal(new T.Vector3(o.root.position.x+x+.5,o.root.position.y+.43,o.root.position.z+z+.5));contacts.push(p);}}
 for(const m of c.meshes){const {rest,d,v,edges}=m;
 for(let i=0;i<d.length;i+=3){const x=rest[i],y=rest[i+1],z=rest[i+2];let tx=0,ty=Math.sin(t*1.8+c.id)*.013*Math.max(0,y),tz=0;
 if(active){const dx=x-drag.point.x,dz=z-drag.point.z,dist=dx*dx+dz*dz;const influence=Math.exp(-dist/(JELLY.radius**2));if(held){ty-=JELLY.sag*(1-influence)*(0.55+y*.45);tx-=dx*.1*(1-influence);tz-=dz*.1*(1-influence);}else{ty-=influence*(JELLY.press/JELLY.spring*.61)*Math.min(1,y*2);tx+=dx*influence*.2;tz+=dz*influence*.2;}}
 let fx=0,fz=0;for(const p of contacts){const dx=x+d[i]-p.x,dz=z+d[i+2]-p.z,dist=Math.hypot(dx,dz);if(dist<.58&&dist>.001&&y<.9){fx+=dx/dist*(.58-dist)*JELLY.contact;fz+=dz/dist*(.58-dist)*JELLY.contact;}}
 v[i]+=(JELLY.spring*(tx-d[i])-JELLY.damping*v[i]+fx)*dt;v[i+1]+=(JELLY.spring*(ty-d[i+1])-JELLY.damping*v[i+1])*dt;v[i+2]+=(JELLY.spring*(tz-d[i+2])-JELLY.damping*v[i+2]+fz)*dt;
 }
 for(let j=0;j<edges.length;j+=2){const a=edges[j]*3,b=edges[j+1]*3;for(let k=0;k<3;k++){const f=(d[b+k]-d[a+k])*JELLY.neighbor*dt;v[a+k]+=f;v[b+k]-=f;}}
 for(let i=0;i<d.length;i+=3){for(let k=0;k<3;k++){d[i+k]+=v[i+k]*dt;d[i+k]=Math.max(-1.2,Math.min(1.2,d[i+k]));}const floor=support(c)-c.root.position.y;if(rest[i+1]+d[i+1]<floor){d[i+1]=floor-rest[i+1];v[i+1]=Math.abs(v[i+1])*.2;}}
 }} }
// Articulation is layered over the original per-vertex springs.
function surfaces(t){for(const c of cats){
 const held=drag?.c===c&&drag.moved,pressed=drag?.c===c&&!held;
 const target=c.model.worldToLocal((drag&&drag.c!==c?drag.c.root.position:gaze).clone());
 const hx=designs[c.id].cells[0][0]+.5;
 const gx=Math.tanh((target.x-hx)*.7)*.047,gz=Math.tanh((target.z-.5)*.7)*.055;
 const blink=Math.pow(Math.max(0,Math.cos(t*1.5+c.id*1.7)),28);
 c.expression={gx,gz,blink,held,pressed};
 for(const m of c.meshes){const a=m.mesh.geometry.attributes.position.array,n=m.mesh.name,p=m.pivot;
 const eye=/^(eye_white|iris|pupil|glint)/.test(n),look=/^(iris|pupil|glint)/.test(n);
 const side=n.includes('-1')?-1:1,paw=/^(paw|toe)/.test(n),tail=n==='tail',ear=n.startsWith('ear');
 const knead=Math.max(0,1-(t-(c.landed??-10))/2);
 for(let i=0;i<a.length;i+=3){let x=m.rest[i],y=m.rest[i+1],z=m.rest[i+2];
 if(eye){z=p.z+(z-p.z)*(pressed?.25:held?1.15:(1-blink*.94)*(c.id===2?.65:1));if(look){x+=gx;z+=gz*(1-blink);}}
 if(paw){y+=Math.sin(t*(held?17:knead?12:3)+side*1.8+c.id)*(held?.17:knead?.10:.035);z+=held?Math.cos(t*17+side)*.11:0;}
 if(tail){x+=Math.sin(t*3+c.id)*(z-p.z)*.40;y+=Math.sin(t*3+c.id)*.055;}
 if(ear){x+=side*Math.sin(t*4+c.id)*.018;y+=Math.max(0,Math.sin(t*4+c.id))*.025;}
 a[i]=x+m.d[i];a[i+1]=Math.max(support(c)-c.root.position.y,y+m.d[i+1]);a[i+2]=z+m.d[i+2];
 }m.mesh.geometry.attributes.position.needsUpdate=true;m.mesh.geometry.computeVertexNormals();m.mesh.geometry.computeBoundingSphere();
 }}}
async function init(){const loader=new GLTFLoader();for(let id=0;id<5;id++){const gltf=await loader.loadAsync(`./assets/cat-${id}.glb`);const root=new T.Group(),model=gltf.scene,offset=new T.Object3D();root.add(model);scene.add(root);const c={id,root,model,offset,meshes:[],cells:designs[id].cells,turns:0};model.updateMatrixWorld(true);
 model.traverse(o=>{if(!o.isMesh)return;o.name=o.name.split('.')[0];o.geometry=o.geometry.clone();o.material=toon(o.material.color);o.castShadow=o.receiveShadow=true;const rest=o.geometry.attributes.position.array.slice(),d=new Float32Array(rest.length),v=new Float32Array(rest.length),edges=[];if(o.name==='jelly_body'){const ind=o.geometry.index?.array;const seen=new Set();for(let j=0;ind&&j<ind.length;j+=3)for(let k=0;k<3;k++){const a=ind[j+k],b=ind[j+(k+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;if(!seen.has(key)){seen.add(key);edges.push(a,b);}}}
 o.geometry.computeBoundingBox();const pivot=o.geometry.boundingBox.getCenter(new T.Vector3());c.meshes.push({mesh:o,rest,d,v,edges,pivot});});
 // Match the authored paw soles to the belly plane; toe markings follow their paw.
 c.bellyBottom=c.meshes.find(m=>m.mesh.name==='jelly_body').mesh.geometry.boundingBox.min.y;
 const pawBottom=c.meshes.find(m=>m.mesh.name.startsWith('paw_')).mesh.geometry.boundingBox.min.y;
 const backBottom=c.meshes.find(m=>m.mesh.name==='back_paw')?.mesh.geometry.boundingBox.min.y;
 for(const m of c.meshes){const n=m.mesh.name;
 const bottom=/^(paw_|toe_)/.test(n)?pawBottom:/^(back_paw|back_toe)/.test(n)?backBottom:/^(hind_leg|haunch|hock)$/.test(n)?m.mesh.geometry.boundingBox.min.y:undefined;
 if(bottom===undefined)continue;const shift=c.bellyBottom-bottom;
 for(let j=1;j<m.rest.length;j+=3)m.rest[j]+=shift;m.pivot.y+=shift;
 }
 // Inverted hull, expanded along normals: follows the very same deforming geometry.
 for(const m of c.meshes.filter(m=>/^(jelly_body|head|paw|tail|hind_leg|hock)/.test(m.mesh.name))){const material=new T.MeshBasicMaterial({color:'#645345',side:T.BackSide});material.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed += normal * 0.018;');};const outline=new T.Mesh(m.mesh.geometry,material);m.mesh.add(outline);}
 cats.push(c);const b=document.createElement('button');b.textContent=designs[id].name;b.style.borderColor=designs[id].color;b.onclick=()=>select(c);$('#cat-buttons').append(b);
 }load(0);ready=true;}
function resize(){const r=canvas.getBoundingClientRect(),aspect=r.width/r.height;const span=Math.max(7.3,4.2*aspect);camera.left=-span;camera.right=span;camera.top=span/aspect;camera.bottom=-span/aspect;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false);}window.addEventListener('resize',resize);resize();
let last=performance.now(),acc=0;function frame(now){const dt=Math.min((now-last)/1000,.05);last=now;acc+=dt;if(ready){while(acc>=JELLY.step){physics(JELLY.step,now/1000);acc-=JELLY.step;}surfaces(now/1000);}renderer.render(scene,camera);requestAnimationFrame(frame);}requestAnimationFrame(frame);
init().catch(e=>{$('#status').textContent='모델을 불러오지 못했어요. node serve.cjs로 실행해 주세요.';console.error(e);});
// Read-only QA measurements and projections; input tests still use real mouse/keyboard events.
window.game={support,viewLow(low=true){camera.position.set(...(low?[0,5,16]:[0,24,6.5]));camera.lookAt(0,0,.6);},get ready(){return ready},get cats(){return cats},get drag(){return drag},get level(){return level},solution,load,select,turn,fits,JELLY,project(id,x=.5,y=.85,z=.5){const p=cats[id].model.localToWorld(new T.Vector3(x,y,z)).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},world(x,y,z){const p=new T.Vector3(x,y,z).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},get origin(){return origin}};
