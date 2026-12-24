// How hard a rug is, measured (scripts/make-levels.mjs picks and orders rugs by it, scripts/check-levels.mjs reports it).
// hardness(l) -> {nodes, forced, tight}
//   nodes: how many cats a careful solver lays down before the rug is full. It always works on the spot the fewest cats can still reach
//     (the way a person starts at the tight corner), puts a cat there, and takes it back when some spot can no longer be reached.
//     Ties go in reading order, so the count is taken on the rug in all eight turns and flips (with the cats tried in a turned order too)
//     and averaged. A rug that falls into place counts its number of cats; every wrong turn adds to it.
//   forced: spots on the empty rug that only one of its cats can reach at all ("this can only be X"), the obvious first move.
//   tight: the fewest ways any one spot of the empty rug can be covered (1: some spot takes exactly one cat lying exactly one way).
import {pieceById,ways,TIER_CATS} from '../puzzle.js';

// What each tier asks of a rug (scripts/make-levels.mjs picks by it, scripts/check-levels.mjs checks by it). nodes: [from, below].
//   쉬움 3 cats that fall into place; 보통 4 cats; 어려움 5 cats, at most three ways to fill it; 매우 어려움 5 cats, one way only, at most one
//   small cat (소라 I2, 자두 L3, 후추 I3), at least three of the big jagged ones (다리 N5, 콩이 T5, 로지 P5, 겨자 L5), no spot only one cat
//   can reach and none that only one cat lying one way can, and the most searching of all.
export const SMALL=['I2','L3','I3'],FIVE=['N5','T5','P5','L5'];
export const BANDS=[{nodes:[3,6.5]},{nodes:[6.5,16]},{nodes:[16,40],unique:3},{nodes:[40,Infinity],unique:1,small:1,five:3,forced:0,tight:2}].map((b,t)=>({k:TIER_CATS[t],...b}));
// why a rug does not belong in tier t ([] when it does); unique: its ways to fill it, a symmetric rug's mirrored fillings counted once
export function misfit(l,t,unique,h=hardness(l)){const b=BANDS[t],why=[],n=id=>l.pieces.filter(p=>id.includes(p)).length;
 if(l.pieces.length!==b.k)why.push(`${l.pieces.length} cats, not ${b.k}`);if(b.unique&&unique>b.unique)why.push(`${unique} ways`);
 if(b.small!==undefined&&n(SMALL)>b.small)why.push(`${n(SMALL)} small cats`);if(b.five&&n(FIVE)<b.five)why.push(`${n(FIVE)} big cats`);
 if(h.nodes<b.nodes[0]||h.nodes>=b.nodes[1])why.push(`searched ${h.nodes}`);if(b.forced!==undefined&&h.forced>b.forced)why.push(`${h.forced} forced spots`);if(b.tight&&h.tight<b.tight)why.push(`a spot with ${h.tight} way`);
 return why;}
// how many of the eight turns and flips leave the rug as it is (1: none but itself)
export const symmetry=map=>turn8(map).filter(m=>m.join('/')===map.join('/')).length;

export const turn8=map=>{const H=map.length,W=map[0].length,at=(x,y)=>map[y][x],out=[];
 for(const f of [0,1])for(let k=0;k<4;k++){const w=k%2?H:W,h=k%2?W:H,rows=[];
  for(let y=0;y<h;y++){let r='';for(let x=0;x<w;x++){let [u,v]=k===0?[x,y]:k===1?[y,H-1-x]:k===2?[W-1-x,H-1-y]:[W-1-y,x];if(f)u=W-1-u;r+=at(u,v);}rows.push(r);}out.push(rows);}
 return out;};

// every way each cat can lie on the empty rug: [{p, cells:[index]}], and for each spot the ways that cover it
function placements(map,ids){const H=map.length,W=map[0].length,free=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(map[y][x]==='#')free.push(y*W+x);
 const on=new Set(free),list=[];ids.forEach((id,p)=>{for(const o of ways(pieceById[id].cells))for(let dy=0;dy<H;dy++)for(let dx=0;dx<W;dx++){
  const cs=o.cells.map(([x,y])=>[x+dx,y+dy]);if(cs.every(([x,y])=>x<W&&y<H&&on.has(y*W+x)))list.push({p,cells:cs.map(([x,y])=>y*W+x)});}});
 const by=new Map(free.map(i=>[i,[]]));for(const pl of list)for(const i of pl.cells)by.get(i).push(pl);return{free,by};}

function search(map,ids){const {free,by}=placements(map,ids),taken=new Set(),used=ids.map(()=>0);let nodes=0;
 const ok=pl=>!used[pl.p]&&pl.cells.every(i=>!taken.has(i));
 const go=()=>{let best=null,bn=1e9;for(const i of free){if(taken.has(i))continue;let n=0;for(const pl of by.get(i))if(ok(pl))n++;if(n<bn){bn=n;best=i;if(!n)break;}}
  if(best===null)return true;if(!bn)return false;
  for(const pl of by.get(best)){if(!ok(pl))continue;nodes++;used[pl.p]=1;pl.cells.forEach(i=>taken.add(i));const done=go();used[pl.p]=0;pl.cells.forEach(i=>taken.delete(i));if(done)return true;}
  return false;};
 return go()?nodes:Infinity;}

export function hardness(l){const k=l.pieces.length,runs=turn8(l.map).map((m,s)=>search(m,l.pieces.map((_,i)=>l.pieces[(i+s)%k])));
 const {by}=placements(l.map,l.pieces);let forced=0,tight=1e9;for(const pls of by.values()){if(new Set(pls.map(pl=>pl.p)).size===1)forced++;tight=Math.min(tight,pls.length);}
 return{nodes:+(runs.reduce((a,b)=>a+b,0)/runs.length).toFixed(2),forced,tight};}
