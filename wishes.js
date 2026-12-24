// The cats' wishes (부탁 깔개): rugs with many ways to fill them, where a cat or two also asks for something — and only one filling grants it all.
// A wish is [kind, who, whom]: 'near' who lies edge to edge with whom, 'apart' who touches whom nowhere, 'nook' who lies beside one of the
// room's things on the rug's taken spots. Edges count, corners do not (the same as social.js). Plain rules, no drawing: used by game.js, by
// scripts/make-wishes.mjs (which made wish-rugs.js) and by scripts/check-wishes.mjs.
import {pieceById,cellsOf,holesOf,solve} from './puzzle.js';
const N4=[[1,0],[-1,0],[0,1],[0,-1]],at=(x,y)=>x+','+y;
const beside=(a,b)=>{const s=new Set(b.map(v=>at(...v)));return a.some(([x,y])=>N4.some(([i,j])=>s.has(at(x+i,y+j))));};

// lying: {piece id: the rug's cells it lies on} for the cats on the rug so far. true / false, or null while someone the wish is about is not there yet.
export function granted([kind,who,whom],lying,l){const a=lying[who];if(!a)return null;if(kind==='nook')return beside(a,holesOf(l));
 const b=lying[whom];return b?beside(a,b)===(kind==='near'):null;}
export const allGranted=(l,lying)=>(l.wishes||[]).every(w=>granted(w,lying,l)===true);
const lyingOf=sol=>Object.fromEntries(sol.map(p=>[p.piece,p.cells]));
// Every filling that grants all the rug's wishes (on an ordinary rug: every filling), as {piece: {m,k,cells}}.
export function fillings(l,limit=Infinity){const out=[];solve(l,limit,s=>{if(allGranted(l,lyingOf(s)))out.push(Object.fromEntries(s.map(p=>[p.piece,{m:p.m,k:p.k,cells:p.cells}])));});return out;}

// Help for whoever is stuck. Of all the ways to finish, take the one that keeps the most cats where they already lie:
// {move: id} — nobody can finish with this cat where it is; {place: id, cells} — a good spot for a cat still waiting; null — nothing to say.
const same=(a,b)=>a.length===b.length&&a.every(v=>b.some(w=>w[0]===v[0]&&w[1]===v[1]));
export function help(l,lying){const ids=Object.keys(lying);let best=null,kept=-1;
 for(const f of fillings(l)){const n=ids.filter(id=>same(lying[id],f[id].cells)).length;if(n>kept){kept=n;best=f;}}
 if(!best)return null;const wrong=ids.find(id=>!same(lying[id],best[id].cells));if(wrong)return{move:wrong};
 const next=l.pieces.filter(id=>!lying[id]).sort((a,b)=>pieceById[b].cells.length-pieceById[a].cells.length)[0];return next?{place:next,cells:best[next].cells}:null;}

// What the room calls its things (rooms.js nook(kind)), and how a wish reads.
export const NOOKS={sunny:['바늘꽂이','찻잔','화분'],beach:['조개','불가사리','모래 양동이'],moon:['별 쿠션','촛불','꽃 쿠션'],toyshop:['블록','고리 쌓기','공']};
const jong=n=>(n.charCodeAt(n.length-1)-0xAC00)%28>0;
export function wishText([kind,who,whom],l){const n=pieceById[who].name,o=kind==='nook'?NOOKS[l.room][l.nook]:pieceById[whom].name;
 return `${n}${jong(n)?'은':'는'} ${kind==='apart'?`${o}${jong(o)?'과':'와'} 떨어져서`:`${o} 옆에서`} 잘래요`;}
