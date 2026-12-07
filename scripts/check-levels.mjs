// The rug checker: every rug must be fillable with its pieces. Counts every way to fill it and writes LEVELS.md (run from the repo root):
//   node scripts/check-levels.mjs
// Exits non-zero if a rug cannot be filled, its pieces do not add up to its cells, a shape is used more than twice (each cat has two poses), or it names a room that does not exist.
import {writeFileSync} from 'node:fs';
import {levels,shapes,cats,TIERS,ROOMS,cellsOf,solve} from '../puzzle.js';

const SHAPE=['ㄴ자(4)','네모(4)','일자(3)','긴 J(5)','눕힌 ㄴ자(4)'],MARK='ABCDEFGH';let bad=0;
const rows=levels.map((l,i)=>{const cells=cellsOf(l).length,size=l.pieces.reduce((a,p)=>a+shapes[p].length,0),twice=Math.max(...[0,1,2,3,4].map(s=>l.pieces.filter(p=>p===s).length));
 const t0=performance.now(),{count,first}=solve(l),ms=performance.now()-t0,ok=count>0&&size===cells&&twice<=2&&(!l.room||l.room in ROOMS);if(!ok)bad++;
 const grid=l.map.map(r=>[...r].map(ch=>ch==='#'?'?':' '));first?.forEach((p,k)=>p.cells.forEach(([x,y])=>grid[y][x]=MARK[k]));
 return{i,l,cells,size,count,ms,ok,grid:grid.map(r=>r.join('')),first};});

const md=['# 낮잠 자리 검사 결과','',`\`node scripts/check-levels.mjs\`가 만든 표입니다(${new Date().toISOString().slice(0,10)}). 각 깔개를 그 판의 조각으로 채우는 방법을 **전부** 셉니다.`,
 '조각은 돌릴 수만 있고 뒤집을 수는 없으며, 같은 모양 조각끼리 자리를 바꾼 것은 같은 풀이로 칩니다. 직사각형처럼 깔개 자체가 대칭이면 돌려 놓은 풀이도 따로 셉니다.','',
 '| # | 난이도 | 이름 | 방 | 크기 | 칸 | 조각 | 조각 구성 | 풀이 수 | 검사 |','|---|---|---|---|---|---|---|---|---|---|',
 ...rows.map(r=>`| ${r.i+1} | ${TIERS[r.l.tier]} | ${r.l.name} | ${ROOMS[r.l.room||'sunny']??r.l.room} | ${r.l.map[0].length}×${r.l.map.length} | ${r.cells} | ${r.l.pieces.length} | ${r.l.pieces.map(p=>SHAPE[p]).join(', ')} | **${r.count}** | ${r.ok?'통과':'실패'} (${r.ms.toFixed(0)} ms) |`),
 '','난이도는 깔개 크기·모양(네모가 아닌 깔개, 가운데 막힌 칸), 조각 수, 풀이 수로 올립니다. 이지는 작은 네모에 3~4조각, 미듐은 네모가 아닌 깔개에 5~6조각, 하드는 막힌 칸이 있는 큰 깔개에 7~8조각이고 풀이가 1~2개뿐입니다.',
 '게임은 켤 때마다 난이도 안에서 판 순서를 섞습니다(이지 셋 → 미듐 셋 → 하드 셋). 같은 모양이 두 번 나오는 판에서는 그 모양을 맡은 고양이가 다른 자세로 한 번 더 나옵니다.','',
 '## 깔개와 찾은 풀이 하나','','`#` 대신 조각마다 글자를 썼고, 빈칸은 깔개가 아니거나 막힌 칸입니다.',''];
for(const r of rows)md.push(`### ${r.i+1}. ${r.l.name} (${TIERS[r.l.tier]}, 풀이 ${r.count})`,'','```',...r.grid,'```','',r.first?r.first.map((p,k)=>`${MARK[k]} ${SHAPE[p.shape]}`).join(' · '):'풀이 없음','');
writeFileSync(new URL('../LEVELS.md',import.meta.url),md.join('\n'));
console.table(rows.map(r=>({name:r.l.name,tier:TIERS[r.l.tier],cells:r.cells,pieces:r.l.pieces.length,solutions:r.count,ok:r.ok})));
if(bad){console.error(bad+' rug(s) failed');process.exitCode=1;}
