// The rug maker: makes a few thousand rug shapes, finds which sets of different cats fill each one, counts every way they do,
// and picks the prettiest, most different rugs, as many easy, medium and hard ones. Writes levels.js and LEVELS.md (run from the repo root):
//   node scripts/make-levels.mjs [count=25]
// The picks go round the tiers (hard, easy, medium, hard, ...) from the same seeded pool, so the first 25 of a 100-rug run are the same 25 rugs.
import {writeFileSync} from 'node:fs';
import {PIECES,pieceById} from '../pieces.js';
import {solve,normalize,rotate,mirror,TIERS,ROOMS} from '../puzzle.js';

const N=+(process.argv[2]||25),SEED=20261207,LIMIT=3000; // LIMIT: stop counting fillings past this many (a rug that easy is not short of answers)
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
 const out=new Set(),todo=[];for(let x=-1;x<=w;x++)for(let y=-1;y<=h;y++)if(x<0||y<0||x===w||y===h){out.add(key(x,y));todo.push([x,y]);}
 while(todo.length){const [x,y]=todo.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b,k=key(X,Y);if(X<-1||Y<-1||X>w||Y>h||out.has(k)||has.has(k))continue;out.add(k);todo.push([X,Y]);}}
 const holes=w*h-A-[...out].filter(k=>{const [x,y]=k.split(',').map(Number);return x>=0&&y>=0&&x<w&&y<h;}).length;
 let bays=0;for(let x=0;x<w;x++)for(let y=0;y<h;y++)if(!has.has(key(x,y))){const row=[...Array(w).keys()],col=[...Array(h).keys()];if(row.some(i=>i<x&&has.has(key(i,y)))&&row.some(i=>i>x&&has.has(key(i,y)))||col.some(i=>i<y&&has.has(key(x,i)))&&col.some(i=>i>y&&has.has(key(x,i))))bays++;}
 return{w,h,A,bays,fill:A/(w*h),aspect:Math.max(w,h)/Math.min(w,h),holes,leaves:cells.filter(c=>nb(c)===1).length,ragged:per/(4*Math.sqrt(A)),sym:symmetry(cells),mirror:mirrored(cells)};}
const pretty=(L,template)=>(L.mirror?2:L.sym>1?.8:0)+L.fill*1.5-Math.abs(L.aspect-1.35)*.5-L.leaves*.3-Math.max(0,L.ragged-1.25)*2-L.holes*.3-L.bays*.12+(template?1.5:0);
const ok=L=>L.aspect<=2&&L.fill>=.6&&L.holes<=(L.A>=14?1:0)&&L.leaves<=1&&L.bays<=L.holes+3&&L.ragged<=1.6&&L.w<=7&&L.h<=5;

// ---- hand-drawn silhouettes, each with its own name (they get a bonus for being cute)
const TEMPLATES=[['고양이 얼굴',['#...#','#####','#####','.###.']],['하트 방석',['##.##','#####','.###.','..#..']],['작은 집',['..#..','.###.','#####','##.##']],
 ['왕관',['#.#.#','#####','#####']],['구름 베개',['.##.##.','#######','.#####.']],['리본',['#...#','##.##','#####','##.##','#...#']],['쿠키',['.###.','#####','#####','.###.']],
 ['돛단배',['..#...','..##..','######','.####.']],['티셔츠',['##.##','#####','.###.','.###.']],['아기 오리',['.##...','###...','.#####','..###.']],
 ['큰 하트',['##..##','######','######','.####.','..##..']],['고양이 머리',['#....#','##..##','######','######','.####.']],['물고기',['.###..#','#######','.###..#']],
 ['버섯 쿠션',['.####.','######','######','..##..']],['나비 리본',['##..##','######','######','##..##']],['고양이 문',['######','######','##..##','##..##']],
 ['도넛 방석',['#####','#####','##.##','#####','#####']],['계단',['#...','##..','###.','####']],['더하기',['.##.','####','####','.##.']],['찻잔',['#####.','######','#####.','.###..']],
 ['곰 얼굴',['##..##','######','######','.####.']],['뼈다귀',['#....#','######','######','#....#']],['소나무',['..#..','.###.','#####','.###.','#####']],['달팽이 집',['####.','#..#.','#.##.','#####']]];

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

// ---- which sets of different cats (3, 4 or 5 of them) fill a shape, and in how many ways
const SIZES=PIECES.map(p=>p.cells.length),subsets=[];
(function pick(from,chosen){if(chosen.length>=3)subsets.push([...chosen]);if(chosen.length===5)return;for(let i=from;i<PIECES.length;i++){chosen.push(i);pick(i+1,chosen);chosen.pop();}})(0,[]);
const byArea={};for(const s of subsets){const a=s.reduce((t,i)=>t+SIZES[i],0);(byArea[a]??=[]).push(s);}
const shapes=new Map(); // canonical form -> {cells,template name}
for(const [name,map] of TEMPLATES){const cells=fromMap(map);shapes.set(canon(cells),{cells,name,map});}
const BOX={3:[[3,6],[3,4],[9,14]],4:[[4,6],[3,4],[12,17]],5:[[5,7],[3,5],[16,22]]},PER={3:1000,4:400,5:500};
for(const k of [3,4,5])for(let i=0,made=0;i<PER[k]*20&&made<PER[k];i++){const [[w0,w1],[h0,h1],[a0,a1]]=BOX[k],W=w0+Math.floor(rnd()*(w1-w0+1)),H=h0+Math.floor(rnd()*(h1-h0+1)),A=a0+Math.floor(rnd()*(a1-a0+1));
 if(A>W*H*.8||A<W*H*.58)continue;let cells=carve(W,H,A,rnd()<.6);if(!cells)continue;const L0=looks(cells);if(L0.h>L0.w)cells=normalize(cells.map(([x,y])=>[y,x])); // lying wide, like the screen
 const c=canon(cells);if(shapes.has(c)||!ok(looks(cells)))continue;shapes.set(c,{cells,map:toMap(cells)});made++;}
console.log(`${shapes.size} shapes (${TEMPLATES.length} drawn by hand), solving…`);
const t0=performance.now(),cands=[];let tried=0;
for(const sh of shapes.values()){const L=looks(sh.cells);sh.looks=L;sh.score=pretty(L,!!sh.name);
 for(const set of byArea[L.A]||[]){tried++;const l={map:sh.map,pieces:set.map(i=>PIECES[i].id)},{count}=solve(l,LIMIT);if(!count)continue;
  const k=set.length,tier=k-3,unique=Math.ceil(count/L.sym);cands.push({sh,set,k,tier,count,unique});}}
console.log(`${tried} piece sets tried on them, ${cands.length} fill their rug (${((performance.now()-t0)/1000).toFixed(1)} s)`);

// ---- picking: round and round the tiers. A rug is good if it is pretty and fits its tier (hard: five cats and very few ways),
// and it is passed over if its shape is nearly one already picked (IoU .85: two cells or so apart); cats that have been picked a lot
// count against a set, and so does a box size already used a lot.
function alike(a,b){if(Math.abs(a.length-b.length)>3)return 0;const B=new Set(b.map(c=>key(...c)));let best=0;
 for(const t of sym8(a)){const w=Math.max(...t.map(c=>c[0])),h=Math.max(...t.map(c=>c[1]));for(let dx=-w-1;dx<=7;dx++)for(let dy=-h-1;dy<=5;dy++){let n=0;for(const [x,y] of t)if(B.has(key(x+dx,y+dy)))n++;best=Math.max(best,n/(a.length+b.length-n));}}
 return best;}
const fit=c=>c.tier===2?(c.unique<=2?2:c.unique<=6?1:c.unique<=20?0:-2):c.tier===1?(c.unique>=2&&c.unique<=60?.8:0):(c.unique>=4?1.2:c.unique>=3?.8:c.unique>=2?.3:0);
const want=[0,1,2].map(t=>Math.floor(N/3)+(N%3>(t===2?0:t===0?1:2)?1:0)),got=[[],[],[]],used=PIECES.map(()=>0),picked=[],ROOM=Object.keys(ROOMS);
const NAMES={sunny:['햇살 한 줌','창가 방석','오후의 담요','뜨개 바구니','털실 뭉치','나무 선반','봄볕 쿠션','화분 옆자리','다락 창문','꿀빛 마루','작업대 아래','따끈한 찻잔','실타래 언덕','빵 굽는 냄새','바느질 상자','노을 커튼','해바라기 자리','낮잠 시계','단추 서랍','레이스 식탁보','빨래 바구니','볕 드는 계단','고소한 오후','붓꽂이 옆','모과 향기','유리병 햇빛','책갈피 자리','앞치마 주머니','양털 방석','오렌지 마멀레이드'],
 beach:['모래성 그늘','조개 껍데기','파도 소리','비치 타월','소금 바람','불가사리','소라 고동','갈매기 쉼터','파라솔 아래','물결 무늬','해초 담요','등대 불빛','모래 언덕','수박 한 통','튜브 동동','썰물 자리','하얀 돛','게 발자국','진주 방석','바닷가 산책','밀물 쿠션','산호초 정원','여름 휴가','햇볕 모래','바다 유리','밀짚모자','물놀이 공','조약돌 길','바닷바람 이불','선크림 향기'],
 moon:['별 하나','꿈 조각','달빛 이불','반딧불','자장가','은하수 담요','초승달 베개','밤하늘 창가','별똥별','부엉이 시계','포근한 이불','꿈나라 열차','수면 양말','새벽 이슬','촛불 하나','북두칠성','보름달 쿠션','졸린 램프','별사탕','밤 산책','꿀잠 자리','잠옷 단추','달무리','고요한 밤','따뜻한 우유','양 세기','꿈꾸는 베개','별빛 커튼','이불 동굴','달님 인사'],
 toyshop:['나무 기차','태엽 인형','블록 성','곰 인형','팽이 돌리기','오르골','구슬 상자','종이 비행기','장난감 병정','퍼즐 상자','공기 놀이','풍선 다발','회전목마','실뜨기','딸랑이','비눗방울','장난감 피아노','나무 블록','꼭두각시','요요','주사위 탑','색종이 학','스노우볼','인형의 집','마법 상자','태엽 자동차','털실 공','나무 말','깡통 로봇','동화책 선반']},nameAt={sunny:0,beach:0,moon:0,toyshop:0};
const near=new Map(),close=(a,b)=>{const k=a.map+'|'+b.map;if(!near.has(k))near.set(k,alike(a.cells,b.cells)>=.85);return near.get(k);};
for(let r=0;picked.length<N;r++)for(const tier of [2,0,1]){if(got[tier].length>=want[tier])continue;
 const best=cands.filter(c=>c.tier===tier&&!c.taken).map(c=>[c.sh.score+fit(c)-c.set.reduce((t,i)=>t+used[i],0)*.12*(5/c.k)-picked.filter(p=>p.sh.looks.w===c.sh.looks.w&&p.sh.looks.h===c.sh.looks.h).length*.15,c]).sort((a,b)=>b[0]-a[0]).find(([,c])=>!picked.some(p=>close(p.sh,c.sh)))?.[1];
 if(!best)throw Error(`not enough different ${TIERS[tier]} rugs for ${N}`);
 for(const c of cands)if(c.sh===best.sh)c.taken=true;best.set.forEach(i=>used[i]++);
 const room=ROOM[(r+tier)%4];best.room=room;best.name=best.sh.name||NAMES[room][nameAt[room]++];best.round=r;picked.push(best);got[tier].push(best);}

// ---- in play order: easy to hard, and inside a tier, more ways to fill it first
const order=[0,1,2].flatMap(t=>got[t].sort((a,b)=>b.unique-a.unique||a.sh.looks.A-b.sh.looks.A));
const levels=order.map(c=>({name:c.name,tier:c.tier,room:c.room,map:c.sh.map,pieces:c.set.map(i=>PIECES[i].id)}));
writeFileSync(new URL('../levels.js',import.meta.url),`// Made by scripts/make-levels.mjs (${N} rugs). Do not edit by hand: change the generator and run it again.\n// map: '#' a cell to nap on; pieces: the cats that fill it (pieces.js), each once, turned and flipped as you like.\nexport const levels=[\n${levels.map(l=>' '+JSON.stringify(l).replace(/"(\w+)":/g,'$1:').replace(/"/g,"'")).join(',\n')}];\n`);

// ---- LEVELS.md
const MARK='ABCDE',md=['# 낮잠 자리 (우봉고 규칙)','',`\`node scripts/make-levels.mjs ${N}\`이 만든 표입니다(${new Date().toISOString().slice(0,10)}). 판마다 정해진 고양이(조각) 3~5마리로 깔개를 빈틈없이 채우면 완성입니다.`,
 '조각은 돌리고 **뒤집을 수 있으며**, 한 판에 같은 조각은 한 번만 나옵니다. 고양이 12마리 = 조각 12종(`pieces.js`).','',
 '## 생성기','',`- 후보 모양 **${shapes.size}개**: 손으로 그린 실루엣 ${TEMPLATES.length}개 + 칸을 하나씩 붙여 키운 무작위 모양(절반은 좌우 대칭으로 키움). 너무 길쭉하거나(가로세로 2배 초과), 빈 데가 많거나(상자 대비 60% 미만), 막힌 칸이 둘 이상이거나, 혼자 튀어나온 칸이 셋 이상인 모양은 버립니다.`,
 `- 모양마다 넓이가 맞는 서로 다른 조각 3~5개 묶음을 전부 대 보고(**${tried}번**), 채워지는 조합 **${cands.length}개**를 후보로 남겼습니다. 풀이는 ${LIMIT}개까지 셉니다.`,
 '- 고르기: 하드 → 이지 → 미듐 순서로 돌아가며 한 판씩. 점수 = 모양 점수(대칭 +2, 손그림 실루엣 +1.5, 꽉 찬 정도, 가로세로 비, 튀어나온 칸·들쭉날쭉함 감점) + 난이도 적합도 − 이미 많이 나온 고양이 감점. 이미 고른 판과 겹치는 정도(돌리고 뒤집어 가장 많이 겹칠 때 IoU)가 0.85 이상(두어 칸 차이)이면 건너뛰고, 이미 많이 나온 판 크기(가로×세로)도 감점합니다.',
 '- 난이도: **이지 = 3조각, 미듐 = 4조각, 하드 = 5조각**. 하드는 고유 풀이(대칭으로 겹치는 풀이를 하나로 친 수)가 적을수록 점수가 높습니다. 판 안에서는 풀이가 많은(쉬운) 판부터 놓습니다.',
 `- 늘리기: \`node scripts/make-levels.mjs 100\`. 같은 씨앗·같은 후보에서 같은 순서로 고르므로, 25판은 100판의 앞 순번과 같은 판입니다(번호와 순서만 바뀜).`,'',
 '## 한눈에','','| # | 난이도 | 이름 | 방 | 크기 | 칸 | 조각 | 풀이 수 (고유) | 대칭 |','|---|---|---|---|---|---|---|---|---|',
 ...order.map((c,i)=>`| ${i+1} | ${TIERS[c.tier]} | ${c.name}${c.sh.name?' ✎':''} | ${ROOMS[c.room]} | ${c.sh.looks.w}×${c.sh.looks.h} | ${c.sh.looks.A} | ${c.set.map(j=>PIECES[j].name+' '+PIECES[j].id).join(', ')} | **${c.count>=LIMIT?LIMIT+'+':c.count}** (${c.unique}) | ${c.sh.looks.mirror?'좌우':c.sh.looks.sym>1?'회전':''} |`),
 '','✎ = 손으로 그린 실루엣. 고유 풀이 = 풀이 수 ÷ 깔개 자체의 대칭 수(돌리거나 뒤집어도 같은 모양이면 그만큼 같은 풀이가 겹쳐 셉니다).','',
 '| 고양이 | '+PIECES.map(p=>p.name).join(' | ')+' |','|---|'+PIECES.map(()=>'---|').join(''),'| 나온 판 수 | '+PIECES.map((p,i)=>used[i]).join(' | ')+' |','',
 '| 방 | '+ROOM.map(r=>ROOMS[r]).join(' | ')+' |','|---|---|---|---|---|','| 이지/미듐/하드 | '+ROOM.map(r=>[0,1,2].map(t=>order.filter(c=>c.room===r&&c.tier===t).length).join('/')).join(' | ')+' |','',
 '## 깔개와 풀이 하나','','조각마다 글자를 썼습니다(아래 줄에 어느 고양이인지). 빈칸은 깔개가 아니거나 막힌 칸입니다. 풀이 하나를 보여 줄 뿐, 다른 풀이도 있습니다.',''];
order.forEach((c,i)=>{const l=levels[i],{first}=solve(l,1),g=l.map.map(r=>[...r].map(ch=>ch==='#'?'?':' '));first.forEach((p,k)=>p.cells.forEach(([x,y])=>g[y][x]=MARK[k]));
 md.push(`### ${i+1}. ${c.name} (${TIERS[c.tier]}, ${ROOMS[c.room]}, 풀이 ${c.count>=LIMIT?LIMIT+'+':c.count})`,'','```',...g.map(r=>r.join('')),'```','',first.map((p,k)=>`${MARK[k]} ${pieceById[p.piece].name}(${p.piece}${p.m?', 뒤집음':''})`).join(' · '),'');});
writeFileSync(new URL('../LEVELS.md',import.meta.url),md.join('\n'));
console.table(order.map(c=>({name:c.name,tier:TIERS[c.tier],room:c.room,size:`${c.sh.looks.w}x${c.sh.looks.h}`,cells:c.sh.looks.A,pieces:c.set.map(i=>PIECES[i].id).join(' '),solutions:c.count,unique:c.unique,score:+c.sh.score.toFixed(2)})));
console.log('cats used:',PIECES.map((p,i)=>p.name+' '+used[i]).join(', '));
