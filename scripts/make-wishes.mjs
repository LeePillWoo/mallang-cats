// Makes the wish rugs (wish-rugs.js): node scripts/make-wishes.mjs  (half a minute). Takes the hand-drawn rugs levels.js did not use, tries
// every set of 3 to 5 cats on each, and keeps those with several really different fillings for which one, two or three wishes leave exactly one
// (mirrored and turned fillings of a symmetric rug count as the same) — and every wish is needed: take one away and there is more than one again.
import {writeFileSync} from 'node:fs';
import {PIECES,cellsOf,holesOf,solve} from '../puzzle.js';
import {levels} from '../levels.js';
import {granted} from '../wishes.js';
import {SILHOUETTES} from './silhouettes.mjs';
import {symmetry,turn8} from './hardness.mjs';

// how many rugs, with how many cats, wishes and really different fillings to choose among
const PLAN=[{n:6,cats:3,wishes:1,ways:[2,99]},{n:9,cats:4,wishes:1,ways:[2,99]},{n:5,cats:4,wishes:2,ways:[4,99]},{n:4,cats:5,wishes:2,ways:[5,120]}];
// a few plain rugs besides, roomy enough for three cats to lie on in several ways
const PLAIN={sunny:[['낮은 창가',0,['####','####','####']],['창틀',2,['####','#..#','####']],['빵 도마',0,['#####','#####','.###.']]],beach:[['모래 놀이터',2,['#####','##.##','#####']],['비치 타월',0,['#####','#####']]],
 moon:[['네모 담요',0,['####','####','####','####']],['작은 액자',0,['#####','#..##','#####']],['포근한 요',0,['###','###','###','##.']]],toyshop:[['장난감 진열대',0,['#####','#####','#####']],['낮은 무대',1,['.####','#.###','#####']],['블록 바닥',0,['######','######']]]};
const canon=map=>turn8(map).map(m=>m.join('/')).sort()[0],usedShape=new Set(levels.map(l=>canon(l.map))),usedName=new Set(levels.map(l=>l.name));
const sets=k=>{const out=[],go=(i,a)=>{if(a.length===k)return out.push(a);for(let j=i;j<PIECES.length;j++)go(j+1,[...a,PIECES[j]]);};go(0,[]);return out;};
const SETS={3:sets(3),4:sets(4),5:sets(5)},shapes=[];
for(const [room,list] of [...Object.entries(PLAIN),...Object.entries(SILHOUETTES)])for(const [name,nook,rows] of list){const map=rows.map(r=>r.replaceAll('o','.'));
 if(!usedName.has(name)&&!usedShape.has(canon(map)))shapes.push({name,room,map,...(holesOf({map}).length?{nook}:{})});}
// a repeatable shuffle, so the same script makes the same rugs
let s=20261224;const rnd=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const combos=(a,k)=>k===0?[[]]:a.flatMap((v,i)=>combos(a.slice(i+1),k-1).map(r=>[v,...r]));

const found=PLAN.map(()=>[]);
for(const sh of shapes){const area=cellsOf(sh).length,sym=symmetry(sh.map);
 for(const k of [3,4,5]){const plans=PLAN.map((p,i)=>[p,i]).filter(([p])=>p.cats===k),fit=SETS[k].filter(ps=>ps.reduce((a,p)=>a+p.cells.length,0)===area);
  for(const ps of fit){if(k===5&&rnd()>.35)continue; // (more than enough of these: a third will do)
   const l={...sh,pieces:ps.map(p=>p.id)},fills=[];solve(l,400,x=>fills.push(Object.fromEntries(x.map(p=>[p.piece,p.cells]))));const ways=fills.length/sym;if(fills.length>=400||ways<2)continue;
   // every wish that some fillings grant and some do not, with which ones do
   const asks=[];for(const a of l.pieces){if(sh.nook!==undefined)asks.push(['nook',a]);for(const b of l.pieces)if(a!==b)asks.push(['near',a,b],['apart',a,b]);}
   const useful=asks.map(w=>({w,ok:fills.map(f=>granted(w,f,l))})).filter(x=>x.ok.some(v=>v)&&x.ok.some(v=>!v));
   for(const [p,i] of plans){if(ways<p.ways[0]||ways>p.ways[1])continue;const n=ws=>fills.filter((_,j)=>ws.every(x=>x.ok[j])).length;
    const good=combos(useful,p.wishes).filter(ws=>new Set(ws.map(x=>x.w[1])).size===ws.length&&new Set(ws.map(x=>[x.w[1],x.w[2]].sort().join())).size===ws.length&&n(ws)===sym&&ws.every(x=>n(ws.filter(y=>y!==x))>sym));
    if(good.length)found[i].push({l,ways,good});}}}}
console.log('shapes',shapes.length,'candidates',found.map(f=>f.length).join(' '));
// Pick: each shape once, rooms, cats and kinds of wish spread about evenly; the tighter plans first.
const taken=new Set(),count={},add=k=>count[k]=(count[k]||0)+1,c=k=>count[k]||0,out=PLAN.map(()=>[]);
for(const i of [3,2,0,1])for(let j=0;j<PLAN[i].n;j++){let best=null;
 for(const f of found[i]){if(taken.has(f.l.name))continue;const base=c(f.l.room)*2+f.l.pieces.reduce((a,p)=>a+c(p),0)*.35;
  for(const g of f.good){const v=base+g.reduce((a,x)=>a+c(x.w[0])*.7+c('by'+x.w[1])*1.2,0)-Math.min(f.ways,12)*.12+rnd()*.8;if(!best||v<best.v)best={v,f,g};}}
 if(!best)throw Error('not enough rugs for plan '+i);const {f,g}=best;taken.add(f.l.name);add(f.l.room);f.l.pieces.forEach(add);g.forEach(x=>{add(x.w[0]);add('by'+x.w[1]);});out[i].push({...f.l,wishes:g.map(x=>x.w),ways:f.ways});}
const rugs=out.flatMap(a=>a.sort((x,y)=>x.ways-y.ways)),q=v=>JSON.stringify(v).replaceAll('"',"'");
writeFileSync('wish-rugs.js',`// Made by scripts/make-wishes.mjs (${rugs.length} rugs). Do not edit by hand: change the script and run it again.\n// Like levels.js, plus wishes (wishes.js): of all the ways to fill the rug only one grants them all. tier 4: 고양이 부탁.\nexport const wishRugs=[\n${rugs.map(r=>` {name:${q(r.name)},tier:4,room:${q(r.room)},map:${q(r.map)},pieces:${q(r.pieces)}${r.nook===undefined?'':`,nook:${r.nook}`},wishes:${q(r.wishes)}},`).join('\n')}\n];\n`);
console.log(rugs.map(r=>`${r.name} ${r.room} ${r.pieces} ways ${r.ways} ${q(r.wishes)}`).join('\n'));console.log(count);
