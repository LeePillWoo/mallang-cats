// The second models' faces (look.lux), drawn flat into the same canvas as cats.js drawFace() and from the same mood f = {open,px,py,pupil,shut,mouth,brow,tear,blush}.
// Lines swell and thin like a brush, the two eyes keep apart, irises are lit from below, and each cat keeps its own eye: almond, half-lidded or a dot.
// look: iris, sz (size), w, h, tilt, open, mouth, ms (mouth size), dot, brow, bs, worry, fang, blush — as before — and irisD/irisL (its dark and light), ink (the line's colour), mk ([x,y] stretch of the mouth)
import * as T from 'three';
const D=Math.PI/180,FW=384,TAU=Math.PI*2,mix=(a,b,k)=>'#'+new T.Color(a).lerp(new T.Color(b),k).getHexString();
function brush(g,pts,w,a=0,b=0,col='#5b2b3a',e=2.4){const n=pts.length-1;g.fillStyle=col;g.beginPath();const S=[1,-1].map(k=>pts.map((p,i)=>{const q=pts[Math.max(0,i-1)],r=pts[Math.min(n,i+1)],dx=r[0]-q[0],dy=r[1]-q[1],l=Math.hypot(dx,dy)||1,u=i/n,h=w/2*Math.min(1,a+(1-a)*Math.min(1,u*3.2))*Math.min(1,b+(1-b)*Math.min(1,(1-u)*e));return[p[0]-dy/l*h*k,p[1]+dx/l*h*k];}));
 S[0].concat(S[1].reverse()).forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fill();}
const arc=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(-1+2*i/n)),path=(g,P)=>{g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));};
const tear=(g,x,y,a,b)=>{g.fillStyle='#7cc4f2';g.beginPath();g.ellipse(x,y,a,b,0,0,TAU);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x-a*.3,y+b*.25,a*.28,0,TAU);g.fill();};
function almond(g,f,L,side,w,h,P,ink){const o=Math.min(1,f.open),k=f.open>1?1.07:1,W=w*k,H=h*k,top=H*(2*o-1),
  // u: -1 at the nose, 1 at the outer corner. The upper lid peaks a little inside the middle, the lower one is flatter
  up=u=>Math.min(top+H*(o<.7?.30:.12)*(1-u*u)-(o<.7?H*.16*u:0),H*(1-Math.abs(u)**2.1)**.70*(1-.16*u)),lo=u=>-H*.80*(1-Math.abs(u)**2.2)**.70*(1+.12*u),
  U=arc(24,u=>P(side*u*W,Math.max(up(u),lo(u)+H*.06))),B=arc(24,u=>P(side*u*W,lo(u)));
 g.save();path(g,U.concat([...B].reverse()));g.closePath();g.fillStyle=L.white||'#fffaf0';g.fill();g.clip();
 const r=H*.93,[x,y]=P(f.px*W*.16-side*W*.05,f.py*H*.10-(1-o)*H*.30),dk=L.irisD||mix(L.iris,'#3a1420',.55),lt=L.irisL||mix(L.iris,'#fff2a0',.55),G=g.createLinearGradient(x,y+r,x,y-r);G.addColorStop(0,dk);G.addColorStop(.45,L.iris);G.addColorStop(1,lt);
 g.fillStyle=mix(dk,'#2b1a22',.25);g.beginPath();g.ellipse(x,y,r*.92,r,0,0,TAU);g.fill();g.fillStyle=G;g.beginPath();g.ellipse(x,y,r*.82,r*.90,0,0,TAU);g.fill();
 g.fillStyle='#2b1a22';g.beginPath();g.ellipse(x,y+r*.04,r*.46*f.pupil,r*.62*f.pupil**.6,0,0,TAU);g.fill();
 {const [a,b]=P(0,Math.min(top,H)+H*.02);g.fillStyle='rgba(70,30,40,.20)';g.beginPath();g.ellipse(a,b,W*1.2,H*.42,side*L.tilt*D,0,TAU);g.fill();} // the lid's shadow
 const hy=Math.min(y+r*.38,P(0,top)[1]-r*.24);g.fillStyle='#fff';g.beginPath();g.arc(x-r*.32,hy,r*(o<.7?.21:.27),0,TAU);g.fill();g.beginPath();g.arc(x+r*.34,y-r*.40,r*.13,0,TAU);g.fill();g.restore();
 const Q=U.slice(1),e=o<.7?[[1.10,-.02],[1.34,-.06]]:[[1.12,.20],[1.30,.46]];Q.push(...e.map(v=>P(side*W*v[0],Math.min(H*v[1],top+H*v[1]+(o<.7?0:9)))));brush(g,Q,o<.7?.040:.046,.25,.05,ink,6); // the lash line, thickest over the middle, drawn out at the corner
 if(o<.7&&L.open<.7)brush(g,arc(12,u=>P(side*u*W*.86,Math.max(top,-H*.4)+H*(.52-.20*u*u))),.013,0,0,mix(ink,L.lid||'#c98a70',.35)); // the crease of a heavy lid
 brush(g,B.slice(2),.016,0,.8,mix(ink,'#c08070',.25));
 if(f.tear)tear(g,side*W*.55,-H*1.15,W*.2,H*.28);}
function dot(g,f,L,side,R,ink){const r=R*(f.open>1?1.18:1),o=Math.min(1,f.open),x=f.px*r*.22,y=f.py*r*.18,top=y+r*L.h*(2*o-1),dk=L.dk||'#3b2040';g.save();g.beginPath();g.rect(-9,-9,18,9+top);g.clip();
 g.fillStyle=dk;g.beginPath();g.ellipse(x,y,r*L.w,r*L.h,0,0,TAU);g.fill();g.save();g.clip();const G=g.createLinearGradient(0,y,0,y-r*L.h);G.addColorStop(0,dk);G.addColorStop(1,mix(L.iris,'#ffffff',.25));g.fillStyle=G;g.beginPath();g.ellipse(x,y-r*.62,r*.78,r*.66,0,0,TAU);g.fill();g.restore();
 g.fillStyle='#fff';g.beginPath();g.arc(x-r*.30,y+r*.40,r*.32*f.pupil**-.4,0,TAU);g.fill();g.beginPath();g.arc(x+r*.34,y-r*.36,r*.14,0,TAU);g.fill();g.restore();
 if(o<1)brush(g,[[-r*1.3,top-r*.05],[0,top+r*.08],[r*1.3,top-r*.05]],.026,.4,.4,ink);
 if(f.tear)tear(g,x+side*r*1.15,y-r*1.5,r*.42,r*.6);}
function mouth(g,c,f,L,ink){const s=c.er*(L.ms||1.05),m=f.mouth,open=f.open>.6;let k=L.mk||[1,1];g.scale(k[0],k[1]);
 const line=(P,w=.021,a=.5,b=.5)=>brush(g,P,w,a,b,ink),stroke=(w=.014)=>{g.lineWidth=w;g.strokeStyle=ink;g.stroke();};
 // a mouth held open: its outline as a function, the tongue lying in it, little fangs
 const hole=(shape,ty,tr,fang)=>{g.beginPath();shape();g.save();g.fillStyle='#8e3238';g.fill();g.clip();g.fillStyle='#f58f92';g.beginPath();g.ellipse(0,ty,tr[0],tr[1],0,0,TAU);g.fill();if(fang)for(const q of fang){g.fillStyle='#fff';g.beginPath();g.moveTo(q-s*.24,s*.2);g.lineTo(q+s*.24,s*.2);g.lineTo(q,-s*.74);g.fill();}g.restore();g.beginPath();shape();stroke();};
 const lip=(l=1,r=1,hook=0)=>arc(24,u=>{const a=Math.abs(u);return[u*s*1.45*(u<0?l:r),s*(.02-.33*Math.sin(Math.PI*Math.min(1,a*.84))+.26*a**4+(u>0?hook*u**2.2:0))];});
 if(m==='w'||m==='chat'){if(m==='chat'&&open)hole(()=>{g.moveTo(-s*.80,-s*.29);g.quadraticCurveTo(0,s*.02,s*.80,-s*.29);g.bezierCurveTo(s*.70,-s*1.12,-s*.70,-s*1.12,-s*.80,-s*.29);},-s*.98,[s*.52,s*.34]);
  line(lip());if(L.fang){g.fillStyle='#fff';g.beginPath();g.moveTo(s*.46,-s*.27);g.lineTo(s*.86,-s*.27);g.lineTo(s*.66,-s*.68);g.closePath();g.fill();stroke(.009);}}
 else if(m==='smirk')line(lip(.62,1.35,.62),.023,.5,.3);
 else if(m==='wavy')line(arc(20,u=>[u*s*.85,s*.20*Math.sin(u*TAU*.75)-s*.1]));
 else if(m==='peak')line(arc(16,u=>[u*s*.52,s*(.10-.40*Math.abs(u)**1.4)]),.024,.4,.4);
 else if(m==='flat')line(arc(8,u=>[u*s*.7,-s*.08*u*u]));
 else if(m==='frown')line(arc(16,u=>[u*s*.85,s*(.10-.38*u*u)]));
 else if(m==='o')hole(()=>g.ellipse(0,-s*.30,s*.42,s*.44,0,0,TAU),-s*.62,[s*.28,s*.20]);
 else if(m==='grin'){hole(()=>{g.moveTo(-s*1.22,-s*.02);g.quadraticCurveTo(-s*.55,-s*.34,0,-s*.10);g.quadraticCurveTo(s*.55,-s*.34,s*1.22,-s*.02);g.bezierCurveTo(s*1.05,-s*1.62,-s*1.05,-s*1.62,-s*1.22,-s*.02);},-s*1.12,[s*.62,s*.42],[-s*.72]);line(arc(24,u=>[u*s*1.42,s*(-.10-.20*Math.sin(Math.PI*Math.min(1,Math.abs(u)))+.26*u**4)]));}
 else{const y=m==='yawn';hole(()=>g.ellipse(0,-s*(y?.62:.45),s*(y?.92:1.1),s*(y?.98:.72),0,0,TAU),-s*(y?1.25:.92),[s*.55,s*.36],[-s*.5,s*.5]);}}
export function drawFace2(c,f){const g=c.fctx,L=c.look,R=c.er*(L.sz||1.1),ink=L.ink||'#5b2b3a',w=R*L.w,h=R*L.h;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,FW,FW);g.lineCap=g.lineJoin='round';
 const at=a=>g.setTransform(a[2]*2*FW,-a[3]*2*FW,a[4]*2*FW,-a[5]*2*FW,(a[0]-.25)*2*FW,(.75-a[1])*2*FW);
 for(const side of [-1,1]){at(side<0?c.fa.eyeL:c.fa.eyeR);const t=side*L.tilt*D,ca=Math.cos(t),sa=Math.sin(t),P=(x,y)=>[x*ca-y*sa,x*sa+y*ca],W=L.dot?R*1.9:w,H=L.dot?R*1.7:Math.max(h,w*.8);
  if(f.blush||L.blush){g.fillStyle='rgba(244,130,130,.42)';g.beginPath();g.ellipse(side*W*.55,-H*1.35,W*.7,H*.32,0,0,TAU);g.fill();}
  if(f.open<.12){const s=f.shut;
   if(s==='tight')brush(g,[[-W*.8,H*.42],[W*.1,H*.12],[W*.5,0],[W*.1,-H*.12],[-W*.8,-H*.42]].map(p=>[p[0]*-side,p[1]]),.034,.3,.3,ink);
   else{const q=s==='happy'?1:-1,A=arc(16,u=>[u*W*.92,q*H*(.36*(1-u*u)-.12)]);brush(g,side>0?A:A.reverse(),.034,.3,.3,ink);if(q<0&&!L.dot)for(const [u,l] of [[.62,.20],[.92,.24]]){const x=side*u*W*.92,y=-H*(.36*(1-u*u)-.12);brush(g,[[x,y],[x+side*W*l*.6,y-H*l*.5],[x+side*W*l*1.1,y-H*l*.75]],.018,1,0,ink);}}
  }else if(L.dot)dot(g,f,L,side,R,ink);else almond(g,f,L,side,w,h,P,ink);
  // brows: 0 plain, 1 worried (inner end up), 2 cross (inner end down), 3 one raised
  const b=f.brow,k=L.bs?1+(L.bs-1)*.45:1,W2=(L.dot?R*1.15:w)*k,y=(L.dot?R*1.25:h*(L.open<.7?1.05:1.42))+R*(L.by??.16)+(side>0&&(b===3||b===0&&!L.dot&&L.open>.7)?R*(b===3?.34:.20):0),i=b===1?.30:b===2?-.30:L.open<.7&&b!==3?.10:-.10,o=b===1?-.16:b===2?.16:L.open<.7&&b!==3?-.20:-.06;
  brush(g,Array.from({length:11},(_,j)=>{const u=j/10;return[side*W2*(-.42+u),y+R*k*(i*(1-u)+o*u)+R*.28*Math.sin(Math.PI*u)];}),L.dot?.036:.032,.35,0,L.browc||ink);}
 at(c.fa.mouth);mouth(g,c,f,L,ink);c.ftex.needsUpdate=true;}
