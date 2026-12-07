// One-page pictures of the rugs, drawn in the browser over the game page (scripts/film-flip.cjs sheet | shapes | chart screenshots them):
//   levels()  all the rugs by tier, each filled one way (colour = cat, ↔ = laid flipped), the room's things as dots, how hard it measured
//   shapes()  every hand-drawn rug room by room, the ones in the game marked with their tier
//   chart()   how hard each tier measures, one dot a rug, on a log scale, with each tier's median
import {levels,pieceById,TIERS,TIER_CATS,ROOMS,holesOf,solve} from '../puzzle.js';
import {hardness} from './hardness.mjs';
import {SILHOUETTES} from './silhouettes.mjs';

const ROOM_INK={sunny:'#efc15e',beach:'#7fcbb3',moon:'#a596d8',toyshop:'#e79a86'},TIER_INK=['#e9b48a','#d98a5c','#b8603c','#7f3a25'];
const page=(title,lead,css='')=>{document.body.innerHTML=`<style>body{background:#f7efe0;font-family:"Malgun Gothic",sans-serif;color:#51463a;margin:0;padding:24px}h1{margin:0 0 6px;font-size:26px}h2{margin:22px 0 10px;font-size:18px}
 .g{display:flex;flex-wrap:wrap;gap:10px}.r{background:#fffdf6;border-radius:14px;border-top:5px solid var(--room);padding:8px 10px;display:grid;gap:5px;justify-items:center;min-width:120px}.r b{font-size:13px}.r small{font-size:11px;color:#8a7f6b}
 .k{display:flex;gap:5px;flex-wrap:wrap;justify-content:center;font-size:10px;max-width:190px}.k i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:2px;vertical-align:-1px}.chip{border-radius:9px;padding:0 6px;font-size:10px;font-weight:700;color:#fff8ec}.off{opacity:.45}${css}</style><h1></h1><div class="lead"></div>`;
 document.querySelector('h1').textContent=title;document.querySelector('.lead').textContent=lead;};
const card=(room,top,name,svg,foot='')=>{const d=document.createElement('div');d.className='r';d.style.setProperty('--room',ROOM_INK[room]);d.innerHTML=`<small>${top}</small><b></b>${svg}${foot}`;d.querySelector('b').textContent=name;return d;};
function rugSvg(map,S,fill=()=>'#f3e6c6',edge=()=>false){const w=map[0].length,h=map.length,holes=new Set(holesOf({map}).map(v=>v.join()));let svg=`<svg width="${w*S+4}" height="${h*S+4}">`;
 map.forEach((row,y)=>[...row].forEach((ch,x)=>{if(holes.has(x+','+y))svg+=`<circle cx="${x*S+2+S/2}" cy="${y*S+2+S/2}" r="${S*.28}" fill="#c9715f"/>`;if(ch!=='#')return;
  svg+=`<rect x="${x*S+2}" y="${y*S+2}" width="${S}" height="${S}" fill="${fill(x,y)}" stroke="#fffdf6" stroke-width="1.5"/>`;
  for(const [dx,dy,x1,y1,x2,y2] of [[1,0,1,0,1,1],[-1,0,0,0,0,1],[0,1,0,1,1,1],[0,-1,0,0,1,0]])if(edge(x,y,x+dx,y+dy)||map[y+dy]?.[x+dx]!=='#')svg+=`<line x1="${(x+x1)*S+2}" y1="${(y+y1)*S+2}" x2="${(x+x2)*S+2}" y2="${(y+y2)*S+2}" stroke="#5b2b3a" stroke-width="2.2" stroke-linecap="round"/>`;}));
 return svg+'</svg>';}

export function levelsSheet(){page(`말랑한 오후 · 낮잠 자리 ${levels.length}판`,'단계마다 쉬운(탐색 수가 적은) 판부터. 색 = 고양이, ↔ = 뒤집어 놓은 조각, 붉은 점 = 그 방 소품이 놓인 막힌 칸, 위 띠 색 = 방, ✎ 표시 없음 = 무작위 모양.');
 TIERS.forEach((name,t)=>{const h=document.createElement('h2'),g=document.createElement('div');g.className='g';const mine=levels.filter(l=>l.tier===t);h.textContent=`${name} — 고양이 ${TIER_CATS[t]}마리, ${mine.length}판`;document.body.append(h,g);
  levels.forEach((l,i)=>{if(l.tier!==t)return;const {first,count}=solve(l,2000),col={};first.forEach(p=>p.cells.forEach(([x,y])=>col[x+','+y]=p));const drawn=Object.values(SILHOUETTES).some(list=>list.some(s=>s[0]===l.name));
   g.append(card(l.room,`${String(i+1).padStart(2,'0')} · ${ROOMS[l.room]} · 탐색 ${hardness(l).nodes}`,l.name+(drawn?' ✎':''),rugSvg(l.map,20,(x,y)=>pieceById[col[x+','+y].piece].color,(x,y,u,v)=>col[u+','+v]&&col[u+','+v]!==col[x+','+y]),
    `<div class="k">${first.map(p=>`<span><i style="background:${pieceById[p.piece].color}"></i>${pieceById[p.piece].name}${p.m?' ↔':''}</span>`).join('')}</div><small>풀이 ${count>=2000?'2000+':count}</small>`));});});}

export function shapesSheet(){const used=new Map(levels.map(l=>[l.name,l]));let n=0;
 page('','');for(const [room,list] of Object.entries(SILHOUETTES)){const h=document.createElement('h2'),g=document.createElement('div');g.className='g';h.textContent=`${ROOMS[room]} — ${list.length}개 (게임에 ${list.filter(s=>used.has(s[0])).length}개)`;document.body.append(h,g);
  for(const [name,,rows] of list){n++;const l=used.get(name),map=rows.map(r=>r.replaceAll('o','.')),cells=map.join('').split('#').length-1;
   const c=card(room,`${cells}칸`,name,rugSvg(map,16),l?`<span class="chip" style="background:${TIER_INK[l.tier]}">${TIERS[l.tier]}${l.map.join()!==map.join()?' · 소품 +'+(holesOf(l).length-holesOf({map}).length):''}</span>`:'<small>안 씀</small>');if(!l)c.classList.add('off');g.append(c);}}
 document.querySelector('h1').textContent=`손으로 그린 실루엣 ${n}개`;document.querySelector('.lead').textContent='방마다 그 방에서 볼 법한 물건 모양. 붉은 점 = 그린 그대로의 막힌 칸(소품 자리). "소품 +n" = 생성기가 소품을 n개 더 놓은 변형으로 쓰임. 흐린 것 = 이번 100판에 안 쓰임(조건에 맞는 고양이 묶음이 없거나, 거의 같은 모양이 이미 뽑힘).';}

export function chartSheet(){const W=1100,L=150,R=40,T=50,row=96,H=T+row*4+60,data=TIERS.map((_,t)=>levels.filter(l=>l.tier===t).map(l=>hardness(l).nodes).sort((a,b)=>a-b)),lo=Math.log(2.5),hi=Math.log(128),X=v=>L+(Math.log(v)-lo)/(hi-lo)*(W-L-R);
 const med=a=>a.length%2?a[a.length>>1]:(a[a.length/2-1]+a[a.length/2])/2;
 page('단계별 어려움 지표 (탐색 수)','탐색 수 = 풀이기가 깔개를 다 채울 때까지 고양이를 놓아 본 횟수(가장 갈 데가 적은 칸부터, 막히면 되돌아감, 8방향 평균). 점 하나가 한 판, 세로 막대가 중앙값, 가로축은 로그 눈금.','svg text{font-family:"Malgun Gothic",sans-serif}');
 let s=`<svg width="${W}" height="${H}" style="background:#fffdf6;border-radius:16px;margin-top:14px">`;
 for(const v of [3,4,6,8,12,16,24,32,48,64,96,128]){s+=`<line x1="${X(v)}" x2="${X(v)}" y1="${T-10}" y2="${T+row*4}" stroke="#efe3c8"/><text x="${X(v)}" y="${T+row*4+20}" font-size="12" fill="#8a7f6b" text-anchor="middle">${v}</text>`;}
 data.forEach((a,t)=>{const y=T+row*t+row/2,m=med(a);s+=`<text x="${L-14}" y="${y+5}" font-size="15" font-weight="700" fill="#51463a" text-anchor="end">${TIERS[t]}</text>`;
  const seen={};a.forEach(v=>{const k=Math.round(X(v)/7);seen[k]=(seen[k]??0)+1;const dy=((seen[k]-1)%5-2)*9;s+=`<circle cx="${X(v)}" cy="${y+dy}" r="4.5" fill="${TIER_INK[t]}" stroke="#fffdf6" stroke-width="2"><title>${TIERS[t]} ${v}</title></circle>`;});
  s+=`<line x1="${X(m)}" x2="${X(m)}" y1="${y-36}" y2="${y+26}" stroke="#51463a" stroke-width="2.5" stroke-linecap="round"/><text x="${X(m)+8}" y="${y-30}" font-size="13" fill="#51463a">중앙값 ${+m.toFixed(1)} (${a.length}판, ${a[0]}–${a.at(-1)})</text>`;});
 s+=`<text x="${(L+W-R)/2}" y="${H-12}" font-size="13" fill="#8a7f6b" text-anchor="middle">탐색 수 (로그 눈금)</text></svg>`;
 const table=`<table style="margin-top:14px;border-collapse:collapse;font-size:14px;background:#fffdf6">${['<tr><th>단계</th><th>판</th><th>최소</th><th>중앙값</th><th>최대</th></tr>',...data.map((a,t)=>`<tr><td>${TIERS[t]}</td><td>${a.length}</td><td>${a[0]}</td><td><b>${+med(a).toFixed(1)}</b></td><td>${a.at(-1)}</td></tr>`)].join('')}</table><style>td,th{padding:6px 14px;border-bottom:1px solid #efe3c8;text-align:right}td:first-child,th:first-child{text-align:left}</style>`;
 document.body.insertAdjacentHTML('beforeend',s+table);}
