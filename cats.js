// The cats. Each one is laid down in a top-down napping pose that fills its puzzle shape.
// Nothing here moves single vertices with springs: the body is rebuilt every frame from a spine curve and
// cross-sections (see scripts/build_soft.py), and "jelly" is squash, stretch, puff and wobble of those
// sections with volume kept — so pressing, lifting and landing can never dent or tear the mesh, and
// legs, clothes, tail and the plaything are attached to the same curve.
import * as T from 'three';
import {softMat,addOutline} from './look.js';
import {shapes} from './puzzle.js';
import {sound} from './sound.js';

const D=Math.PI/180,NS=33,HEADS=[1.08,1.02,1.14,1.06,1.14],TAU=Math.PI*2;
// Pose vector layout: spine 5×(x,z) | head x,z,y,yaw,pitch,roll | 4 legs ×(yaw,lift,len,roll,where round the body it grows from) | tail 5×(x,z,y) | body roll front,back | fat | prop x,z,y,rot
const I={sp:0,hd:10,lg:16,tl:36,rl:51,fat:53,pr:54,N:58};
const pose=(sp,hd,lg,tl,rl,fat,pr)=>Float32Array.from([...sp.flat(),hd[0],hd[1],hd[2],hd[3]*D,hd[4]*D,hd[5]*D,...lg.flatMap((l,i)=>[l[0]*D,l[1]*D,l[2],l[3]*D,(l[4]??[-57,57,-60,60][i])*D]),...tl.flat(),rl[0]*D,rl[1]*D,fat,pr[0],pr[1],pr[2],pr[3]*D]);
// Lying poses per shape, in that shape's cell coordinates (x right, z down the screen; a cell is 1×1).
// Angles in degrees: leg yaw 0 = right, 90 = down; head yaw 0 = crown up the screen; body roll 0 = belly up, 90 = on its side, 180 = on its tummy.
// A leg's optional fifth number says where round the body it grows from (0 = belly); tummy-down poses grow them near the back so the paws show.
// The spine runs down the middle of the cells and ends well inside the last one (about .4 from its far edge), so the body is seen to lie on every cell it takes; test.cjs measures this.
export const POSES=[
 // L — a: on her side, bent at the hips, hind legs and tail spilling into the foot of the L
 [pose([[.50,.92],[.42,1.50],[.52,2.12],[.95,2.50],[1.52,2.50]],[.50,.46,0,-14,0,10],[[28,8,1,90],[58,0,.95,90],[-35,6,1,90],[-5,0,1,90]],
   [[1.62,2.55,.1],[1.95,2.72,.1],[1.80,2.98,.1],[1.35,3.02,.1],[.95,2.92,.12]],[80,95],.98,[.80,1.24,.10,20]),
  // b: the other way round — head in the foot, on the back with paws up, hips flopped over up the long arm
  pose([[1.06,2.50],[.62,2.36],[.46,1.80],[.52,1.08],[.50,.36]],[1.50,2.50,0,90,0,-8],[[-70,48,.9,180],[-110,48,.9,180],[-62,8,1,150],[-118,8,1,150]],
   [[.50,.24,.1],[.66,.04,.1],[.90,.10,.1],[.98,.36,.12],[.92,.64,.14]],[0,40],1,[.60,1.62,.40,60])],
 // 2×2 — a: a loaf — tummy down, paws tucked under with just the toes showing, tail wrapped round the side
 [pose([[.97,.98],[.99,1.16],[1.02,1.34],[1.04,1.52],[1.04,1.68]],[.93,.52,0,-12,5,-7],[[-104,0,.75,0,165],[-84,0,.75,0,-165],[150,0,.9,0,115],[30,0,.9,0,-115]],
   [[1.06,1.8,.1],[1.46,1.95,.1],[1.84,1.74,.1],[1.92,1.30,.12],[1.80,.92,.14]],[180,180],1.6,[1.62,.34,0,25]),
  // b: flat on the back like a starfish, round tummy up, paws to the four corners
  pose([[1.0,.98],[1.0,1.16],[1.0,1.34],[1.0,1.52],[1.0,1.68]],[1.0,.50,0,6,0,6],[[-148,30,1,180],[-32,30,1,180],[128,12,1.1,180],[52,12,1.1,180]],
   [[1.0,1.8,.1],[1.34,1.94,.1],[1.68,1.84,.1],[1.86,1.56,.12],[1.80,1.28,.14]],[0,0],1.62,[1.0,1.22,.44,10])],
 // 1×3 — a: flat on the back, belly up, front paws in the air
 [pose([[.50,.90],[.46,1.35],[.53,1.85],[.50,2.28],[.50,2.60]],[.50,.46,0,8,0,-8],[[-118,50,.9,180],[-62,50,.9,180],[120,15,1,180],[60,15,1,180]],
   [[.50,2.72,.1],[.56,2.96,.1],[.72,3.16,.1],[.92,3.18,.12],[1.02,3.02,.14]],[0,0],.98,[.50,1.36,.40,15]),
  // b: splooted on the tummy, chin down, elbows out, back feet trailing with the pads up
  pose([[.50,.92],[.55,1.36],[.46,1.84],[.52,2.24],[.50,2.52]],[.50,.48,0,-10,6,6],[[-100,0,.8,0,150],[-80,0,.8,0,-150],[112,0,1.15,180,125],[68,0,1.15,180,-125]],
   [[.50,2.62,.1],[.42,2.86,.1],[.26,3.06,.1],[.08,3.10,.12],[-.02,2.94,.14]],[180,180],.98,[.50,1.5,.44,0])],
 // long J — a: stretched out on the tummy, arms past the cheeks, hips twisting into the foot
 [pose([[1.50,.98],[1.58,1.80],[1.44,2.62],[1.30,3.32],[.40,3.50]],[1.5,.52,0,-6,8,5],[[-100,0,.85,0,150],[-80,0,.85,0,-150],[205,0,1.2,180,125],[155,0,1.2,180,-125]],
   [[.28,3.50,.1],[.10,3.52,.1],[-.10,3.40,.1],[-.16,3.18,.12],[-.06,3.00,.14]],[180,150],1.0,[1.16,.16,0,-30]),
  // b: a long lazy S on the back, one paw up, hips rolled onto the side with the legs kicked into the foot
  pose([[1.46,.96],[1.60,1.70],[1.40,2.50],[1.36,3.30],[.42,3.52]],[1.48,.50,0,14,0,-10],[[-125,55,.9,180],[-48,20,1,180],[168,6,1.05,110],[200,6,1,110]],
   [[.30,3.52,.1],[.12,3.58,.1],[-.08,3.48,.1],[-.14,3.28,.12],[-.06,3.06,.14]],[0,70],1.0,[1.52,1.50,.42,-20])],
 // other L — a: twisted — chest up with paws raised, hips rolled half onto the side, legs splayed
 [pose([[2.48,.92],[2.46,1.28],[2.12,1.56],[1.36,1.52],[.38,1.50]],[2.5,.47,0,12,0,8],[[-125,48,.9,180],[-55,48,.9,180],[-115,10,1,120],[115,10,1,120]],
   [[.26,1.50,.1],[.08,1.60,.1],[-.08,1.48,.1],[-.12,1.26,.12],[.02,1.08,.14]],[0,55],1,[2.46,1.32,.38,-10]),
  // b: head at the far end, flat on the tummy, rump tucked up into the corner cell
  pose([[.96,1.50],[1.50,1.56],[2.08,1.46],[2.46,1.02],[2.50,.38]],[.50,1.50,0,-90,6,-6],[[170,0,.8,0,150],[-170,0,.8,0,-150],[-45,0,.9,180,125],[-135,0,.9,180,-125]],
   [[2.50,.26,.1],[2.66,.04,.1],[2.88,-.02,.1],[3.06,.12,.12],[3.08,.36,.14]],[180,180],.98,[1.5,1.5,.44,90])]];
function rotatePose(p,cx,cz,a){const q=p.slice(),c=Math.cos(a),s=Math.sin(a),r=(i,j)=>{const x=p[i]-cx,z=p[j]-cz;q[i]=cx+x*c-z*s;q[j]=cz+x*s+z*c;};
 for(let i=0;i<5;i++){r(i*2,i*2+1);r(I.tl+i*3,I.tl+i*3+1);}r(I.hd,I.hd+1);r(I.pr,I.pr+1);q[I.hd+3]+=a;q[I.pr+3]+=a;for(let i=0;i<4;i++)q[I.lg+i*5]+=a;return q;}
// Picked up, a cat keeps the shape of its cells — you still have to see where it fits — and hangs from the hand like a rice cake:
// a touch longer away from the grip, paws drooping. The give and the wobble come from tick().
function hangPose(lie,gx,gz){const p=lie.slice(),out=(i,k)=>{const x=p[i]-gx,z=p[i+1]-gz,d=Math.hypot(x,z)||1,s=k*Math.min(d,1.6)/d;p[i]+=x*s;p[i+1]+=z*s;};
 for(let i=0;i<5;i++){out(i*2,.06);out(I.tl+i*3,.1);}out(I.hd,.06);out(I.pr,.06);for(let i=0;i<4;i++)p[I.lg+i*5+1]=p[I.lg+i*5+1]*.4-.3;return p;}

// 후추 lies the way her sheet shows her: on her back, front paws gathered into two round mitts on the chest, one of them on the end of her scarf, hind feet together.
function timid(lie){const p=lie.slice(),dir=(a,b)=>Math.atan2(p[b*2+1]-p[a*2+1],p[b*2]-p[a*2]),f=dir(0,1),h=dir(3,4);p[I.rl]=p[I.rl+1]=p[I.hd+5]=0;
 [[f,-.2,.75,.9,0,-28],[f,.2,.75,.9,0,28],[h,-.1,.85,.9,0,-40],[h,.1,.85,.9,0,40]].forEach(([a,s,up,len,ro,at],i)=>p.set([a+s,up,len,ro,at*D],I.lg+i*5));
 const ex=p[8],ez=p[9],dx=Math.cos(h),dz=Math.sin(h);[.15,.3,.45,.6].forEach((b,i)=>p.set([ex-dx*b,ez-dz*b,.13],I.tl+3+i*3)); // on her back her tail is under her, as on the sheet
 return p;}

// ---- faces: drawn flat, swapped per expression (no 3D eyelids)
const LOOKS=[
 {iris:'#5E9A2C',w:1.02,h:.84,tilt:14,open:1,mouth:'w',prop:'yarn'},            // 살구: upturned almond
 {iris:'#C98A2B',w:.98,h:.74,tilt:-8,open:.5,mouth:'w',prop:'bread'},           // 모카: half-lidded
 {iris:'#A77BD0',dot:1,sz:.82,w:1,h:1.1,tilt:0,open:1,mouth:'peak',worry:1,bs:2.8,ms:1.5,prop:'scarf'}, // 후추: dot eyes set wide, worried brows, a tiny mouth
 {iris:'#E8B420',w:1,h:.74,tilt:9,open:.5,mouth:'smirk',prop:'book'},           // 밤: flat-topped slits
 {iris:'#B8651F',sz:1.04,w:.96,h:.96,tilt:13,open:1,mouth:'grin',blush:1,prop:'feather'}]; // 토리: big upturned
const FW=384,INK='#5b2b3a',INKL=new T.Color(INK);
function drawFace(c,f){const g=c.fctx,L=c.look,R=c.er*(L.sz||1.14);g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,FW,FW);g.lineCap=g.lineJoin='round';
 const at=a=>g.setTransform(a[2]*2*FW,-a[3]*2*FW,a[4]*2*FW,-a[5]*2*FW,(a[0]-.25)*2*FW,(.75-a[1])*2*FW);
 for(const side of [-1,1]){at(side<0?c.fa.eyeL:c.fa.eyeR);const ang=side*L.tilt*D,ca=Math.cos(ang),sa=Math.sin(ang),w=R*L.w,h=R*L.h,P=(x,y)=>[x*ca-y*sa,x*sa+y*ca];
  const line=(pts,lw,col=INK)=>{g.beginPath();pts.forEach((p,i)=>{const q=P(p[0],p[1]);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);});g.lineWidth=lw;g.strokeStyle=col;g.stroke();};
  if(L.blush||f.blush){g.fillStyle='rgba(240,140,140,.45)';g.beginPath();g.ellipse(side*w*.5,-h*1.5,w*.75,h*.36,0,0,TAU);g.fill();}
  if(f.open<.12){ // closed: a sleeping curve, a happy arch, or squeezed shut
   const q=L.dot?2.2:1,w=R*L.w*q,h=R*L.h*q,k=f.shut==='happy'?1:-1,pts=[];if(f.shut==='tight'){line([[-w*.8,h*.45],[w*.5*side,0],[-w*.8,-h*.45]].map(p=>[p[0]*side,p[1]]),.03);}
   else{for(let i=0;i<=10;i++){const x=-w+2*w*i/10;pts.push([x,k*h*.42*(1-(x/w)**2)-k*h*.1]);}line(pts,.03);}
  }else if(L.dot){ // a dot: dark, a violet glint low down, one highlight. It grows when startled and is cut off flat when sleepy.
   const r=R*(f.open>1?1.3:1),o=Math.min(1,f.open),x=f.px*r*.25,y=f.py*r*.2,top=y+r*L.h*(2*o-1);g.save();g.beginPath();g.rect(-9,-9,18,9+top);g.clip();
   g.fillStyle='#3b2040';g.beginPath();g.ellipse(x,y,r*L.w,r*L.h,0,0,TAU);g.fill();g.fillStyle=L.iris;g.beginPath();g.ellipse(x,y-r*.45,r*.55,r*.38,0,0,TAU);g.fill();
   g.fillStyle='#fff';g.beginPath();g.arc(x-r*.3,y+r*.36,r*.28*f.pupil**-.5,0,TAU);g.fill();g.restore();if(o<1)line([[-r*1.25,top],[r*1.25,top]],.022);
   if(f.tear){g.fillStyle='#7cc4f2';g.beginPath();g.ellipse(x+side*r*1.2,y-r*1.5,r*.5,r*.7,0,0,TAU);g.fill();}
  }else{const o=Math.min(1,f.open),sc=f.open>1?1.06:1,W=w*sc,H=h*sc,top=H*(2*o-1),pts=[];
   for(let i=0;i<=40;i++){const a=i/40*TAU,y=Math.sin(a)*H;pts.push([Math.cos(a)*W,Math.min(y,top)]);}
   g.save();g.beginPath();pts.forEach((p,i)=>{const q=P(p[0],p[1]);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);});g.closePath();g.fillStyle='#fffaf0';g.fill();g.clip();
   const ir=H*.98,[ix,iy]=P(f.px*W*.2,f.py*H*.12-(1-o)*H*.3);g.fillStyle=L.iris;g.beginPath();g.arc(ix,iy,ir,0,TAU);g.fill();
   g.fillStyle='#2b1a22';g.beginPath();g.arc(ix,iy,ir*.66*f.pupil,0,TAU);g.fill();
   g.fillStyle='#fff';g.beginPath();g.arc(ix-ir*.34,iy+ir*.36,ir*.26,0,TAU);g.fill();g.beginPath();g.arc(ix+ir*.34,iy-ir*.34,ir*.12,0,TAU);g.fill();g.restore();
   line(pts.concat([pts[0]]),.011);line(pts.filter(p=>p[1]>=top-1e-4||p[1]>H*.2),.034);
   if(f.tear){g.fillStyle='#7cc4f2';g.beginPath();g.ellipse(side*W*.55,-H*1.15,W*.22,H*.3,0,0,TAU);g.fill();}}
  const B=L.bs||1,by=h*1.5+R*.25+(B-1)*R*.9,b=f.brow; // brows: 0 plain, 1 worried (inner end up), 2 cross (inner end down), 3 one raised
  const bi=b===1?.22:b===2?-.22:0,bo=b===1?-.1:b===2?.12:0,up=b===3&&side>0?R*.3:0;
  g.setTransform(1,0,0,1,0,0);at(side<0?c.fa.eyeL:c.fa.eyeR);g.beginPath();g.moveTo(-side*w*.55*B,by+bi*R*B+up);g.quadraticCurveTo(0,by+R*.16*B+up,side*w*.6*B,by+bo*R*B+up);g.lineWidth=L.dot?.034:.026;g.strokeStyle=INK;g.stroke();
 }
 at(c.fa.mouth);const m=f.mouth,s=c.er*(L.ms||1.05);g.lineWidth=.02;g.strokeStyle=INK;g.fillStyle='#8e3238';g.beginPath();
 const tongue=(y,rx,ry)=>{g.fillStyle='#f08c8e';g.beginPath();g.ellipse(0,y,rx,ry,0,0,TAU);g.fill();};
 const fangs=y=>{g.fillStyle='#fff';for(const k of [-1,1]){g.beginPath();g.moveTo(k*s*.55,y);g.lineTo(k*s*.3,y);g.lineTo(k*s*.42,y-s*.36);g.fill();}};
 if(m==='w'||m==='smirk'){const r=m==='smirk'?1.5:1;g.moveTo(-s*.95,s*.12);g.quadraticCurveTo(-s*.5,-s*.55,0,s*.05);g.quadraticCurveTo(s*.5*r,-s*.55,s*.95*r,s*(m==='smirk'?.45:.12));g.stroke();}
 else if(m==='wavy'){g.moveTo(-s*.7,0);g.quadraticCurveTo(-s*.35,s*.4,0,0);g.quadraticCurveTo(s*.35,-s*.4,s*.7,0);g.stroke();}
 else if(m==='peak'){g.moveTo(-s*.5,-s*.3);g.quadraticCurveTo(-s*.2,s*.1,0,s*.12);g.quadraticCurveTo(s*.2,s*.1,s*.5,-s*.3);g.stroke();}
 else if(m==='flat'){g.moveTo(-s*.6,0);g.lineTo(s*.6,0);g.stroke();}
 else if(m==='frown'){g.moveTo(-s*.75,-s*.25);g.quadraticCurveTo(0,s*.35,s*.75,-s*.25);g.stroke();}
 else if(m==='o'){g.ellipse(0,-s*.1,s*.36,s*.46,0,0,TAU);g.fill();g.stroke();}
 else if(m==='grin'){g.moveTo(-s*1.05,s*.2);g.quadraticCurveTo(0,-s*.1,s*1.05,s*.2);g.quadraticCurveTo(s*.6,-s*1.5,0,-s*1.5);g.quadraticCurveTo(-s*.6,-s*1.5,-s*1.05,s*.2);g.fill();g.stroke();tongue(-s*1.0,s*.5,s*.36);g.fillStyle='#fff';g.beginPath();g.moveTo(-s*.62,s*.1);g.lineTo(-s*.36,s*.05);g.lineTo(-s*.5,-s*.32);g.fill();}
 else if(m==='yawn'||m==='hiss'){const ry=m==='yawn'?1.5:1.05,rx=m==='yawn'?.95:1.2;g.ellipse(0,-s*.55,s*rx,s*ry,0,0,TAU);g.fill();g.stroke();tongue(-s*(m==='yawn'?1.25:.95),s*.55,s*.45);fangs(s*(ry-.62));}
 c.ftex.needsUpdate=true;}

// ---- emotes floating over the head
function drawEmote(g,kind){g.clearRect(0,0,128,128);g.lineCap=g.lineJoin='round';
 if(kind==='zzz'){g.fillStyle='#5aa9e6';g.strokeStyle='#fff';g.lineWidth=5;[[30,96,30],[62,66,38],[96,30,46]].forEach(([x,y,sz])=>{g.font=`900 ${sz}px sans-serif`;g.strokeText('z',x-12,y);g.fillText('z',x-12,y);});}
 else if(kind==='!'||kind==='?'){g.font='900 96px sans-serif';g.lineWidth=10;g.strokeStyle='#fff';g.fillStyle=kind==='!'?'#e8563f':'#e8a03f';g.strokeText(kind,44,100);g.fillText(kind,44,100);}
 else if(kind==='anger'){g.strokeStyle='#fff';g.lineWidth=20;for(const col of ['#fff','#e8463f']){g.strokeStyle=col;g.lineWidth=col==='#fff'?22:11;for(const [a,b] of [[1,1],[-1,1],[1,-1],[-1,-1]]){g.beginPath();g.arc(64+a*40,64+b*40,26,Math.atan2(-b,-a)-.85,Math.atan2(-b,-a)+.85);g.stroke();}}}
 else if(kind==='sweat'||kind==='tear'){g.fillStyle=kind==='tear'?'#6fbdf0':'#9fd6f5';g.strokeStyle='#fff';g.lineWidth=6;g.beginPath();g.moveTo(64,22);g.quadraticCurveTo(100,78,64,104);g.quadraticCurveTo(28,78,64,22);g.stroke();g.fill();}
 else if(kind==='note'){g.font='900 84px sans-serif';g.lineWidth=9;g.strokeStyle='#fff';g.fillStyle='#e58fb0';g.strokeText('♪',34,96);g.fillText('♪',34,96);}}

const cr=(a,b,c,d,u)=>.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u*u*u);
const sgn=Math.sign,pw=Math.pow,_m=new T.Matrix4(),_x=new T.Vector3(),_y=new T.Vector3(),_z=new T.Vector3(),_v=new T.Vector3(),_o=[0,0,0];
// What each cat is like: how much it naps, how it takes being held, and what it does when someone lands on it.
// How far each joint may move from its pose (radians): head yaw/pitch/roll, each leg's yaw/lift/roll, the body's roll front and back.
const JOINTS=[[I.hd+3,.6],[I.hd+4,.5],[I.hd+5,.5],...[0,1,2,3].flatMap(i=>[[I.lg+i*5,1],[I.lg+i*5+1,.9],[I.lg+i*5+3,.5]]),[I.rl,.6],[I.rl+1,.6]];
const NATURE=[{nap:.2,paddle:.9},{nap:.97,paddle:0},{nap:.6,paddle:.25},{nap:.5,paddle:.1},{nap:.06,paddle:1}];

export function makeCat(gltf,id,shape,flip,alt){
 const model=gltf.scene,root=new T.Group(),HS=HEADS[id],c={id,shape,root,model,HS,look:LOOKS[id],nat:NATURE[id],outlines:[],skins:[],legs:[],ears:[],sleep:.5,asleep:id!==4,alert:0,next:2+id,blinkAt:1+id*.7,yawnAt:6+id*3,yawn:-9,startle:0,
  sq:0,sqv:0,pr:0,prv:0,prL:0,prT:0,sag:0,sagv:0,gx:0,gz:0,fl:0,ox:0,oy:0,oz:0,puff:0,puffv:0,hsq:0,hsqv:0,hsqT:0,wob:0,held:false,hover:null,over:null,react:-9,shove:-9,land:-9,emo:'',fkey:'',lastL:0};
 root.add(model);const parts={};model.traverse(o=>{if(o.isMesh){o.name=o.name.replace(/\.?\d{3}$/,'');parts[o.name]=o;}});
 const shade=parts.body.userData.shade;c.prof=parts.body.userData.prof;c.PN=c.prof.length/3;c.hz=parts.head.userData.hz;c.er=parts.head.userData.er;c.fa=parts.head.userData;
 const cv=document.createElement('canvas');cv.width=cv.height=FW;c.fctx=cv.getContext('2d');c.ftex=new T.CanvasTexture(cv);c.ftex.flipY=false;c.ftex.colorSpace=T.SRGBColorSpace;
 for(const o of Object.values(parts)){const kind=o.material.name.split('_')[0];o.geometry=o.geometry.clone();
  o.material=softMat({kind,map:o.material.map,vcol:!!o.geometry.attributes.color,shade,face:o.name==='head'?c.ftex:null});o.castShadow=o.receiveShadow=true;o.removeFromParent();
  if(o.userData.ol)c.outlines.push(addOutline(o));}
 // rigid pieces become scene nodes; the game only sets their transforms
 c.head=new T.Group();c.head.matrixAutoUpdate=false;model.add(c.head);
 for(const n of ['head','nose','whiskers','glasses'])if(parts[n])c.head.add(parts[n]);
 for(const n of ['ear_L','ear_R']){const e=parts[n],p=e.userData.piv,g=new T.Group();e.geometry.translate(-p[0],-p[1],-p[2]);g.position.set(p[0],p[1],p[2]);g.add(e);c.head.add(g);c.ears.push(g);}
 for(const [n,u,psi] of [['leg_F',.13,-1],['leg_F',.13,1],['leg_H',.82,-1.05],['leg_H',.82,1.05]]){const l=new T.Mesh(parts[n].geometry,parts[n].material);l.castShadow=l.receiveShadow=true;l.matrixAutoUpdate=false;c.outlines.push(addOutline(l));model.add(l);c.legs.push({o:l,u,sn:Math.sin(psi),cs:Math.cos(psi)});}
 c.prop=new T.Group();if(parts.prop)c.prop.add(parts.prop);model.add(c.prop);
 for(const n of ['body','clothes','tuft','tail'])if(parts[n]){const o=parts[n],par=o.geometry.attributes[Object.keys(o.geometry.attributes).find(a=>/param/i.test(a))].array,k=par.length/3,sn=new Float32Array(k),cs=new Float32Array(k);
  for(let i=0;i<k;i++){sn[i]=Math.sin(par[i*3+1]);cs[i]=Math.cos(par[i*3+1]);}o.frustumCulled=false;o.geometry.boundingBox=null;for(const ch of o.children)ch.frustumCulled=false;model.add(o);(n==='tail'?c:c.skins)[n==='tail'?'tail':c.skins.length]={mesh:o,par,sn,cs,cells:n==='clothes'||n==='tuft',body:n==='body',neck:n==='clothes'&&id>=2};}
 c.px=new Float32Array(NS);c.pz=new Float32Array(NS);c.tx=new Float32Array(NS);c.tz=new Float32Array(NS);c.kp=new Float32Array(NS);c.py=new Float32Array(NS);c.cR=new Float32Array(NS);c.sR=new Float32Array(NS);
 const cs=shapes[shape],w=Math.max(...cs.map(v=>v[0]))+1,h=Math.max(...cs.map(v=>v[1]))+1;
 let lie=POSES[shape][alt?1:0];if(id===2){if(shape===0||shape===2)lie=POSES[shape][0];if(shape===0){lie=lie.slice();lie.set([.50,.92,.50,1.70,.52,2.42,1.02,2.54,1.60,2.50]);} // the L and the straight one always as drawn (the L with a real corner);
  if(shape===0||Math.cos(lie[I.rl])>.5){lie=timid(lie);c.legs[2].u=c.legs[3].u=.93;}c.legs[0].cl=c.legs[1].cl=.2;} // any other belly-up pose with her paws gathered too, always just under the scarf
 c.lie=flip?rotatePose(lie,w/2,h/2,Math.PI):lie;c.S=c.lie.slice();c.V=new Float32Array(I.N);c.G=c.lie;c.A=new Float32Array(I.N);
 const ec=document.createElement('canvas');ec.width=ec.height=128;c.ectx=ec.getContext('2d');c.emote=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(ec),transparent:true,depthTest:false,toneMapped:false}));c.emote.renderOrder=9;c.emote.visible=false;root.add(c.emote);
 return c;}

// Body surface point at spine distance l (cells), angle (sin,cos) around, `off` above the skin. Mirrors Soft.sec in build_soft.py.
function sk(c,l,L,sn,cs,off,out,neck){let uu=l/L;const ext=uu>1?l-L:uu<0?l:0;uu=uu<0?0:uu>1?1:uu;const f=uu*(NS-1),i=Math.min(NS-2,f|0),r=f-i,pf=c.prof,e=uu>=1?i+1:i;
 const tx=c.tx[i]+(c.tx[i+1]-c.tx[i])*r,tz=c.tz[i]+(c.tz[i+1]-c.tz[i])*r,g=c.pr*Math.exp(-(((l-c.prL)/.42)**2)),hm=c.hm*(1-.42*g),wm=c.wm*(1+.2*g);
 // the rounded shoulders and rump keep their own length however long or short the body is, so the ends stay round instead of squashing flat
 const ll=uu*L,cf=c.capF,cb=c.capB,pu=(ll<cf?.12*ll/cf:ll>L-cb?.84+.16*(ll-L+cb)/cb:.12+.72*(ll-cf)/(L-cf-cb))*(c.PN-1),j=Math.min(c.PN-2,pu|0),q=pu-j;
 const a=(pf[j*3]+(pf[j*3+3]-pf[j*3])*q)*wm,h=(pf[j*3+1]+(pf[j*3+4]-pf[j*3+1])*q)*hm,lift=(pf[j*3+2]+(pf[j*3+5]-pf[j*3+2])*q)*hm;
 let cR=c.cR[i]+(c.cR[i+1]-c.cR[i])*r,sR=c.sR[i]+(c.sR[i+1]-c.sR[i])*r;if(neck&&l<.5){const w=l<.25?0:(l-.25)*4,n=Math.hypot(cR*w+1-w,sR*w)||1;cR=(cR*w+1-w)/n;sR=sR*w/n;}
 const s=sn*cR+cs*sR,co=cs*cR-sn*sR,as=Math.abs(s),ac=Math.abs(co);
 let lx=a*sgn(s)*pw(as,.88),ly=co>=0?h*(.42+.58*pw(ac,.92)):h*.42*(1-pw(ac,.45));
 if(off){const nx=lx/(a*a+1e-4),ny=(ly-.42*h)/(.3364*h*h+1e-4),nl=Math.hypot(nx,ny)+1e-9;lx+=nx/nl*off;ly+=ny/nl*off;}
 const k=c.kp[i]+(c.kp[i+1]-c.kp[i])*r;if(k>.01&&lx<-.9/k)lx=-.9/k;else if(k<-.01&&lx>-.9/k)lx=-.9/k; // never fold through the inside of a bend
 out[0]=c.px[i]+(c.px[i+1]-c.px[i])*r+ext*c.tx[e]+lx*tz;out[1]=Math.max(c.fl+.002,ly+lift+c.py[i]+(c.py[i+1]-c.py[i])*r);out[2]=c.pz[i]+(c.pz[i+1]-c.pz[i])*r+ext*c.tz[e]-lx*tx;}
const TR=new Float32Array(180),DX=new Float32Array(49),DZ=new Float32Array(49),DL=new Float32Array(49);
function spine(c,A){for(let j=0;j<49;j++){const f=j/48*4,i=Math.min(3,f|0),u=f-i,X=k=>k<0?2*A[0]-A[2]:k>4?2*A[8]-A[6]:A[k*2],Z=k=>k<0?2*A[1]-A[3]:k>4?2*A[9]-A[7]:A[k*2+1];
  DX[j]=cr(X(i-1),X(i),X(i+1),X(i+2),u);DZ[j]=cr(Z(i-1),Z(i),Z(i+1),Z(i+2),u);DL[j]=j?DL[j-1]+Math.hypot(DX[j]-DX[j-1],DZ[j]-DZ[j-1]):0;}
 const L=DL[48];for(let i=0,j=0;i<NS;i++){const l=L*i/(NS-1);while(j<47&&DL[j+1]<l)j++;const r=(l-DL[j])/(DL[j+1]-DL[j]||1);c.px[i]=DX[j]+(DX[j+1]-DX[j])*r+Math.sin(i*.55-c.t*13)*c.wob*.05*(i/NS);c.pz[i]=DZ[j]+(DZ[j+1]-DZ[j])*r;}
 for(let i=0;i<NS;i++){const a=Math.max(0,i-1),b=Math.min(NS-1,i+1),dx=c.px[b]-c.px[a],dz=c.pz[b]-c.pz[a],n=Math.hypot(dx,dz)||1;c.tx[i]=dx/n;c.tz[i]=dz/n;}
 for(let i=0;i<NS;i++){const a=Math.max(0,i-1),b=Math.min(NS-1,i+1);c.kp[i]=(c.tx[a]*c.tz[b]-c.tz[a]*c.tx[b])/((b-a)*L/(NS-1));const ro=A[I.rl]+(A[I.rl+1]-A[I.rl])*i/(NS-1);c.cR[i]=Math.cos(ro);c.sR[i]=Math.sin(ro);}
 return L;}

const spring=(c,x,v,goal,k,d,dt)=>{c[v]+=(k*(goal-c[x])-d*c[v])*dt;c[x]+=c[v]*dt;};
export function say(c,kind,secs=1.6){c.emo=kind;c.emoUntil=c.t+secs;}
// Things that happen to a cat.
const nearest=(c,x,z)=>{let best=0,bd=1e9;for(let i=0;i<NS;i++){const d=Math.hypot(x-c.px[i],z-c.pz[i]);if(d<bd){bd=d;best=i;}}return best;};
// Gripped where it was pressed (by the scruff from the keyboard): that spot follows the hand, the rest hangs from it.
export function lift(c,at){let b=5;if(at&&Math.hypot(at.x-c.A[I.hd],at.z-c.A[I.hd+1])<.5){b=0;c.gx=c.A[I.hd];c.gz=c.A[I.hd+1];}else{if(at)b=nearest(c,at.x,at.z);c.gx=c.px[b];c.gz=c.pz[b];}
 c.prL=c.L*b/(NS-1);c.held=true;c.G=hangPose(c.lie,c.gx,c.gz);if(c.id===2)for(const i of [I.lg+1,I.lg+6])c.G[i]=c.lie[i]; // 후추 does not let go of her scarf
 c.sqv=-2.5;c.alert=c.t+99;c.wob=1;if(c.id!==1)say(c,c.id===2?'!':c.id===4?'note':'?',1.2);for(const o of c.outlines)o.material.uniforms.uFlat.value.set(1,1,1);}
export function land(c,hard=true){c.held=false;c.G=c.lie;c.alert=c.t+(c.id===1?1.5:5);c.land=c.t;if(hard){c.sqv=6.5;c.hsqv=4;c.wob=1.6;}for(const o of c.outlines)o.material.uniforms.uFlat.value.set(INKL.r,INKL.g,INKL.b);}
export function press(c,local){if(!local){c.prT=c.hsqT=0;return;}const h=c.A;if(Math.hypot(local.x-h[I.hd],local.z-h[I.hd+1])<.5){c.hsqT=1;c.prT=0;}else{c.prL=c.L*nearest(c,local.x,local.z)/(NS-1);c.prT=1;}
 if(!c.poked){c.poked=true;c.alert=c.t+(c.id===1?1.2:4);c.startle=c.id===2?1:.5;if(c.id===2)say(c,'!',.9);}}
export function unpress(c){c.prT=c.hsqT=0;c.poked=false;}
// A held cat hovers over this one: look up, ears back, puff or shrink — each in character.
export function hover(c,by){if(c.hover===by)return;c.hover=by;if(!by)return;c.react=c.t;c.alert=c.t+6;c.startle=c.id===2?1:.4;by.over=c;by.overAt=c.t;
 say(c,['anger','sweat','tear','anger','note'][c.id],2.2);sound('dislike',c.id);say(by,by.id===4?'note':by.id===1?'zzz':'sweat',1.6);}
// Someone was dropped on this cat: push them off.
export function shove(c,by){c.shove=c.t;c.alert=c.t+6;c.hover=null;by.over=null;say(c,['anger','zzz','tear','anger','note'][c.id],1.8);sound('pop',c.id);c.wob=1.2;c.sqv=-3;}

// Where a plaything comes to rest when set down from above on the body and clothes under it. Each kind stands on a few round feet (x,z in its own
// frame, radius); a foot over a skin point d away sits sqrt(R²−d²)−R above it, so the height glides as the body moves and never steps.
const FOOT={yarn:[[0,0,.17]],bread:[[0,0,.16]],book:[[-.16,0,.13],[.16,0,.13]],feather:[[-.2,0,.05],[.05,0,.05],[.27,0,.09],[.42,0,.05]]};
function rest(c,x,z,r){const co=Math.cos(r),si=Math.sin(r);let y=c.fl;
 for(const [u,w,R] of FOOT[c.look.prop]||[]){const sx=x+u*co+w*si,sz=z-u*si+w*co,R2=R*R;
  for(const m of c.skins){const B=m.mesh.geometry.attributes.position.array;for(let i=0;i<B.length;i+=3){const dx=B[i]-sx;if(dx>R||dx<-R)continue;const dz=B[i+2]-sz,d2=dx*dx+dz*dz;if(d2<R2){const h=B[i+1]+Math.sqrt(R2-d2)-R;if(h>y)y=h;}}}}
 return y;}

export function tick(c,t,dt,env){c.t=t;const HS=c.HS,n=c.nat,S=c.S,V=c.V,G=c.G,A=c.A,id=c.id;
 // -- mood
 if(t>c.next){c.asleep=Math.random()<n.nap;c.next=t+5+Math.random()*7;}
 const near=env.gaze&&Math.hypot(env.gaze.x-c.root.position.x-1,env.gaze.z-c.root.position.z-1.2)<3;
 if(near&&(id===0||id===4))c.alert=Math.max(c.alert,t+2.5);
 const awake=t<c.alert,wasAsleep=c.sleep>.6;c.sleep+=((awake?0:c.asleep?1:0)-c.sleep)*Math.min(1,dt*(awake?5:.7));
 if(wasAsleep&&c.sleep<=.6&&id!==1&&!c.held)c.stretchAt=t;if(!awake&&t>c.yawnAt&&!c.held){c.yawn=t;c.yawnAt=t+14+Math.random()*16;sound('yawn',id);}
 if(t>c.blinkAt+.3)c.blinkAt=t+2.5+Math.random()*4;c.startle*=Math.exp(-dt*2.2);
 const yawn=Math.max(0,Math.sin(Math.PI*Math.min(1,(t-c.yawn)/1.9)))**.6*(t-c.yawn<1.9?1:0),stretch=Math.max(0,Math.sin(Math.PI*Math.min(1,(t-(c.stretchAt??-9))/1.5)))*(t-(c.stretchAt??-9)<1.5?1:0);
 const re=c.hover?Math.min(1,(t-c.react)*5):0,sh=Math.max(0,1-(t-c.shove)/.9),flail=id===1?Math.max(0,1-(t-c.shove)/2.4):0,knead=Math.max(0,1-(t-c.land)/2.5)*(c.held?0:1),ov=c.over?1:0;
 // -- springs: pose, squash, press, puff, wobble
 // carried: the grip goes with the hand; everything else trails by how far it is from the grip, then springs back — it sloshes while moving and snaps home on a stop
 const rp=c.root.position,mx=rp.x-c.ox,my=rp.y-c.oy,mz=rp.z-c.oz,far=(x,z)=>Math.min(1,Math.hypot(x-c.gx,z-c.gz)/1.5);c.ox=rp.x;c.oy=rp.y;c.oz=rp.z;c.fl=Math.min(0,(env.floor??rp.y)-rp.y);
 if(c.held){const th=c.model.rotation.y,m=Math.hypot(mx,mz),k=m>.5?.5/m:1,lx=(mx*Math.cos(th)-mz*Math.sin(th))*k,lz=(mx*Math.sin(th)+mz*Math.cos(th))*k,trail=(i,w)=>{const f=w*far(S[i],S[i+1]);S[i]-=lx*f;S[i+1]-=lz*f;};
  for(let i=0;i<5;i++){trail(i*2,.7);trail(I.tl+i*3,1);}trail(I.hd,.7);trail(I.pr,.7);c.sag=Math.max(-.2,Math.min(1.1,c.sag+my*.8));} // and the ends are slow to leave the floor
 const K=c.held?45:150,Kd=c.held?3.8:16; // looser and bouncier in the hand, firm on the rug
 for(let i=0;i<I.N;i++){V[i]+=(K*(G[i]-S[i])-Kd*V[i])*dt;S[i]+=V[i]*dt;}
 spring(c,'sq','sqv',0,130,5,dt);spring(c,'pr','prv',c.held?-.5:c.prT,220,13,dt);spring(c,'sag','sagv',c.held?.25:0,50,4.5,dt);spring(c,'hsq','hsqv',c.hsqT,200,11,dt); // held: pinched up at the grip instead of pressed in
 spring(c,'puff','puffv',re*(id===2?-.7:id===1?.35:1)+sh*.5,120,12,dt);c.wob*=Math.exp(-dt*2.6);c.sq=Math.max(-.5,Math.min(.6,c.sq));
 const br=Math.sin(t*(1.9-.9*c.sleep)+id*2),trem=(id===2?(re+c.startle*.6+(c.held?.5:0)):0)*Math.sin(t*47)*.012;
 c.hm=(1-.4*c.sq+.2*c.puff+.045*br)*(1-.1*stretch);c.wm=S[I.fat]*(1+.26*c.sq+.17*c.puff+.012*br);
 A.set(S);
 // -- acting: head, legs, tail on top of the pose
 const hx=I.hd;let gx=S[hx],gz=S[hx+1];if(env.look){c.model.worldToLocal(_v.copy(env.look));gx=_v.x;gz=_v.z;}
 const hy0=S[hx+3],lkx=gx-S[hx],lkz=gz-S[hx+1],rgt=Math.tanh((lkx*Math.cos(hy0)+lkz*Math.sin(hy0))*.5),up=Math.tanh((lkx*Math.sin(hy0)-lkz*Math.cos(hy0))*.5);
 const curious=(1-c.sleep)*(id===0?1:id===4?.8:id===2?.35:.15)*(c.held?0:1);
 A[hx]+=trem;A[hx+2]+=.012*br+re*.16+sh*.1+c.startle*.05*(id===2?2:1)+yawn*.03;A[hx+3]+=(id===4?Math.sin(t*1.3)*.1*(1-c.sleep):0)+(id===0&&sh?Math.sin(t*30)*.08:0);
 {const la=Math.max(curious*.8,re,ov)*.3;A[hx+4]-=up*la;A[hx+5]-=rgt*la;}
 A[hx+4]+=-yawn*.28+stretch*.15-c.sleep*.05;A[hx+5]+=(id===4?Math.sin(t*.9+1)*.12:Math.sin(t*.5+id)*.03)*(1-c.sleep);
 for(let i=0;i<4;i++){const j=I.lg+i*5,front=i<2,s=i%2?1:-1;let yaw=0,lf=0,len=stretch*.3;
  if(id===2&&front){const k=Math.max(c.startle,re,c.held?.7:0);yaw+=s*k*.22;len-=k*.06;} // clutching the end of her scarf tighter when frightened
  else if(c.held){yaw+=Math.sin(t*13+i*1.7)*.45*n.paddle+Math.sin(t*2.2+i)*.12;lf+=Math.sin(t*11+i)*.2*n.paddle;}
  else{if(front&&knead)lf+=Math.max(0,Math.sin(t*9+i*Math.PI))*.35*knead;
   if(id===4||id===0)yaw+=Math.sin(t*(id===4?4.2:2.1)+i*2)*.14*(1-c.sleep);
   if(front&&re&&(id===3||id===0))lf+=.5*re; // paw raised, ready to swat
   if(sh&&front){const k=Math.sin((1-sh)*Math.PI*(id===4?3:id===0?5:1));if(id===3&&i===1||id===4||id===0){yaw+=s*-k*.9;lf+=Math.abs(k)*.5;len+=Math.abs(k)*.35;}}
   if(flail){yaw+=Math.sin(t*15+i*1.9)*.45*flail;lf+=(.5+.5*Math.sin(t*12+i*2.3))*.45*flail;}} // 모카 kicks and paddles all four paws, short strokes back and forth
  A[j]+=yaw;A[j+1]+=lf;A[j+2]+=len;}
 if(flail){A[I.rl]+=Math.sin(t*10)*.35*flail;A[I.rl+1]+=Math.sin(t*10-.8)*.3*flail;} // and squirms, rocking a little from side to side
 // -- joints: each one moves only so far from its pose, whatever the acting above adds up to, so no leg, head or body can swing right round
 for(const [k,r] of JOINTS)A[k]=Math.max(S[k]-r,Math.min(S[k]+r,A[k]));
 const thump=Math.max(0,Math.sin(t*1.15+id*1.3))**6*(c.held?0:1),lash=Math.sin(t*9)*.16*Math.max(re*(id===3||id===0?1:.2),c.held&&id===3?.8:0)+(id===4?Math.sin(t*3.2)*.1*(1-c.sleep):0)+(c.held?Math.sin(t*2.4)*.1:0);
 for(let i=2;i<5;i++){const j=I.tl+i*3,w=(i-1)/3,ux=A[I.tl+13]-A[I.tl+7],uz=A[I.tl+12]-A[I.tl+6],un=Math.hypot(ux,uz)||1;A[j]+=-ux/un*lash*w;A[j+1]+=uz/un*lash*w;A[j+2]+=thump*.22*w*w;}
 // -- the head never leaves the shoulders, whatever the springs and the acting did
 {const dx=A[hx]-A[0],dz=A[hx+1]-A[1],d=Math.hypot(dx,dz),m=.6*HS;if(d>m){A[hx]=A[0]+dx*m/d;A[hx+1]=A[1]+dz*m/d;}}
 // -- rebuild body, clothes, tail from the spine. In the hand the grip is drawn up a little and the rest sags from it by its weight.
 const L=c.L=spine(c,A),pinch=Math.max(0,-c.pr)*.3,yo=(x,z)=>{const d=Math.hypot(x-c.gx,z-c.gz);return pinch*Math.exp(-d*d*4)-c.sag*Math.min(1,d/1.5)**1.5;};
 for(let i=0;i<NS;i++)c.py[i]=yo(c.px[i],c.pz[i]);A[hx+2]+=yo(A[hx],A[hx+1]);A[I.pr+2]+=yo(A[I.pr],A[I.pr+1])+pinch*.6;for(let i=1;i<5;i++)A[I.tl+i*3+2]+=yo(A[I.tl+i*3],A[I.tl+i*3+1]);c.capF=Math.min(.25*L,.24*c.wm);c.capB=Math.min(.45*L,.44*c.wm);const ck=Math.min(1,Math.max(.5,L/1.6)); // clothes shrink along a short (loafed) body instead of swallowing it
 for(const m of c.skins){const P=m.par,pos=m.mesh.geometry.attributes.position,B=pos.array,k=P.length/3;for(let i=0;i<k;i++){sk(c,m.cells?P[i*3]*ck:P[i*3]*L,L,m.sn[i],m.cs[i],P[i*3+2],_o,m.neck);B[i*3]=_o[0];B[i*3+1]=_o[1];B[i*3+2]=_o[2];}
  if(m.body&&Math.abs(L-c.lastL)>.02){const uv=m.mesh.geometry.attributes.uv;for(let i=0;i<k;i++)uv.array[i*2]=P[i*3]*L/2;uv.needsUpdate=true;c.lastL=L;}
  if(m.body){ // the neck: the front ring of the body is carried up into the head, so there is always fur between head and shoulders
   const dx=A[hx]-c.px[0],dz=A[hx+1]-c.pz[0],f=Math.max(0,1-.15*HS/(Math.hypot(dx,dz)||1)),dy=A[hx+2]-c.py[0],top=A[hx+2]+c.hz*HS*(1-c.hsq*.3-c.sq*.25)+.08;
   for(let i=0;i<k;i++)if(!P[i*3]){B[i*3]=c.px[0]+(B[i*3]-c.px[0])*1.5+dx*f;B[i*3+1]=Math.max(c.fl+.002,Math.min(B[i*3+1]+dy,top));B[i*3+2]=c.pz[0]+(B[i*3+2]-c.pz[0])*1.5+dz*f;}} // as wide as the shoulders, hidden inside the head
  pos.needsUpdate=true;m.mesh.geometry.computeVertexNormals();m.mesh.geometry.computeBoundingSphere();}
 { // tail: a tube swept along its own curve, rooted in the rump
  const m=c.tail,P=m.par,pos=m.mesh.geometry.attributes.position,B=pos.array,k=P.length/3,e=NS-1,q=A,o=I.tl;q[o]=c.px[e]-c.tx[e]*.12;q[o+1]=c.pz[e]-c.tz[e]*.12;q[o+2]=.13*c.hm+c.py[e];
  const C=(d,f)=>{const i=Math.min(3,f|0),u=f-i,g=n=>q[o+Math.max(0,Math.min(4,n))*3+d];return cr(g(i-1),g(i),g(i+1),g(i+2),u);};let nx=0,ny=1,nz=0;
  for(let r=0;r<20;r++){const f=r/19*4,f2=Math.min(4,f+.05),f1=Math.max(0,f-.05),w=r*9;_x.set(C(0,f2)-C(0,f1),C(2,f2)-C(2,f1),C(1,f2)-C(1,f1)).normalize();
   const dn=nx*_x.x+ny*_x.y+nz*_x.z;nx-=_x.x*dn;ny-=_x.y*dn;nz-=_x.z*dn;const nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;
   TR[w]=C(0,f);TR[w+1]=C(2,f);TR[w+2]=C(1,f);TR[w+3]=nx;TR[w+4]=ny;TR[w+5]=nz;TR[w+6]=ny*_x.z-nz*_x.y;TR[w+7]=nz*_x.x-nx*_x.z;TR[w+8]=nx*_x.y-ny*_x.x;}
  for(let i=0;i<k;i++){const w=Math.round(P[i*3]*19)*9,rad=P[i*3+2],cp=Math.cos(P[i*3+1])*rad,sp=Math.sin(P[i*3+1])*rad;
   B[i*3]=TR[w]+cp*TR[w+6]+sp*TR[w+3];B[i*3+1]=Math.max(c.fl+.01,TR[w+1]+cp*TR[w+7]+sp*TR[w+4]);B[i*3+2]=TR[w+2]+cp*TR[w+8]+sp*TR[w+5];}
  pos.needsUpdate=true;m.mesh.geometry.computeVertexNormals();m.mesh.geometry.computeBoundingSphere();}
 // -- legs grow out of the body surface
 c.legs.forEach((l,i)=>{const j=I.lg+i*5;sk(c,l.cl?l.cl*ck:l.u*L,L,Math.sin(A[j+4]),Math.cos(A[j+4]),-.03,_o);const y=Math.max(c.fl+.1,_o[1]),yaw=A[j],lf=A[j+1],ro=A[j+3],cl=Math.cos(lf);
  _x.set(Math.cos(yaw)*cl,Math.sin(lf),Math.sin(yaw)*cl);_v.set(-Math.cos(yaw)*Math.sin(lf),cl,-Math.sin(yaw)*Math.sin(lf));_z.crossVectors(_x,_v);
  _y.copy(_v).multiplyScalar(Math.cos(ro)).addScaledVector(_z,Math.sin(ro));_z.multiplyScalar(Math.cos(ro)).addScaledVector(_v,-Math.sin(ro));
  l.o.matrix.makeBasis(_x.multiplyScalar(A[j+2]*(1+.1*c.puff)),_y,_z).setPosition(_o[0],y,_o[2]);l.tipx=_o[0]+_x.x*.36;l.tipy=y+_x.y*.36;l.tipz=_o[2]+_x.z*.36;});
 // -- head
 {const yaw=A[hx+3],pt=A[hx+4],ro=A[hx+5],sy=Math.sin(yaw),cy=Math.cos(yaw),sq=c.hsq*.3+c.sq*.25;
  _z.set(sy*Math.cos(pt),Math.sin(pt),-cy*Math.cos(pt));_v.set(-sy*Math.sin(pt),Math.cos(pt),cy*Math.sin(pt));_x.set(cy,0,sy);
  _y.copy(_v).multiplyScalar(Math.cos(ro)).addScaledVector(_x,-Math.sin(ro));_x.multiplyScalar(Math.cos(ro)).addScaledVector(_v,Math.sin(ro));
  c.head.matrix.makeBasis(_x.multiplyScalar(HS*(1+sq*.5)),_y.multiplyScalar(HS*(1-sq)),_z.multiplyScalar(-HS*(1+sq*.5))).setPosition(A[hx],A[hx+2]+c.hz*HS*(1-sq)+id*.012,A[hx+1]);
  const back=Math.max(re,sh,c.startle*(id===2?1:.5),c.held&&id!==1&&id!==4?.6:0),tw=Math.max(0,Math.sin(t*.7+id*2))**20*.25;
  c.ears.forEach((e,i)=>{const s=i?1:-1;if(id===2)e.rotation.set(0,s*(back*.3+tw*(1-i)),0);else e.rotation.set(-back*.55,0,s*(-back*.5+tw*(i===id%2?1:0)-(1-c.sleep)*.04));});}
 // -- plaything: hugged while napping, fiddled with when awake, carried along when lifted: it lives in the cat's own frame, so it goes wherever the body goes. It rests on whatever is under it (fur, clothes
 //    or the floor), so it rides the breath, the squash and the puff instead of sinking into them. The yarn used to spin round the floor point under
 //    it (its origin) by t×rate: it swung down through her, and any change in how awake she was made that angle leap — the shaking.
 {const p=c.prop,kind=c.look.prop,a=1-c.sleep;c.prPh=(c.prPh||0)+dt*1.6*a; // summed, not t×rate, so waking up cannot make it jump
  let x=A[I.pr],z=A[I.pr+1],y=A[I.pr+2],r=-A[I.pr+3],bob=0;
  if(kind==='yarn'){const d=Math.sin(c.prPh)*.07;x+=Math.cos(r)*d;z-=Math.sin(r)*d;r+=d*5;} // batted to and fro, turning under the paw (the loose end stays on the ground)
  else if(kind==='feather'){r+=Math.sin(t*7)*.5*a;bob=Math.abs(Math.sin(t*3.5))*.05*a;}
  else if(kind==='book'){r+=Math.sin(t*.6)*.05;}else bob=.01*br;
  y=Math.max(y,rest(c,x,z,r));p.position.set(x,y+bob,z);p.rotation.set(0,r,0);}
 // -- face
 {const L_=c.look,f={open:L_.open,px:0,py:0,pupil:1,shut:'sleep',mouth:L_.mouth,brow:L_.worry?1:id===3?3:0,tear:0,blush:0};
  f.px=Math.round(rgt*4)/4;f.py=Math.round(up*4)/4;
  if(c.sleep>.6)f.open=0;else if(c.sleep>.3)f.open=Math.min(f.open,.45);
  const bl=t-c.blinkAt;if(bl>0&&bl<.3&&f.open>.1)f.open=bl>.08&&bl<.2?0:Math.min(f.open,.45); // open → half → shut → half
  if(yawn>.15){f.open=0;f.shut='tight';f.mouth='yawn';}
  if(c.startle>.35){f.open=1.2;f.pupil=.6;f.mouth='o';}
  if(c.held){if(id===0){f.open=1.15;f.mouth='o';}else if(id===1){f.open=.3;f.mouth='flat';}else if(id===2){f.open=1.2;f.pupil=.7;f.tear=1;f.mouth='wavy';}else if(id===3){f.open=.36;f.brow=2;f.mouth='flat';}else{f.open=0;f.shut='happy';f.mouth='grin';}}
  if(ov){f.open=id===1?.3:1.15;f.pupil=.75;f.mouth=id===4?'grin':id===2?'wavy':'o';f.tear=id===2?1:0;f.brow=id===3?0:1;}
  if(re||sh){if(id===0){f.open=1;f.brow=2;f.mouth=Math.sin(t*22)>0?'hiss':'o';}else if(id===1){f.open=.3;f.brow=2;f.mouth='frown';}else if(id===2){f.open=1.2;f.pupil=.7;f.tear=1;f.brow=1;f.mouth='wavy';}
   else if(id===3){f.open=.34;f.brow=2;f.mouth=sh?'hiss':'flat';}else{f.open=1;f.mouth='grin';f.brow=0;}}
  const key=`${f.open}|${f.px}|${f.py}|${f.pupil}|${f.shut}|${f.mouth}|${f.brow}|${f.tear}`;if(key!==c.fkey){c.fkey=key;drawFace(c,f);}c.face=f;}
 // -- emote: Zz while asleep, otherwise whatever was last said
 {const want=t<(c.emoUntil??0)?c.emo:c.sleep>.85&&!c.held?'zzz':'';if(want!==c.emoShown){c.emoShown=want;if(want){drawEmote(c.ectx,want);c.emote.material.map.needsUpdate=true;}}
  c.emote.visible=!!want;if(want){c.model.localToWorld(_v.set(A[hx],0,A[hx+1]));c.root.worldToLocal(_v);const z=want==='zzz',k=(t*.45+id*.3)%1;c.emote.position.set(_v.x+.42+(z?k*.12:0),1.3+(z?k*.25:Math.abs(Math.sin(t*9))*.06),_v.z-.42-(z?k*.2:0));
   c.emote.scale.setScalar(z?.5+k*.12:.5);c.emote.material.opacity=z?Math.sin(k*Math.PI)**.5:1;}}
}
