// The twelve cats. Each one is laid down in a top-down napping pose that fills its own puzzle shape, or that shape mirrored.
// Nothing here moves single vertices with springs: the body is rebuilt every frame from a spine curve and
// cross-sections (see scripts/build_soft.py), and "jelly" is squash, stretch, puff and wobble of those
// sections with volume kept — so pressing, lifting and landing can never dent or tear the mesh, and
// legs, clothes, tail and the plaything are attached to the same curve.
import * as T from 'three';
import {softMat,addOutline} from './look.js';
import {sound} from './sound.js';

const D=Math.PI/180,NS=33,TAU=Math.PI*2;
// Pose vector layout: spine 5×(x,z) | head x,z,y,yaw,pitch,roll | 4 legs ×(yaw,lift,len,roll,where round the body it grows from) | tail 5×(x,z,y) | body roll front,back | fat | prop x,z,y,rot
//  | tail root: how far along the body it grows from (1 = out of the rump end) and where round it | how wide the hips are next to the shoulders | how high the body stands (1 = lying flat out; a loaf is taller)
const I={sp:0,hd:10,lg:16,tl:36,rl:51,fat:53,pr:54,tr:58,fb:60,tall:61,N:62};
const pose=(sp,hd,lg,tl,rl,fat,pr=[0,0,0,0],tr=[1,0],fb=1,tall=1)=>Float32Array.from([...sp.flat(),hd[0],hd[1],hd[2],hd[3]*D,hd[4]*D,hd[5]*D,...lg.flatMap((l,i)=>[l[0]*D,l[1]*D,l[2],l[3]*D,(l[4]??[-57,57,-60,60][i])*D]),...tl.flat(),rl[0]*D,rl[1]*D,fat,pr[0],pr[1],pr[2],pr[3]*D,tr[0],tr[1]*D,fb,tall]);
// The pieces of a pose the sheets draw again and again: front paws gathered into two mitts on the chest, hind feet together at the foot of the body
// with the soles up, a tail tucked away under the body. `up` is a cat on its back made of those.
const ang=(sp,a,b)=>Math.atan2(sp[b][1]-sp[a][1],sp[b][0]-sp[a][0])/D;
const mitts=(sp,s=1)=>{const f=ang(sp,0,1);return[[f-11*s,43,.9,0,-28*s],[f+11*s,43,.9,0,28*s]];};
const feet=(sp,s=1)=>{const h=ang(sp,3,4);return[[h-6*s,49,.9,0,-40*s],[h+6*s,49,.9,0,40*s]];};
const under=sp=>{const [ex,ez]=sp[4],h=ang(sp,3,4)*D;return[0,.15,.3,.45,.6].map(b=>[ex-Math.cos(h)*b,ez-Math.sin(h)*b,.13]);};
const up=(sp,hd,tl,fat,o={})=>pose(sp,hd,[...mitts(sp,o.s),...feet(sp,o.fs)],tl||under(sp),[0,0],fat,o.pr,o.tr,o.fb);
// The twelve cats, in the order of the roster (concept/cats/v3/notes.md). Each has one shape for good, and lies on it the way its sheet draws it:
// `lie` is in that shape's cell coordinates (x right, z down the screen, a cell is 1×1, the shape's top left cell at 0,0) and `w` is how many cells wide the shape is.
// Angles in degrees: leg yaw 0 = right, 90 = down; head yaw 0 = crown up the screen; body roll 0 = belly up, 90 = on its side, 180 = on its tummy.
// A leg's optional fifth number says where round the body it grows from (0 = belly); `at` says where along it: the front pair in cells from the neck
// (negative = under the chin), the hind pair as a share of the body's length.
// `b` is whose manners it has (0 살구 chatty, 1 모카 sleepy, 2 후추 timid, 3 밤 dry, 4 토리 playful, 5 민트 dreamy); `hs` the size of the head; nap and paddle are its own.
// The spine runs down the middle of the cells and ends well inside the last one, so the body is seen to lie on every cell it takes; test.cjs measures this.
const CHEST=[.2,.2,.93,.93],CHIN=[-.5,-.27,.93,.93];
const CATS=[
 // 살구, L4: flat on his back down the three cells, rolling his ball of yarn about on his tummy between both front paws; one hind foot kicked out into the foot of the L, his tail curled round its far edges
 {hs:1.16,b:0,nap:.2,paddle:.9,w:2,tw:1.5,lw:1.15,ps:1.2,at:[.2,.2,.84,.84],look:{iris:'#5E9A2C',w:1.02,h:.84,tilt:14,open:1,mouth:'w',prop:'yarn'},
  lie:pose([[.50,.86],[.48,1.36],[.52,1.88],[.52,2.38],[.58,2.80]],[.50,.48,0,-8,0,8],[[76,34,1.25,180,-34],[104,34,1.25,180,34],[118,14,1,180,-40],[4,10,1.45,180,34]],
   [[0,0,0],[1.00,2.70,.15],[1.48,2.70,.15],[1.70,2.46,.15],[1.58,2.26,.15]],[0,22],1.08,[.50,1.58,0,60],[.94,95],1.1)},
 // 모카, O4: rolled over on her back and painting — her big face at the right of the square, crown out to the side, her round tummy filling the left of it, the palette on her tummy with a short front paw
 // on either side, the brush in one of them with its tip on the wood; hind feet up in the two far corners, tail along the near edge; the apron (bib up now, paint on it) still goes round her back
 {hs:1.56,b:1,nap:.95,paddle:0,w:2,tw:1.4,lw:1.3,ps:1.05,at:[.74,.74,.82,.82],look:{iris:'#C98A2B',w:.98,h:.74,tilt:-8,open:.5,mouth:'w',prop:'palette'},
  lie:pose([[1.0,.52],[1.0,.88],[1.0,1.24],[1.0,1.60],[1.0,1.92]],[1.0,.62,.04,0,0,0],[[75,30,.9,0,-40],[105,30,.9,0,40],[135,40,.8,0,-60],[45,40,.8,0,60]],
   [[0,0,0],[1.40,1.88,.12],[1.76,1.80,.12],[1.84,1.50,.12],[1.80,1.22,.12]],[0,0],2.15,[1.0,1.50,0,-53],[1,0],1,1.15)},
 // 후추, I3: curled shyly on her side, both paws tucked up holding the end of her scarf, knees drawn in, her tail wrapped round in front of her
 {hs:1.14,b:2,nap:.6,paddle:.25,w:1,at:[.2,.2,.84,.84],look:{iris:'#A77BD0',dot:1,sz:.82,w:1,h:1.1,tilt:0,open:1,mouth:'peak',worry:1,bs:2.8,ms:1.5,prop:'scarf'},
  lie:pose([[.50,.84],[.45,1.34],[.45,1.86],[.49,2.38],[.52,2.86]],[.50,.46,0,10,8,-8],[[78,10,.75,0,-6],[92,6,.75,0,-30],[-72,0,.8,0,-8],[-58,0,.8,0,-30]],
   [[0,0,0],[.82,2.84,.12],[.86,2.46,.12],[.84,2.08,.12],[.78,1.74,.12]],[78,84],1.04)},
 // 밤, I4: on his back the whole length of his four cells, both arms thrown up past his head, hips rolled lazily to one side, feet together at the far end (glasses and bow tie; his book is 겨자's now)
 {hs:1.2,b:3,nap:.5,paddle:.1,w:1,lw:1.15,at:[-.52,-.52,.86,.86],look:{iris:'#E8B420',w:1,h:.74,tilt:9,open:.5,mouth:'smirk',brow:3},
  lie:pose([[.50,1.30],[.47,1.92],[.52,2.56],[.50,3.20],[.50,3.84]],[.50,.92,0,4,0,-3],[[-98,12,1.4,180,-34],[-82,12,1.4,180,34],[84,49,.9,0,-40],[96,49,.9,0,40]],
   [[0,0,0],[.50,3.70,.13],[.50,3.55,.13],[.50,3.40,.13],[.50,3.25,.13]],[0,36],1.10)},
 // 토리, S4: mid-pounce — rump and tail up in the far corner, body bent in an S down through the middle two cells, head on the border of the last cell, front paws and her big feather in it
 {hs:1.24,b:4,nap:.06,paddle:1,w:3,ps:1.15,lw:1.3,at:[-.02,.2,.9,.9],look:{iris:'#B8651F',sz:1.04,w:.96,h:.96,tilt:13,open:1,mouth:'grin',blush:1,prop:'feather'},
  lie:pose([[1.58,1.54],[1.52,1.08],[1.58,.60],[2.06,.48],[2.58,.50]],[1.04,1.50,0,24,0,0],[[156,0,2.5,0,-75],[170,0,2.3,0,-95],[-28,0,.8,0,120],[40,0,.8,0,-120]],
   [[0,0,0],[2.74,.30,.2],[2.78,.58,.2],[2.58,.76,.2],[2.36,.68,.16]],[180,180],1.16,[.40,1.50,0,-105])}, // (the wand: held at the paws, plume up the cell)
 // 민트, T4: asleep on her side straight along the top — head, body, tail curled up at the far end — all four paws gathered down into the stem (front pair slanting one way, hind pair the other) round her little cuddle rabbit
 {hs:1.16,b:5,nap:.9,paddle:0,w:3,lw:1.25,at:[.14,.14,.64,.64],look:{iris:'#D98E1E',w:1,h:.76,tilt:-6,open:.5,mouth:'w',ms:.85,prop:'doll'},
  lie:pose([[1.02,.52],[1.34,.52],[1.66,.52],[1.98,.52],[2.26,.50]],[.61,.58,0,-14,0,6],[[80,0,1.5,0,14],[68,0,1.5,0,-14],[108,0,1.5,0,14],[96,0,1.5,0,-14]],
   [[0,0,0],[2.52,.34,.22],[2.72,.56,.22],[2.54,.74,.2],[2.36,.58,.16]],[-65,-80],1.12,[1.50,1.74,0,-90])},
 // 소라, I2: a head and a round tummy, her tail tucked away under her
 {hs:1.14,b:2,nap:.35,paddle:.5,w:1,at:[.62,.62,.93,.93],look:{iris:'#6C8CE8',dk:'#1F2F7A',dot:1,sz:.82,w:1,h:1.1,tilt:0,open:1,mouth:'peak',bs:2.2,ms:1.5},
  lie:up([[.50,.84],[.50,1.08],[.50,1.32],[.50,1.54],[.50,1.74]],[.50,.46,0,0,0,0],null,1.12,{s:1.5})},
 // 자두, L3: on her side along the bottom, head at the right, arms and knees up round her own great plume of a tail, which fills the cell above her
 {hs:1.08,b:0,nap:.35,paddle:.5,w:2,at:[.34,.24,.9,.8],look:{iris:'#5E9A2C',sz:1,w:1,h:.8,tilt:12,open:1,mouth:'w'},
  lie:pose([[1.16,1.50],[.88,1.54],[.60,1.54],[.36,1.50],[.16,1.44]],[1.47,1.50,0,36,0,-4],[[218,4,1.15,0,30],[236,10,1.15,0,6],[246,0,.9,0,32],[264,0,.9,0,10]],
   [[0,0,0],[.22,.92,.22],[.32,.40,.24],[.68,.40,.22],[.74,.76,.16]],[-62,-80],1.1)},
 // 로지, P5: rolled over on her back and folded in two — head at the top right, shoulders along the top, her hips come round underneath with the hind feet in the air — apron and strawberry up,
 // front paws by her cheek, her tail straight down the left edge of the block into the foot and curled round at the end of it (the owner's drawing: the P reads better so)
 {hs:1.44,b:1,nap:.8,paddle:.1,w:2,tw:1.5,lw:1.25,at:[.2,.2,.9,.9],look:{iris:'#B5651F',w:.98,h:.74,tilt:-8,open:.5,mouth:'w'},
  lie:pose([[.98,.52],[.57,.62],[.48,1.06],[.68,1.43],[1.40,1.48]],[1.28,.68,.04,26,0,6],[[34,30,.7,0,-80],[30,30,.8,0,80],[0,40,1.3,0,-40],[12,40,1.3,0,40]],
   [[0,0,0],[.34,1.96,.22],[.34,2.36,.22],[.60,2.64,.22],[.72,2.40,.18]],[0,0],1.15,[0,0,0,0],[.62,-90],1.15,1.15)},
 // 겨자, L5: flat on his back with a book open on his tummy, a front paw on either side of it (short arms, elbows in), hind legs stretched out to the end of the column, his tail curled into the foot; beret on
 {hs:1.18,b:3,nap:.4,paddle:.1,w:2,read:1,lw:1.25,tw:1.12,ps:1.35,at:[.22,.22,.86,.86],look:{iris:'#F0D02A',w:1,h:.74,tilt:9,open:.5,mouth:'smirk',brow:3,prop:'book'},
  lie:pose([[.50,1.04],[.48,1.64],[.52,2.24],[.50,2.86],[.52,3.44]],[.50,.66,0,3,0,-3],[[78,34,1.0,180,-34],[102,34,1.0,180,34],[96,10,1.4,180,-36],[84,10,1.4,180,36]],
   [[0,0,0],[1.08,3.70,.2],[1.58,3.68,.2],[1.66,3.32,.18],[1.30,3.26,.14]],[0,10],1.10,[.50,1.74,0,0],[.93,-95])},
 // 다리, N5: draped over two corners — chin on her paws at the left, down, and along again with her rump in the third cell of the row — hind feet stretched back, her fat striped tail out to the far end
 {hs:1.3,b:4,nap:.1,paddle:.8,w:4,tw:1.42,at:CHIN,loose:1,look:{iris:'#E8A21E',sz:.92,w:1,h:.8,tilt:16,open:1,mouth:'w',fang:1},
  lie:pose([[1.00,.54],[1.42,.52],[1.52,1.00],[1.68,1.46],[2.30,1.52]],[.56,.54,0,-6,0,4],[[90,0,.55,0,90],[90,0,.55,0,90],[8,0,.9,0,100],[-8,0,.9,0,-100]],
   [[0,0,0],[2.70,1.54,.2],[3.16,1.54,.2],[3.56,1.52,.18],[3.84,1.48,.14]],[180,180],1.14)},
 // 콩이, T5: fast asleep and folded like ㄱ — head at the bottom of the stem (her face upside down to us), body up the stem, hips bent over to one side at the top with both hind legs out along it,
 // paws on her chest; her tail comes off her rump the other way and curls into the other end of the top
 {hs:1.18,b:5,nap:.7,paddle:.1,w:3,lw:1.4,tw:1.35,at:[.2,.2,.9,.9],look:{iris:'#C8801E',w:1,h:.76,tilt:-6,open:.5,mouth:'w',ms:.85},
  lie:pose([[1.50,1.92],[1.50,1.36],[1.42,.84],[1.08,.56],[.60,.54]],[1.50,2.38,0,172,0,-6],[[-101,43,.9,0,-28],[-79,43,.9,0,28],[168,8,1.2,0,-62],[192,8,1.2,0,62]],
   [[0,0,0],[1.56,.32,.22],[2.12,.32,.22],[2.62,.52,.22],[2.34,.72,.18]],[0,0],1.08,[0,0,0,0],[.72,-90])}];
// The same cat lying the other way on the mirrored shape: every x and every turn the other way round, left legs doing what the right ones did.
function mirrored(p,W){const q=p.slice();for(let i=0;i<5;i++){q[i*2]=W-p[i*2];q[I.tl+i*3]=W-p[I.tl+i*3];}
 q[I.hd]=W-p[I.hd];q[I.hd+3]=-p[I.hd+3];q[I.hd+5]=-p[I.hd+5];q[I.rl]=-p[I.rl];q[I.rl+1]=-p[I.rl+1];q[I.pr]=W-p[I.pr];q[I.pr+3]=Math.PI-p[I.pr+3];q[I.tr+1]=-p[I.tr+1];
 for(let i=0;i<4;i++){const a=I.lg+i*5,b=I.lg+(i^1)*5;q[b]=Math.PI-p[a];q[b+1]=p[a+1];q[b+2]=p[a+2];q[b+3]=-p[a+3];q[b+4]=-p[a+4];}return q;}
// Flipped, a cat on its back or on its tummy turns over: the outline is the mirrored one (mirrored() gives every point), but the body is rolled half round,
// so the belly that was up is down (and the back up), and the rest follows from that one rule —
//  · the head: lying on its back its chin comes toward the body and its crown points out past the neck; on its tummy it lifts its face to us, crown toward the body, chin out;
//  · the legs: belly up, the front paws reach out as they did and the hind feet go up in the air; tummy down, its head sits back on its shoulders with the front paws peeking out
//    under its chin, and the hind legs lie where they were, flat on the floor;
//  · a plaything held on the tummy is put away (propOff), except for a reader (read: the book goes down in front of his chin, his body drawn in a little to make room).
// A cat lying on its side needs none of it: the mirror already turns it over onto its other side (null).
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),TUCK=.28,BOW=42*D;
function rolled(p,W,K){const r=(p[I.rl]+p[I.rl+1])/2;if(Math.abs(Math.cos(r))<.7)return null;const up=Math.cos(r)<0,q=mirrored(p,W); // up: it lay on its tummy, it goes on its back
 q[I.rl]=wrap(p[I.rl]+Math.PI);q[I.rl+1]=wrap(p[I.rl+1]+Math.PI);
 if(K.read&&!up){const e=[q[8],q[9]],k=.92,pull=(i)=>{q[i]=e[0]+(q[i]-e[0])*k;q[i+1]=e[1]+(q[i+1]-e[1])*k;};for(let i=0;i<4;i++)pull(i*2);pull(I.hd);}
 const sp=[0,1,2,3,4].map(i=>[q[i*2],q[i*2+1]]),hx=q[I.hd]-sp[0][0],hz=q[I.hd+1]-sp[0][1],far=Math.hypot(hx,hz)>.2; // which way is out from the neck: toward the head, or along the spine when the head sits on it
 const out=far?Math.atan2(hx,-hz):Math.atan2(sp[0][0]-sp[1][0],-(sp[0][1]-sp[1][1]));
 // the head turns round with the body: the way it lies along the neck is reversed, and a cat that holds its head a little to one side (up to 60°) still does;
 // one whose head lies well across its body (다리, chin on her paws beside her shoulders) simply lines it up with the neck — a quarter turn, not a half
 {const was=wrap(q[I.hd+3]-(up?out+Math.PI:out));q[I.hd+3]=wrap((up?out:out+Math.PI)+(Math.abs(was)<60*D?was:0));}
 const cx=Math.sin(out),cz=-Math.cos(out),book=K.read&&!up; // which way its chin points (out, away from the body)
 // tummy down, it tucks its head in: the shoulders come up under the head by TUCK (the head itself sits back only a third of that), bowed (BOW) so we see
 // more of its crown and only its brow and eyes peek up at us; the body is stretched that much longer (the back less), so it still fills the cells
 if(!up){q[I.hd]-=cx*TUCK*.35;q[I.hd+1]-=cz*TUCK*.35;for(let i=0;i<4;i++){const k=TUCK*[1,.6,.3,.1][i];q[i*2]+=cx*k;q[i*2+1]+=cz*k;}q[I.hd+4]+=BOW;sp[0]=[q[0],q[1]];sp[1]=[q[2],q[3]];}
 // tummy down, the front paws come out under its chin (or either side of the book it reads), wherever its head lies: aimed from the shoulder at that spot
 const C=book?[q[I.hd]+cx*.5,q[I.hd+1]+cz*.5]:[q[I.hd]+cx*(.22*K.hs),q[I.hd+1]+cz*(.22*K.hs)],side=book?.12:.18;
 // (k: the side the leg grows from, the body being turned over)
 const paw=k=>{const px=C[0]+cz*side*k-sp[0][0],pz=C[1]-cx*side*k-sp[0][1];return[Math.atan2(pz,px)/D,0,Math.min(1.6,Math.max(.7,Math.hypot(px,pz)*1.45)),0,k*60];};
 const stay=(i,lift,k=1)=>{const j=I.lg+i*5;return[q[j]/D,lift,q[j+2]*k,lift?180:0,-q[j+4]/D];}; // (the side it grows from: mirrored and turned over, the two sign changes cancel) // a leg left where it lay: up in the air, soles up (belly up), or flat on the floor (tummy down)
 const legs=up?[stay(0,0),stay(1,0),stay(2,45),stay(3,45)]:[paw(-1),paw(1),stay(2,0,.8),stay(3,0,.8)];
 legs.forEach((l,i)=>{const j=I.lg+i*5;q[j]=l[0]*D;q[j+1]=l[1]*D;q[j+2]=l[2];q[j+3]=l[3]*D;q[j+4]=l[4]*D;});
 if(book){q[I.pr]=C[0];q[I.pr+1]=C[1];q[I.pr+3]=wrap(out+Math.PI);} // the book in front of his chin, turned for him to read
 return q;}
// Picked up, a cat keeps the shape of its cells — you still have to see where it fits — and hangs from the hand like a rice cake:
// a touch longer away from the grip, paws drooping. The give and the wobble come from tick().
function hangPose(lie,gx,gz){const p=lie.slice(),out=(i,k)=>{const x=p[i]-gx,z=p[i+1]-gz,d=Math.hypot(x,z)||1,s=k*Math.min(d,1.6)/d;p[i]+=x*s;p[i+1]+=z*s;};
 for(let i=0;i<5;i++){out(i*2,.06);out(I.tl+i*3,.1);}out(I.hd,.06);out(I.pr,.06);for(let i=0;i<4;i++)p[I.lg+i*5+1]=p[I.lg+i*5+1]*.4-.3;return p;}
const hang=c=>{const p=hangPose(c.lie,c.gx,c.gz);if(c.b===2)for(const i of [I.lg+1,I.lg+6])p[i]=c.lie[i];return p;}; // 후추 does not let go of her scarf, nor 소라 of her collar

// ---- faces: drawn flat, swapped per expression (no 3D eyelids)
// The richer face (look.lux): a line that swells and thins like a brush, an almond eye whose iris is lit from below, and a mouth that is about to say something.
function brush(g,pts,w,a=0,b=0,col=INK,e=2.4){const n=pts.length-1;g.fillStyle=col;g.beginPath();const S=[1,-1].map(k=>pts.map((p,i)=>{const q=pts[Math.max(0,i-1)],r=pts[Math.min(n,i+1)],dx=r[0]-q[0],dy=r[1]-q[1],l=Math.hypot(dx,dy)||1,u=i/n,h=w/2*Math.min(1,a+(1-a)*Math.min(1,u*3.2))*Math.min(1,b+(1-b)*Math.min(1,(1-u)*e));return[p[0]-dy/l*h*k,p[1]+dx/l*h*k];}));
 S[0].concat(S[1].reverse()).forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fill();}
function luxEye(g,f,L,side,w,h,P){const o=Math.min(1,f.open),k=f.open>1?1.07:1,W=w*k,H=h*k,top=H*(2*o-1),N=24,
  // u: -1 at the nose, 1 at the outer corner. The upper lid peaks a little inside the middle, the lower one is flatter
  up=u=>Math.min(top+H*.10*(1-u*u),H*(1-Math.abs(u)**2.1)**.70*(1-.16*u)),lo=u=>-H*.80*(1-Math.abs(u)**2.2)**.70*(1+.12*u),U=[],D=[];
 for(let i=0;i<=N;i++){const u=-1+2*i/N;U.push(P(side*u*W,Math.max(up(u),lo(u)+H*.06)));D.push(P(side*u*W,lo(u)));}
 g.save();g.beginPath();U.concat([...D].reverse()).forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fillStyle='#fffaf0';g.fill();g.clip();
 const r=H*.93,[x,y]=P(f.px*W*.16-side*W*.05,f.py*H*.10-(1-o)*H*.25),G=g.createLinearGradient(x,y+r,x,y-r);G.addColorStop(0,'#2f6a22');G.addColorStop(.45,L.iris);G.addColorStop(1,'#d3ee72');
 g.fillStyle='#2c5a20';g.beginPath();g.ellipse(x,y,r*.92,r,0,0,TAU);g.fill();g.fillStyle=G;g.beginPath();g.ellipse(x,y,r*.82,r*.90,0,0,TAU);g.fill();
 g.fillStyle='#2b1a22';g.beginPath();g.ellipse(x,y+r*.04,r*.46*f.pupil,r*.62*f.pupil**.6,0,0,TAU);g.fill();
 {const [a,b]=P(0,Math.min(top,H)+H*.02);g.fillStyle='rgba(70,30,40,.20)';g.beginPath();g.ellipse(a,b,W*1.2,H*.42,side*L.tilt*D,0,TAU);g.fill();} // the lid's shadow
 g.fillStyle='#fff';g.beginPath();g.arc(x-r*.32,y+r*.38,r*.27,0,TAU);g.fill();g.beginPath();g.arc(x+r*.34,y-r*.40,r*.13,0,TAU);g.fill();g.restore();
 const Q=U.slice(1);Q.push(P(side*W*1.12,H*.20),P(side*W*1.30,H*.46));brush(g,Q,.046,.25,.05,INK,6); // the lash line, thickest over the middle, flicked out at the corner
 brush(g,D.slice(2),.016,0,.8,'#7a3c44');
 if(f.tear){g.fillStyle='#7cc4f2';g.beginPath();g.ellipse(side*W*.55,-H*1.1,W*.2,H*.28,0,0,TAU);g.fill();}}
function luxBrow(g,f,side,w,h,R,at){at();const b=f.brow,y=h*1.42+R*.16+(b===3||b===0?(side>0?R*.20:0):0),i=b===1?.30:b===2?-.30:-.10,o=b===1?-.16:b===2?.16:-.06,p=[];
 for(let k=0;k<=10;k++){const u=k/10;p.push([side*w*(-.42+1.0*u),y+R*(i*(1-u)+o*u)+R*.28*Math.sin(Math.PI*u)]);}brush(g,p,.032,.35,0);}
function luxMouth(g,s,open){const q=[];for(let i=0;i<=20;i++){const u=-1+i/10,a=Math.abs(u);q.push([u*s*1.45,s*(.02-.33*Math.sin(Math.PI*Math.min(1,a*.84))+.26*a**4)]);}
 const mouth=()=>{g.moveTo(-s*.80,-s*.29);g.quadraticCurveTo(0,s*.02,s*.80,-s*.29);g.bezierCurveTo(s*.70,-s*1.12,-s*.70,-s*1.12,-s*.80,-s*.29);};
 if(open){g.beginPath();mouth();g.fillStyle='#8e3238';g.save();g.fill();g.clip();g.fillStyle='#f58f92';g.beginPath();g.ellipse(0,-s*.98,s*.52,s*.34,0,0,TAU);g.fill();g.restore();g.beginPath();mouth();g.lineWidth=.014;g.strokeStyle=INK;g.stroke();}
 brush(g,q,.021,.5,.5);}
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
   g.fillStyle=L.dk||'#3b2040';g.beginPath();g.ellipse(x,y,r*L.w,r*L.h,0,0,TAU);g.fill();g.fillStyle=L.iris;g.beginPath();g.ellipse(x,y-r*.45,r*.55,r*.38,0,0,TAU);g.fill();
   g.fillStyle='#fff';g.beginPath();g.arc(x-r*.3,y+r*.36,r*.28*f.pupil**-.5,0,TAU);g.fill();g.restore();if(o<1)line([[-r*1.25,top],[r*1.25,top]],.022);
   if(f.tear){g.fillStyle='#7cc4f2';g.beginPath();g.ellipse(x+side*r*1.2,y-r*1.5,r*.5,r*.7,0,0,TAU);g.fill();}
  }else if(L.lux)luxEye(g,f,L,side,w,h,P);
  else{const o=Math.min(1,f.open),sc=f.open>1?1.06:1,W=w*sc,H=h*sc,top=H*(2*o-1),pts=[];
   for(let i=0;i<=40;i++){const a=i/40*TAU,y=Math.sin(a)*H;pts.push([Math.cos(a)*W,Math.min(y,top)]);}
   g.save();g.beginPath();pts.forEach((p,i)=>{const q=P(p[0],p[1]);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);});g.closePath();g.fillStyle='#fffaf0';g.fill();g.clip();
   const ir=H*.98,[ix,iy]=P(f.px*W*.2,f.py*H*.12-(1-o)*H*.3);g.fillStyle=L.iris;g.beginPath();g.arc(ix,iy,ir,0,TAU);g.fill();
   g.fillStyle='#2b1a22';g.beginPath();g.arc(ix,iy,ir*.66*f.pupil,0,TAU);g.fill();
   g.fillStyle='#fff';g.beginPath();g.arc(ix-ir*.34,iy+ir*.36,ir*.26,0,TAU);g.fill();g.beginPath();g.arc(ix+ir*.34,iy-ir*.34,ir*.12,0,TAU);g.fill();g.restore();
   line(pts.concat([pts[0]]),.011);line(pts.filter(p=>p[1]>=top-1e-4||p[1]>H*.2),.034);
   if(f.tear){g.fillStyle='#7cc4f2';g.beginPath();g.ellipse(side*W*.55,-H*1.15,W*.22,H*.3,0,0,TAU);g.fill();}}
  if(L.lux){luxBrow(g,f,side,w,h,R,()=>{g.setTransform(1,0,0,1,0,0);at(side<0?c.fa.eyeL:c.fa.eyeR);});continue;}
  const B=L.bs||1,by=h*1.5+R*.25+(B-1)*R*.9,b=f.brow; // brows: 0 plain, 1 worried (inner end up), 2 cross (inner end down), 3 one raised
  const bi=b===1?.22:b===2?-.22:0,bo=b===1?-.1:b===2?.12:0,up=b===3&&side>0?R*.3:0;
  g.setTransform(1,0,0,1,0,0);at(side<0?c.fa.eyeL:c.fa.eyeR);g.beginPath();g.moveTo(-side*w*.55*B,by+bi*R*B+up);g.quadraticCurveTo(0,by+R*.16*B+up,side*w*.6*B,by+bo*R*B+up);g.lineWidth=L.dot?.034:.026;g.strokeStyle=INK;g.stroke();
 }
 at(c.fa.mouth);const m=f.mouth,s=c.er*(L.ms||1.05);g.lineWidth=.02;g.strokeStyle=INK;g.fillStyle='#8e3238';g.beginPath();
 const tongue=(y,rx,ry)=>{g.fillStyle='#f08c8e';g.beginPath();g.ellipse(0,y,rx,ry,0,0,TAU);g.fill();};
 const fangs=y=>{g.fillStyle='#fff';for(const k of [-1,1]){g.beginPath();g.moveTo(k*s*.55,y);g.lineTo(k*s*.3,y);g.lineTo(k*s*.42,y-s*.36);g.fill();}};
 if(L.lux&&m!=='w'&&m!=='chat')m==='o'?g.scale(1.6,.62):g.scale(1.25,.72); // (the skull is long there: what is drawn for the others comes out tall and thin)
 if(L.lux&&(m==='w'||m==='chat'))luxMouth(g,s,m==='chat'&&f.open>.6);
 else if(m==='w'||m==='smirk'){const r=m==='smirk'?1.5:1;g.moveTo(-s*.95,s*.12);g.quadraticCurveTo(-s*.5,-s*.55,0,s*.05);g.quadraticCurveTo(s*.5*r,-s*.55,s*.95*r,s*(m==='smirk'?.45:.12));g.stroke();if(L.fang&&m==='w'){g.fillStyle='#fff';g.beginPath();g.moveTo(s*.3,-s*.2);g.lineTo(s*.62,-s*.24);g.lineTo(s*.44,-s*.6);g.fill();}}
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
 else if(kind==='heart'){g.lineWidth=9;g.strokeStyle='#fff';g.fillStyle='#ef6f8e';g.beginPath();g.moveTo(64,108);g.bezierCurveTo(10,70,22,22,64,44);g.bezierCurveTo(106,22,118,70,64,108);g.closePath();g.stroke();g.fill();}
 else if(kind==='note'){g.font='900 84px sans-serif';g.lineWidth=9;g.strokeStyle='#fff';g.fillStyle='#e58fb0';g.strokeText('♪',34,96);g.fillText('♪',34,96);}}

const cr=(a,b,c,d,u)=>.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u*u*u);
const sgn=Math.sign,pw=Math.pow,_m=new T.Matrix4(),_x=new T.Vector3(),_y=new T.Vector3(),_z=new T.Vector3(),_v=new T.Vector3(),_o=[0,0,0];
// What each cat is like: how much it naps, how it takes being held, and what it does when someone lands on it.
// How far each joint may move from its pose (radians): head yaw/pitch/roll, each leg's yaw/lift/roll, the body's roll front and back.
const JOINTS=[[I.hd+3,.6],[I.hd+4,.5],[I.hd+5,.5],...[0,1,2,3].flatMap(i=>[[I.lg+i*5,1],[I.lg+i*5+1,.9],[I.lg+i*5+3,.5]]),[I.rl,.6],[I.rl+1,.6]];

// A model may bring its own way of being drawn (body userData.cat, JSON: a few entries of its row in CATS, and of its look). Only the trial 살구 (scripts/build_salgu_new.py) does.
function own(model,K){let o=null;model.traverse(m=>{if(m.userData.cat)o=JSON.parse(m.userData.cat);});return o?{...K,...o,look:{...K.look,...o.look}}:K;}

// id: which of the twelve. mir: lying on its shape mirrored (mirror() changes that later).
export function makeCat(gltf,id,mir=false){
 const model=gltf.scene,root=new T.Group(),K=own(model,CATS[id]),HS=K.hs,c={id,b:K.b,W:K.w,root,model,HS,look:K.look,nat:K,outlines:[],skins:[],legs:[],ears:[],sleep:0,asleep:false,alert:0,next:null,blinkAt:1+id*.7,yawnAt:6+id*3,yawn:-9,startle:0,
  act:'',act0:-9,actAt:1.5+id*.45+Math.random(),actSide:0,shiv:0,sq:0,sqv:0,pr:0,prv:0,prL:0,prT:0,sag:0,sagv:0,gx:0,gz:0,fl:0,ox:0,oy:0,oz:0,puff:0,puffv:0,hsq:0,hsqv:0,hsqT:0,wob:0,held:false,hover:null,over:null,react:-9,shove:-9,land:-9,emo:'',fkey:'',lastL:0};
 root.add(model);const parts={};model.traverse(o=>{if(o.isMesh){o.name=o.name.replace(/\.?\d{3}$/,'');parts[o.name]=o;}});
 const shade=parts.body.userData.shade;c.prof=parts.body.userData.prof;c.PN=c.prof.length/3;c.hz=parts.head.userData.hz;c.er=parts.head.userData.er;c.fa=parts.head.userData;
 const cv=document.createElement('canvas');cv.width=cv.height=FW;c.fctx=cv.getContext('2d');c.ftex=new T.CanvasTexture(cv);c.ftex.flipY=false;c.ftex.colorSpace=T.SRGBColorSpace;
 for(const o of Object.values(parts)){const kind=o.material.name.split('_')[0];o.geometry=o.geometry.clone();
  o.material=softMat({kind,map:o.material.map,vcol:!!o.geometry.attributes.color,shade,face:o.name==='head'?c.ftex:null});o.castShadow=o.receiveShadow=true;o.removeFromParent();
  if(o.userData.ol)c.outlines.push(addOutline(o));}
 // rigid pieces become scene nodes; the game only sets their transforms
 c.head=new T.Group();c.head.matrixAutoUpdate=false;model.add(c.head);
 for(const n of ['head','nose','whiskers','glasses','hat'])if(parts[n])c.head.add(parts[n]);
 for(const n of ['ear_L','ear_R']){const e=parts[n],p=e.userData.piv,g=new T.Group();e.geometry.translate(-p[0],-p[1],-p[2]);g.position.set(p[0],p[1],p[2]);g.add(e);c.head.add(g);c.ears.push(g);}
 for(const [n,u,psi] of [['leg_F',.13,-1],['leg_F',.13,1],['leg_H',.82,-1.05],['leg_H',.82,1.05]]){const l=new T.Mesh(parts[n].geometry,parts[n].material);l.castShadow=l.receiveShadow=true;l.matrixAutoUpdate=false;c.outlines.push(addOutline(l));model.add(l);c.legs.push({o:l,u,sn:Math.sin(psi),cs:Math.cos(psi)});}
 c.prop=new T.Group();if(parts.prop)c.prop.add(parts.prop);c.prop.scale.setScalar(K.ps||1);model.add(c.prop);
 for(const n of ['body','clothes','tuft','tail'])if(parts[n]){const o=parts[n],par=o.geometry.attributes[Object.keys(o.geometry.attributes).find(a=>/param/i.test(a))].array,k=par.length/3,sn=new Float32Array(k),cs=new Float32Array(k);
  for(let i=0;i<k;i++){sn[i]=Math.sin(par[i*3+1]);cs[i]=Math.cos(par[i*3+1]);}o.frustumCulled=false;o.geometry.boundingBox=null;for(const ch of o.children)ch.frustumCulled=false;model.add(o);(n==='tail'?c:c.skins)[n==='tail'?'tail':c.skins.length]={mesh:o,par,sn,cs,cells:n==='clothes'||n==='tuft',body:n==='body',neck:n==='clothes'&&id>=2&&!K.loose};}
 c.tr0=(parts.body.userData.tail_r||.1)*(K.tw||1);
 c.px=new Float32Array(NS);c.pz=new Float32Array(NS);c.tx=new Float32Array(NS);c.tz=new Float32Array(NS);c.kp=new Float32Array(NS);c.py=new Float32Array(NS);c.cR=new Float32Array(NS);c.sR=new Float32Array(NS);c.hb=new Float32Array(NS);
 c.lie0=K.lie;const ro=rolled(K.lie,K.w,K);c.rolls=!!ro;c.rollOff=!!ro&&Math.cos(K.lie[I.rl])>0&&!K.read;c.lieM=ro||mirrored(K.lie,K.w);c.lie=c.lie0;c.S=c.lie.slice();c.V=new Float32Array(I.N);c.G=c.lie;c.A=new Float32Array(I.N);K.at.forEach((v,i)=>c.legs[i][i<2?'cl':'u']=v);if(mir)mirror(c,true);
 c.whisk=parts.whiskers;c.body=new T.Group();c.body.matrixAutoUpdate=false;for(const o of [...model.children])c.body.add(o);model.add(c.body); // everything it is made of hangs in one frame, which mirror() swings over
 const ec=document.createElement('canvas');ec.width=ec.height=128;c.ectx=ec.getContext('2d');c.emote=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(ec),transparent:true,depthTest:false,toneMapped:false}));c.emote.renderOrder=9;c.emote.visible=false;root.add(c.emote);
 return c;}
// Lay it the other way round, on its shape mirrored (or back). The pose changes at once — the cells it takes are the new ones from this moment — but for a quarter of a
// second it is shown rolling over: the new pose swung over from where the old one lay (tick() does that), then a plop and a wobble. In the hand it stays in the hand.
// Its plaything is turned to the mirrored spot and itself mirrored (a plaything can have a left and a right), so the whole arrangement is a true mirror image.
// zc: the game turns the body as well as mirroring it, so that it is seen to go over left to right (or top to bottom) on the screen whichever way it lies; when that
// is across the body's own z, zc is the line it goes over (half its depth in cells). Left out, it goes over its own x, about the middle of its width.
const FLIP=.26;
export function mirror(c,on,zc){on=!!on;if(on===!!c.mir)return;c.mir=on;c.lie=on?c.lieM:c.lie0;c.V.fill(0);c.gx=c.W-c.gx;
 c.nat.at.forEach((v,i)=>c.legs[on?i^1:i][i<2?'cl':'u']=v);c.prop.scale.z=(on?-1:1)*(c.nat.ps||1);c.G=c.held?hang(c):c.lie;
 if(c.rolls){c.S.set(c.G);c.A.set(c.G);}else{c.S.set(mirrored(c.S,c.W));c.A.set(mirrored(c.A,c.W));} // turned over: straight into the new pose (the roll-over below hides the change)
 c.propOff=on&&c.rollOff;for(const o of c.prop.children)o.visible=!c.propOff;c.flipAt=c.t;c.flipZ=zc;c.sqv=-2.5;}

// Body surface point at spine distance l (cells), angle (sin,cos) around, `off` above the skin. Mirrors Soft.sec in build_soft.py.
function sk(c,l,L,sn,cs,off,out,neck){let uu=l/L;const ext=uu>1?l-L:uu<0?l:0;uu=uu<0?0:uu>1?1:uu;const f=uu*(NS-1),i=Math.min(NS-2,f|0),r=f-i,pf=c.prof,e=uu>=1?i+1:i;
 const tx=c.tx[i]+(c.tx[i+1]-c.tx[i])*r,tz=c.tz[i]+(c.tz[i+1]-c.tz[i])*r,g=c.pr*Math.exp(-(((l-c.prL)/.42)**2)),hb=c.hb[i]+(c.hb[i+1]-c.hb[i])*r,hm=c.hm*(1-.42*g)*(1+.3*hb),wm=c.wm*(1+.2*g)*(1+.16*hb)*(1+(c.fb-1)*uu*uu*(3-2*uu));
 // the rounded shoulders and rump keep their own length however long or short the body is, so the ends stay round instead of squashing flat
 const ll=uu*L,cf=c.capF,cb=c.capB,pu=(ll<cf?.12*ll/cf:ll>L-cb?.84+.16*(ll-L+cb)/cb:.12+.72*(ll-cf)/(L-cf-cb))*(c.PN-1),j=Math.min(c.PN-2,pu|0),q=pu-j;
 const a=(pf[j*3]+(pf[j*3+3]-pf[j*3])*q)*wm,h=(pf[j*3+1]+(pf[j*3+4]-pf[j*3+1])*q)*hm,lift=(pf[j*3+2]+(pf[j*3+5]-pf[j*3+2])*q)*hm;
 let cR=c.cR[i]+(c.cR[i+1]-c.cR[i])*r,sR=c.sR[i]+(c.sR[i+1]-c.sR[i])*r;if(neck&&l<.5){const w=l<.25?0:(l-.25)*4,n=Math.hypot(cR*w+1-w,sR*w)||1;cR=(cR*w+1-w)/n;sR=sR*w/n;}
 const s=sn*cR+cs*sR,co=cs*cR-sn*sR,as=Math.abs(s),ac=Math.abs(co);
 let lx=a*sgn(s)*pw(as,.88),ly=co>=0?h*(.42+.58*pw(ac,.92)):h*.42*(1-pw(ac,.45));
 if(off){const nx=lx/(a*a+1e-4),ny=(ly-.42*h)/(.3364*h*h+1e-4),nl=Math.hypot(nx,ny)+1e-9;lx+=nx/nl*off;ly+=ny/nl*off;}
 const k=c.kp[i]+(c.kp[i+1]-c.kp[i])*r;if(k>.01&&lx<-.9/k)lx=-.9/k;else if(k<-.01&&lx>-.9/k)lx=-.9/k; // never fold through the inside of a bend
 out[0]=c.px[i]+(c.px[i+1]-c.px[i])*r+ext*c.tx[e]+lx*tz;out[1]=Math.max(c.fl+.002,ly+lift+c.py[i]+(c.py[i+1]-c.py[i])*r);out[2]=c.pz[i]+(c.pz[i+1]-c.pz[i])*r+ext*c.tz[e]-lx*tx;}
const TF=32,TR=new Float32Array(TF*9),DX=new Float32Array(49),DZ=new Float32Array(49),DL=new Float32Array(49);
function spine(c,A){for(let j=0;j<49;j++){const f=j/48*4,i=Math.min(3,f|0),u=f-i,X=k=>k<0?2*A[0]-A[2]:k>4?2*A[8]-A[6]:A[k*2],Z=k=>k<0?2*A[1]-A[3]:k>4?2*A[9]-A[7]:A[k*2+1];
  DX[j]=cr(X(i-1),X(i),X(i+1),X(i+2),u);DZ[j]=cr(Z(i-1),Z(i),Z(i+1),Z(i+2),u);DL[j]=j?DL[j-1]+Math.hypot(DX[j]-DX[j-1],DZ[j]-DZ[j-1]):0;}
 const L=DL[48];for(let i=0,j=0;i<NS;i++){const l=L*i/(NS-1);while(j<47&&DL[j+1]<l)j++;const r=(l-DL[j])/(DL[j+1]-DL[j]||1);c.px[i]=DX[j]+(DX[j+1]-DX[j])*r+Math.sin(i*.55-c.t*13)*c.wob*.05*(i/NS)+Math.sin(i*.3+c.t*24)*c.shiv*.008;c.pz[i]=DZ[j]+(DZ[j+1]-DZ[j])*r;}
 for(let i=0;i<NS;i++){const a=Math.max(0,i-1),b=Math.min(NS-1,i+1),dx=c.px[b]-c.px[a],dz=c.pz[b]-c.pz[a],n=Math.hypot(dx,dz)||1;c.tx[i]=dx/n;c.tz[i]=dz/n;}
 for(let i=0;i<NS;i++){const a=Math.max(0,i-1),b=Math.min(NS-1,i+1);c.kp[i]=(c.tx[a]*c.tz[b]-c.tz[a]*c.tx[b])/((b-a)*L/(NS-1));const ro=A[I.rl]+(A[I.rl+1]-A[I.rl])*i/(NS-1);c.cR[i]=Math.cos(ro);c.sR[i]=Math.sin(ro);}
 return L;}

const spring=(c,x,v,goal,k,d,dt)=>{c[v]+=(k*(goal-c[x])-d*c[v])*dt;c[x]+=c[v]*dt;};
export function say(c,kind,secs=1.6){c.emo=kind;c.emoUntil=c.t+secs;}
// Things that happen to a cat.
const nearest=(c,x,z)=>{let best=0,bd=1e9;for(let i=0;i<NS;i++){const d=Math.hypot(x-c.px[i],z-c.pz[i]);if(d<bd){bd=d;best=i;}}return best;};
// Gripped where it was pressed (by the scruff from the keyboard): that spot follows the hand, the rest hangs from it.
export function lift(c,at){let b=5;if(at&&Math.hypot(at.x-c.A[I.hd],at.z-c.A[I.hd+1])<.5){b=0;c.gx=c.A[I.hd];c.gz=c.A[I.hd+1];}else{if(at)b=nearest(c,at.x,at.z);c.gx=c.px[b];c.gz=c.pz[b];}
 c.prL=(c.L||0)*b/(NS-1);c.held=true;c.G=hang(c);
 c.sqv=-2.5;c.alert=c.t+99;c.wob=1;if(c.b!==1)say(c,['?','','!','?','note','zzz'][c.b],1.2);for(const o of c.outlines)o.material.uniforms.uFlat.value.set(1,1,1);}
export function land(c,hard=true){c.held=false;c.bump=null;c.G=c.lie;c.alert=c.t+(c.b===1?1.5:c.b===5?2.5:5);c.land=c.t;if(hard){c.sqv=6.5;c.hsqv=4;c.wob=1.6;}for(const o of c.outlines)o.material.uniforms.uFlat.value.set(INKL.r,INKL.g,INKL.b);}
export function press(c,local){if(!local){c.prT=c.hsqT=0;return;}const h=c.A;if(Math.hypot(local.x-h[I.hd],local.z-h[I.hd+1])<.5){c.hsqT=1;c.prT=0;}else{c.prL=c.L*nearest(c,local.x,local.z)/(NS-1);c.prT=1;}
 if(!c.poked){c.poked=true;c.alert=c.t+(c.b===1?1.2:c.b===5?2:4);c.startle=c.b===2?1:.5;if(c.b===2)say(c,'!',.9);}}
export function unpress(c){c.prT=c.hsqT=0;c.poked=false;}
// A held cat hovers over this one: look up, ears back, puff or shrink — each in character.
// fond (social.js: they are friends): no ears back, a heart each instead.
export function hover(c,by,fond){if(c.hover===by)return;c.hover=by;c.hoverFond=!!fond;if(!by)return;c.alert=c.t+6;by.over=c;by.overAt=c.t;if(fond){say(c,'heart',2);say(by,'heart',1.6);sound('happy',c.id);return;}c.react=c.t;c.startle=c.b===2?1:.4;
 say(c,['anger','sweat','tear','anger','note','?'][c.b],2.2);sound('dislike',c.id);say(by,by.b===4?'note':by.b===1||by.b===5?'zzz':'sweat',1.6);}
// Watching two others play, it yawns and nods off (social.js).
export function doze(c){c.yawn=c.t;c.yawnAt=c.t+20;sound('yawn',c.id);c.alert=0;c.asleep=true;c.next=c.t+9+Math.random()*6;NAPS.push(c.next);}
// Someone was dropped on this cat: push them off.
export function shove(c,by){c.shove=c.t;c.alert=c.t+6;c.hover=null;by.over=null;say(c,['anger','zzz','tear','anger','note','sweat'][c.b],1.8);sound('pop',c.id);c.wob=1.2;c.sqv=-3;}

// Where a plaything comes to rest when set down from above on the body and clothes under it. Each kind stands on a few round feet (x,z in its own
// frame, radius); a foot over a skin point d away sits sqrt(R²−d²)−R above it, so the height glides as the body moves and never steps.
const FOOT={yarn:[[0,0,.17]],palette:[[-.2,0,.12],[.2,0,.12]],doll:[[0,0,.19],[.28,0,.16]],book:[[-.16,0,.13],[.16,0,.13]],feather:[[-.2,0,.05],[.05,0,.05],[.27,0,.09],[.42,0,.05]]};
function rest(c,x,z,r){const k=c.nat.ps||1,co=Math.cos(r)*k,si=Math.sin(r)*k;let y=c.fl;
 for(const [u,w,R0] of FOOT[c.look.prop]||[]){const sx=x+u*co+w*si,sz=z-u*si+w*co,R=R0*k,R2=R*R;
  for(const m of c.skins){const B=m.mesh.geometry.attributes.position.array;for(let i=0;i<B.length;i+=3){const dx=B[i]-sx;if(dx>R||dx<-R)continue;const dz=B[i+2]-sz,d2=dx*dx+dz*dz;if(d2<R2){const h=B[i+1]+Math.sqrt(R2-d2)-R;if(h>y)y=h;}}}}
 return y;}

// Little signs of life, by manner (살구 chatty, 모카 sleepy, 후추 timid, 밤 dry, 토리 playful, 민트 dreamy): seconds between one and the next, how big the paw play is, how far the tail tip sways (cells).
const LIFE=[[2.4,1,.04],[5.5,.3,.015],[4.2,.35,.015],[4.8,.4,.025],[1.9,1.2,.045],[5.5,.3,.02]],LONG={paw:1.5,shiver:.5,tail:1.2},NAPS=[];let lifeAt=0; // lifeAt: when any cat last started one, so no two start together
export function tick(c,t,dt,env){c.t=t;const HS=c.HS,n=c.nat,S=c.S,V=c.V,G=c.G,A=c.A,id=c.id,b=c.b;
 // -- turning over (mirror()): the new pose, drawn swinging over from its mirror image — one edge stays down, the other comes up and over — and landing with a plop
 {const p=(t-c.flipAt)/FLIP,B=c.body.matrix;if(p>=0&&p<1){const e=p*p*(3-2*p),th=Math.PI*(1-e),si=Math.sin(th);let co=Math.cos(th);if(Math.abs(co)<.3)co=co<0?-.3:.3; // never thinner than a third: a rice cake going over, not a card
   const z=c.flipZ!=null,ax=z?c.flipZ:c.W/2,k=si*Math.min(1,.65/ax),hop=si*.18,up=1+.45*si;z?B.set(1,0,0,0, 0,up,k,hop, 0,0,co,ax*(1-co), 0,0,0,1):B.set(co,0,0,ax*(1-co), k,up,0,hop, 0,0,1,0, 0,0,0,1);c.flipOn=true;}
  else if(c.flipOn){c.flipOn=false;B.identity();c.wob=1.3;c.sqv=c.held?2.5:5;c.hsqv=2.5;}}
 // -- mood
 // everybody is awake to begin with; the first thought of a nap comes a quarter of a minute on. Then now and then a cat drops off — the likelier the sleepier it is (nap) — for a short nap,
 // and never more than two at once (NAPS: when the naps going on end; a cat taken off the table leaves its entry to run out)
 if(c.next==null)c.next=t+14+Math.random()*10;
 if(t>c.next){if(!c.asleep&&NAPS.filter(e=>e>t).length<2&&Math.random()<n.nap*.5){c.asleep=true;c.next=t+5+Math.random()*5+n.nap*5;NAPS.push(c.next);if(NAPS.length>24)NAPS.splice(0,12);}else{c.asleep=false;c.next=t+9+Math.random()*10;}}
 const near=env.gaze&&Math.hypot(env.gaze.x-c.root.position.x-1,env.gaze.z-c.root.position.z-1.2)<3;
 if(near&&(b===0||b===4))c.alert=Math.max(c.alert,t+2.5);
 const awake=t<c.alert,wasAsleep=c.sleep>.6;c.sleep+=((awake?0:c.asleep?1:0)-c.sleep)*Math.min(1,dt*(awake?5:.7));
 if(wasAsleep&&c.sleep<=.6&&b!==1&&b!==5&&!c.held)c.stretchAt=t;if(!awake&&t>c.yawnAt&&!c.held){c.yawn=t;c.yawnAt=t+14+Math.random()*16;sound('yawn',id);}
 if(t>c.blinkAt+.3)c.blinkAt=t+2.5+Math.random()*4;c.startle*=Math.exp(-dt*2.2);
 const yawn=Math.max(0,Math.sin(Math.PI*Math.min(1,(t-c.yawn)/1.9)))**.6*(t-c.yawn<1.9?1:0),stretch=Math.max(0,Math.sin(Math.PI*Math.min(1,(t-(c.stretchAt??-9))/1.5)))*(t-(c.stretchAt??-9)<1.5?1:0);
 const so=c.soc,re=c.hover&&!c.hoverFond?Math.min(1,(t-c.react)*5):0,sh=Math.max(0,1-(t-c.shove)/.9),flail=b===1?Math.max(0,1-(t-c.shove)/2.4):0,knead=Math.max(0,1-(t-c.land)/2.5)*(c.held?0:1),ov=c.over?1:0;
 // -- little signs of life, one at a time and never two cats at once: an ear flicks, the whiskers twitch, the tail tip swishes, paws paddle the air asking to be played with
 //    (more often with the pointer near; a tummy-down cat kneads instead), and a sleeping cat now and then gives one soft shudder (half a second, a couple of slow sways of the whole body, the fur up a little). In the hand, on the rug, on its blanket alike.
 const life=LIFE[b];if(t>c.actAt){if(t-lifeAt<.45)c.actAt=t+.45;else{lifeAt=t;const z=c.sleep>.6,r=Math.random()*(z?5.5:near?13:9);c.act=z?(r<2?'ear':r<3.5?'shiver':r<4.5?'whisk':'paw'):(r<2.5?'ear':r<4.5?'whisk':r<6.5?'tail':'paw');
   c.act0=t;c.actSide=Math.random()<.5?0:1;c.actAt=t+(LONG[c.act]||.5)+life[0]*(.5+Math.random())*(near&&!z?.45:1);}}
 const au=(t-c.act0)/(LONG[c.act]||.5),act=au<1&&!re&&c.startle<.3?Math.sin(Math.PI*au):0,pw=c.act==='paw'?act*life[1]*(c.sleep>.6?.3:1):0;c.shiv=c.act==='shiver'?act:0;
 // -- springs: pose, squash, press, puff, wobble
 // carried: the grip goes with the hand; everything else trails by how far it is from the grip, then springs back — it sloshes while moving and snaps home on a stop
 const rp=c.root.position,mx=rp.x-c.ox,my=rp.y-c.oy,mz=rp.z-c.oz,far=(x,z)=>Math.min(1,Math.hypot(x-c.gx,z-c.gz)/1.5);c.ox=rp.x;c.oy=rp.y;c.oz=rp.z;c.fl=Math.min(0,(env.floor??rp.y)-rp.y);
 if(c.held){const th=c.model.rotation.y,m=Math.hypot(mx,mz),k=m>.5?.5/m:1,lx=(mx*Math.cos(th)-mz*Math.sin(th))*k,lz=(mx*Math.sin(th)+mz*Math.cos(th))*k,trail=(i,w)=>{const f=w*far(S[i],S[i+1]);S[i]-=lx*f;S[i+1]-=lz*f;};
  for(let i=0;i<5;i++){trail(i*2,.7);trail(I.tl+i*3,1);}trail(I.hd,.7);trail(I.pr,.7);c.sag=Math.max(-.2,Math.min(1.1,c.sag+my*.8));} // and the ends are slow to leave the floor
 const K=c.held?45:150,Kd=c.held?3.8:16; // looser and bouncier in the hand, firm on the rug
 for(let i=0;i<I.N;i++){V[i]+=(K*(G[i]-S[i])-Kd*V[i])*dt;S[i]+=V[i]*dt;}
 spring(c,'sq','sqv',0,130,5,dt);spring(c,'pr','prv',c.held?-.5:c.prT,220,13,dt);spring(c,'sag','sagv',c.held?.25:0,50,4.5,dt);spring(c,'hsq','hsqv',c.hsqT,200,11,dt); // held: pinched up at the grip instead of pressed in
 spring(c,'puff','puffv',re*(b===2?-.7:b===1?.35:b===5?.2:1)+sh*.5+c.shiv*.18+(so?.squirm||0)*.3,120,12,dt);c.wob*=Math.exp(-dt*2.6);c.sq=Math.max(-.5,Math.min(.6,c.sq));
 const br=Math.sin(t*(1.9-.9*c.sleep)+id*2),trem=(b===2?(re+c.startle*.6+(c.held?.5:0)):0)*Math.sin(t*47)*.012;
 c.hm=(1-.4*c.sq+.2*c.puff+.045*br)*(1-.1*stretch)*S[I.tall];c.wm=S[I.fat]*(1+.26*c.sq+.17*c.puff+.012*br);c.fb=S[I.fb];
 A.set(S);
 // -- acting: head, legs, tail on top of the pose
 const hx=I.hd;let gx=S[hx],gz=S[hx+1];if(env.look){c.model.worldToLocal(_v.copy(env.look));gx=_v.x;gz=_v.z;}
 const hy0=S[hx+3],lkx=gx-S[hx],lkz=gz-S[hx+1],rgt=Math.tanh((lkx*Math.cos(hy0)+lkz*Math.sin(hy0))*.5),up=Math.tanh((lkx*Math.sin(hy0)-lkz*Math.cos(hy0))*.5);
 const curious=(1-c.sleep)*(b===0?1:b===4?.8:b===2?.35:.15)*(c.held?0:1);
 A[hx]+=trem;A[hx+2]+=.012*br+re*.16+sh*.1+c.startle*.05*(b===2?2:1)+yawn*.03;A[hx+3]+=(b===4?Math.sin(t*1.3)*.1*(1-c.sleep):0)+(b===0&&sh?Math.sin(t*30)*.08:0);
 {const la=Math.max(curious*.8,re,ov,so?.look?1.5:0)*.3;A[hx+4]-=up*la;A[hx+5]-=rgt*la;}
 A[hx+4]+=-yawn*.28+stretch*.15-c.sleep*.05;A[hx+5]+=(b===4?Math.sin(t*.9+1)*.12:Math.sin(t*.5+id)*.03)*(1-c.sleep);
 for(let i=0;i<4;i++){const j=I.lg+i*5,front=i<2,s=i%2?1:-1;let yaw=0,lf=0,len=stretch*.3;
  if(b===2&&front){const k=Math.max(c.startle,re,c.held?.7:0);yaw+=s*k*.22;len-=k*.06;} // clutching the end of her scarf tighter when frightened
  else if(c.held){yaw+=Math.sin(t*13+i*1.7)*.45*n.paddle+Math.sin(t*2.2+i)*.12;lf+=Math.sin(t*11+i)*.2*n.paddle;}
  else{if(front&&knead)lf+=Math.max(0,Math.sin(t*9+i*Math.PI))*.35*knead;
   if(pw){if(Math.cos(S[I.rl])<-.5){if(front)lf+=Math.max(0,Math.sin(t*8+i*Math.PI))*.3*pw;} // on its tummy: kneading
    else{const k=front?1:.55;lf+=Math.max(0,Math.sin(t*10+i*2.1))*.4*pw*k;yaw+=Math.sin(t*10+i*1.3)*.16*pw*k;}} // on its back or side: paddling the air, small enough to stay over its own cells
   if(front&&c.look.prop==='feather')yaw+=Math.sin(c.prPh||0)*.2*(1-c.sleep); // both paws swing the wand together (the plaything below follows them)
   else if(b===4||b===0)yaw+=Math.sin(t*(b===4?4.2:2.1)+i*2)*.14*(1-c.sleep);
   if(front&&re&&(b===3||b===0))lf+=.5*re; // paw raised, ready to swat
   if(sh&&front){const k=Math.sin((1-sh)*Math.PI*(b===4?3:b===0?5:1));if(b===3&&i===1||b===4||b===0){yaw+=s*-k*.9;lf+=Math.abs(k)*.5;len+=Math.abs(k)*.35;}}
   if(flail){yaw+=Math.sin(t*15+i*1.9)*.45*flail;lf+=(.5+.5*Math.sin(t*12+i*2.3))*.45*flail;}} // 모카 kicks and paddles all four paws, short strokes back and forth
  A[j]+=yaw;A[j+1]+=lf;A[j+2]+=len;}
 // -- reaching for a neighbour (social.js: c.soc.paw, a point in the world, and how): the front paw nearer it turns that way, the other one less (a hug or a dangle: both)
 if(so?.paw&&so.mode){c.model.worldToLocal(_v.copy(so.paw));const m=so.mode,r=[0,1].map(i=>{const d=Math.atan2(_v.z-c.pz[3],_v.x-c.px[3])-A[I.lg+i*5];return Math.atan2(Math.sin(d),Math.cos(d));}),near=Math.abs(r[0])<Math.abs(r[1])?0:1;
  for(let i=0;i<2;i++){const j=I.lg+i*5,w=i===near?.9:m==='hug'||m==='dangle'?.8:.35;let lf=0,len=0,yw=0;
   if(m==='tickle'){lf=.25+.2*Math.sin(t*20+i);yw=Math.sin(t*17+i)*.14;len=.22;}            // quick little wiggles
   else if(m==='swat'){const k=Math.max(0,Math.sin(t*8+i*1.7))**4;lf=.12+.65*k;len=.38*k;}    // up and a smack
   else if(m==='hug'){lf=.15+Math.sin(t*2+i)*.04;len=.3;}                                     // reached round and held
   else if(m==='dangle'){lf=.05+.22*(.5+.5*Math.sin(t*4.5+i*2));len=.3;yw=Math.sin(t*4+i)*.18;} // reaching after, limp
   else if(m==='bat'){lf=.2+.3*Math.max(0,Math.sin(t*9+i*Math.PI));len=.2;}                  // patting a toy
   A[j]+=(r[i]+yw)*w;A[j+1]+=lf*w;A[j+2]+=len*w;}}
 if(so?.squirm){A[I.rl]+=Math.sin(t*13)*.2*so.squirm;A[I.rl+1]+=Math.sin(t*13-.7)*.16*so.squirm;} // tickled and loving it: wriggling
 if(flail){A[I.rl]+=Math.sin(t*10)*.35*flail;A[I.rl+1]+=Math.sin(t*10-.8)*.3*flail;} // and squirms, rocking a little from side to side
 // -- joints: each one moves only so far from its pose, whatever the acting above adds up to, so no leg, head or body can swing right round
 for(const [k,r] of JOINTS)A[k]=Math.max(S[k]-r,Math.min(S[k]+r,A[k]));
 const thump=Math.max(0,Math.sin(t*1.15+id*1.3))**6*(c.held?0:1),lash=Math.sin(t*9)*.16*Math.max(re*(b===3||b===0?1:.2),c.held&&b===3?.8:0)+(b===4?Math.sin(t*3.2)*.1*(1-c.sleep):0)+(c.held?Math.sin(t*2.4)*.1:0);
 const sway=life[2]*(Math.sin(t*(1.5+id%3*.35)+id*1.7)*(1-.6*c.sleep)+(c.act==='tail'?Math.sin(au*Math.PI*5)*act*1.8:0)); // the tail tip only, and little: the tail keeps the cell it fills
 for(let i=2;i<5;i++){const j=I.tl+i*3,w=(i-1)/3,ux=A[I.tl+13]-A[I.tl+7],uz=A[I.tl+12]-A[I.tl+6],un=Math.hypot(ux,uz)||1,m=lash*w+sway*w*w*w;A[j]+=-ux/un*m;A[j+1]+=uz/un*m;A[j+2]+=thump*.22*w*w;}
 // -- the head never leaves the shoulders, whatever the springs and the acting did
 {const dx=A[hx]-A[0],dz=A[hx+1]-A[1],d=Math.hypot(dx,dz),m=.6*HS;if(d>m){A[hx]=A[0]+dx*m/d;A[hx+1]=A[1]+dz*m/d;}}
 // -- rebuild body, clothes, tail from the spine. In the hand the grip is drawn up a little and the rest sags from it by its weight.
 // Held over cats lying on the rug (c.bump: their cells' centres in its own frame, and how high their backs come), the part of it over them is raised onto them,
 // smoothly — a soft hump that slides along as it is carried — and the rest still hangs low.
 const bm=c.held&&c.bump,hump=(x,z)=>{let f=0;const P=bm.pts;for(let i=0;i<P.length;i+=2){const e=Math.max(Math.abs(x-P[i]),Math.abs(z-P[i+1]));if(e<.95){const s=Math.min(1,(.95-e)/.6);f=Math.max(f,s*s*(3-2*s));}}return f;};
 const L=c.L=spine(c,A),pinch=Math.max(0,-c.pr)*.3,yo=(x,z)=>{const d=Math.hypot(x-c.gx,z-c.gz),y=pinch*Math.exp(-d*d*4)-c.sag*Math.min(1,d/1.5)**1.5;return bm?y+Math.max(0,bm.h-y)*hump(x,z):y;};
 for(let i=0;i<NS;i++){c.py[i]=yo(c.px[i],c.pz[i]);c.hb[i]=bm?hump(c.px[i],c.pz[i]):0;} // and plumps up there, rounder, so the hump reads from above too
 A[hx+2]+=yo(A[hx],A[hx+1]);A[I.pr+2]+=yo(A[I.pr],A[I.pr+1])+pinch*.6;for(let i=1;i<5;i++)A[I.tl+i*3+2]+=yo(A[I.tl+i*3],A[I.tl+i*3+1]);c.capF=Math.min(.25*L,.24*c.wm);c.capB=Math.min(.45*L,.44*c.wm*c.fb);const ck=Math.min(1,Math.max(.5,L/1.6)); // clothes shrink along a short (loafed) body instead of swallowing it
 for(const m of c.skins){const P=m.par,pos=m.mesh.geometry.attributes.position,B=pos.array,k=P.length/3;for(let i=0;i<k;i++){sk(c,m.cells?P[i*3]*ck:P[i*3]*L,L,m.sn[i],m.cs[i],P[i*3+2],_o,m.neck);B[i*3]=_o[0];B[i*3+1]=_o[1];B[i*3+2]=_o[2];}
  if(m.body&&Math.abs(L-c.lastL)>.02){const uv=m.mesh.geometry.attributes.uv;for(let i=0;i<k;i++)uv.array[i*2]=P[i*3]*L/2;uv.needsUpdate=true;c.lastL=L;}
  if(m.body){ // the neck: the front ring of the body is carried up into the head, so there is always fur between head and shoulders
   const dx=A[hx]-c.px[0],dz=A[hx+1]-c.pz[0],f=Math.max(0,1-.15*HS/(Math.hypot(dx,dz)||1)),dy=A[hx+2]-c.py[0],top=A[hx+2]+c.hz*HS*(1-c.hsq*.3-c.sq*.25)+.08;
   for(let i=0;i<k;i++)if(!P[i*3]){B[i*3]=c.px[0]+(B[i*3]-c.px[0])*1.5+dx*f;B[i*3+1]=Math.max(c.fl+.002,Math.min(B[i*3+1]+dy,top));B[i*3+2]=c.pz[0]+(B[i*3+2]-c.pz[0])*1.5+dz*f;}} // as wide as the shoulders, hidden inside the head
  pos.needsUpdate=true;m.mesh.geometry.computeVertexNormals();m.mesh.geometry.computeBoundingSphere();}
 { // tail: a tube swept along its own curve, rooted in the rump
  const m=c.tail,P=m.par,pos=m.mesh.geometry.attributes.position,B=pos.array,k=P.length/3,e=NS-1,q=A,o=I.tl;if(A[I.tr]>.999){q[o]=c.px[e]-c.tx[e]*.12;q[o+1]=c.pz[e]-c.tz[e]*.12;q[o+2]=Math.max(.13,c.tr0*.9)*c.hm+c.py[e];}else{sk(c,A[I.tr]*L,L,Math.sin(A[I.tr+1]),Math.cos(A[I.tr+1]),-c.tr0*.7,_o);q[o]=_o[0];q[o+1]=_o[2];q[o+2]=Math.max(_o[1],c.fl+c.tr0*.7);}
  const C=(d,f)=>{const i=Math.min(3,f|0),u=f-i,g=n=>q[o+Math.max(0,Math.min(4,n))*3+d];return cr(g(i-1),g(i),g(i+1),g(i+2),u);};let nx=0,ny=1,nz=0;
  for(let r=0;r<TF;r++){const f=r/(TF-1)*4,f2=Math.min(4,f+.05),f1=Math.max(0,f-.05),w=r*9;_x.set(C(0,f2)-C(0,f1),C(2,f2)-C(2,f1),C(1,f2)-C(1,f1)).normalize();
   const dn=nx*_x.x+ny*_x.y+nz*_x.z;nx-=_x.x*dn;ny-=_x.y*dn;nz-=_x.z*dn;const nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;
   TR[w]=C(0,f);TR[w+1]=C(2,f);TR[w+2]=C(1,f);TR[w+3]=nx;TR[w+4]=ny;TR[w+5]=nz;TR[w+6]=ny*_x.z-nz*_x.y;TR[w+7]=nz*_x.x-nx*_x.z;TR[w+8]=nx*_x.y-ny*_x.x;}
  for(let i=0;i<k;i++){const f=P[i*3]*(TF-1),w=Math.min(TF-2,f|0)*9,u=f-w/9,rad=P[i*3+2]*(n.tw||1),cp=Math.cos(P[i*3+1])*rad,sp=Math.sin(P[i*3+1])*rad,G=d=>TR[w+d]+(TR[w+9+d]-TR[w+d])*u;
   B[i*3]=G(0)+cp*G(6)+sp*G(3);B[i*3+1]=Math.max(c.fl+.01,G(1)+cp*G(7)+sp*G(4));B[i*3+2]=G(2)+cp*G(8)+sp*G(5);}
  pos.needsUpdate=true;m.mesh.geometry.computeVertexNormals();m.mesh.geometry.computeBoundingSphere();}
 // -- legs grow out of the body surface
 c.legs.forEach((l,i)=>{const j=I.lg+i*5;sk(c,l.cl!=null?l.cl*ck:l.u*L,L,Math.sin(A[j+4]),Math.cos(A[j+4]),-.03,_o);const y=Math.max(c.fl+.1,_o[1]),yaw=A[j],lf=A[j+1],ro=A[j+3],cl=Math.cos(lf);
  _x.set(Math.cos(yaw)*cl,Math.sin(lf),Math.sin(yaw)*cl);_v.set(-Math.cos(yaw)*Math.sin(lf),cl,-Math.sin(yaw)*Math.sin(lf));_z.crossVectors(_x,_v);
  _y.copy(_v).multiplyScalar(Math.cos(ro)).addScaledVector(_z,Math.sin(ro));_z.multiplyScalar(Math.cos(ro)).addScaledVector(_v,-Math.sin(ro));
  l.o.matrix.makeBasis(_x.multiplyScalar(A[j+2]*(1+.1*c.puff)),_y.multiplyScalar(n.lw||1),_z.multiplyScalar(n.lw||1)).setPosition(_o[0],y,_o[2]);l.tipx=_o[0]+_x.x*.36;l.tipy=y+_x.y*.36;l.tipz=_o[2]+_x.z*.36;});
 // -- head
 {const yaw=A[hx+3],pt=A[hx+4],ro=A[hx+5],sy=Math.sin(yaw),cy=Math.cos(yaw),sq=c.hsq*.3+c.sq*.25;
  _z.set(sy*Math.cos(pt),Math.sin(pt),-cy*Math.cos(pt));_v.set(-sy*Math.sin(pt),Math.cos(pt),cy*Math.sin(pt));_x.set(cy,0,sy);
  _y.copy(_v).multiplyScalar(Math.cos(ro)).addScaledVector(_x,-Math.sin(ro));_x.multiplyScalar(Math.cos(ro)).addScaledVector(_v,Math.sin(ro));
  c.head.matrix.makeBasis(_x.multiplyScalar(HS*(1+sq*.5)),_y.multiplyScalar(HS*(1-sq)),_z.multiplyScalar(-HS*(1+sq*.5))).setPosition(A[hx],A[hx+2]+c.hz*HS*(1-sq)+id*.006,A[hx+1]);
  const back=Math.max(re,sh,c.startle*(b===2?1:.5),c.held&&b!==1&&b!==4&&b!==5?.6:0),tw=Math.max(0,Math.sin(t*.7+id*2))**20*.25,fl=c.act==='ear'?Math.sin(au*Math.PI*2)**2*act*.5:c.shiv*.2; // a flick, twice
  c.ears.forEach((e,i)=>{const s=i?1:-1,f=fl*(i===c.actSide||c.shiv||b===4?1:.25);if(b===2)e.rotation.set(0,s*(back*.3+tw*(1-i)+f*.8),0);else e.rotation.set(-back*.55-f*.5,0,s*(-back*.5+tw*(i===id%2?1:0)+f-(1-c.sleep)*.04));});
  if(c.whisk){const w=c.act==='whisk'?Math.sin(au*Math.PI*6)*act:0;c.whisk.scale.set(1+.09*w,1+.06*w,1);}}
 // -- plaything: hugged while napping, fiddled with when awake, carried along when lifted: it lives in the cat's own frame, so it goes wherever the body goes. It rests on whatever is under it (fur, clothes
 //    or the floor), so it rides the breath, the squash and the puff instead of sinking into them. The yarn used to spin round the floor point under
 //    it (its origin) by t×rate: it swung down through her, and any change in how awake she was made that angle leap — the shaking.
 {const p=c.prop,kind=c.look.prop,a=1-c.sleep;c.prPh=(c.prPh||0)+dt*1.6*a; // summed, not t×rate, so waking up cannot make it jump
  let x=A[I.pr],z=A[I.pr+1],y=A[I.pr+2],r=-A[I.pr+3],bob=0;
  if(kind==='yarn'){const d=Math.sin(c.prPh)*.07;x+=Math.cos(r)*d;z-=Math.sin(r)*d;r+=d*5;} // batted to and fro, turning under the paw (the loose end stays on the ground)
  else if(kind==='feather'){ // a wand held by its handle in both front paws: it goes where they go and turns as they swing (legs above), the plume trailing them a little
   const P0=c.legs[0],P1=c.legs[1],g=.22*(n.ps||1);r-=(Math.sin(c.prPh)*.2+Math.sin(c.prPh-.7)*.15)*a; // (a leg's yaw +δ is the wand's turn −δ)
   x=(P0.tipx+P1.tipx)/2+Math.cos(r)*g;z=(P0.tipz+P1.tipz)/2-Math.sin(r)*g;y=Math.max(y,(P0.tipy+P1.tipy)/2-.06);bob=Math.max(0,Math.sin(c.prPh-.7))*.03*a;}
  else if(kind==='book'){r+=Math.sin(t*.6)*.05;}else if(kind==='palette'){r+=Math.sin(t*2.6)*.07*a;}else bob=.01*br; // the brush working to and fro
  y=Math.max(y,rest(c,x,z,r));p.position.set(x,y+bob,z);p.rotation.set(0,r,0);}
 // -- face
 {const L_=c.look,f={open:L_.open,px:0,py:0,pupil:1,shut:'sleep',mouth:L_.mouth,brow:L_.worry?1:L_.brow||0,tear:0,blush:0};
  f.px=Math.round(rgt*4)/4;f.py=Math.round(up*4)/4;
  if(c.sleep>.6)f.open=0;else if(c.sleep>.3)f.open=Math.min(f.open,.45);
  const bl=t-c.blinkAt;if(bl>0&&bl<.3&&f.open>.1)f.open=bl>.08&&bl<.2?0:Math.min(f.open,.45); // open → half → shut → half
  if(yawn>.15){f.open=0;f.shut='tight';f.mouth='yawn';}
  if(c.startle>.35){f.open=1.2;f.pupil=.6;f.mouth='o';}
  if(c.held){if(b===0){f.open=1.15;f.mouth='o';}else if(b===1){f.open=.3;f.mouth='flat';}else if(b===2){f.open=1.2;f.pupil=.7;f.tear=1;f.mouth='wavy';}else if(b===3){f.open=.36;f.brow=2;f.mouth='flat';}else if(b===5){f.open=0;f.mouth='wavy';}else{f.open=0;f.shut='happy';f.mouth='grin';}} // 민트 sleeps on in the hand, mumbling
  const fk=so?.face||(c.hover&&c.hoverFond?'content':c.over?.hoverFond?'happy':null); // with a neighbour (social.js), or held over a friend
  if(fk==='grin'){f.open=1;f.mouth='grin';f.brow=0;}else if(fk==='happy'){f.open=0;f.shut='happy';f.mouth='grin';f.blush=1;}else if(fk==='content'){f.open=0;f.shut='happy';f.mouth='w';f.blush=1;}
  else if(fk==='sulk'){f.open=.35;f.brow=1;f.mouth='frown';f.tear=b===2?1:0;}else if(fk==='sad'){f.open=1;f.pupil=.8;f.brow=1;f.mouth='wavy';f.tear=1;}else if(fk==='angry'){f.open=1;f.brow=2;f.mouth=Math.sin(t*14)>0?'hiss':'o';}
  else if(fk==='oops'){f.open=1.15;f.brow=1;f.mouth='o';}else if(fk==='watch'){f.open=Math.max(f.open,1);f.pupil=.9;}
  if(ov&&!c.over.hoverFond){f.open=b===1||b===5?.3:1.15;f.pupil=.75;f.mouth=b===4?'grin':b===2?'wavy':'o';f.tear=b===2?1:0;f.brow=b===3?0:1;}
  if(re||sh){if(b===0){f.open=1;f.brow=2;f.mouth=Math.sin(t*22)>0?'hiss':'o';}else if(b===1){f.open=.3;f.brow=2;f.mouth='frown';}else if(b===2){f.open=1.2;f.pupil=.7;f.tear=1;f.brow=1;f.mouth='wavy';}
   else if(b===3){f.open=.34;f.brow=2;f.mouth=sh?'hiss':'flat';}else if(b===5){f.open=.3;f.brow=1;f.mouth='wavy';}else{f.open=1;f.mouth='grin';f.brow=0;}}
  const key=`${f.open}|${f.px}|${f.py}|${f.pupil}|${f.shut}|${f.mouth}|${f.brow}|${f.tear}|${f.blush}`;if(key!==c.fkey){c.fkey=key;drawFace(c,f);}c.face=f;}
 // -- emote: Zz while asleep, otherwise whatever was last said
 {const want=t<(c.emoUntil??0)?c.emo:c.sleep>.85&&!c.held?'zzz':'';if(want!==c.emoShown){c.emoShown=want;if(want){drawEmote(c.ectx,want);c.emote.material.map.needsUpdate=true;}}
  c.emote.visible=!!want;if(want){c.model.localToWorld(_v.set(A[hx],0,A[hx+1]));c.root.worldToLocal(_v);const z=want==='zzz'||want==='heart',k=(t*.45+id*.3)%1; /* Zz and hearts float up and fade, over and over */c.emote.position.set(_v.x+.42+(z?k*.12:0),1.3+(z?k*.25:Math.abs(Math.sin(t*9))*.06),_v.z-.42-(z?k*.2:0));
   c.emote.scale.setScalar(z?.5+k*.12:.5);c.emote.material.opacity=z?Math.sin(k*Math.PI)**.5:1;}}
}
