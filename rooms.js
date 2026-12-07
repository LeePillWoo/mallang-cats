// The three theme rooms, after the concept sheets in Project_Mallang-Cats-ref/rooms-v1: a beach in the late afternoon, a moonlit bedroom, a toy shop.
// Same make as the sunny workshop (room.js): soft toon shapes, bold outlines in the room's own ink, seen from above. Each returns
//   root, label, bg, light (the room's own light, the window beam, a lamp), rug (tile colours and a painter for its face), mats (the waiting
//   blankets), nook(kind) (what sits on a blocked cell), details (small things hidden on the lowest quality), place(view) and update(t).
// Placement (place(view, rug)): on a wide screen the waiting cats lie left and right of the rug, so the big things stand in the free bands above and
// below the rug and small ones in the corners; on a tall screen the cats lie above and below it, so things shrink and peek in from the corners and edges.
const bands=(v,r)=>({cx:(r.x0+r.x1)/2,wide:v.x1-v.x0>v.z1-v.z0,rw:r.x1-r.x0,top:(v.z0+r.z0)/2,bot:(r.z1+v.z1)/2});
import * as T from 'three';
import {shared} from './look.js';

const rnd=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(11);
const frac=v=>(v%1+1)%1;
// a band between two wavy lines across the screen (z = top(x) .. bot(x)), as a flat shape for k.ext
function strip(top,bot,X=24,n=160){const s=new T.Shape();for(let i=0;i<=n;i++){const x=-X+2*X*i/n;i?s.lineTo(x,-bot(x)):s.moveTo(x,-bot(x));}for(let i=n;i>=0;i--){const x=-X+2*X*i/n;s.lineTo(x,-top(x));}return s;}
const sprite=(map,color,size)=>{const s=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));s.scale.setScalar(size);return s;};
function glowTex(k,inner='#fff'){return k.tex(64,64,(g)=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,inner);r.addColorStop(.3,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);});}
function twinkleTex(k){return k.tex(64,64,(g)=>{g.fillStyle='#fff';g.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,r=i%2?5:30;g.lineTo(32+Math.cos(a)*r,32+Math.sin(a)*r);}g.fill();});}
const grpIn=root=>()=>{const g=new T.Group();root.add(g);return g;};

// ================= 해변가: apricot sand, the sea lapping along the top, a coral parasol, a beach ball, a straw hat, a sandcastle, shells
export function beach(k){const {thing,ext,paint,PUFF,BALL}=k,root=new T.Group(),grp=grpIn(root),details=[];
 root.add(k.floor(k.tex(512,512,(g,w,h)=>{g.fillStyle='#fbca87';g.fillRect(0,0,w,h);
  for(let i=0;i<1100;i++){g.fillStyle=rnd()<.6?'rgba(214,148,78,.32)':'rgba(255,238,196,.55)';g.beginPath();g.ellipse(rnd()*w,rnd()*h,.8+rnd()*2,.8+rnd()*1.4,rnd()*3,0,7);g.fill();}
  for(let i=0;i<30;i++){g.fillStyle='rgba(226,160,90,.5)';g.beginPath();g.ellipse(rnd()*w,rnd()*h,4+rnd()*5,3+rnd()*3,rnd()*3,0,7);g.fill();}},true),[10,10],[.84,.66,.58]));
 // the sea: deep and shallow water, a foam line with bubbles, wet sand; the surf slides in and out, and the light glints on the water
 const sea=grp(),surf=new T.Group(),edge=x=>.2*Math.sin(x*1.1)+.13*Math.sin(x*.47+1.3);sea.add(surf);
 thing(ext(strip(()=>-12,x=>edge(x)-.55),.02,0),'#66bca7',[0,-.045,0],[1,1,1],sea,0);
 thing(ext(strip(x=>edge(x)+.05,x=>edge(x)+.75),.01,0),'#efb46f',[0,-.05,0],[1,1,1],sea,0);
 thing(ext(strip(x=>edge(x)-.7,x=>edge(x)+.02),.02,0),'#8fd4bf',[0,-.04,0],[1,1,1],surf,0);
 thing(ext(strip(x=>edge(x)-.04,x=>edge(x)+.2+.06*Math.abs(Math.sin(x*3.1))),.03,.01),'#fff4d6',[0,-.035,0],[1,1,1],surf,.02);
 for(let i=0;i<22;i++){const x=-11+i+rnd()*.6;thing(BALL,'#fff4d6',[x,-.02,edge(x)-.25-rnd()*.9],[.07+rnd()*.06,.02,.06+rnd()*.04],surf,0);}
 const glint=twinkleTex(k),glints=[];for(let i=0;i<14;i++){const s=sprite(glint,'#fffbe8',.28);s.position.set(-10+i*1.5+rnd(),.05,-1.1-rnd()*1.6);s.userData.ph=rnd()*6;sea.add(s);glints.push(s);}
 // the parasol: eight coral and cream panels, scalloped at the rim, on a wooden pole; its shade falls on the sand
 const para=grp();{const g=new T.SphereGeometry(1,64,10,0,Math.PI*2,0,Math.PI/2),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),phi=Math.atan2(z,x),s=1-.1*(1-y)**3*(1-Math.abs(Math.sin(phi*4)));p.setXYZ(i,x*s,y,z*s);}g.computeVertexNormals();
  const top=new T.Group();top.position.set(0,2.05,0);top.rotation.set(.1,0,-.16);para.add(top);
  // an open shell: three.js draws only a mesh's back faces into the shadow map, and the sun looks in through the open underside to the far rim only,
  // so the canopy left just a thin curved line. Both sides go into the shadow map and the whole canopy shades the sand.
  thing(paint(g,(x,y,z)=>Math.floor(frac(Math.atan2(z,x)/(Math.PI/4)/8)*8)%2?'#fff0ca':'#f68e68'),'#ffffff',[0,0,0],[1.75,.55,1.75],top,.035,null,{vcol:true}).material.shadowSide=T.DoubleSide;
  thing(BALL,'#fff0ca',[0,.58,0],[.13,.1,.13],top,.02);thing(new T.CylinderGeometry(.055,.055,2.3,10),'#c08a52',[.18,1.1,0],[1,1,1],para,.025,[0,0,-.16]);}
 // the beach ball: coral, cream and sea-green panels round a cream cap
 const ball=grp(),bb=thing(paint(new T.SphereGeometry(1,36,24),(x,y,z)=>y>.88?'#fff0ca':['#f68e68','#fff0ca','#7fbf8e','#fff0ca','#f37b62','#fff0ca'][Math.floor(frac(Math.atan2(z,x)/(Math.PI*2))*6)]),'#ffffff',[0,.62,0],[.62,.62,.62],ball,.035,[-.6,0,.35],{vcol:true});
 // the straw hat: woven rings on a wide brim, a coral ribbon tied in a bow
 const hat=grp();{const H=new T.Group();H.rotation.set(0,.5,0);hat.add(H);
  thing(new T.CylinderGeometry(1.12,1.16,.07,48),'#f2c36b',[0,.07,0],[1,1,1],H,.03);for(const r of [.78,.92,1.04])thing(new T.TorusGeometry(r,.012,4,48),'#d49c4a',[0,.115,0],[1,1,1],H,0,[Math.PI/2,0,0]);
  thing(BALL,'#f6cd78',[0,.14,0],[.58,.42,.58],H,.03);for(const [r,y] of [[.28,.5],[.44,.4]])thing(new T.TorusGeometry(r,.012,4,40),'#d49c4a',[0,y,0],[1,1,1],H,0,[Math.PI/2,0,0]);
  thing(new T.TorusGeometry(.6,.075,10,44),'#f37b62',[0,.18,0],[1,1,1],H,.025,[Math.PI/2,0,0]);
  const bow=new T.Group();bow.position.set(-.1,.24,.66);H.add(bow);for(const s of [-1,1]){thing(PUFF,'#f37b62',[s*.2,0,0],[.2,.07,.13],bow,.022,[0,s*.4,0]);thing(new T.BoxGeometry(.09,.03,.42),'#f37b62',[s*.12,-.04,.24],[1,1,1],bow,.018,[0,s*.45,0]);}thing(BALL,'#e0654f',[0,.02,0],[.08,.06,.08],bow,.018);}
 // the sandcastle: a keep and two towers with battlements, a wall, a door, a little coral flag
 const castle=grp();{const S='#f3c47e',D='#e1a865';thing(BALL,'#f0bc75',[0,0,.1],[1.5,.22,1.0],castle,.03);
  const tower=(x,z,r,h)=>{thing(new T.CylinderGeometry(r,r*1.1,h,20),S,[x,h/2+.1,z],[1,1,1],castle,.03);thing(new T.CylinderGeometry(r*.62,r*.62,.02,20),D,[x,h+.11,z],[1,1,1],castle,0);for(let i=0;i<6;i++){const a=i/6*Math.PI*2;thing(new T.BoxGeometry(r*.38,.14,r*.3),S,[x+Math.cos(a)*r*.82,h+.16,z+Math.sin(a)*r*.82],[1,1,1],castle,.016,[0,-a,0]);}};
  thing(new T.BoxGeometry(1.7,.55,.4),S,[0,.38,.2],[1,1,1],castle,.03);tower(0,-.08,.46,1.15);tower(-.88,.2,.32,.75);tower(.88,.2,.32,.75);
  thing(new T.CylinderGeometry(.17,.17,.05,18,1,false,0,Math.PI),D,[0,.36,.41],[1,1,1],castle,.015,[Math.PI/2,0,Math.PI/2]);thing(new T.BoxGeometry(.34,.2,.05),D,[0,.22,.41],[1,1,1],castle,0);
  for(const x of [-.88,.88])thing(new T.BoxGeometry(.12,.16,.04),D,[x,.55,.53],[1,1,1],castle,0);
  thing(new T.CylinderGeometry(.025,.025,.6,8),'#a8754a',[0,1.55,-.08],[1,1,1],castle,.015);const f=new T.Shape();f.moveTo(0,0);f.lineTo(.62,-.17);f.lineTo(0,-.36);f.closePath();thing(k.ext(f,.02,.01),'#f37b62',[.02,1.84,-.08],[1,1,1],castle,.018,[Math.PI/2,0,0]);}
 // shells, a starfish and palm fronds at the edges
 const shell=(par,x,z,r=0,s=1)=>{const g=new T.Group();g.position.set(x,0,z);g.rotation.y=r;g.scale.setScalar(s);par.add(g);const f=new T.Shape();f.moveTo(0,-.05);for(let i=0;i<=36;i++){const a=.25+i/36*(Math.PI-.5),q=.33+.025*Math.abs(Math.sin(a*9));f.lineTo(Math.cos(a)*q,Math.sin(a)*q-.05);}f.closePath();
  thing(ext(f,.05,.025),'#fff1de',[0,.02,0],[1,1,1],g,.022);for(let i=0;i<7;i++){const a=.45+i/6*(Math.PI-.9);thing(new T.BoxGeometry(.24,.012,.022),'#f1bfa3',[Math.cos(a)*.15,.1,-Math.sin(a)*.15+.05],[1,1,1],g,0,[0,a,0]);}
  thing(new T.BoxGeometry(.2,.05,.09),'#fff1de',[0,.05,.07],[1,1,1],g,.018);return g;};
 const conch=(par,x,z,r=0)=>{const g=new T.Group();g.position.set(x,0,z);g.rotation.y=r;par.add(g);thing(new T.ConeGeometry(.17,.46,16),'#fff3e3',[0,.13,0],[1,1,1],g,.022,[0,0,Math.PI/2]);
  for(let i=0;i<3;i++)thing(new T.TorusGeometry(.13-i*.035,.022,6,18),'#f1b897',[-.1+i*.11,.13,0],[1,1,1],g,0,[0,Math.PI/2,0]);thing(BALL,'#fff3e3',[.2,.13,0],[.07,.07,.07],g,.018);return g;};
 const starfish=(par,x,z,r=0)=>{const g=new T.Group();g.position.set(x,0,z);g.rotation.y=r;par.add(g);thing(ext(k.star(.38,.16),.06,.04),'#f37b62',[0,.0,0],[1,1,1],g,.022);
  for(let i=0;i<5;i++)for(const d of [.12,.24]){const a=Math.PI/2+i*Math.PI*2/5;thing(BALL,'#fff0ca',[Math.cos(a)*d,.12,-Math.sin(a)*d],[.03,.015,.03],g,0);}return g;};
 const frond=(par,x,z,r,len=2.4)=>{const f=new T.Shape(),n=14;f.moveTo(0,0);for(let i=1;i<=n;i++){const t=i/n,w=.42*Math.sin(Math.PI*t)**.8;f.lineTo(t*len-(i%2)*.08,w*(i%2?1.25:.8));}for(let i=n-1;i>=1;i--){const t=i/n,w=.42*Math.sin(Math.PI*t)**.8;f.lineTo(t*len-(i%2)*.08,-w*(i%2?1.25:.8));}f.closePath();
  const g=new T.Group();g.position.set(x,.15,z);g.rotation.y=r;par.add(g);thing(ext(f,.03,.012),'#80ad59',[0,0,0],[1,1,1],g,.022);thing(new T.BoxGeometry(len*.92,.012,.035),'#5f8f45',[len*.46,.06,0],[1,1,1],g,0);return g;};
 const palmTR=grp(),palmBL=grp();[[-.2,.0,2.3],[.3,.2,2.9],[.0,.6,3.6]].forEach(([x,z,r])=>frond(palmTR,x,z,r));[[.2,0,-.7],[-.2,-.4,-.2],[0,.3,-1.3]].forEach(([x,z,r])=>frond(palmBL,x,z,r));
 const bits=grp();details.push(bits);const sA=shell(bits,0,0,.3),cA=conch(bits,0,0,-.4),stA=starfish(bits,0,0,.3),sB=shell(bits,0,0,-.5,.8);
 return {root,details,label:'파도 소리 들리는 자리',bg:'#fbca87',dust:null,
  light:{amb:[1.02,.95,.86],beam:[0,0,0],sun:0,haze:[0,0,0]},
  // a straw mat round a mint towel: straw weave at the rim, a cream piping, a sea-green stripe, the towel; the gaps between cells a deeper mint
  rug:{tiles:['#d6eecb','#cbe6bf'],paint(d,u,x,z){if(d===0)return'#a7d4b9';if(d<.24)return'#cfe8c4';if(d<.3)return'#fff0ca';if(d<.36)return'#8fcfb2';if(d<.43)return'#fff0ca';
   const q=.22,dir=(Math.floor(x/q)+Math.floor(z/q))%2,c=frac((dir?z:x)/q*3);return c<.16?'#c99448':dir?'#f4cd82':'#ebbf6e';}},
  mats:['#f7b9a3','#bfe3d6','#fbe1a0','#c4d6f2','#f3c7da'],
  nook(kind){const g=new T.Group();if(kind===0)shell(g,0,0,.2,.9);else if(kind===1)starfish(g,0,0,.4);
   else{thing(new T.CylinderGeometry(.26,.2,.32,20),'#8fc0e0',[0,.16,0],[1,1,1],g,.022);thing(BALL,'#f3c47e',[0,.32,0],[.23,.05,.23],g,0);thing(new T.TorusGeometry(.24,.018,6,20,Math.PI),'#5f93b8',[0,.33,0],[1,1,1],g,.012,[-.4,0,0]);}return g;},
  place(v,r){const {cx,wide,top,bot}=bands(v,r),s=wide?.8:.55;for(const g of [para,ball,hat,castle])g.scale.setScalar(s);
   if(wide){sea.position.set(cx,0,v.z0+.7);para.position.set(r.x0+.1,0,top+.55);ball.position.set(r.x1-.7,0,top+.6);hat.position.set(r.x0+1.1,0,bot);castle.position.set(r.x1-1.3,0,bot-.1);}
   else{sea.position.set(cx,0,v.z0+.45);para.position.set(v.x0+.25,0,v.z0+.6);ball.position.set(v.x1-.45,0,v.z0+1.0);hat.position.set(v.x0+.6,0,v.z1-.85);castle.position.set(v.x1-.8,0,v.z1-.95);}
   palmTR.position.set(v.x1+.2,0,v.z0+.1);palmBL.position.set(v.x0-.1,0,v.z1-.2);sA.position.set(v.x0+.45,0,v.z1-.75);cA.position.set(v.x1-.5,0,v.z1-.7);stA.position.set(v.x1-.5,0,(v.z0+v.z1)/2);sB.position.set(v.x0+.4,0,(v.z0+v.z1)/2+.3);},
  update(t){surf.position.z=.2*Math.sin(t*.55);surf.position.x=.08*Math.sin(t*.23);for(const s of glints){const b=Math.max(0,Math.sin(t*1.7+s.userData.ph));s.material.opacity=b*b;s.scale.setScalar(.16+.16*b);}
   bb.rotation.z=.35+Math.sin(t*.5)*.08;bb.parent.position.y=0;}};}

// ================= 포근한 달빛: an indigo floor, a scalloped lavender quilt, the window and its blue beams, a star mobile, a lamp's warm pool
export function moon(k){const {thing,ext,PUFF,BALL}=k,root=new T.Group(),grp=grpIn(root),details=[];
 root.add(k.floor(k.tex(512,512,k.planks(['#4b4c7c','#47487a','#504f84','#45467a','#4d4e80'],'rgba(30,26,64,.5)',7),true),[9,22],[.82,.78,.9]));
 // the window: a night sky with the moon, stars and the tops of trees, in a wooden frame with a sill
 const win=grp();{const sky=k.tex(256,180,(g,w,h)=>{const r=g.createLinearGradient(0,0,0,h);r.addColorStop(0,'#26336f');r.addColorStop(1,'#4d63b0');g.fillStyle=r;g.fillRect(0,0,w,h);
   for(let i=0;i<40;i++){g.fillStyle='rgba(255,246,200,'+(.4+rnd()*.6)+')';g.fillRect(rnd()*w,rnd()*h*.7,1.5,1.5);}g.fillStyle='rgba(255,236,170,.25)';g.beginPath();g.arc(62,48,34,0,7);g.fill();g.fillStyle='#fde9a6';g.beginPath();g.arc(62,48,22,0,7);g.fill();
   g.fillStyle='#ecd38c';for(const [x,y,r] of [[55,42,4],[68,54,3],[60,57,2.4]]){g.beginPath();g.arc(x,y,r,0,7);g.fill();}g.fillStyle='#3a6a76';for(let x=-10;x<w+20;x+=26){g.beginPath();g.arc(x,h+6,22+(x%3)*4,0,7);g.fill();}});
  thing(new T.BoxGeometry(3.2,.04,2.2),'#ffffff',[0,.04,0],[1,1,1],win,0,null,{map:sky,shade:[1,1,1]});const F='#6e5a80';
  for(const z of [-1.12,1.12])thing(new T.BoxGeometry(3.45,.16,.16),F,[0,.1,z],[1,1,1],win,.025);for(const x of [-1.66,1.66])thing(new T.BoxGeometry(.16,.16,2.4),F,[x,.1,0],[1,1,1],win,.025);
  for(const x of [-.55,.55])thing(new T.BoxGeometry(.09,.12,2.2),F,[x,.1,0],[1,1,1],win,.02);thing(new T.BoxGeometry(3.3,.12,.09),F,[0,.1,0],[1,1,1],win,.02);
  thing(new T.BoxGeometry(3.7,.12,.36),'#7d6a92',[0,.12,1.32],[1,1,1],win,.025);win.rotation.y=-.08;}
 // the star mobile: a ring on three threads with three gold stars, turning slowly in the air
 const mob=grp(),spin=new T.Group();mob.add(spin);spin.position.y=2.5;const stars=[];{thing(new T.TorusGeometry(.62,.035,8,40),'#9a6a50',[0,0,0],[1,1,1],spin,.02,[Math.PI/2,0,0]);
  thing(new T.CylinderGeometry(.012,.012,.9,6),'#9a6a50',[0,.45,0],[1,1,1],spin,0);
  [[0,.62,1],[2.1,.62,.8],[4.2,.62,.8]].forEach(([a,r,s],i)=>{const h=new T.Group();h.position.set(Math.cos(a+1.57)*r,0,Math.sin(a+1.57)*r);spin.add(h);thing(new T.CylinderGeometry(.008,.008,.5,5),'#9a6a50',[0,-.25,0],[1,1,1],h,0);
   const st=thing(ext(k.star(.3*s,.14*s),.07,.03),'#f7c45f',[0,-.62,0],[1,1,1],h,.022,[Math.PI/2.6,0,0]);st.userData.ph=i*2;stars.push(st);});}
 // the bedside table: a lamp with a pleated shade glowing warm, and a glass of milk
 const tbl=grp();let shadeGlow;{thing(new T.CylinderGeometry(.95,.95,.12,36),'#b4733f',[0,.82,0],[1,1,1],tbl,.03);thing(new T.CylinderGeometry(.9,.9,.03,36),'#c88650',[0,.89,0],[1,1,1],tbl,0);
  for(let i=0;i<3;i++){const a=i*2.09+.5;thing(new T.CylinderGeometry(.07,.05,.85,10),'#9c5f33',[Math.cos(a)*.55,.4,Math.sin(a)*.55],[1,1,1],tbl,.02,[Math.sin(a)*.25,0,-Math.cos(a)*.25]);}
  thing(new T.CylinderGeometry(.24,.3,.1,24),'#8f5a3a',[-.15,.95,-.1],[1,1,1],tbl,.02);thing(new T.CylinderGeometry(.04,.04,.45,10),'#8f5a3a',[-.15,1.18,-.1],[1,1,1],tbl,.015);
  const pleat=k.paint(new T.CylinderGeometry(.32,.52,.5,32,1,true),(x,y,z)=>Math.floor(frac(Math.atan2(z,x)/(Math.PI*2))*16)%2?'#fff1c4':'#ffe6a8');
  thing(pleat,'#ffffff',[-.15,1.5,-.1],[1,1,1],tbl,.025,null,{vcol:true,shade:[.98,.94,.86]});thing(new T.CylinderGeometry(.33,.33,.02,32),'#fff6d8',[-.15,1.75,-.1],[1,1,1],tbl,.012,null,{shade:[1,1,1]});
  thing(new T.CylinderGeometry(.15,.13,.38,20),'#f4f4ef',[.48,1.07,.3],[1,1,1],tbl,.02);thing(new T.CylinderGeometry(.13,.13,.02,20),'#ffffff',[.48,1.2,.3],[1,1,1],tbl,0);
  shadeGlow=sprite(glowTex(k,'#ffe0a0'),'#ff9f3a',1.3);shadeGlow.position.set(-.15,1.6,-.1);tbl.add(shadeGlow);}
 // cushions, books, folded pyjamas and slippers along the edges
 const tufted=(par)=>{const g=new T.Group();par.add(g);thing(PUFF,'#f3dcc6',[0,.18,0],[.62,.2,.62],g,.03);thing(BALL,'#c99aa4',[0,.38,0],[.06,.03,.06],g,0);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;thing(new T.BoxGeometry(.5,.01,.02),'#c9a9a4',[Math.cos(a)*.27,.37,Math.sin(a)*.27],[1,1,1],g,0,[0,-a,0]);}return g;};
 const flower=(par)=>{const g=new T.Group();par.add(g);for(let i=0;i<6;i++){const a=i*Math.PI/3;thing(BALL,'#cc8d9d',[Math.cos(a)*.36,.14,Math.sin(a)*.36],[.3,.15,.3],g,.028);}thing(BALL,'#c98494',[0,.17,0],[.42,.17,.42],g,0);thing(BALL,'#f7c45f',[0,.38,0],[.11,.05,.11],g,.02);return g;};
 const books=(par)=>{const g=new T.Group();par.add(g);[['#a35f78',0,.09,0],['#7962a8',.06,.27,.1]].forEach(([c,x,y,r])=>{const b=new T.Group();b.position.set(x,y,0);b.rotation.y=r;g.add(b);
   thing(new T.BoxGeometry(1.0,.17,.72),'#f6e7cf',[.04,0,0],[1,1,1],b,0);thing(new T.BoxGeometry(1.0,.05,.76),c,[0,.09,0],[1,1,1],b,.025);thing(new T.BoxGeometry(1.0,.05,.76),c,[0,-.09,0],[1,1,1],b,.025);thing(new T.BoxGeometry(.06,.22,.76),c,[-.5,0,0],[1,1,1],b,.02);});return g;};
 const plaidTex=k.tex(64,64,(g)=>{g.fillStyle='#b8c2ec';g.fillRect(0,0,64,64);g.fillStyle='rgba(110,126,200,.55)';for(let i=0;i<4;i++){g.fillRect(i*16+4,0,8,64);g.fillRect(0,i*16+4,64,8);}});
 const plaid=(par)=>{const g=new T.Group();par.add(g);thing(PUFF,'#ffffff',[0,.17,0],[.62,.18,.62],g,.03,null,{map:plaidTex});return g;};
 const pjs=(par)=>{const g=new T.Group();par.add(g);const B='#8fa3d8',C='#f3ecdc';thing(PUFF,B,[0,.1,0],[.62,.09,.5],g,.028);thing(PUFF,B,[0,.27,0],[.6,.09,.48],g,.028);
  for(const s of [-1,1]){const c=new T.Shape();c.moveTo(0,0);c.lineTo(s*.26,.02);c.lineTo(s*.06,-.28);c.closePath();thing(ext(c,.02,.01),'#a3b5e4',[0,.37,-.36],[1,1,1],g,.016);}
  for(const z of [-.05,.15])thing(BALL,C,[.02,.38,z],[.035,.015,.035],g,0);thing(new T.BoxGeometry(.24,.012,.2),'#a3b5e4',[.3,.375,.15],[1,1,1],g,.012);return g;};
 const slippers=(par)=>{const g=new T.Group();par.add(g);for(const s of [-1,1]){const p=new T.Group();p.position.set(s*.27,0,0);p.rotation.y=s*.12;g.add(p);thing(PUFF,'#8fa3d8',[0,.1,0],[.22,.1,.42],p,.026);thing(PUFF,'#f6e3c8',[0,.17,.14],[.15,.04,.24],p,0);thing(PUFF,'#9db0e0',[0,.2,-.18],[.21,.08,.2],p,.02);}return g;};
 const L=grp(),R=grp(),B=grp(),cu=tufted(L),fl=flower(L),bk=books(L),pl=plaid(R),pj=pjs(R),sl=slippers(R);details.push(bk,sl);
 return {root,details,label:'달빛이 스며드는 자리',bg:'#4b4c7c',dust:[.55,.65,1],
  light:{amb:[.64,.66,.94],beam:[.2,.22,.42],sun:1,haze:[.2,.26,.55],lamp:[.6,.38,.14],lampR:4},
  // the quilt: lavender, scalloped at the rim with a dashed cream stitch round it, a cream panel inside with a soft lavender line, lavender grid lines
  rug:{tiles:['#f8dcc4','#f2d2b8'],scallop:.12,paint(d,u){if(d===0)return'#c9a6d6';if(d<.16)return'#f6d6bd';if(d<.2)return'#c4a2d6';if(d<.27)return'#f6d6bd';
   if(Math.abs(d-.5)<.025&&frac(u*3.2)<.55)return'#fbe8d2';return'#a684c8';}},
  mats:['#8f88c8','#c99ab2','#7fa1cc','#b5a3da','#d2ada4'],
  nook(kind){const g=new T.Group();if(kind===0){thing(ext(k.star(.34,.17),.1,.06),'#f7c45f',[0,.02,0],[1,1,1],g,.022);}
   else if(kind===1){thing(new T.CylinderGeometry(.24,.24,.03,20),'#c88650',[0,.02,0],[1,1,1],g,.015);thing(new T.CylinderGeometry(.15,.13,.36,20),'#f4f4ef',[0,.2,0],[1,1,1],g,.02);thing(new T.CylinderGeometry(.13,.13,.02,20),'#ffffff',[0,.37,0],[1,1,1],g,0);}
   else{for(let i=0;i<6;i++){const a=i*Math.PI/3;thing(PUFF,'#cc8d9d',[Math.cos(a)*.18,.08,Math.sin(a)*.18],[.16,.08,.16],g,.02);}thing(BALL,'#f7c45f',[0,.17,0],[.07,.03,.07],g,0);}return g;},
  place(v,r){const {cx,wide,rw,top,bot}=bands(v,r),s=wide?.85:.6,row=wide?Math.min(.9,(rw+1.5)/8.6):Math.min(.62,(v.x1-v.x0-.4)/8.6);
   win.scale.setScalar(wide?.9:.6);mob.scale.setScalar(s);tbl.scale.setScalar(s);L.scale.setScalar(row);R.scale.setScalar(row);
   if(wide){win.position.set(v.x0+1.2,0,v.z0+.75);mob.position.set(cx,0,top);tbl.position.set(r.x1-.5,0,top+.1);L.position.set(cx-4.3*row,0,bot);R.position.set(cx+4.3*row,0,bot);}
   else{win.position.set(v.x0+.8,0,v.z0+.45);mob.position.set(cx,0,v.z0+.4);tbl.position.set(v.x1-.55,0,v.z0+.75);L.position.set(cx-4.3*row,0,v.z1-.95);R.position.set(cx+4.3*row,0,v.z1-.95);}
   // the bottom row, left to right: books, the flower cushion, the tufted cushion | the plaid cushion, the pyjamas, the slippers
   bk.position.set(.4,0,0);bk.rotation.y=-.2;fl.position.set(1.85,0,.05);cu.position.set(3.25,0,0);cu.rotation.y=.25;pl.position.set(-3.25,0,0);pl.rotation.y=-.2;pj.position.set(-1.8,0,-.1);pj.rotation.y=.05;sl.position.set(-.45,0,.05);
   shared.uWinO.value.set(win.position.x+.8,win.position.z+.3);shared.uLampP.value.set(tbl.position.x-.15*s,.9,tbl.position.z);},
  update(t){spin.rotation.y=Math.sin(t*.35)*.6;for(const s of stars){s.position.y=-.62+Math.sin(t*1.1+s.userData.ph)*.04;s.rotation.z=Math.sin(t*.8+s.userData.ph)*.25;}
   const b=.92+.08*Math.sin(t*1.3)+.03*Math.sin(t*5.1);shadeGlow.material.opacity=.55*b;shared.uLampC.value.set(.6*b,.38*b,.14*b);}};}

// ================= 장난감 가게: a honey oak floor in warm window light, a sage play mat, a low shelf of toys, a cubby shelf, balloons, a ball, blocks, a little train
export function toyshop(k){const {thing,ext,paint,PUFF,BALL}=k,root=new T.Group(),grp=grpIn(root),details=[];
 root.add(k.floor(k.tex(512,512,k.planks(['#eba55e','#e59d55','#f0ad66','#e3994f','#eaa45c'],'rgba(160,96,40,.34)',6),true),[9,24]));
 const W='#c98a4f',Wt='#d99b5d',cube=k.puffGeo(.18,16,10);
 const block=(par,c,x,y,z,s=.3,r=0)=>thing(cube,c,[x,y+s,z],[s,s,s],par,.024,[0,r,0]);
 const pyramid=(par,c,x,z,s=.22)=>{const g=new T.Group(),cc=[].concat(c);g.position.set(x,0,z);par.add(g);block(g,cc[0],-s*1.05,0,0,s);block(g,cc[1%cc.length],s*1.05,0,0,s);block(g,cc[2%cc.length],0,s*2,0,s);return g;};
 const rings=(par,x,z,s=1)=>{const g=new T.Group();g.position.set(x,0,z);g.scale.setScalar(s);par.add(g);thing(new T.CylinderGeometry(.34,.36,.1,24),'#91a5c6',[0,.05,0],[1,1,1],g,.022);
  [['#9fb57c',.27],['#f7c45f',.22],['#e99170',.17]].forEach(([c,r],i)=>thing(new T.TorusGeometry(r,.075,10,24),c,[0,.18+i*.14,0],[1,1,1],g,.02,[Math.PI/2,0,0]));thing(new T.CylinderGeometry(.06,.07,.2,12),'#e99170',[0,.6,0],[1,1,1],g,.018);thing(BALL,'#e99170',[0,.72,0],[.09,.07,.09],g,.018);return g;};
 const teddy=(par,x,z,s=1)=>{const g=new T.Group();g.position.set(x,0,z);g.scale.setScalar(s);par.add(g);const F='#b9824f',M='#f2d3a3';
  thing(PUFF,F,[0,.32,.02],[.36,.3,.3],g,.026);thing(BALL,M,[0,.36,.24],[.2,.16,.08],g,0);for(const sx of [-1,1]){thing(BALL,F,[sx*.33,.3,.12],[.12,.12,.15],g,.022);thing(BALL,F,[sx*.2,.1,.28],[.13,.1,.15],g,.022);thing(BALL,M,[sx*.2,.1,.4],[.07,.06,.04],g,0);}
  thing(BALL,F,[0,.78,0],[.3,.27,.27],g,.026);for(const sx of [-1,1]){thing(BALL,F,[sx*.24,.98,-.04],[.1,.1,.06],g,.02);thing(BALL,M,[sx*.24,.98,-.01],[.055,.055,.03],g,0);thing(BALL,'#3d2a24',[sx*.11,.84,.24],[.03,.035,.02],g,0);}
  thing(BALL,M,[0,.72,.24],[.12,.09,.07],g,0);thing(BALL,'#3d2a24',[0,.77,.3],[.04,.03,.02],g,0);for(const sx of [-1,1])thing(BALL,'#e9715c',[sx*.08,.55,.3],[.08,.05,.03],g,.012);thing(BALL,'#d85f4a',[0,.55,.31],[.03,.03,.02],g,0);return g;};
 const doll=(par,x,z,s=1)=>{const g=new T.Group();g.position.set(x,0,z);g.scale.setScalar(s);par.add(g);const H='#c8603d';
  thing(new T.CylinderGeometry(.16,.34,.46,20),'#9cb07a',[0,.3,0],[1,1,1],g,.026);thing(new T.TorusGeometry(.15,.05,8,20),'#fdf4e2',[0,.53,0],[1,1,1],g,.016,[Math.PI/2,0,0]);for(const sx of [-1,1]){thing(BALL,'#9cb07a',[sx*.26,.36,.06],[.08,.12,.08],g,.02);thing(BALL,'#7a5236',[sx*.12,.07,.26],[.08,.06,.1],g,.018);}
  thing(BALL,'#fde3c8',[0,.78,0],[.24,.23,.22],g,.024);thing(BALL,H,[0,.86,-.04],[.25,.18,.22],g,0);for(const sx of [-1,1]){thing(BALL,H,[sx*.26,.72,-.02],[.09,.13,.09],g,.018);thing(BALL,'#e9715c',[sx*.25,.86,-.02],[.05,.04,.04],g,0);
   thing(BALL,'#3d2a24',[sx*.08,.8,.21],[.025,.03,.015],g,0);thing(BALL,'#f3a39a',[sx*.13,.73,.2],[.04,.025,.015],g,0);}return g;};
 // the long low shelf along the top, with its row of toys
 const shelf=grp();{thing(new T.BoxGeometry(6.6,.16,1.05),W,[0,.42,0],[1,1,1],shelf,.03);thing(new T.BoxGeometry(6.5,.02,.95),Wt,[0,.51,0],[1,1,1],shelf,0);for(const x of [-3,-1,1,3])thing(new T.CylinderGeometry(.09,.07,.36,10),'#a96f3e',[x,.17,.3],[1,1,1],shelf,.02);
  const top=new T.Group();top.position.y=.5;shelf.add(top);teddy(top,-2.65,.05,.9);doll(top,-1.6,.05,.9);pyramid(top,'#e99170',-.45,.05);pyramid(top,'#f7c45f',.6,.05);pyramid(top,'#91a5c6',1.65,.05);rings(top,2.75,.05,.9);}
 // the cubby shelf, open at the top, a toy in each cubby
 const cub=grp();{thing(new T.BoxGeometry(1.5,.12,4.6),W,[0,.06,0],[1,1,1],cub,.03);for(const x of [-.72,.72])thing(new T.BoxGeometry(.1,.7,4.6),W,[x,.35,0],[1,1,1],cub,.025);for(let i=0;i<5;i++)thing(new T.BoxGeometry(1.5,.7,.1),W,[0,.35,-2.25+i*1.125],[1,1,1],cub,.025);
  teddy(cub,0,-1.65,.75);pyramid(cub,['#f7c45f','#91a5c6','#e99170'],0,-.55,.17);doll(cub,0,.55,.75);rings(cub,0,1.65,.75);}
 // three balloons on long strings tied with a green bow, bobbing
 const bal=grp(),bobs=[];{const knot=new T.Vector3(0,.05,.9);thing(BALL,'#9fb57c',[0,.06,.9],[.12,.05,.08],bal,.018);for(const s of [-1,1])thing(PUFF,'#9fb57c',[s*.16,.06,.9],[.14,.04,.08],bal,.018,[0,s*.4,0]);
  [['#e99170',0,2.9,-.5],['#f7c45f',-.6,2.6,-.05],['#91a5c6',.62,2.65,0]].forEach(([c,x,y,z],i)=>{const b=new T.Group();b.position.set(x,y,z);bal.add(b);thing(BALL,c,[0,0,0],[.5,.56,.5],b,.03);thing(BALL,'#ffffff',[-.18,.22,.24],[.1,.13,.06],b,0,null,{shade:[1,1,1]});thing(new T.ConeGeometry(.08,.12,10),c,[0,-.6,0],[1,1,1],b,.015,[Math.PI,0,0]);
   const len=new T.Vector3(x,y-.62,z).distanceTo(knot),str=new T.Mesh(new T.CylinderGeometry(.01,.01,len,4),new T.MeshBasicMaterial({color:'#7b5a3a'}));bal.add(str);b.userData={str,ph:i*2.1,x,y,z};bobs.push(b);});
  bobs.knot=knot;}
 const sball=grp();thing(paint(new T.SphereGeometry(1,36,24),(x,y,z)=>y>.88?'#f7c45f':['#e99170','#fff3dc','#9fb57c','#91a5c6','#fff3dc','#e99170'][Math.floor(frac(Math.atan2(z,x)/(Math.PI*2))*6)]),'#ffffff',[0,.6,0],[.6,.6,.6],sball,.035,[-.5,.3,.4],{vcol:true});
 const blocks=grp();block(blocks,'#e99170',-.3,0,-.35,.36,.3);block(blocks,'#f7c45f',-.75,0,.45,.36,-.2);block(blocks,'#91a5c6',.35,0,.4,.38,.5);
 // the train: an engine and two wagons running slowly back and forth along a curve of track
 const rail=grp(),R0=6,arc=[-.55,.55],cars=[];{const C=new T.Vector3(0,0,R0);for(const r of [R0-.24,R0+.24])thing(new T.TorusGeometry(r,.035,6,80,arc[1]-arc[0]),'#b07a4a',[0,.05,R0],[1,1,1],rail,0,[Math.PI/2,0,arc[0]-Math.PI/2]);
  for(let a=arc[0];a<=arc[1];a+=.06)thing(new T.BoxGeometry(.12,.04,.7),'#c69060',[Math.sin(a)*R0,.02,R0-Math.cos(a)*R0],[1,1,1],rail,0,[0,-a,0]);
  const wheels=(g,xs)=>{for(const x of xs)for(const z of [-.27,.27])thing(new T.CylinderGeometry(.13,.13,.06,16),'#fff3dc',[x,.15,z],[1,1,1],g,.016,[Math.PI/2,0,0]);};
  const car=(build)=>{const g=new T.Group();rail.add(g);build(g);cars.push(g);return g;};
  car(g=>{thing(new T.BoxGeometry(.75,.42,.5),'#e99170',[.15,.4,0],[1,1,1],g,.025);thing(new T.CylinderGeometry(.22,.22,.6,18),'#e99170',[-.4,.36,0],[1,1,1],g,.025,[0,0,Math.PI/2]);thing(new T.CylinderGeometry(.1,.08,.26,12),'#f7c45f',[-.55,.66,0],[1,1,1],g,.02);
   thing(new T.BoxGeometry(.85,.08,.6),'#91a5c6',[.15,.65,0],[1,1,1],g,.022);thing(new T.BoxGeometry(.3,.18,.04),'#fff3dc',[.18,.48,.26],[1,1,1],g,0);wheels(g,[-.45,.3]);});
  car(g=>{thing(new T.BoxGeometry(.8,.42,.5),'#f7c45f',[0,.4,0],[1,1,1],g,.025);wheels(g,[-.25,.25]);});car(g=>{thing(new T.BoxGeometry(.8,.42,.5),'#91a5c6',[0,.4,0],[1,1,1],g,.025);wheels(g,[-.25,.25]);});}
 const cubW=grp();cubW.add(cub);details.push(blocks,cubW); // (the cubby sits in its own wrapper: place() shows it only on wide screens, quality hides the wrapper)
 return {root,details,label:'장난감이 기다리는 자리',bg:'#eba55e',dust:[1,.85,.6],
  light:{amb:[.93,.86,.8],beam:[.5,.36,.18],sun:1,haze:[1,.76,.45]},
  // the play mat: a sage border round a cream panel with a fine line inside it; the gaps between the cells a warm sand line
  rug:{tiles:['#fff3d6','#fbebc9'],paint(d){if(d===0)return'#e6d1ad';if(d<.1)return'#fff0cf';if(d<.13)return'#ead7b5';if(d<.32)return'#fff0cf';return d<.36?'#93a06c':'#a5ad7c';}},
  mats:['#f4b9a2','#f8dc8c','#b9c8e6','#c9d9a9','#ebbad0'],
  nook(kind){const g=new T.Group();if(kind===0)pyramid(g,['#e99170','#f7c45f','#91a5c6'],0,0,.15);else if(kind===1)rings(g,0,0,.62);else thing(paint(new T.SphereGeometry(1,24,16),(x,y,z)=>['#e99170','#fff3dc','#91a5c6','#fff3dc'][Math.floor(frac(Math.atan2(z,x)/(Math.PI*2))*4)]),'#ffffff',[0,.24,0],[.24,.24,.24],g,.02,[-.4,0,.3],{vcol:true});return g;},
  place(v,r){const {cx,wide,rw,top,bot}=bands(v,r);shared.uWinO.value.set(v.x0-2.6,v.z0-3.4);cub.rotation.y=Math.PI/2;cub.visible=wide;
   if(wide){const sh=Math.min(.85,(rw+.6)/7.6),b=Math.min(.75,(rw+1)/9);shelf.scale.setScalar(sh);shelf.position.set(cx-.9*sh,0,top+.1);bal.scale.setScalar(.75);bal.position.set(cx+3.9*sh,0,top-.3);
    cub.scale.setScalar(b);cub.position.set(cx-3.6*b,0,bot);rail.scale.setScalar(b);rail.position.set(cx+2.4*b,0,bot-.2);sball.scale.setScalar(.7);sball.position.set(v.x1-.6,0,v.z1-.6);blocks.scale.setScalar(.7);blocks.position.set(v.x0+.8,0,v.z1-.6);}
   else{shelf.scale.setScalar(.42);shelf.position.set(cx,0,v.z0+.35);bal.scale.setScalar(.5);bal.position.set(v.x1-.45,0,v.z0+.5);
    sball.scale.setScalar(.55);sball.position.set(v.x0+.55,0,v.z1-.95);blocks.scale.setScalar(.55);blocks.position.set(v.x0+1.6,0,v.z1-.8);rail.scale.setScalar(.6);rail.position.set(v.x1-1.6,0,v.z1-1.0);}},
  update(t){for(const b of bobs){const u=b.userData,x=u.x+Math.sin(t*.7+u.ph)*.08,y=u.y+Math.sin(t*.9+u.ph)*.07,z=u.z+Math.cos(t*.6+u.ph)*.05;b.position.set(x,y,z);b.rotation.z=Math.sin(t*.7+u.ph)*.06;
    const a=new T.Vector3(x,y-.62,z),m=a.clone().add(bobs.knot).multiplyScalar(.5);u.str.position.copy(m);u.str.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),a.sub(bobs.knot).normalize());}
   const a0=Math.sin(t*.12)*.28;cars.forEach((g,i)=>{const a=a0-i*.16;g.position.set(Math.sin(a)*R0,0,R0-Math.cos(a)*R0);g.rotation.y=-a;});}};}
