// The rug checker (run from the repo root): node scripts/check-levels.mjs
// Every rug in levels.js must be fillable by its own cats, each cat a different piece that exists, their cells adding up to the rug's, its
// room real, its name its own, its things (nook) only where it has taken spots, and it must belong in its tier by every rule of
// scripts/hardness.mjs (cats, ways to fill it, small and big cats, how hard it measures). Prints each tier's spread and exits non-zero otherwise.
// (LEVELS.md is written by scripts/make-levels.mjs, which made the rugs.)
import {levels,pieceById,TIERS,ROOMS,cellsOf,holesOf,solve} from '../puzzle.js';
import {hardness,misfit,symmetry} from './hardness.mjs';

let bad=0;const names=new Set(),keys=new Set(),by=TIERS.map(()=>[]);
const rows=levels.map((l,i)=>{const {count}=solve(l,1000),size=l.pieces.reduce((a,id)=>a+(pieceById[id]?.cells.length??0),0),h=hardness(l),unique=Math.ceil(count/symmetry(l.map)),why=[];
 if(!l.pieces.every(id=>pieceById[id]))why.push('unknown piece');if(new Set(l.pieces).size!==l.pieces.length)why.push('a piece twice');
 if(size!==cellsOf(l).length)why.push(`pieces ${size} ≠ cells ${cellsOf(l).length}`);if(!count)why.push('cannot be filled');
 if(!(l.room in ROOMS))why.push('no such room');if(names.has(l.name))why.push('name used twice');names.add(l.name);
 const k=l.map.join('/')+'|'+l.pieces.join();if(keys.has(k))why.push('same rug twice');keys.add(k); // game.js keeps finished rugs by this key
 if(l.nook!==undefined&&!(holesOf(l).length&&[0,1,2].includes(l.nook)))why.push('nook without a taken spot');
 if(count)why.push(...misfit(l,l.tier,unique,h));by[l.tier]?.push(h.nodes);
 if(why.length)bad++;return{'#':i+1,name:l.name,tier:TIERS[l.tier],room:l.room,cells:cellsOf(l).length,pieces:l.pieces.join(' '),ways:count>=1000?'1000+':count,unique,nodes:h.nodes,ok:why.join(', ')||'ok'};});
console.table(rows);
const q=(a,p)=>{a=[...a].sort((x,y)=>x-y);const i=(a.length-1)*p,lo=Math.floor(i);return+(a[lo]+(a[Math.ceil(i)]-a[lo])*(i-lo)).toFixed(1);};
console.table(TIERS.map((t,i)=>({tier:t,rugs:by[i].length,min:q(by[i],0),median:q(by[i],.5),max:q(by[i],1)})));
for(let t=1;t<TIERS.length;t++)if(!(q(by[t],.5)>q(by[t-1],.5))){console.error(`${TIERS[t]} is not harder than ${TIERS[t-1]} by its median`);bad++;}
if(bad){console.error(bad+' problem(s)');process.exitCode=1;}else console.log(`all ${levels.length} rugs ok`);
