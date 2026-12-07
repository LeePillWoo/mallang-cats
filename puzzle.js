// Five characters, five nap shapes. Which cat gets which shape is shuffled on every run (game.js).
export const cats=[
 {name:'살구',color:'#f2983c',nag:'살구: "어어, 여긴 내 자리야! 저기 옆에 비었잖아, 저기!"'},
 {name:'모카',color:'#9c6b43',nag:'모카: "…으응, 자리 있어요. 귀찮게…"'},
 {name:'후추',color:'#93898b',nag:'후추: "히익…! 누, 누르지 마세요…"'},
 {name:'밤',color:'#473340',nag:'밤: "실례. 여긴 만석이야." (앞발로 밀어냄)'},
 {name:'토리',color:'#ee7468',nag:'토리: "에잇, 저리 가~!" (장난스럽게 밀어냄)'}
];
// Cells are listed head first, in the order the spine runs through them (the 2x2 is a loaf, handled as a blob).
export const shapes=[
 [[0,0],[0,1],[0,2],[1,2]],
 [[0,0],[1,0],[0,1],[1,1]],
 [[0,0],[0,1],[0,2]],
 [[1,0],[1,1],[1,2],[1,3],[0,3]],
 [[2,0],[2,1],[1,1],[0,1]]
];
export const TIERS=['이지','미듐','하드'];
// The rooms a rug can be laid in (room.js, rooms.js). A rug names its room with `room`; without one it is in the sunny workshop.
export const ROOMS={sunny:'햇살 공방',beach:'해변가',moon:'포근한 달빛',toyshop:'장난감 가게'};
// The rugs. '#' is a cell to nap on, '.' is not (outside the rug, or — when cells surround it — a spot already taken by a cushion or a cup).
// pieces are shape numbers; a shape listed twice is the same cat twice, lying the other way it knows. Harder means a bigger rug in an odder shape,
// more pieces, fewer ways to fill it: `node scripts/check-levels.mjs` counts the ways and writes LEVELS.md.
export const levels=[
 {name:'햇살 한 줌',tier:0,map:['####','####','####'],pieces:[0,1,4]},
 {name:'창가 방석',tier:0,map:['####','####','####','####'],pieces:[0,1,2,3]},
 {name:'오후의 담요',tier:0,map:['#####','#####','#####'],pieces:[0,1,2,4],room:'beach'},
 {name:'고양이 문',tier:1,map:['######','######','##..##','##..##'],pieces:[0,1,2,3,4]},
 {name:'나비 리본',tier:1,map:['##..##','######','######','##..##'],pieces:[0,1,2,3,4],room:'toyshop'},
 {name:'도넛 방석',tier:1,map:['#####','#####','##.##','#####','#####'],pieces:[0,1,2,2,3,3]},
 {name:'고양이 얼굴',tier:2,map:['##..##','##..##','######','##.###','######','.####.'],pieces:[0,1,1,2,3,3,4]},
 {name:'버섯 쿠션',tier:2,map:['.######.','########','###.####','..####..','..####..'],pieces:[0,0,1,1,2,3,3]},
 {name:'웃는 달님',tier:2,map:['#######','#.###.#','#######','###.###','#######'],pieces:[0,1,1,2,2,3,3,4],room:'moon'}
];
export const cellsOf=l=>l.map.flatMap((row,y)=>[...row].flatMap((ch,x)=>ch==='#'?[[x,y]]:[]));
export function normalize(cells){const x=Math.min(...cells.map(c=>c[0])),y=Math.min(...cells.map(c=>c[1]));return cells.map(c=>[c[0]-x,c[1]-y]);}
export function rotate(cells){return normalize(cells.map(([x,y])=>[-y,x]));}
// Every way to fill a rug with its pieces, turned but never mirrored (pieces of the same shape are interchangeable, so swapping them is not a new way).
// Fills the first empty cell in reading order each step, trying every piece left and every turn of it that covers that cell with its own first cell.
export function solve(l,limit=Infinity){const W=Math.max(...l.map.map(r=>r.length)),H=l.map.length,free=new Uint8Array(W*H),left=[0,0,0,0,0],stack=[];let count=0,first=null;
 for(const [x,y] of cellsOf(l))free[y*W+x]=1;for(const p of l.pieces)left[p]++;
 const turns=shapes.map(s=>{const out=[],seen=new Set();let c=s;for(let k=0;k<4;k++,c=rotate(c)){const o=[...c].sort((a,b)=>a[1]-b[1]||a[0]-b[0]),key=o.join(' ');if(!seen.has(key)){seen.add(key);out.push(o);}}return out;});
 if(l.pieces.reduce((a,p)=>a+shapes[p].length,0)!==cellsOf(l).length)return{count:0,first:null};
 const go=from=>{let i=from;while(i<W*H&&!free[i])i++;if(i===W*H){count++;first??=stack.map(s=>({...s}));return count>=limit;}
  for(let p=0;p<5;p++)if(left[p])for(const o of turns[p]){const dx=i%W-o[0][0],dy=(i/W|0)-o[0][1];
   if(!o.every(([x,y])=>x+dx>=0&&x+dx<W&&y+dy<H&&free[(y+dy)*W+x+dx]))continue;
   for(const [x,y] of o)free[(y+dy)*W+x+dx]=0;left[p]--;stack.push({shape:p,cells:o.map(([x,y])=>[x+dx,y+dy])});
   const stop=go(i+1);stack.pop();left[p]++;for(const [x,y] of o)free[(y+dy)*W+x+dx]=1;if(stop)return true;}
  return false;};
 go(0);return{count,first};}
