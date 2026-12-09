// The rooms round the nap rug. The sunny workshop is here; the beach, the moonlit bedroom and the toy shop are in rooms.js, built the same way:
// soft toon shapes with bold outlines seen from above, each room with its own floor, light, rug, blankets, things round the edge and sound.
// A rug picks its room by name (puzzle.js `room`); only the room in use is shown, and each is built the first time it is wanted.
import * as T from 'three';
import {mesh,addOutline,softMat,sunPatch,hazeMat,shared} from './look.js';
import {mergeVertices} from './vendor/BufferGeometryUtils.js';
import {beach,moon,toyshop} from './rooms.js';

// A sphere pushed toward a box: the puffy, pillow-like building block of everything soft here.
export function puffGeo(e=.5,w=24,h=14){const g=new T.SphereGeometry(1,w,h),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setXYZ(i,Math.sign(p.getX(i))*Math.abs(p.getX(i))**e,Math.sign(p.getY(i))*Math.abs(p.getY(i))**e,Math.sign(p.getZ(i))*Math.abs(p.getZ(i))**e);g.computeVertexNormals();return g;}
const PUFF=puffGeo(.55),BALL=new T.SphereGeometry(1,20,14);
// The outline shell of a shape with hard edges (a box, a cylinder, an extruded star) would split open at every edge; this one is welded and smoothed.
const shells=new WeakMap();
function shellOf(geo){let s=shells.get(geo);if(!s){s=new T.BufferGeometry();s.setAttribute('position',geo.attributes.position.clone());if(geo.index)s.setIndex(geo.index.clone());s=mergeVertices(s,1e-3);s.computeVertexNormals();shells.set(geo,s);}return s;}
// Everything a room is made of. `ink` is that room's outline colour.
function kit(ink){
 const thing=(geo,color,pos,scale=[1,1,1],parent,outline=.03,rot,opt)=>{const m=mesh(geo,{color,...opt});m.position.set(...pos);m.scale.set(...scale);if(rot)m.rotation.set(...rot);
  if(outline){const o=addOutline(m,outline/Math.max(...scale),ink);o.geometry=shellOf(geo);}parent.add(m);return m;};
 // a flat shape (drawn with x right and y up the screen) raised into a slab `depth` thick with softly rounded edges
 const ext=(shape,depth=.06,bevel=.02,seg=10)=>{const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:seg});g.rotateX(-Math.PI/2);g.computeVertexNormals();return g;};
 // per-triangle colours from where the triangle sits (stripes on a ball, panels on a parasol): crisp edges, smooth shading kept
 const paint=(geo,fn)=>{const g=geo.toNonIndexed(),p=g.attributes.position,col=new Float32Array(p.count*3),c=new T.Color();
  for(let i=0;i<p.count;i+=3){c.set(fn((p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3,(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3));for(let j=0;j<3;j++)c.toArray(col,(i+j)*3);}
  g.setAttribute('color',new T.BufferAttribute(col,3));return g;};
 const tex=(w,h,draw,rep)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;return t;};
 const floor=(map,rep,shade=[.74,.56,.5])=>{const f=mesh(new T.PlaneGeometry(80,80),{map,rep,shade},false);f.rotation.x=-Math.PI/2;f.position.y=-.05;return f;};
 const star=(R=1,r=.45,n=5,round=.12)=>{const s=new T.Shape();for(let i=0;i<=n*2;i++){const a=Math.PI/2+i*Math.PI/n,q=i%2?r:R;i?s.lineTo(Math.cos(a)*q,Math.sin(a)*q):s.moveTo(Math.cos(a)*q,Math.sin(a)*q);}return s;};
 return {thing,ext,paint,tex,floor,star,planks,PUFF,BALL,puffGeo,ink};}
function planks(tones,line='rgba(150,96,44,.34)',rows=8){return (g,w,h)=>{const r_=h/rows;for(let r=0;r<rows;r++){const off=(r%2)*128+r*37;for(let k=-1;k<3;k++){g.fillStyle=tones[(r*3+k+5)%tones.length];g.fillRect(off%256+k*256-128,r*r_,256,r_);g.fillStyle=line;g.fillRect(off%256+k*256-129,r*r_,3,r_);}g.fillStyle=line;g.fillRect(0,r*r_,w,3);}};}

// One soft rug cut to any set of cells: a fine sheet raised where it is within M of a cell and rounded over at its rim. The distance is a 4-norm,
// so the outer corners come out like a cushion's, softly squared, not round. Outside the rim the sheet dips just under the floor.
// scallop: the rim bulges out in little round scallops this deep (the moonlit quilt). The sheet's extent is kept in userData.box for rugTex.
const near=(cells,x,z)=>{let d=9,u=0;for(const [a,b] of cells){const dx=Math.max(a-x,0,x-a-1),dz=Math.max(b-z,0,z-b-1),e=Math.hypot(dx*dx,dz*dz)**.5;if(e<d){d=e;u=dx>dz?z:x;}}return[d,u];};
const TUFT=u=>.012*Math.sin(u*31)+.01*Math.sin(u*19+2)-.02; // the rim is not a cut line but tufts of pile, a little in and out
export function rugGeo(cells,M=.75,top=.08,scallop=0){const S=.06,R=.15,xs=cells.map(c=>c[0]),zs=cells.map(c=>c[1]),x0=Math.min(...xs)-M-.3,x1=Math.max(...xs)+1+M+.3,z0=Math.min(...zs)-M-.3,z1=Math.max(...zs)+1+M+.3;
 const g=new T.PlaneGeometry(x1-x0,z1-z0,Math.ceil((x1-x0)/S),Math.ceil((z1-z0)/S));g.rotateX(-Math.PI/2);g.translate((x0+x1)/2,0,(z0+z1)/2);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const [d,u]=near(cells,p.getX(i),p.getZ(i)),f=(u/.5%1+1)%1,e=M-d+(scallop?scallop*(Math.sqrt(Math.max(0,1-(2*f-1)**2))-1):0)+TUFT(u);
  p.setY(i,e>=R?top:e>0?top*Math.sqrt(1-(1-e/R)**2):Math.max(-.07,top*e/R));}
 g.computeVertexNormals();g.userData.box=[x0,z0,x1,z1];return g;}
// The rug's face, painted to match its sheet: paint(d,u) gives the colour at distance d from the nearest cell (0 on the cells) and u along the edge.
// Each pixel's distance is jittered a hair, so one band runs into the next like pile, not a ruled line.
export function rugTex(geo,cells,paint,P=40){const [x0,z0,x1,z1]=geo.userData.box,W=Math.ceil((x1-x0)*P),H=Math.ceil((z1-z0)*P),cv=document.createElement('canvas');cv.width=W;cv.height=H;
 const g=cv.getContext('2d'),img=g.createImageData(W,H),memo={};
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const wx=x0+(x+.5)*(x1-x0)/W,wz=z0+(y+.5)*(z1-z0)/H,[d,u]=near(cells,wx,wz);const h=paint(d>0?Math.max(1e-4,d+(Math.random()-.5)*.022):0,u,wx,wz),c=memo[h]??=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),k=(y*W+x)*4;img.data[k]=c[0];img.data[k+1]=c[1];img.data[k+2]=c[2];img.data[k+3]=255;} // '#rrggbb' straight into the sRGB canvas
 g.putImageData(img,0,0);const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}

// ---- the sunny workshop: a warm wooden floor in late-afternoon window light, with soft things around the nap rug.
// Our own set-dressing: floor cushions, a yarn basket, a folded knit blanket, a book pile with a teacup, potted plants.
function workshop(k){const {thing}=k,root=new T.Group(),grp=()=>{const g=new T.Group();root.add(g);return g;};
 root.add(k.floor(k.tex(512,512,planks(['#e3b672','#dcab63','#e8bf7e','#d9a75c','#e0b06a']),true),[11,26]));
 const tl=grp(),tr=grp(),bl=grp(),br=grp(),top=grp(),bot=grp();
 // top-left: big floor cushions
 thing(PUFF,'#e79a86',[0,.2,0],[1.25,.28,1.25],tl);thing(BALL,'#c9715f',[0,.44,0],[.12,.05,.12],tl,0);
 thing(PUFF,'#f2d08a',[1.5,.16,.9],[.9,.22,.9],tl,.03,[0,.5,0]);
 // top-right: plant
 thing(new T.CylinderGeometry(.62,.46,.7,24),'#d98f6a',[0,.3,0],[1,1,1],tr);thing(BALL,'#6b513c',[0,.62,0],[.56,.08,.56],tr,0);
 for(let i=0;i<9;i++){const a=i*.7,r=.45+(i%3)*.22;thing(BALL,i%2?'#7fa860':'#96bb6e',[Math.cos(a)*r,.95+(i%3)*.16,Math.sin(a)*r],[.5,.1,.24],tr,.03,[0,-a,.35]);}
 // bottom-left: yarn basket
 thing(new T.CylinderGeometry(.95,.8,.6,28),'#c99a62',[0,.25,0],[1,1,1],bl);thing(new T.TorusGeometry(.95,.09,10,32),'#b5854f',[0,.56,0],[1,1,1],bl,.03,[Math.PI/2,0,0]);
 [['#e58fb0',-.35,-.2],['#8fc0e0',.38,-.1],['#f0c56a',.02,.38]].forEach(([c,x,z],i)=>{thing(BALL,c,[x,.66,z],[.36,.36,.36],bl);for(let j=0;j<3;j++){const r=new T.Mesh(new T.TorusGeometry(.365,.014,5,28),softMat({color:c,shade:[.6,.5,.55]}));r.position.set(x,.66,z);r.rotation.set(j*.9+i,j*.7,0);bl.add(r);}});
 thing(BALL,'#b9a3d6',[1.5,.3,.55],[.34,.34,.34],bl);
 // bottom-right: folded knit blanket, books and a teacup
 for(let i=0;i<3;i++)thing(PUFF,['#b9cfa0','#f4ead2','#b9cfa0'][i],[0,.12+i*.17,0],[1.45-i*.08,.11,1.0-i*.06],br,.03,[0,.08*i,0]);
 thing(PUFF,'#8e3b46',[-1.75,.08,.5],[.62,.07,.46],br,.03,[0,.3,0]);thing(PUFF,'#3f7f86',[-1.72,.22,.5],[.56,.07,.42],br,.03,[0,-.15,0]);
 thing(new T.CylinderGeometry(.2,.15,.2,20),'#fbf3e2',[-1.7,.4,.5],[1,1,1],br);thing(BALL,'#b9763f',[-1.7,.49,.5],[.16,.02,.16],br,0);
 // top: a round pouf and a slipper; bottom: a cushion row
 thing(PUFF,'#9fb7d9',[0,.22,0],[.8,.3,.8],top);thing(PUFF,'#f2d08a',[0,.14,0],[1.0,.2,.7],bot,.03,[0,.25,0]);
 return {root,label:'햇살이 머무는 자리',bg:'#e0b06a',dust:[1,.86,.6],
  light:{amb:[.86,.79,.79],beam:[.62,.44,.20],sun:1,haze:[1,.74,.40]},
  rug:{color:'#b9c796',tiles:['#f3e6c6','#ecdcb6'],fringe:'#efe6c4'},mats:['#f1c6b4','#cfe0c2','#dccff0','#f3dc9c','#c2dcea'],
  // keep the decor in the corners of whatever the camera currently shows; the window light stays where it always was
  place(v){shared.uWinO.value.set(-7.2,-6.4);tl.position.set(v.x0+.2,0,v.z0+.1);tr.position.set(v.x1-.2,0,v.z0+.0);bl.position.set(v.x0+.4,0,v.z1-.3);br.position.set(v.x1-.5,0,v.z1-.2);const wide=v.x1-v.x0>v.z1-v.z0;top.visible=bot.visible=!wide;top.position.set(v.x1-2.6,0,v.z0+.3);bot.position.set(v.x0+3.2,0,v.z1-.2);}};}
// Something already sitting on a rug cell, so nobody can nap there: a little cushion, a teacup on its saucer, or a potted sprout.
function workshopNook(k,kind){const {thing}=k,g=new T.Group();
 if(kind===0){thing(PUFF,'#e79a86',[0,.1,0],[.36,.12,.36],g);thing(BALL,'#c9715f',[0,.23,0],[.06,.03,.06],g,0);}
 else if(kind===1){thing(new T.CylinderGeometry(.3,.26,.05,24),'#fbf3e2',[0,.03,0],[1,1,1],g);thing(new T.CylinderGeometry(.17,.12,.22,20),'#9fb7d9',[0,.16,0],[1,1,1],g);thing(BALL,'#b9763f',[0,.27,0],[.14,.015,.14],g,0);thing(new T.TorusGeometry(.07,.025,8,16),'#9fb7d9',[.19,.17,0],[1,1,1],g,.02);}
 else{thing(new T.CylinderGeometry(.22,.16,.28,20),'#d98f6a',[0,.14,0],[1,1,1],g);thing(BALL,'#6b513c',[0,.28,0],[.19,.03,.19],g,0);for(let i=0;i<5;i++){const a=i*1.26;thing(BALL,i%2?'#7fa860':'#96bb6e',[Math.cos(a)*.1,.38,Math.sin(a)*.1],[.15,.04,.08],g,.02,[0,-a,.5]);}}
 return g;}
const ROOMS={sunny:[workshop,'#5b2b3a',workshopNook],beach:[beach,'#9c6432'],moon:[moon,'#65424f'],toyshop:[toyshop,'#85532e']};
export const ROOM_NAMES=Object.keys(ROOMS);

export function buildRoom(scene){const built={};let cur=null,view=null,quality=2;
 // dust drifting through the window light (the rooms with a window)
 const N=90,pos=new Float32Array(N*3),col=new Float32Array(N*3),seed=[];for(let i=0;i<N;i++)seed.push([Math.random()*18-9,.4+Math.random()*2.6,Math.random()*14-7,Math.random()*6.3]);
 const dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(pos,3));dg.setAttribute('color',new T.BufferAttribute(col,3));
 const mote=document.createElement('canvas');mote.width=mote.height=32;{const g=mote.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'#fff');r.addColorStop(.35,'rgba(255,255,255,.5)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,32,32);} // soft round motes, not square pixels
 const dust=new T.Points(dg,new T.PointsMaterial({map:new T.CanvasTexture(mote),size:.16,sizeAttenuation:true,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));dust.frustumCulled=false;scene.add(dust);
 const haze=new T.Mesh(new T.PlaneGeometry(80,80),hazeMat());haze.rotation.x=-Math.PI/2;haze.position.y=1.2;haze.renderOrder=8;haze.frustumCulled=false;scene.add(haze);
 // lowest quality (slow phones): no dust, the small details hidden, and the room's things cast no shadows (cats and rug still do)
 const show=()=>{dust.visible=quality>0&&!!cur.dust;for(const d of cur.details||[])d.visible=quality>0;cur.root.traverse(o=>{if(o.isMesh){o.userData.cs??=o.castShadow;o.castShadow=o.userData.cs&&quality>0;}});};
 return {dust,get theme(){return cur},
  // The room for this rug: built the first time, then only shown. Its light goes into the shared uniforms every material reads.
  use(name){if(!ROOMS[name])name='sunny';if(cur===built[name])return cur;const [make,ink,nook]=ROOMS[name],k=kit(ink);
   if(!built[name]){const r=built[name]=make(k);r.name=name;r.kit=k;r.nook??=kind=>nook(k,kind);scene.add(r.root);}
   for(const r of Object.values(built))r.root.visible=r===built[name];cur=built[name];const L=cur.light,u=shared;
   scene.background=new T.Color(cur.bg);u.uAmb.value.set(...L.amb);u.uBeam.value.set(...L.beam);u.uSunAmt.value=L.sun;u.uHazeC.value.set(...L.haze);u.uLampC.value.set(...(L.lamp||[0,0,0]));u.uLampR.value=L.lampR||1;
   haze.visible=L.sun>0;show();if(view)cur.place(...view);return cur;},
  setQuality(q){quality=q;if(cur)show();},
  place(v,rug){view=[v,rug];cur?.place(v,rug);},
  update(t){cur.update?.(t);if(!dust.visible)return;const tint=cur.dust;
   for(let i=0;i<N;i++){const s=seed[i],x=s[0]+Math.sin(t*.11+s[3])*.8,y=s[1]+Math.sin(t*.17+s[3]*2)*.25,z=s[2]+Math.cos(t*.09+s[3])*.8,b=sunPatch(x,y,z,t)*(.35+.3*Math.sin(t*1.3+s[3]*5));pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z;col[i*3]=b*tint[0];col[i*3+1]=b*tint[1];col[i*3+2]=b*tint[2];}
   dg.attributes.position.needsUpdate=dg.attributes.color.needsUpdate=true;}};
}
