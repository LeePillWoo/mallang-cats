// Cats lying side by side on the rug get along — or don't. A few rules make all of it:
//  1. neighbours: two placed cats whose cells share an edge, and where they touch (the shared edge nearest each one's head);
//  2. how the pair gets on (rel: up = friends, down = quarrelling), remembered for this rug and changed by what happens between them;
//  3. now and then one episode between one pair: a tickle (liked → hearts, then a hug or passing a toy; not liked → a sulk or a scrap),
//     a hug, or a toy rolled back and forth — the cats round them watch, or yawn and nod off;
//  4. lifting one: a friend left behind reaches after it, paws dangling, and it reaches back; a quarrel flares up;
//     holding one over another (the old "don't lie on me") goes through the same relation.
// Each cat only ever gets c.soc = {look, paw, mode, face, squirm}: where to look, where its front paws go and how (tickle, swat, hug, dangle, bat),
// which face, how much it squirms. cats.js draws those; say()/doze() give the emotes and the naps.
import * as T from 'three';
import {say,doze} from './cats.js';
import {sound} from './sound.js';

// by manner (b: 0 살구 chatty, 1 모카 sleepy, 2 후추 timid, 3 밤 dry, 4 토리 playful, 5 민트 dreamy)
const START=[.9,.25,.3,.35,1,.3],   // how likely it is to start something
 LIKE=[.65,.55,.45,.3,.75,.7],       // how likely it is to enjoy being tickled
 SWAT=[.7,.2,.05,.8,.6,.15],         // not enjoying it: hits back (else sulks)
 NOD=[.1,.8,.25,.5,.05,.85];         // watching two others play: yawns and nods off (else looks on)
const TOY={yarn:'털실공',feather:'깃털',doll:'토끼 인형'},GAP=[7,15]; // toys that are passed; seconds between episodes
const jong=n=>(n.charCodeAt(n.length-1)-0xAC00)%28>0,ga=n=>n+(jong(n)?'이':'가'),ul=n=>n+(jong(n)?'을':'를'),wa=n=>n+(jong(n)?'과':'와'),eun=n=>n+(jong(n)?'은':'는');
const toyOf=c=>!c.propOff&&TOY[c.look.prop]; // (a cat turned over onto its tummy has put its toy away)
const key=(a,b)=>a.id<b.id?a.id+'-'+b.id:b.id+'-'+a.id,_v=new T.Vector3();
let auto=true,rel=new Map(),ep=null,nextAt=0,sig='',pairs=[],miss=[],scene=null,origin={x:0,z:0},say_=()=>{};
const relOf=(a,b)=>rel.get(key(a,b))||0,bump=(a,b,d)=>rel.set(key(a,b),Math.max(-2,Math.min(2,relOf(a,b)+d)));
const head=(c,out=new T.Vector3())=>c.model.localToWorld(out.set(c.A[10],0,c.A[11]));
// (a toy out between two cats lives in the scene, not in either cat: a new or restarted rug mid-pass must take it away, or it lies on the floor for good)
export function reset(t,{scene:s,status}){ep?.ball?.removeFromParent();rel=new Map();ep=null;miss=[];sig='';nextAt=t+5+Math.random()*4;scene=s;say_=status;}

// Placed cats sharing an edge, each pair once, with where they touch: the shared edges' middles, on the rug.
function neighbours(cats){const placed=cats.filter(c=>c.placed&&!c.cushion&&!c.fly),s=placed.map(c=>c.id+':'+c.gx+','+c.gz+':'+c.cells.join(';')).join('|');if(s===sig)return pairs;sig=s;pairs=[];
 for(let i=0;i<placed.length;i++)for(let j=i+1;j<placed.length;j++){const a=placed[i],b=placed[j],at=new Set(b.cells.map(([x,z])=>(b.gx+x)+','+(b.gz+z))),edges=[];
  for(const [x,z] of a.cells)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(at.has((a.gx+x+dx)+','+(a.gz+z+dz)))edges.push(new T.Vector3(origin.x+a.gx+x+.5+dx*.5,.15,origin.z+a.gz+z+.5+dz*.5));
  if(edges.length)pairs.push({a,b,edges});}
 return pairs;}
// where c reaches to touch its neighbour: the shared edge nearest its head
const touch=(p,c)=>{head(c,_v);let best=p.edges[0],d=1e9;for(const e of p.edges){const k=e.distanceToSquared(_v);if(k<d){d=k;best=e;}}return best;};
const pick=w=>{let s=w.reduce((a,v)=>a+v[0],0)*Math.random();for(const v of w)if((s-=v[0])<=0)return v[1];return w.at(-1)?.[1];};

// One episode: a timeline of beats, each giving each of its two cats what to do. Spectators are the other cats touching either of them.
function begin(t,p,kind,a,b){const toy=kind==='pass'?(toyOf(a)?a:b):null,o=toy===a?b:a;ep={t0:t,kind,a,b,p,toy:toy||null,mate:toy?o:null,seen:new Map(),said:new Set()};
 a.alert=Math.max(a.alert,t+8);b.alert=Math.max(b.alert,t+8); // whoever was napping is woken by it
 if(kind!=='tickle')bump(a,b,1); // hugging, or playing catch: friends from here on
 if(kind==='tickle')say_(`${ga(a.name)} ${ul(b.name)} 간질간질.`);else if(kind==='hug')say_(`${wa(a.name)} ${ga(b.name)} 꼭 껴안았어요.`);
 else if(kind==='pass')say_(`${ga(toy.name)} ${ul(TOY[toy.look.prop])} ${ep.mate.name}에게 굴려요.`);}
function end(t){if(ep?.ball){ep.ball.removeFromParent();ep.toy.prop.visible=true;}ep=null;nextAt=t+GAP[0]+Math.random()*(GAP[1]-GAP[0]);}
const once=(k,f)=>{if(!ep.said.has(k)){ep.said.add(k);f();}};

function tickle(t,e,S){const {a,b,p}=ep;
 if(e<1.5){S(a,{look:head(b),paw:touch(p,a),mode:'tickle',face:'grin'});S(b,{look:head(a),face:e>.5?'oops':null,squirm:e>.5?.4:0});return true;}
 if(ep.like==null){const f=ep.force;ep.like=f?f==='like':Math.random()<LIKE[b.b]+relOf(a,b)*.15-(b.sleep>.5?.2:0);ep.swat=f?f==='swat':!ep.like&&Math.random()<SWAT[b.b];
  if(ep.like){bump(a,b,1);say(b,'heart',2.4);sound('happy',b.id);say_(`${ga(b.name)} 좋아해요! 둘이 하트 뿅뿅.`);}
  else if(ep.swat){bump(a,b,-1);say(b,'anger',2.4);sound('dislike',b.id);say_(`${ga(b.name)} 냥펀치! 둘이 투닥투닥.`);}
  else{bump(a,b,-.5);say(b,b.b===2?'tear':'sweat',2.4);sound('dislike',b.id);say_(`${ga(b.name)} 시무룩… ${ga(a.name)} 머쓱해요.`);}}
 if(ep.like){if(e<4.2){S(b,{look:head(a),face:'happy',squirm:1});S(a,{look:head(b),paw:e<2.4?touch(p,a):null,mode:'tickle',face:e>2?'happy':'grin'});if(e>2)once('h',()=>{say(a,'heart',2.2);sound('happy',a.id);});return true;}
  // liked: then a hug, or a toy passed between them if either has one
  const next=(toyOf(a)||toyOf(b))&&Math.random()<.7?'pass':'hug';const {a:A,b:B}=ep;end(t);begin(t,p,next,A,B);return true;}
 if(ep.swat){if(e<5){S(b,{look:head(a),paw:touch(p,b),mode:'swat',face:'angry'});S(a,{look:head(b),paw:e>2?touch(p,a):null,mode:'swat',face:e>2?'angry':'oops'});if(e>2)once('a',()=>{say(a,'anger',2.6);sound('dislike',a.id);});return true;}return false;}
 if(e<4.5){const hb=head(b);S(b,{look:hb.clone().multiplyScalar(2).sub(head(a)),face:'sulk'});S(a,{look:head(b),face:'oops'});if(e>1.9)once('s',()=>say(a,'sweat',1.6));return true;} // the sulker looks the other way
 return false;}
function hug(t,e,S){const {a,b,p}=ep;if(e<4.5){S(a,{look:head(b),paw:touch(p,a),mode:'hug',face:'content'});S(b,{look:head(a),paw:touch(p,b),mode:'hug',face:'content'});
  if(e>1)once('h',()=>{say(a,'heart',2.4);say(b,'heart',2.4);sound('happy',b.id);});return true;}return false;}
// A toy goes from its owner to the friend and back, twice: rolled (yarn) or tossed (the others), held a moment and batted at in between.
function pass(t,e,S){const {toy,mate}=ep,legs=[[toy,mate],[mate,toy],[toy,mate],[mate,toy]],L=1.7,n=Math.max(0,Math.floor(e/L)),u=Math.max(0,e%L); // (a frame can be stamped a touch before the pass began)
 if(n>=legs.length)return false;
 if(!ep.ball){ep.ball=toy.prop.clone(true);scene.add(ep.ball);toy.prop.visible=false;ep.at=new T.Vector3();toy.prop.getWorldPosition(ep.at);ep.ball.quaternion.copy(toy.prop.getWorldQuaternion(new T.Quaternion()));ep.ball.scale.copy(toy.prop.getWorldScale(new T.Vector3()));}
 const [from,to]=legs[n],A=paws(from),B=n===legs.length-1?toy.prop.getWorldPosition(new T.Vector3()):paws(to),k=Math.min(1,u/.7),s=k*k*(3-2*k),ball=ep.ball,prev=ball.position.clone();
 if(u<.7){ball.position.lerpVectors(A,B,s);if(toy.look.prop==='yarn'){const d=prev.distanceTo(ball.position),ax=_v.subVectors(ball.position,prev).cross(new T.Vector3(0,-1,0)).normalize();if(d>1e-5&&ax.lengthSq()>.5)ball.rotateOnWorldAxis(ax,d/.18);}else{ball.position.y+=Math.sin(Math.PI*k)*.45;ball.rotateY(.12);}}
 else{ball.position.copy(B);ball.position.y+=Math.max(0,Math.sin((u-.7)*9))*.06;} // held, batted at
 for(const c of [toy,mate])S(c,{look:ball.position.clone(),paw:c===to&&u>.5||c===from&&u<.25?ball.position.clone():null,mode:'bat',face:'grin'});
 if(n===legs.length-1&&u>1.5){once('h',()=>{say(mate,'heart',2);say(toy,'note',2);sound('happy',mate.id);});}
 return true;}
// between a cat's two front paws, just above them
function paws(c){const l=c.legs;_v.set((l[0].tipx+l[1].tipx)/2,(l[0].tipy+l[1].tipy)/2+.08,(l[0].tipz+l[1].tipz)/2);return c.model.localToWorld(_v.clone());}

// Every frame. drag: the cat in the hand (if any). Sets c.soc for everybody.
export function update(cats,t,drag,o){origin=o;for(const c of cats)c.soc=null;const S=(c,v)=>{c.soc=v;};
 const ps=neighbours(cats);
 // someone just lifted away from a friend, or from a quarrel: they reach for each other / have at each other until it is set down or a few seconds pass
 miss=miss.filter(m=>t<m.until&&m.x.held&&!m.x.placed&&!m.n.held&&m.x.over!==m.n); // (brought back over it: together again, cats.hover takes over)
 for(const m of miss){const x=m.x,n=m.n,f=m.fond;S(n,{look:head(x),paw:head(x),mode:f?'dangle':'swat',face:f?'sad':'angry'});if(!x.soc)S(x,{look:head(n),paw:head(n),mode:f?'dangle':'swat',face:f?'sad':'angry'});}
 if(ep){const {a,b}=ep,ok=a.placed&&b.placed&&!a.held&&!b.held&&ps.some(p=>p.a===a&&p.b===b||p.a===b&&p.b===a),e=t-ep.t0;
  if(!ok||!(ep.kind==='tickle'?tickle:ep.kind==='hug'?hug:pass)(t,e,S))end(t);
  else{ // the others touching either of them look on, or yawn and nod off
   const c0=ep.p.edges[0];for(const p of ps)for(const [x,y] of [[p.a,p.b],[p.b,p.a]]){if(x===a||x===b||y!==a&&y!==b||x.soc)continue;
    if(!ep.seen.has(x)){const nod=Math.random()<NOD[x.b];ep.seen.set(x,nod);if(nod){setTimeout(()=>{if(x.placed&&!x.held){doze(x);say_(`${eun(x.name)} 구경하다 꾸벅꾸벅.`);}},1200+Math.random()*800);}}
    if(!ep.seen.get(x))S(x,{look:c0,face:'watch'});}}}
 else if(auto&&t>nextAt&&!drag&&ps.length){ // start one: who starts it by manner, how by how the two get on
  const p=pick(ps.flatMap(p=>[[START[p.a.b]*(p.a.sleep>.6?.2:1),[p,p.a,p.b]],[START[p.b.b]*(p.b.sleep>.6?.2:1),[p,p.b,p.a]]]));
  if(p){const [q,a,b]=p,r=relOf(a,b),toy=toyOf(a)||toyOf(b);begin(t,q,r>=.5?pick([[1,'tickle'],[1.2,'hug'],[toy?1.5:0,'pass']]):'tickle',a,b);}}
}
// Picked up off the rug (called once it is in the hand): every neighbour it was touching reacts by how they got on (just hugged counts as friends).
export function lifted(x,t){let hugged=null,fought=null,said=false; // (pairs as of the last frame, when it still lay there)
 if(ep&&(ep.a===x||ep.b===x)){const o=ep.a===x?ep.b:ep.a;if(ep.kind!=='tickle'||ep.like)hugged=o;else if(ep.swat)fought=o;end(t);}
 for(const p of pairs){const n=p.a===x?p.b:p.b===x?p.a:null;if(!n)continue;const r=relOf(x,n),fond=n===hugged||r>=.8&&n!==fought,cross=n===fought||r<=-.8;
  if(!fond&&!cross)continue;miss.push({x,n,fond,until:t+3.5});say(n,fond?'tear':'anger',2.4);if(!said){said=true;say(x,fond?'tear':'anger',2.4);}if(!fond)sound('dislike',n.id);
  say_(fond?`${ga(n.name)} ${ul(x.name)} 아쉬워해요.`:`${ga(n.name)} ${x.name}에게 아직 화가 나 있어요!`);}}
// One held over another (cats.hover/shove): friends take it in good part; anyone else minds, and minds a little more of the one who did it.
export const friends=(a,b)=>relOf(a,b)>=.8;
// a rug where a cat asks to lie by another, or well away from it (wishes.js): it feels that way from the start
export const feel=bump;
export const rest=t=>{nextAt=Math.max(nextAt,t);}; // nothing new starts before t
export const minded=(a,b,d)=>bump(a,b,-d);
// QA (test.cjs, filming): start one now between two neighbours; for a tickle, force how it is taken ('like' | 'sulk' | 'swat').
export function play(kind,a,b,t,force){const p=pairs.find(p=>p.a===a&&p.b===b||p.a===b&&p.b===a);if(!p||kind==='pass'&&!toyOf(a)&&!toyOf(b))return false;if(ep)end(t);begin(t,p,kind,a,b);ep.force=force;return true;}
export const quiet=on=>{auto=!on;},pairsNow=()=>pairs.map(p=>[p.a.name,p.b.name,p.edges.length]),state=()=>ep&&{kind:ep.kind,a:ep.a.name,b:ep.b.name,like:ep.like,swat:ep.swat,toyOut:!!ep.ball};
