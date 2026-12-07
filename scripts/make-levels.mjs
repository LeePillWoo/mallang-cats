// The rug maker: takes the hand-drawn rugs (scripts/silhouettes.mjs) and a few hundred random ones, finds which sets of different cats fill
// each one, counts the ways they do, measures how hard each is (scripts/hardness.mjs), and picks 100 rugs in four tiers. Writes levels.js
// and LEVELS.md (run from the repo root):   node scripts/make-levels.mjs
import {writeFileSync} from 'node:fs';
import {PIECES,pieceById} from '../pieces.js';
import {solve,normalize,rotate,mirror,holesOf,TIERS,TIER_CATS,ROOMS} from '../puzzle.js';
import {SILHOUETTES} from './silhouettes.mjs';
import {hardness,misfit,BANDS,SMALL,FIVE} from './hardness.mjs';

const WANT=[25,30,25,20],N=WANT.reduce((a,b)=>a+b),SEED=20261207,LIMIT=3000; // LIMIT: stop counting fillings past this many
let s=SEED;const rnd=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}; // mulberry32
const key=(x,y)=>x+','+y,toMap=cells=>{const w=Math.max(...cells.map(c=>c[0]))+1,h=Math.max(...cells.map(c=>c[1]))+1,g=[...Array(h)].map(()=>Array(w).fill('.'));for(const [x,y] of cells)g[y][x]='#';return g.map(r=>r.join(''));};
const fromMap=map=>map.flatMap((r,y)=>[...r].flatMap((ch,x)=>ch==='#'?[[x,y]]:[]));
const sig=cells=>[...cells].map(c=>c.join()).sort().join(' ');
const sym8=cells=>{const out=[];for(const m of [0,1]){let c=m?mirror(cells):normalize(cells);for(let k=0;k<4;k++,c=rotate(c))out.push(c);}return out;};
const canon=cells=>sym8(cells).map(sig).sort()[0];
const symmetry=cells=>{const me=sig(normalize(cells));return sym8(cells).filter(c=>sig(c)===me).length;}; // 1 = none, 2 = one mirror or a half turn, ...
const mirrored=cells=>sig(normalize(cells))===sig(mirror(cells))||sig(normalize(cells))===sig(normalize(cells.map(([x,y])=>[x,-y])));

// ---- what a rug looks like: tidy outline, not too long, no more than one taken spot inside, at most one lone cell, no deep bays
// (a bay: a spot outside the rug with rug on both sides of it, in its row or its column)
function looks(cells){const has=new Set(cells.map(c=>key(...c))),w=Math.max(...cells.map(c=>c[0]))+1,h=Math.max(...cells.map(c=>c[1]))+1,A=cells.length;
 const nb=([x,y])=>[[1,0],[-1,0],[0,1],[0,-1]].filter(([a,b])=>has.has(key(x+a,y+b))).length;
 let per=0;for(const c of cells)per+=4-nb(c);
 const holes=holesOf({map:toMap(cells)}).length;
 let bays=0;for(let x=0;x<w;x++)for(let y=0;y<h;y++)if(!has.has(key(x,y))){const row=[...Array(w).keys()],col=[...Array(h).keys()];if(row.some(i=>i<x&&has.has(key(i,y)))&&row.some(i=>i>x&&has.has(key(i,y)))||col.some(i=>i<y&&has.has(key(x,i)))&&col.some(i=>i>y&&has.has(key(x,i))))bays++;}
 return{w,h,A,bays,fill:A/(w*h),aspect:Math.max(w,h)/Math.min(w,h),holes,leaves:cells.filter(c=>nb(c)===1).length,ragged:per/(4*Math.sqrt(A)),sym:symmetry(cells),mirror:mirrored(cells)};}
const ok=L=>L.aspect<=2&&L.fill>=.6&&L.holes<=(L.A>=14?1:0)&&L.leaves<=1&&L.bays<=L.holes+3&&L.ragged<=1.6&&L.w<=7&&L.h<=5;

// ---- random rugs carved out of a full box: cells are nibbled off its outline (corners most likely, so the edge steps instead of
// fraying), half of the rugs nibbled the same on both sides, never cutting the rug in two or leaving a hole
function carve(W,H,A,sym){const has=new Set();for(let x=0;x<W;x++)for(let y=0;y<H;y++)has.add(key(x,y));const mx=x=>W-1-x,N4=[[1,0],[-1,0],[0,1],[0,-1]];
 const nb=(x,y)=>N4.filter(([a,b])=>has.has(key(x+a,y+b))).length,edge=(x,y)=>N4.some(([a,b])=>{const X=x+a,Y=y+b;return X<0||Y<0||X>=W||Y>=H||!has.has(key(X,Y));});
 const whole=()=>{const [s]=has,seen=new Set([s]),todo=[s];while(todo.length){const [x,y]=todo.pop().split(',').map(Number);for(const [a,b] of N4){const k=key(x+a,y+b);if(has.has(k)&&!seen.has(k)){seen.add(k);todo.push(k);}}}return seen.size===has.size;};
 for(let tries=0;has.size>A&&tries<300;tries++){const opts=[];
  for(const k of has){const [x,y]=k.split(',').map(Number);if(!edge(x,y))continue;const pair=sym&&mx(x)!==x;if(pair&&mx(x)<x)continue;if(has.size-(pair?2:1)<A)continue;opts.push([x,y,pair,(5-nb(x,y))**2]);}
  if(!opts.length)break;let r=rnd()*opts.reduce((t,o)=>t+o[3],0),o=opts[0];for(const p of opts){r-=p[3];if(r<=0){o=p;break;}}
  has.delete(key(o[0],o[1]));if(o[2])has.delete(key(mx(o[0]),o[1]));
  if(!whole()){has.add(key(o[0],o[1]));if(o[2])has.add(key(mx(o[0]),o[1]));}}
 return has.size===A?normalize([...has].map(k=>k.split(',').map(Number))):null;}

// ---- the shapes: every hand-drawn one ('o' spots are taken by the room's things), then random ones
const shapes=new Map(); // canonical form -> {cells,map,name,room,nook}
for(const [room,list] of Object.entries(SILHOUETTES))for(const [name,nook,rows] of list){const map=rows.map(r=>r.replaceAll('o','.')),cells=fromMap(map),c=canon(cells);
 const os=rows.flatMap((r,y)=>[...r].flatMap((ch,x)=>ch==='o'?[key(x,y)]:[])),hs=holesOf({map}).map(v=>key(...v));
 if(os.length!==hs.length||os.some(k=>!hs.includes(k)))throw Error(`${name}: the 'o' spots must be exactly the gaps the rug closes round`);
 if(shapes.has(c))throw Error(`${name} is ${shapes.get(c).name} again`);shapes.set(c,{id:name,cells,map,name,room,nook:hs.length?nook:undefined});}
const DRAWN=shapes.size;
// A big drawn rug may also come with one or two of the room's things set down on it: on a spot with rug on all four sides (so it is taken, not
// outside), two things never side by side, the rug still in one piece and 20 to 24 cells (room for three of the big cats and two more).
// Same name, same rug, just harder; at most one of them is picked.
for(const sh of [...shapes.values()])if(sh.cells.length>=21){const has=new Set(sh.cells.map(c=>key(...c))),inner=sh.cells.filter(([x,y])=>[[1,0],[-1,0],[0,1],[0,-1]].every(([a,b])=>has.has(key(x+a,y+b))));
 const sets=inner.map(c=>[c]);for(let i=0;i<inner.length;i++)for(let j=i+1;j<inner.length;j++)if(Math.abs(inner[i][0]-inner[j][0])+Math.abs(inner[i][1]-inner[j][1])>1)sets.push([inner[i],inner[j]]);
 for(const off of sets.filter(o=>sh.cells.length-o.length>=20&&sh.cells.length-o.length<=24)){const gone=new Set(off.map(c=>key(...c))),cells=sh.cells.filter(c=>!gone.has(key(...c))),map=sh.map.map((r,y)=>[...r].map((ch,x)=>gone.has(key(x,y))?'.':ch).join(''));
  const c=canon(cells);if(shapes.has(c)||holesOf({map}).length!==off.length+(sh.nook!==undefined?holesOf({map:sh.map}).length:0))continue;
  const seen=new Set([key(...cells[0])]),todo=[cells[0]];while(todo.length){const [x,y]=todo.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=key(x+a,y+b);if(!seen.has(k)&&cells.some(v=>key(...v)===k)){seen.add(k);todo.push([x+a,y+b]);}}}
  if(seen.size===cells.length)shapes.set(c,{...sh,cells,map,nook:sh.nook??SILHOUETTES[sh.room].find(t=>t[0]===sh.name)[1],props:off.length});}}
const VARIANTS=shapes.size-DRAWN,BOX={3:[[3,6],[3,4],[9,15]],4:[[4,6],[3,4],[12,19]],5:[[5,7],[3,5],[17,24]]},PER={3:300,4:100,5:250};
for(const k of [3,4,5])for(let i=0,made=0;i<PER[k]*20&&made<PER[k];i++){const [[w0,w1],[h0,h1],[a0,a1]]=BOX[k],W=w0+Math.floor(rnd()*(w1-w0+1)),H=h0+Math.floor(rnd()*(h1-h0+1)),A=a0+Math.floor(rnd()*(a1-a0+1));
 if(A>W*H*.8||A<W*H*.58)continue;let cells=carve(W,H,A,rnd()<.6);if(!cells)continue;const L0=looks(cells);if(L0.h>L0.w)cells=normalize(cells.map(([x,y])=>[y,x])); // lying wide, like the screen
 const c=canon(cells);if(shapes.has(c)||!ok(looks(cells)))continue;shapes.set(c,{id:c,cells,map:toMap(cells)});made++;}
console.log(`${shapes.size} shapes (${DRAWN} drawn by hand, ${VARIANTS} of them with the room's things set down), solving…`);

// ---- which sets of different cats (3, 4 or 5 of them) fill a shape, and in how many ways
const SIZES=PIECES.map(p=>p.cells.length),subsets=[];
(function pick(from,chosen){if(chosen.length>=3)subsets.push([...chosen]);if(chosen.length===5)return;for(let i=from;i<PIECES.length;i++){chosen.push(i);pick(i+1,chosen);chosen.pop();}})(0,[]);
const byArea={};for(const s of subsets){const a=s.reduce((t,i)=>t+SIZES[i],0);(byArea[a]??=[]).push(s);}
const t0=performance.now(),cands=[];let tried=0;
for(const sh of shapes.values()){const L=looks(sh.cells);sh.looks=L;
 for(const set of byArea[L.A]||[]){if(sh.props&&set.length<5)continue;tried++;const ids=set.map(i=>PIECES[i].id),{count}=solve({map:sh.map,pieces:ids},LIMIT);if(!count)continue;
  cands.push({sh,set,ids,k:set.length,count,unique:Math.ceil(count/L.sym),small:ids.filter(x=>SMALL.includes(x)).length,five:ids.filter(x=>FIVE.includes(x)).length});}}
console.log(`${tried} cat sets tried on them, ${cands.length} fill their rug (${((performance.now()-t0)/1000).toFixed(1)} s)`);

// ---- the tiers, by how hard the rug measures (scripts/hardness.mjs: BANDS has each tier's rules), so that a tier is one step, not a jumble.
// The cheap rules (cats, ways, small and big cats) are looked at first; a rug is only measured when it passes them.
const H=c=>c.h??=hardness({map:c.sh.map,pieces:c.ids});
const fits=(c,t)=>{const b=BANDS[t];if(c.k!==b.k||b.unique&&c.unique>b.unique||b.small!==undefined&&c.small>b.small||b.five&&c.five<b.five)return false;
 return !misfit({map:c.sh.map,pieces:c.ids},t,c.unique,H(c)).length;};
// which tiers each drawn rug could serve (any of its cat sets, any of its variants): a rug that fits only one tier goes there first
const t1=performance.now(),serves=new Map(),pools=BANDS.map(()=>[]);
for(const c of cands)for(let t=0;t<4;t++)if(c.k===BANDS[t].k&&(!c.sh.name||fits(c,t))){pools[t].push(c);if(c.sh.name)(serves.get(c.sh.id)??serves.set(c.sh.id,new Set()).get(c.sh.id)).add(t);}
console.log(`drawn rugs measured (${((performance.now()-t1)/1000).toFixed(1)} s); drawn rugs that could serve each tier: ${[0,1,2,3].map(t=>[...serves.values()].filter(v=>v.has(t)).length).join(' / ')}`);

// ---- picking, tier by tier (the ones with the fewest drawn rugs to choose from first: 매우 어려움, 쉬움, 보통, 어려움). A hand-drawn rug comes first, always;
// a random one only when no drawn rug is left that fits. Each shape once; a shape nearly like one already picked is passed over (IoU .85);
// cats already picked a lot count against a set, so do a box size used a lot and a room that already has its share of the tier.
function alike(a,b){if(Math.abs(a.length-b.length)>3)return 0;const B=new Set(b.map(c=>key(...c)));let best=0;
 for(const t of sym8(a)){const w=Math.max(...t.map(c=>c[0])),h=Math.max(...t.map(c=>c[1]));for(let dx=-w-1;dx<=7;dx++)for(let dy=-h-1;dy<=5;dy++){let n=0;for(const [x,y] of t)if(B.has(key(x+dx,y+dy)))n++;best=Math.max(best,n/(a.length+b.length-n));}}
 return best;}
const near=new Map(),close=(a,b)=>{const k=a.map+'|'+b.map;if(!near.has(k))near.set(k,alike(a.cells,b.cells)>=.85);return near.get(k);};
const ROOM=Object.keys(ROOMS),got=WANT.map(()=>[]),used=PIECES.map(()=>0),picked=[],roomIn=WANT.map(()=>Object.fromEntries(ROOM.map(r=>[r,0])));
const NAMES={sunny:['햇살 한 줌','창가 방석','오후의 담요','뜨개 바구니','털실 뭉치','나무 선반','봄볕 쿠션','화분 옆자리','다락 창문','꿀빛 마루','작업대 아래','실타래 언덕','빵 굽는 냄새','바느질 상자','노을 커튼'],
 beach:['모래성 그늘','조개 껍데기','파도 소리','비치 타월','소금 바람','갈매기 쉼터','파라솔 아래','물결 무늬','해초 담요','등대 불빛','모래 언덕','썰물 자리','게 발자국','진주 방석','바닷가 산책'],
 moon:['별 하나','꿈 조각','달빛 이불','반딧불','자장가','은하수 담요','밤하늘 창가','별똥별','부엉이 시계','포근한 이불','꿈나라 열차','수면 양말','새벽 이슬','북두칠성','보름달 쿠션'],
 toyshop:['태엽 인형','블록 성','오르골','구슬 상자','종이 비행기','퍼즐 상자','공기 놀이','회전목마','실뜨기','딸랑이','비눗방울','꼭두각시','요요','주사위 탑','색종이 학']},nameAt=Object.fromEntries(ROOM.map(r=>[r,0]));
const taken=new Set(),boxN={},setN={},box=c=>c.sh.looks.w+'x'+c.sh.looks.h,others=(c,t)=>[...serves.get(c.sh.id)??[]].filter(u=>u!==t&&got[u].length<WANT[u]).length;
const score=(c,t,room)=>(c.sh.name?10:0)-others(c,t)*4-(c.sh.props??0)*.3+(c.sh.looks.mirror?.6:c.sh.looks.sym>1?.3:0)+c.sh.looks.fill*.8-c.ids.reduce((a,id,j)=>a+used[c.set[j]],0)*.15*(5/c.k)
 -(boxN[box(c)]??0)*.12-(roomIn[t][room]-WANT[t]/4)*1.5-(setN[c.set]??0)*.6;
const roomFor=(c,t)=>c.sh.room??ROOM.reduce((a,r)=>roomIn[t][r]<roomIn[t][a]?r:a);
for(const tier of [3,0,1,2])while(got[tier].length<WANT[tier]){
 const pool=pools[tier].filter(c=>!taken.has(c.sh.id)).map(c=>[score(c,tier,roomFor(c,tier)),c]).sort((a,b)=>b[0]-a[0]);
 const best=pool.find(([,c])=>fits(c,tier)&&!picked.some(p=>close(p.sh,c.sh)))?.[1];
 if(!best)throw Error(`not enough ${TIERS[tier]} rugs`);
 taken.add(best.sh.id);boxN[box(best)]=(boxN[box(best)]??0)+1;setN[best.set]=(setN[best.set]??0)+1;best.set.forEach(i=>used[i]++);best.tier=tier;best.room=roomFor(best,tier);roomIn[tier][best.room]++;
 best.name=best.sh.name??NAMES[best.room].filter(n=>![...shapes.values()].some(s=>s.name===n))[nameAt[best.room]++];picked.push(best);got[tier].push(best);}

// ---- in list order: easy to hard, and inside a tier the ones that measure easier first
const order=got.flatMap(g=>g.sort((a,b)=>H(a).nodes-H(b).nodes));
const levels=order.map(c=>({name:c.name,tier:c.tier,room:c.room,map:c.sh.map,pieces:c.ids,...(c.sh.nook!==undefined?{nook:c.sh.nook}:{})}));
writeFileSync(new URL('../levels.js',import.meta.url),`// Made by scripts/make-levels.mjs (${N} rugs). Do not edit by hand: change the generator and run it again.\n// map: '#' a cell to nap on; pieces: the cats that fill it (pieces.js), each once, turned and flipped as you like;\n// tier: ${TIERS.map((t,i)=>i+' '+t).join(', ')}; nook: which of the room's things sits on its taken spots (rooms.js nook(kind)).\nexport const levels=[\n${levels.map(l=>' '+JSON.stringify(l).replace(/"(\w+)":/g,'$1:').replace(/"/g,"'")).join(',\n')}];\n`);

// ---- LEVELS.md
const q=(a,p)=>{a=[...a].sort((x,y)=>x-y);const i=(a.length-1)*p,lo=Math.floor(i);return+(a[lo]+(a[Math.ceil(i)]-a[lo])*(i-lo)).toFixed(1);};
const stat=t=>{const a=got[t].map(c=>H(c).nodes);return{n:a.length,min:q(a,0),p25:q(a,.25),med:q(a,.5),p75:q(a,.75),max:q(a,1)};};
const BINS=[3,4,5,6.5,9,13,18,25,35,48,65,90,130],bin=v=>BINS.findLastIndex(b=>v>=b);
const hist=['```','탐색 수   '+TIERS.map(t=>t.padEnd(10)).join(''),...BINS.map((b,i)=>`${(b+(BINS[i+1]?'–'+BINS[i+1]:'+')).padEnd(9)} `+TIERS.map((_,t)=>{const n=got[t].filter(c=>bin(H(c).nodes)===i).length;return('█'.repeat(n)+(n?' '+n:'')).padEnd(10+(n>7?n-7:0));}).join('').trimEnd()),'```'];
const MARK='ABCDE',drawnN=picked.filter(c=>c.sh.name).length,md=['# 낮잠 자리 100판 (우봉고 규칙)','',
 `\`node scripts/make-levels.mjs\`이 만든 표입니다(${new Date().toISOString().slice(0,10)}). 판마다 정해진 고양이(조각) 3~5마리로 깔개를 빈틈없이 채우면 완성입니다.`,
 '조각은 돌리고 **뒤집을 수 있으며**, 한 판에 같은 조각은 한 번만 나옵니다. 고양이 12마리 = 조각 12종(`pieces.js`). 검사: `node scripts/check-levels.mjs`.','',
 '## 단계','',`| 단계 | 판 수 | 고양이 | 조건 | 탐색 수 범위 |`,'|---|---|---|---|---|',
 ...BANDS.map((b,t)=>`| ${TIERS[t]} | ${WANT[t]} | ${b.k}마리 | ${t===3?'풀이 하나뿐, 작은 조각(소라·자두·후추) 최대 1, 큰 5칸 조각(다리·콩이·로지·겨자) 3개 이상, "여긴 이 조각뿐"인 칸도, 한 가지로만 놓이는 칸도 없음':t===2?'고유 풀이 3개 이하':'—'} | ${b.nodes[0]} 이상${b.nodes[1]<1e9?' '+b.nodes[1]+' 미만':''} |`),'',
 '**탐색 수**(`scripts/hardness.mjs`): 풀이기가 깔개를 다 채울 때까지 고양이를 놓아 본 횟수입니다. 사람이 하듯 가장 갈 데가 적은 칸부터 채우고, 어느 칸이 막히면 되돌아갑니다. 같은 수일 때 읽는 순서를 따르므로 깔개를 8방향(돌리기 4 × 뒤집기 2)으로 놓고 평균했습니다. 한 번에 맞아떨어지면 고양이 수와 같고, 헛걸음이 많을수록 커집니다.','',
 '### 단계별 탐색 수','','| 단계 | 판 | 최소 | 하위 25% | **중앙값** | 상위 25% | 최대 |','|---|---|---|---|---|---|---|',...[0,1,2,3].map(t=>{const x=stat(t);return`| ${TIERS[t]} | ${x.n} | ${x.min} | ${x.p25} | **${x.med}** | ${x.p75} | ${x.max} |`;}),'',...hist,'',
 '## 생성기','',`- 후보 모양 **${shapes.size}개**: 방마다 그 방 물건을 그린 손그림 실루엣 **${DRAWN}개**(\`scripts/silhouettes.mjs\`) + 칸을 깎아 만든 무작위 모양(절반은 좌우 대칭). 실루엣 안의 막힌 칸(그림의 \`o\`)에는 그 방 소품(실타래·찻잔·화분 / 조개·불가사리·양동이 / 별·촛불·꽃 / 블록·링·공)이 놓입니다.`,
 `- 모양마다 넓이가 맞는 서로 다른 조각 3~5개 묶음을 전부 대 보고(**${tried}번**), 채워지는 조합 **${cands.length}개**를 후보로 남겼습니다. 풀이는 ${LIMIT}개까지 셉니다.`,
 '- 고르기: 맞는 실루엣이 적은 단계부터(매우 어려움 → 쉬움 → 보통 → 어려움) 한 단계씩 한 판씩 고릅니다. 그 단계 조건에 맞는 후보 중 **손그림 실루엣이 항상 먼저**이고, 무작위 모양은 맞는 실루엣이 하나도 남지 않았을 때만 씁니다. 같은 모양은 한 번만, 이미 고른 판과 거의 같은 모양(돌리고 뒤집어 IoU 0.85 이상)은 건너뜁니다. 이미 많이 나온 고양이·판 크기·같은 고양이 묶음, 그 단계에서 몫을 다 채운 방은 감점합니다.',
 `- 결과: 100판 중 손그림 실루엣 **${drawnN}판**, 무작위 모양 ${N-drawnN}판(${[0,1,2,3].map(t=>TIERS[t]+' '+got[t].filter(c=>!c.sh.name).length).join(' · ')}). 단계 안에서는 탐색 수가 적은 판부터 놓습니다(게임은 단계 안에서 무작위 순서로 냅니다).`,'',
 '## 한눈에','','| # | 단계 | 이름 | 방 | 크기 | 칸 | 소품 | 조각 | 풀이 수 (고유) | 탐색 수 |','|---|---|---|---|---|---|---|---|---|---|',
 ...order.map((c,i)=>`| ${i+1} | ${TIERS[c.tier]} | ${c.name}${c.sh.name?' ✎':''} | ${ROOMS[c.room]} | ${c.sh.looks.w}×${c.sh.looks.h} | ${c.sh.looks.A} | ${holesOf({map:c.sh.map}).length||''} | ${c.ids.map(id=>pieceById[id].name+' '+id).join(', ')} | ${c.count>=LIMIT?LIMIT+'+':c.count} (${c.unique}) | ${H(c).nodes} |`),
 '','✎ = 손으로 그린 실루엣. 소품 = 깔개가 둘러싼 막힌 칸(그 방 소품이 놓임) 수. 고유 풀이 = 풀이 수 ÷ 깔개 자체의 대칭 수(돌리거나 뒤집어도 같은 모양이면 그만큼 같은 풀이가 겹쳐 셉니다).','',
 '| 고양이 | '+PIECES.map(p=>p.name).join(' | ')+' |','|---|'+PIECES.map(()=>'---|').join(''),'| 나온 판 수 | '+PIECES.map((p,i)=>used[i]).join(' | ')+' |','',
 '| 방 | '+ROOM.map(r=>ROOMS[r]).join(' | ')+' |','|---|---|---|---|---|','| '+TIERS.join('/')+' | '+ROOM.map(r=>[0,1,2,3].map(t=>roomIn[t][r]).join('/')).join(' | ')+' |','',
 '## 깔개와 풀이 하나','','조각마다 글자를 썼습니다(아래 줄에 어느 고양이인지). `·`는 그 방 소품이 놓인 막힌 칸, 빈칸은 깔개 밖입니다. 풀이 하나를 보여 줄 뿐, 다른 풀이가 있을 수도 있습니다.',''];
order.forEach((c,i)=>{const l=levels[i],{first}=solve(l,1),g=l.map.map(r=>[...r].map(ch=>ch==='#'?'?':' '));holesOf(l).forEach(([x,y])=>g[y][x]='·');first.forEach((p,k)=>p.cells.forEach(([x,y])=>g[y][x]=MARK[k]));
 md.push(`### ${i+1}. ${c.name} (${TIERS[c.tier]}, ${ROOMS[c.room]}, 풀이 ${c.count>=LIMIT?LIMIT+'+':c.count}, 탐색 ${H(c).nodes})`,'','```',...g.map(r=>r.join('')),'```','',first.map((p,k)=>`${MARK[k]} ${pieceById[p.piece].name}(${p.piece}${p.m?', 뒤집음':''})`).join(' · '),'');});
writeFileSync(new URL('../LEVELS.md',import.meta.url),md.join('\n'));
console.table([0,1,2,3].map(t=>({tier:TIERS[t],...stat(t),random:got[t].filter(c=>!c.sh.name).length})));
console.log('cats used:',PIECES.map((p,i)=>p.name+' '+used[i]).join(', '));
console.log('rooms:',ROOM.map(r=>r+' '+[0,1,2,3].map(t=>roomIn[t][r]).join('/')).join(', '));
