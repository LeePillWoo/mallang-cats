import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {cats as roster,shapes,levels,rotate,solution} from './puzzle.js';
import {sound,toggleSound} from './sound.js';
// All physical tuning lives here. Fixed timesteps keep spring stability independent of FPS.
const SURFACE={floor:-.05,board:.1225};
const support=c=>c.placed?SURFACE.board:SURFACE.floor;
const restingY=c=>support(c)-.012;
const JELLY={spring:95,damping:5.8,neighbor:24,press:75,radius:.63,sag:.72,impact:3.3,contact:65,step:1/120};
const $=s=>document.querySelector(s),canvas=$('#scene'),now=()=>performance.now()/1000;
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

// ---- Cat look: painted texture / vertex colour, one soft toon band whose shadow side is a warm
// darker tone of the fur itself (never grey), a little rim light, glints for eyes, nose and metal.
const VERT=`
#include <common>
#include <color_pars_vertex>
#include <shadowmap_pars_vertex>
uniform float uOutline;varying vec2 vUv;varying vec3 vN;varying vec3 vV;
void main(){vUv=uv;
#include <color_vertex>
#include <beginnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
transformed+=normal*uOutline;
#include <project_vertex>
#include <worldpos_vertex>
#include <shadowmap_vertex>
vN=normalize(transformedNormal);vV=-mvPosition.xyz;}`;
const FRAG=`
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D map;uniform float uMap,uTiles,uSpec,uRim,uUseFlat;uniform vec3 uShade,uFlat;
varying vec2 vUv;varying vec3 vN;varying vec3 vV;
void main(){
 vec3 base=vec3(1.);
#ifdef USE_COLOR
 base*=vColor.rgb;
#endif
 if(uMap>.5){vec2 uv=vUv,dx=dFdx(vUv),dy=dFdy(vUv);float s=uv.x*3.5;
  // The body's middle section is one repeatable tile: longer cats repeat it instead of stretching the pattern.
  if(uTiles>-.5&&s>1.25&&s<2.25){if(uTiles>.5){uv.x=(1.25+fract((s-1.25)*uTiles))/3.5;dx.x*=uTiles;dy.x*=uTiles;}else{uv.x=1.25/3.5;dx.x=0.;dy.x=0.;}}
  base*=textureGrad(map,uv,dx,dy).rgb;}
 vec3 n=normalize(vN),l=directionalLights[0].direction,v=normalize(vV);
 float lit=smoothstep(-.02,.30,dot(n,l))*mix(.25,1.,getShadowMask());
 vec3 col=mix(base*uShade,base,lit);
 col+=uRim*pow(1.-max(dot(n,v),0.),3.)*lit*vec3(1.,.9,.75);
 col+=uSpec*pow(max(dot(n,normalize(l+v)),0.),60.);
 if(uUseFlat>.5)col=uFlat;
 gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`;
const INK=new T.Color('#5b2b3a');
function catMat(kind,map,vcol,shade,outline=false){
 const u=T.UniformsUtils.merge([T.UniformsLib.lights,{}]);
 const tint=kind==='cloth'?[.66,.52,.58]:kind==='ink'?[1,1,1]:kind==='gold'?[.75,.55,.4]:kind==='eye'?[.82,.76,.8]:shade;
 Object.assign(u,{map:{value:map},uMap:{value:map?1:0},uTiles:{value:-1},uSpec:{value:{eye:.9,skin:.35,gold:.6}[kind]||0},uRim:{value:/fur|part/.test(kind)?.10:0},
  uShade:{value:new T.Vector3(...tint)},uFlat:{value:new T.Vector3(INK.r,INK.g,INK.b)},uUseFlat:{value:outline?1:0},uOutline:{value:outline?.016:0}});
 return new T.ShaderMaterial({uniforms:u,vertexShader:VERT,fragmentShader:FRAG,lights:true,vertexColors:vcol,toneMapped:false,side:outline?T.BackSide:T.FrontSide});
}

// ---- "Cats are liquid": the body is one canonical mesh along a straight spine (z = distance from the
// head cell). It is bent along a rounded path through the cell centres; only its middle section stretches.
const SF=1.25,SM=2.25;
function spine(cells){
 const P=cells.map(([x,z])=>[x+.5,z+.5]),pcs=[];let pos=P[0],s=0;
 for(let i=1;i<P.length;i++){
  const din=[P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]],dout=i<P.length-1?[P[i+1][0]-P[i][0],P[i+1][1]-P[i][1]]:din,bend=din[0]!==dout[0]||din[1]!==dout[1];
  const end=bend?[P[i][0]-.5*din[0],P[i][1]-.5*din[1]]:P[i],L=Math.hypot(end[0]-pos[0],end[1]-pos[1]);
  if(L>1e-6){pcs.push({s,L,p:pos,d:din});s+=L;}pos=end;
  if(bend){pcs.push({s,L:Math.PI/4,arc:1,c:[pos[0]+.5*dout[0],pos[1]+.5*dout[1]],din,dout});s+=Math.PI/4;pos=[P[i][0]+.5*dout[0],P[i][1]+.5*dout[1]];}
 }
 return {L:s,at(q,o){let pc=pcs[0];for(const p of pcs)if(q>=p.s)pc=p;
  if(!pc.arc){const t=q-pc.s;o.x=pc.p[0]+pc.d[0]*t;o.z=pc.p[1]+pc.d[1]*t;o.dx=pc.d[0];o.dz=pc.d[1];o.b=0;return;}
  const t=Math.min(1,(q-pc.s)/pc.L),f=t*Math.PI/2,cs=Math.cos(f),sn=Math.sin(f);
  o.x=pc.c[0]-.5*pc.dout[0]*cs+.5*pc.din[0]*sn;o.z=pc.c[1]-.5*pc.dout[1]*cs+.5*pc.din[1]*sn;
  o.dx=pc.din[0]*cs+pc.dout[0]*sn;o.dz=pc.din[1]*cs+pc.dout[1]*sn;o.b=Math.sin(Math.PI*t);
  o.out=o.dz*(pc.c[0]-o.x)-o.dx*(pc.c[1]-o.z)>0?-1:1;}}; // which side of the body is the outside of the bend
}
function poser(shape,aw){
 const o={x:0,z:0,dx:0,dz:1,b:0,out:1},loaf=shape===1,sp=loaf?null:spine(shapes[shape]),m=loaf?0:sp.L-2;
 // A short cat keeps a sliver of middle (so no rings collapse) and gives the difference back from the hips.
 const mm=Math.max(m,.12),hk=(1.21+m-mm)/1.21,along=(s,body)=>s<=SF?s:s>=SM?SF+mm+(s-SM)*hk:body?SF+(s-SF)*mm:s;
 if(loaf)return {m,k:1.22,kh:1.16,head:{x:1,z:.46,dx:0,dz:1,y:.1},map(x,y,s,body,r){ // the 2x2: a round loaf filling the square, head resting on its chest
   const q=along(s,body),z=q<.45?.04+(q-.05)*1.95:.82+(q-.45)*(1.14/2.01),u=Math.min(1,Math.abs(z-1)/.96);
   r[0]=1+x*.95*Math.pow(1-u**5,.2)/(body===1?aw(s):.5);r[1]=y*1.3;r[2]=z;r[3]=0;r[4]=1;}};
 sp.at(0,o);
 return {m,k:1,kh:1,head:{x:o.x,z:o.z,dx:o.dx,dz:o.dz,y:0},map(x,y,s,body,r){sp.at(along(s,body),o);
  const xx=o.b>0&&x*o.out>0?x*(1+.25*o.b):x; // melt outward into the corner cell
  r[0]=o.x+xx*o.dz;r[1]=y;r[2]=o.z-xx*o.dx;r[3]=o.dx;r[4]=o.dz;}};
}
function pose(c){
 const ps=poser(c.shape,c.aw),h=c.head=ps.head,r=[0,0,0,0,1];
 for(const m of c.meshes){const C=m.canon,R=m.rest;
  if(m.grp==='head'){m.k=ps.kh;m.dx=h.dx;m.dz=h.dz;
   for(let i=0;i<C.length;i+=3){const x=C[i]*m.k,z=C[i+2]*m.k;R[i]=h.x+x*h.dz+z*h.dx;R[i+1]=C[i+1]*m.k+h.y;R[i+2]=h.z-x*h.dx+z*h.dz;}
  }else if(m.grp==='rig'){const p=m.pivot;ps.map(p.x,p.y,p.z,false,r);m.k=ps.k;m.dx=r[3];m.dz=r[4];
   for(let i=0;i<C.length;i+=3){const x=(C[i]-p.x)*m.k,z=(C[i+2]-p.z)*m.k;R[i]=r[0]+x*r[4]+z*r[3];R[i+1]=r[1]+(C[i+1]-p.y)*m.k;R[i+2]=r[2]-x*r[3]+z*r[4];}
  }else{const body=m.body?1:m.grp==='body'?2:0; // 1 = the body mesh itself, 2 = rides the hips (tail)
   for(let i=0;i<C.length;i+=3){ps.map(C[i],C[i+1],C[i+2],body,r);R[i]=r[0];R[i+1]=r[1];R[i+2]=r[2];}
   ps.map(m.pivot.x,m.pivot.y,m.pivot.z,body,r);m.k=1;m.dx=r[3];m.dz=r[4];}
  m.d.fill(0);m.v.fill(0);m.mesh.geometry.attributes.position.array.set(R);
 }
 c.bodyMat.uniforms.uTiles.value=ps.m>.3?Math.max(1,Math.round(ps.m)):0;
}

function fits(c,x,y){return c.cells.every(([a,b])=>allowed.has(key(x+a,y+b))&&!cats.some(o=>o!==c&&o.placed&&o.cells.some(([u,v])=>o.gx+u===x+a&&o.gz+v===y+b)));}
function clearGroup(g){while(g.children.length){const m=g.children.pop();m.geometry?.dispose();m.material?.dispose();m.parent=null;}}
function load(n){if(drag)finish(true);level=n;selected=null;$('#celebration').hidden=true;$('#level-number').textContent=`0${n+1} / 04`;$('#level-title').textContent=levels[n].name;clearGroup(board);clearGroup(preview);const l=levels[n];allowed=new Set(solution(n).flat().map(v=>key(...v)));
 box(origin.x+l.w/2,.035,origin.z+l.h/2,l.w+.5,.12,l.h+.5,'#8c9e78',board);
 for(let z=0;z<l.h;z++)for(let x=0;x<l.w;x++)if(allowed.has(key(x,z)))box(origin.x+x+.5,SURFACE.board-.0175,origin.z+z+.5,.96,.035,.96,(x+z)%2?'#d5d7ac':'#dedeb8',board);
 for(let x=0;x<l.w*5;x++)for(const z of [origin.z-.35,origin.z+l.h+.35])box(origin.x+x*.2,.04,z,.055,.035,.28,'#e3dfb8',board);
 cats.forEach(c=>{c.cells=shapes[c.shape].map(a=>[...a]);c.turns=0;c.placed=false;c.gx=c.gz=0;c.root.position.set(homes[c.shape][0],restingY(c),homes[c.shape][1]);orient(c);for(const m of c.meshes){m.d.fill(0);m.v.fill(0);}c.landed=now()-2.2;});update();$('#status').textContent='고양이를 꾹 눌러 보세요. 끌어서 햇살 깔개에 놓을 수 있어요.';}
function orient(c){const a=c.turns*Math.PI/2;const pts=shapes[c.shape].map(([x,z])=>[Math.round(x*Math.cos(a)-z*Math.sin(a)),Math.round(x*Math.sin(a)+z*Math.cos(a))]);const minx=Math.min(...pts.map(v=>v[0])),minz=Math.min(...pts.map(v=>v[1]));const center=new T.Vector3(.5,0,.5).applyAxisAngle(new T.Vector3(0,1,0),-a);
 c.model.rotation.y=-a;c.model.position.set(-minx+.5-center.x,0,-minz+.5-center.z);}
function select(c){selected=c;$('#cat-buttons').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===c.id)));}
function update(){const n=cats.filter(c=>c.placed).reduce((a,c)=>a+c.cells.length,0);$('#count').textContent=`${n} / 20`;if(n===20){$('#celebration').hidden=false;sound('clear');}}
function begin(c,point,start){select(c);drag={c,point:c.model.worldToLocal(point.clone()),start,old:{pos:c.root.position.clone(),cells:c.cells.map(a=>[...a]),turns:c.turns,placed:c.placed,gx:c.gx,gz:c.gz},moved:false,offset:point.clone().sub(c.root.position)};sound('press',c.id);}
function lift(){if(!drag.moved){drag.moved=true;drag.c.placed=false;sound('pick',drag.c.id);}drag.c.root.position.y=1.45;}
function ghost(){clearGroup(preview);if(!drag?.moved)return;const c=drag.c;drag.gx=Math.round(c.root.position.x-origin.x);drag.gz=Math.round(c.root.position.z-origin.z);const valid=fits(c,drag.gx,drag.gz);for(const [x,z] of c.cells)box(origin.x+drag.gx+x+.5,.17,origin.z+drag.gz+z+.5,.89,.02,.89,valid?'#a9cb89':'#e6a29b',preview);
 // A napping cat does not like being sat on: it complains in character.
 const o=valid?null:cats.find(o=>o!==c&&o.placed&&o.cells.some(([u,v])=>c.cells.some(([x,z])=>o.gx+u===drag.gx+x&&o.gz+v===drag.gz+z)));
 if(o&&now()-(o.annoy??-9)>1.8){o.annoy=now();$('#status').textContent=roster[o.id].nag;sound('meow',o.id);for(const m of o.meshes)for(let i=1;i<m.v.length;i+=3)m.v[i]+=.5;}}
function finish(cancel=false){if(!drag)return;const {c,old,moved}=drag;if(moved&&!cancel&&fits(c,drag.gx,drag.gz)){c.placed=true;c.gx=drag.gx;c.gz=drag.gz;c.root.position.set(origin.x+c.gx,restingY(c),origin.z+c.gz);$('#status').textContent=roster[c.id].name+'의 낮잠 자리를 찾았어요.';sound('drop',c.id);for(const o of cats)if(o!==c&&o.placed)o.landed=now()-1.6;}else{c.root.position.copy(old.pos);Object.assign(c,{cells:old.cells,turns:old.turns,placed:old.placed,gx:old.gx,gz:old.gz});orient(c);if(moved&&!cancel)$('#status').textContent='빈칸에 맞춰 주세요. 겹치는 자리에는 놓을 수 없어요.';}
 c.landed=moved&&!cancel?now():now()-2.2;if(moved&&!cancel)for(const m of c.meshes)for(let i=0;i<m.v.length;i+=3){m.v[i]+=(m.rest[i]-.9)*JELLY.impact*.5;m.v[i+1]-=JELLY.impact;m.v[i+2]+=(m.rest[i+2]-1)*JELLY.impact*.4;}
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
// Cats that are neither held, just landed nor complaining sleep: their springs are skipped.
function physics(dt){for(const c of cats){if(!c.awake)continue;const active=drag?.c===c,held=active&&drag.moved;const contacts=[];c.model.updateWorldMatrix(true,false);
 for(const o of cats)if(o!==c&&Math.abs(o.root.position.y-c.root.position.y)<.65){for(const [x,z] of o.cells){const p=c.model.worldToLocal(new T.Vector3(o.root.position.x+x+.5,o.root.position.y+.43,o.root.position.z+z+.5));contacts.push(p);}}
 const floor=support(c)-c.root.position.y;
 for(const m of c.meshes){const {rest,d,v,edges}=m;
 for(let i=0;i<d.length;i+=3){const x=rest[i],y=rest[i+1],z=rest[i+2];let tx=0,ty=0,tz=0;
 if(active){const dx=x-drag.point.x,dz=z-drag.point.z,dist=dx*dx+dz*dz;const influence=Math.exp(-dist/(JELLY.radius**2));if(held){ty-=JELLY.sag*(1-influence)*(0.55+y*.45);tx-=dx*.1*(1-influence);tz-=dz*.1*(1-influence);}else{ty-=influence*(JELLY.press/JELLY.spring*.61)*Math.min(1,y*2);tx+=dx*influence*.2;tz+=dz*influence*.2;}}
 let fx=0,fz=0;if(m.body)for(const p of contacts){const dx=x+d[i]-p.x,dz=z+d[i+2]-p.z,dist=Math.hypot(dx,dz);if(dist<.58&&dist>.001&&y<.9){fx+=dx/dist*(.58-dist)*JELLY.contact;fz+=dz/dist*(.58-dist)*JELLY.contact;}}
 v[i]+=(JELLY.spring*(tx-d[i])-JELLY.damping*v[i]+fx)*dt;v[i+1]+=(JELLY.spring*(ty-d[i+1])-JELLY.damping*v[i+1])*dt;v[i+2]+=(JELLY.spring*(tz-d[i+2])-JELLY.damping*v[i+2]+fz)*dt;
 }
 for(let j=0;j<edges.length;j+=2){const a=edges[j]*3,b=edges[j+1]*3;for(let k=0;k<3;k++){const f=(d[b+k]-d[a+k])*JELLY.neighbor*dt;v[a+k]+=f;v[b+k]-=f;}}
 for(let i=0;i<d.length;i+=3){for(let k=0;k<3;k++){d[i+k]+=v[i+k]*dt;d[i+k]=Math.max(-1.2,Math.min(1.2,d[i+k]));}if(rest[i+1]+d[i+1]<floor){d[i+1]=floor-rest[i+1];v[i+1]=Math.abs(v[i+1])*.2;}}
 }}}
// Articulation (authored in the straight canonical pose, then carried into the bent one) layered over the springs:
// eyeballs roll toward the cursor, eyelids are their own shells that swing shut, ears, paws and tail fidget.
function surfaces(t){for(const c of cats){
 const held=drag?.c===c&&drag.moved,pressed=drag?.c===c&&!held,ann=Math.max(0,1-(t-(c.annoy??-9))/1.6),knead=Math.max(0,1-(t-(c.landed??-10))/2);
 c.awake=drag?.c===c||t-(c.landed??-10)<4||ann>0;c.model.scale.y=1+.012*Math.sin(t*1.8+c.id);
 const h=c.head,tg=c.model.worldToLocal((drag&&drag.c!==c?drag.c.root.position:gaze).clone()),tx=tg.x-h.x,tz=tg.z-h.z;
 const ax=Math.tanh((tx*h.dz-tz*h.dx)*.5)*.40,az=Math.tanh((tx*h.dx+tz*h.dz)*.5)*.32,cax=Math.cos(ax),sax=Math.sin(ax),caz=Math.cos(az),saz=Math.sin(az);
 let blink=Math.pow(Math.max(0,Math.cos(t*1.5+c.id*1.7)),28);
 if(c.id===1)blink=Math.max(blink,ann*.85);if(c.id===2)blink-=ann*.3; // Moka shuts her eyes at you, Huchu goes wide-eyed
 const lid=pressed?1:held?-.2:blink,floor=support(c)-c.root.position.y;
 c.expression={ax,az,blink:lid,held,pressed,annoyed:ann};
 for(const m of c.meshes){if(!c.awake&&!m.kind)continue;
  const A=m.mesh.geometry.attributes.position.array,R=m.rest,C=m.canon,d=m.d,k=m.k,Dx=m.dx,Dz=m.dz,p=m.c,kind=m.kind,side=m.side,n=C.length,uv=m.uv;
  const shake=m.grp==='head'&&c.id===2?ann*Math.sin(t*46)*.014:0; // Huchu trembles
  for(let i=0;i<n;i+=3){let ex=shake,ey=0,es=0;
   if(kind==='eye'){const x=C[i]-p[0],y=C[i+1]-p[1],z=C[i+2]-p[2],x1=x*cax+y*sax,y1=-x*sax+y*cax;ex+=x1-x;ey=-z*saz+y1*caz-y;es=z*caz+y1*saz-z;}
   else if(kind==='lid'){const a=lid*uv[i/3*2],ca=Math.cos(a),sa=Math.sin(a),q=m.ax,x=C[i]-p[0],y=C[i+1]-p[1],z=C[i+2]-p[2],dot=(q[0]*x+q[1]*y+q[2]*z)*(1-ca);
    ex+=x*ca+(q[1]*z-q[2]*y)*sa+q[0]*dot-x;ey=y*ca+(q[2]*x-q[0]*z)*sa+q[1]*dot-y;es=z*ca+(q[0]*y-q[1]*x)*sa+q[2]*dot-z;}
   else if(kind==='ear'){const w=Math.min(1,Math.max(0,(Math.hypot(C[i],C[i+2])-.3)*4)),f=c.id===0?4+ann*14:4;ex+=side*Math.sin(t*f+c.id)*.02*w;ey=Math.max(0,Math.sin(t*f+c.id))*.025*w-(c.id===2?ann*.03*w:0);}
   else if(kind==='paw'){const w=i/n,push=(c.id===3||c.id===4||c.id===0)?ann:0;
    ey=Math.sin(t*(held?17:knead?12:3)+side*1.8+c.id)*(held?.12:knead?.07:.022)*w+push*Math.abs(Math.sin(t*(c.id===3?9:15)+side))*.2*w;
    es=(held?Math.cos(t*17+side)*.08:0)*w;if(c.id===4)ex+=push*Math.sin(t*15)*.1*w;}
   else if(kind==='tail'){const w=uv[i/3*2]**2;ey=Math.sin(t*3+c.id)*.07*w;ex+=Math.sin(t*3+c.id+1)*.05*w;}
   A[i]=R[i]+k*(ex*Dz+es*Dx)+d[i];A[i+1]=Math.max(floor,R[i+1]+k*ey+d[i+1]);A[i+2]=R[i+2]+k*(es*Dz-ex*Dx)+d[i+2];
  }
  m.mesh.geometry.attributes.position.needsUpdate=true;m.mesh.geometry.computeVertexNormals();m.mesh.geometry.computeBoundingSphere();
 }}}
async function init(){const loader=new GLTFLoader(),q=new URLSearchParams(location.search).get('order');
 // Who naps in which shape is drawn fresh every run (?order=01234 pins it, for tests and screenshots).
 const order=q?.length===5?[...q].map(Number):[0,1,2,3,4].sort(()=>Math.random()-.5);
 for(let id=0;id<5;id++){const gltf=await loader.loadAsync(`./assets/cat-${id}.glb`);const root=new T.Group(),model=gltf.scene;root.add(model);scene.add(root);const c={id,root,model,meshes:[],shape:order[id],cells:shapes[order[id]],turns:0};
  let shade=[.8,.6,.5];model.traverse(o=>{if(o.userData.shade)shade=o.userData.shade;});
  const parts=[];model.traverse(o=>{if(o.isMesh)parts.push(o);});for(const o of parts){o.name=o.name.replace(/\.?\d{3}$/,'');const g=o.geometry=o.geometry.clone(),kind=o.material.name.split('_')[0],vcol=!!g.attributes.color;
   o.material=catMat(kind,o.material.map,vcol,shade);o.castShadow=o.receiveShadow=true;
   const canon=g.attributes.position.array.slice(),rest=canon.slice(),d=new Float32Array(rest.length),v=new Float32Array(rest.length),edges=[],body=o.name==='jelly_body';
   if(body){c.bodyMat=o.material;const ind=g.index?.array,seen=new Set();for(let j=0;ind&&j<ind.length;j+=3)for(let k=0;k<3;k++){const a=ind[j+k],b=ind[j+(k+1)%3],e=a<b?`${a},${b}`:`${b},${a}`;if(!seen.has(e)){seen.add(e);edges.push(a,b);}}
    const tab=new Float32Array(37).fill(.08);for(let i=0;i<canon.length;i+=3){const b=Math.max(0,Math.min(36,Math.round(canon[i+2]*10)));tab[b]=Math.max(tab[b],Math.abs(canon[i]));}c.aw=s=>tab[Math.max(0,Math.min(36,Math.round(s*10)))];}
   g.computeBoundingBox();const pivot=g.boundingBox.getCenter(new T.Vector3());g.boundingBox=null; // posed vertices leave this box; raycasts use the live sphere
   const kd=/^(eye|lid|ear|paw|tail)/.exec(o.name)?.[1]||'';
   c.meshes.push({mesh:o,canon,rest,d,v,edges,pivot,body,grp:o.userData.grp,kind:kd,side:o.name.endsWith('_L')?-1:1,c:o.userData.c||[pivot.x,pivot.y,pivot.z],ax:o.userData.ax,uv:g.attributes.uv?.array,k:1,dx:0,dz:1});
   // Inverted hull, expanded along normals: follows the very same deforming geometry.
   if(o.userData.ol){const outline=new T.Mesh(g,catMat(kind,null,false,shade,true));outline.raycast=()=>{};o.add(outline);}}
  pose(c);cats.push(c);const b=document.createElement('button');b.textContent=roster[id].name;b.style.borderColor=roster[id].color;b.onclick=()=>select(c);$('#cat-buttons').append(b);
 }load(0);ready=true;}
function resize(){const r=canvas.getBoundingClientRect(),aspect=r.width/r.height;const span=Math.max(7.3,4.2*aspect);camera.left=-span;camera.right=span;camera.top=span/aspect;camera.bottom=-span/aspect;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false);}window.addEventListener('resize',resize);resize();
let last=performance.now(),acc=0;function frame(t){const dt=Math.min((t-last)/1000,.05);last=t;acc+=dt;if(ready){while(acc>=JELLY.step){physics(JELLY.step);acc-=JELLY.step;}surfaces(t/1000);}renderer.render(scene,camera);requestAnimationFrame(frame);}requestAnimationFrame(frame);
init().catch(e=>{$('#status').textContent='모델을 불러오지 못했어요. node serve.cjs로 실행해 주세요.';console.error(e);});
// Read-only QA measurements and projections; input tests still use real mouse/keyboard events.
window.game={support,viewLow(low=true){camera.position.set(...(low?[0,5,16]:[0,24,6.5]));camera.lookAt(0,0,.6);},
 zoom(k=1,x=0,z=0){camera.zoom=k;camera.position.set(x,24,z+6.5);camera.lookAt(x,0,z+.6);camera.updateProjectionMatrix();},
 get ready(){return ready},get cats(){return cats},get drag(){return drag},get level(){return level},solution,load,select,turn,fits,JELLY,project(id,x=.5,y=.85,z=.5){const p=cats[id].model.localToWorld(new T.Vector3(x,y,z)).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},world(x,y,z){const p=new T.Vector3(x,y,z).project(camera),r=canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};},get origin(){return origin}};
