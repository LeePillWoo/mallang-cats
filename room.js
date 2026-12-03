// The room: a warm wooden floor in late-afternoon window light, with soft things around the nap rug.
// Our own set-dressing: floor cushions, a yarn basket, a folded knit blanket, a book pile with a teacup, potted plants.
import * as T from 'three';
import {mesh,addOutline,softMat,sunPatch,hazeMat} from './look.js';

// A sphere pushed toward a box: the puffy, pillow-like building block of everything soft here.
export function puffGeo(e=.5,w=24,h=14){const g=new T.SphereGeometry(1,w,h),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setXYZ(i,Math.sign(p.getX(i))*Math.abs(p.getX(i))**e,Math.sign(p.getY(i))*Math.abs(p.getY(i))**e,Math.sign(p.getZ(i))*Math.abs(p.getZ(i))**e);g.computeVertexNormals();return g;}
const PUFF=puffGeo(.55),BALL=new T.SphereGeometry(1,20,14);
function thing(geo,color,pos,scale,parent,outline=.03,rot){const m=mesh(geo,{color});m.position.set(...pos);m.scale.set(...scale);if(rot)m.rotation.set(...rot);if(outline){const o=addOutline(m,outline/Math.max(...scale));o.scale.set(1,1,1);}parent.add(m);return m;}
function planks(){const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),tones=['#e3b672','#dcab63','#e8bf7e','#d9a75c','#e0b06a'];
 for(let r=0;r<8;r++){const off=(r%2)*128+r*37;for(let k=-1;k<3;k++){g.fillStyle=tones[(r*3+k+5)%5];g.fillRect(off%256+k*256-128,r*64,256,64);g.fillStyle='rgba(150,96,44,.34)';g.fillRect(off%256+k*256-129,r*64,3,64);}g.fillStyle='rgba(150,96,44,.3)';g.fillRect(0,r*64,512,3);}
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}

// One soft rug cut to any set of cells: a fine sheet raised where it is within M of a cell and rounded over at its rim. The distance is a 4-norm,
// so the outer corners come out like a cushion's, softly squared, not round. Outside the rim the sheet dips just under the floor.
export function rugGeo(cells,M=.75,top=.08){const S=.06,R=.15,xs=cells.map(c=>c[0]),zs=cells.map(c=>c[1]),x0=Math.min(...xs)-M-.3,x1=Math.max(...xs)+1+M+.3,z0=Math.min(...zs)-M-.3,z1=Math.max(...zs)+1+M+.3;
 const g=new T.PlaneGeometry(x1-x0,z1-z0,Math.ceil((x1-x0)/S),Math.ceil((z1-z0)/S));g.rotateX(-Math.PI/2);g.translate((x0+x1)/2,0,(z0+z1)/2);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);let d=9;for(const [a,b] of cells){const dx=Math.max(a-x,0,x-a-1),dz=Math.max(b-z,0,z-b-1);d=Math.min(d,Math.hypot(dx*dx,dz*dz)**.5);}
  const e=M-d;p.setY(i,e>=R?top:e>0?top*Math.sqrt(1-(1-e/R)**2):Math.max(-.07,top*e/R));}
 g.computeVertexNormals();return g;}
// Something already sitting on a rug cell, so nobody can nap there: a little cushion, a teacup on its saucer, or a potted sprout.
export function nook(kind){const g=new T.Group();
 if(kind===0){thing(PUFF,'#e79a86',[0,.1,0],[.36,.12,.36],g);thing(BALL,'#c9715f',[0,.23,0],[.06,.03,.06],g,0);}
 else if(kind===1){thing(new T.CylinderGeometry(.3,.26,.05,24),'#fbf3e2',[0,.03,0],[1,1,1],g);thing(new T.CylinderGeometry(.17,.12,.22,20),'#9fb7d9',[0,.16,0],[1,1,1],g);thing(BALL,'#b9763f',[0,.27,0],[.14,.015,.14],g,0);thing(new T.TorusGeometry(.07,.025,8,16),'#9fb7d9',[.19,.17,0],[1,1,1],g,.02);}
 else{thing(new T.CylinderGeometry(.22,.16,.28,20),'#d98f6a',[0,.14,0],[1,1,1],g);thing(BALL,'#6b513c',[0,.28,0],[.19,.03,.19],g,0);for(let i=0;i<5;i++){const a=i*1.26;thing(BALL,i%2?'#7fa860':'#96bb6e',[Math.cos(a)*.1,.38,Math.sin(a)*.1],[.15,.04,.08],g,.02,[0,-a,.5]);}}
 return g;}

export function buildRoom(scene){
 const floor=mesh(new T.PlaneGeometry(80,80),{map:planks(),rep:[11,26],shade:[.74,.56,.5]},false);floor.rotation.x=-Math.PI/2;floor.position.y=-.05;scene.add(floor);
 const corner=n=>{const g=new T.Group();scene.add(g);return g;},tl=corner(),tr=corner(),bl=corner(),br=corner(),top=corner(),bot=corner();
 // top-left: big floor cushions
 thing(PUFF,'#e79a86',[0,.2,0],[1.25,.28,1.25],tl);thing(BALL,'#c9715f',[0,.44,0],[.12,.05,.12],tl,0);
 thing(PUFF,'#f2d08a',[1.5,.16,.9],[.9,.22,.9],tl,.03,[0,.5,0]);
 // top-right: plant
 thing(new T.CylinderGeometry(.62,.46,.7,24),'#d98f6a',[0,.3,0],[1,1,1],tr);thing(BALL,'#6b513c',[0,.62,0],[.56,.08,.56],tr,0);
 for(let i=0;i<9;i++){const a=i*.7,r=.45+(i%3)*.22;thing(BALL,i%2?'#7fa860':'#96bb6e',[Math.cos(a)*r,.95+(i%3)*.16,Math.sin(a)*r],[.5,.1,.24],tr,.03,[0,-a,.35]);}
 // bottom-left: yarn basket
 thing(new T.CylinderGeometry(.95,.8,.6,28),'#c99a62',[0,.25,0],[1,1,1],bl);thing(new T.TorusGeometry(.95,.09,10,32),'#b5854f',[0,.56,0],[1,1,1],bl,.03,[Math.PI/2,0,0]);
 [['#e58fb0',-.35,-.2],['#8fc0e0',.38,-.1],['#f0c56a',.02,.38]].forEach(([c,x,z],i)=>{thing(BALL,c,[x,.66,z],[.36,.36,.36],bl);for(let k=0;k<3;k++){const r=new T.Mesh(new T.TorusGeometry(.365,.014,5,28),softMat({color:c,shade:[.6,.5,.55]}));r.position.set(x,.66,z);r.rotation.set(k*.9+i,k*.7,0);bl.add(r);}});
 thing(BALL,'#b9a3d6',[1.5,.3,.55],[.34,.34,.34],bl);
 // bottom-right: folded knit blanket, books and a teacup
 for(let i=0;i<3;i++)thing(PUFF,['#b9cfa0','#f4ead2','#b9cfa0'][i],[0,.12+i*.17,0],[1.45-i*.08,.11,1.0-i*.06],br,.03,[0,.08*i,0]);
 thing(PUFF,'#8e3b46',[-1.75,.08,.5],[.62,.07,.46],br,.03,[0,.3,0]);thing(PUFF,'#3f7f86',[-1.72,.22,.5],[.56,.07,.42],br,.03,[0,-.15,0]);
 thing(new T.CylinderGeometry(.2,.15,.2,20),'#fbf3e2',[-1.7,.4,.5],[1,1,1],br);thing(BALL,'#b9763f',[-1.7,.49,.5],[.16,.02,.16],br,0);
 // top: a round pouf and a slipper; bottom: a cushion row
 thing(PUFF,'#9fb7d9',[0,.22,0],[.8,.3,.8],top);thing(PUFF,'#f2d08a',[0,.14,0],[1.0,.2,.7],bot,.03,[0,.25,0]);
 // dust drifting through the beam
 const N=90,pos=new Float32Array(N*3),col=new Float32Array(N*3),seed=[];for(let i=0;i<N;i++)seed.push([Math.random()*18-9,.4+Math.random()*2.6,Math.random()*14-7,Math.random()*6.3]);
 const dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(pos,3));dg.setAttribute('color',new T.BufferAttribute(col,3));
 const mote=document.createElement('canvas');mote.width=mote.height=32;{const g=mote.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'#fff');r.addColorStop(.35,'rgba(255,255,255,.5)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,32,32);} // soft round motes, not square pixels
 const dust=new T.Points(dg,new T.PointsMaterial({map:new T.CanvasTexture(mote),size:.16,sizeAttenuation:true,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));dust.frustumCulled=false;scene.add(dust);
 const haze=new T.Mesh(new T.PlaneGeometry(80,80),hazeMat());haze.rotation.x=-Math.PI/2;haze.position.y=1.2;haze.renderOrder=8;haze.frustumCulled=false;scene.add(haze);
 return {dust,
  // keep the decor in the corners of whatever the camera currently shows
  place(v){tl.position.set(v.x0+.2,0,v.z0+.1);tr.position.set(v.x1-.2,0,v.z0+.0);bl.position.set(v.x0+.4,0,v.z1-.3);br.position.set(v.x1-.5,0,v.z1-.2);const wide=v.x1-v.x0>v.z1-v.z0;top.visible=bot.visible=!wide;top.position.set(v.x1-2.6,0,v.z0+.3);bot.position.set(v.x0+3.2,0,v.z1-.2);},
  update(t){for(let i=0;i<N;i++){const s=seed[i],x=s[0]+Math.sin(t*.11+s[3])*.8,y=s[1]+Math.sin(t*.17+s[3]*2)*.25,z=s[2]+Math.cos(t*.09+s[3])*.8,b=sunPatch(x,y,z,t)*(.35+.3*Math.sin(t*1.3+s[3]*5));pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z;col[i*3]=b;col[i*3+1]=b*.86;col[i*3+2]=b*.6;}
   dg.attributes.position.needsUpdate=dg.attributes.color.needsUpdate=true;}};
}
