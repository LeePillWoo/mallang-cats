// Ubongo rules: each rug comes with its own few cats (pieces.js, never the same one twice), and the rug is done when they fill it without a gap.
// A piece may be turned and flipped. The rugs themselves are made by scripts/make-levels.mjs (levels.js); scripts/check-levels.mjs re-checks them.
import {PIECES,pieceById} from './pieces.js';
import {levels} from './levels.js';
export {PIECES,pieceById,levels};
export const TIERS=['쉬움','보통','어려움','매우 어려움'];
// How many cats each tier's rugs have (매우 어려움: five too, mostly the big jagged ones, and only one way to fill it).
export const TIER_CATS=[3,4,5,5];
// The rooms a rug can be laid in (room.js, rooms.js).
export const ROOMS={sunny:'햇살 공방',beach:'해변가',moon:'포근한 달빛',toyshop:'장난감 가게'};
// What each cat (by id, pieces.js) says when another is lowered onto it.
export const NAGS=[
 '살구: "어어, 여긴 내 자리야! 저기 옆에 비었잖아, 저기!"','모카: "…으응, 자리 있어요. 귀찮게…"','후추: "히익…! 누, 누르지 마세요…"',
 '밤: "실례. 여긴 만석이야." (앞발로 밀어냄)','토리: "에잇, 저리 가~!" (장난스럽게 밀어냄)','민트: "으음… 지금 꿈속에서 내 자리였는데…"',
 '소라: "어? 어어? 여기 소라 자리인데요!"','자두: "잠깐, 꽃잎 정리해 둔 데야. 흐트러진다구."','로지: "어머, 거긴 좀 좁을 텐데. 저쪽은 어떠니?"',
 '겨자: "내 작품 위에 앉을 셈이야? 안 되지."','다리: "여긴 이미 탐험 끝난 땅이야! 다른 길 찾아봐."','콩이: "새싹 밟으면 안 돼요. 하나, 둘… 휴."'];
// A rug's map: '#' a cell to nap on, '.' not (outside the rug, or — when cells surround it — a spot already taken by a cushion or a cup).
export const cellsOf=l=>l.map.flatMap((row,y)=>[...row].flatMap((ch,x)=>ch==='#'?[[x,y]]:[]));
// The taken spots: gaps the rug closes all the way round (no way out to the edge without crossing it). A gap open to the edge is outside.
export function holesOf(l){const H=l.map.length,W=l.map[0].length,out=new Set(),todo=[];for(let x=-1;x<=W;x++)for(let y=-1;y<=H;y++)if(x<0||y<0||x===W||y===H){out.add(x+','+y);todo.push([x,y]);}
 while(todo.length){const [x,y]=todo.pop();for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b,k=X+','+Y;if(X<-1||Y<-1||X>W||Y>H||out.has(k)||l.map[Y]?.[X]==='#')continue;out.add(k);todo.push([X,Y]);}}
 return l.map.flatMap((row,y)=>[...row].flatMap((ch,x)=>ch!=='#'&&!out.has(x+','+y)?[[x,y]]:[]));}
export function normalize(cells){const x=Math.min(...cells.map(c=>c[0])),y=Math.min(...cells.map(c=>c[1]));return cells.map(c=>[c[0]-x,c[1]-y]);}
export function rotate(cells){return normalize(cells.map(([x,y])=>[-y,x]));}
export const mirror=cells=>normalize(cells.map(([x,y])=>[-x,y]));
// A piece laid flipped (m) then turned a quarter k times. game.js draws the cat the same way round.
export function orient(cells,m,k){let c=m?mirror(cells):cells.map(v=>[...v]);while(k-->0)c=rotate(c);return c;}
const sig=cs=>[...cs].sort((a,b)=>a[1]-b[1]||a[0]-b[0]).join(' ');
// Every different way a piece can lie: [{m,k,cells}] with cells in reading order, so cells[0] is the first one a scan meets.
export function ways(cells){const out=[],seen=new Set();for(const m of [0,1])for(let k=0;k<4;k++){const c=orient(cells,m,k).sort((a,b)=>a[1]-b[1]||a[0]-b[0]),s=sig(c);if(!seen.has(s)){seen.add(s);out.push({m,k,cells:c});}}return out;}
// Every way to fill a rug with its pieces. Fills the first empty cell in reading order each step, trying every piece left in every way it can lie
// that covers that cell with its own first cell. A rug that is itself symmetric counts its mirrored and turned fillings as different ways.
export function solve(l,limit=Infinity,each=null){const W=Math.max(...l.map.map(r=>r.length)),H=l.map.length,free=new Uint8Array(W*H),cells=cellsOf(l),ps=l.pieces.map(id=>pieceById[id]),used=ps.map(()=>0),stack=[];let count=0,first=null;
 if(ps.reduce((a,p)=>a+p.cells.length,0)!==cells.length||new Set(l.pieces).size!==l.pieces.length)return{count:0,first:null};
 for(const [x,y] of cells)free[y*W+x]=1;const all=ps.map(p=>ways(p.cells));
 const go=from=>{let i=from;while(i<W*H&&!free[i])i++;if(i===W*H){count++;first??=stack.map(s=>({...s}));each?.(stack);return count>=limit;}
  for(let p=0;p<ps.length;p++)if(!used[p])for(const o of all[p]){const dx=i%W-o.cells[0][0],dy=(i/W|0)-o.cells[0][1];
   if(!o.cells.every(([x,y])=>x+dx>=0&&x+dx<W&&y+dy<H&&free[(y+dy)*W+x+dx]))continue;
   for(const [x,y] of o.cells)free[(y+dy)*W+x+dx]=0;used[p]=1;stack.push({piece:ps[p].id,m:o.m,k:o.k,cells:o.cells.map(([x,y])=>[x+dx,y+dy])});
   const stop=go(i+1);stack.pop();used[p]=0;for(const [x,y] of o.cells)free[(y+dy)*W+x+dx]=1;if(stop)return true;}
  return false;};
 go(0);return{count,first};}
// The five shapes the cats.js still on main was built for (salgu L4, moka O4, huchu I3; bam's and tori's are no longer in the game).
// ponytail: remove once the twelve-cat cats.js (makeCat(gltf,id,mirror)) lands; it no longer imports this.
export const shapes=[[[0,0],[0,1],[0,2],[1,2]],[[0,0],[1,0],[0,1],[1,1]],[[0,0],[0,1],[0,2]],[[1,0],[1,1],[1,2],[1,3],[0,3]],[[2,0],[2,1],[1,1],[0,1]]];
