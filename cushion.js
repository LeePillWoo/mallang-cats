// A stand-in for a cat whose 3D model is not made yet: a soft quilted cushion in the cat's colour, shaped like its piece, with two ears and
// sleepy eyes on its head cell (the piece's first cell). It answers to everything game.js asks of a cat (makeCat and tick, lift, land, press,
// unpress, hover, shove, say in cats.js), so when assets/cat-<id>.glb appears the real cat simply takes its place.
import * as T from 'three';
import {mesh,addOutline} from './look.js';
import {puffGeo} from './room.js';
import {sound} from './sound.js';

const BOX=puffGeo(.4,20,10),EAR=new T.ConeGeometry(.13,.24,12),EYE=new T.SphereGeometry(.05,10,8),N=58;
// Lies on piece.cells in its own frame, a cell from (x,z) to (x+1,z+1), like a cat. mirror: game.js flips it with scale.x (see setMirror there).
export function makeCushion(piece){const cells=piece.cells,root=new T.Group(),model=new T.Group(),body=new T.Group(),has=new Set(cells.map(c=>c.join()));
 const cx=cells.reduce((a,c)=>a+c[0]+.5,0)/cells.length,cz=cells.reduce((a,c)=>a+c[1]+.5,0)/cells.length;body.position.set(cx,0,cz);model.add(body);root.add(model);
 const part=(geo,color,x,y,z,sx,sy,sz,ol=.025)=>{const m=mesh(geo,{color});m.scale.set(sx,sy,sz);m.position.set(x-cx,y,z-cz);if(ol)addOutline(m,ol/Math.max(sx,sy,sz));body.add(m);return m;};
 // a puff per cell, a puff over each seam between two cells and over each corner where four meet, so it reads as one cushion with quilted dips
 for(const [x,z] of cells){part(BOX,piece.color,x+.5,.2,z+.5,.45,.2,.45);
  if(has.has([x+1,z].join()))part(BOX,piece.color,x+1,.2,z+.5,.3,.19,.42,0);if(has.has([x,z+1].join()))part(BOX,piece.color,x+.5,.2,z+1,.42,.19,.3,0);
  if(['1,0','0,1','1,1'].every(d=>{const [a,b]=d.split(',').map(Number);return has.has([x+a,z+b].join());}))part(BOX,piece.color,x+1,.2,z+1,.3,.19,.3,0);}
 // ears toward the outside of the head cell, eyes on top, looking the same way
 const [hx,hz]=[cells[0][0]+.5,cells[0][1]+.5];let dx=hx-cx,dz=hz-cz;const dl=Math.hypot(dx,dz)||1;dx/=dl;dz/=dl;if(!Math.hypot(hx-cx,hz-cz)){dx=0;dz=-1;}
 for(const s of [-1,1]){const ex=hx+dx*.2-dz*s*.24,ez=hz+dz*.2+dx*s*.24,e=part(EAR,piece.color,ex,.46,ez,1,1,1,.02),vx=dx-dz*s*.8,vz=dz+dx*s*.8,vl=Math.hypot(vx,vz);e.rotation.set(vz/vl*.45,0,-vx/vl*.45); // tipped outward
  const y=part(EYE,'#3b2430',hx-dx*.04-dz*s*.15,.42,hz-dz*.04+dx*s*.15,1.2,.5,1,0);y.castShadow=false;}
 const A=new Float32Array(N);cells.slice(0,5).forEach(([x,z],i)=>{A[i*2]=x+.5;A[i*2+1]=z+.5;});for(let i=cells.length;i<5;i++){A[i*2]=A[i*2-2];A[i*2+1]=A[i*2-1];}A[10]=hx;A[11]=hz;
 return{cushion:true,id:piece.cat,root,model,body,A,S:A,G:A,L:cells.length-1,cells:cells.map(c=>[...c]),outlines:[],sq:0,sqv:0,pr:0,prT:0,puff:0,wob:0,held:false,hover:null,over:null,startle:0,t:0};}
export function tick(c,t,dt){c.t=t;c.sqv+=(130*(0-c.sq)-5*c.sqv)*dt;c.sq=Math.max(-.5,Math.min(.6,c.sq+c.sqv*dt));c.wob*=Math.exp(-dt*2.6);
 c.pr+=((c.held?0:c.prT)-c.pr)*Math.min(1,dt*12);c.puff+=((c.hover?1:0)-c.puff)*Math.min(1,dt*8);const br=Math.sin(t*1.7+c.id)*.025,w=1+.2*c.sq+.08*c.puff;
 c.body.scale.set(w,Math.max(.4,1-.45*c.sq-.3*c.pr+.12*c.puff+br),w);c.body.rotation.z=Math.sin(t*14)*c.wob*.07;c.body.rotation.x=Math.sin(t*11+1)*c.wob*.05+(c.held?Math.sin(t*2.4)*.06:0);}
export function lift(c){c.held=true;c.sqv=-2.5;c.wob=1;}
export function land(c,hard=true){c.held=false;if(hard){c.sqv=6.5;c.wob=1.6;}}
export function press(c,local){c.prT=local?1:0;}
export function unpress(c){c.prT=0;}
export function hover(c,by){if(c.hover===by)return;c.hover=by;if(by){by.over=c;sound('dislike',c.id);}}
export function shove(c,by){c.hover=null;by.over=null;c.wob=1.2;c.sqv=-3;sound('pop',c.id);}
export function say(){}
