// The rug checker (run from the repo root): node scripts/check-levels.mjs
// Every rug in levels.js must be fillable by its own cats, each cat a different piece that exists, their cells adding up to the rug's,
// its tier matching its number of cats (3 easy, 4 medium, 5 hard), its room real and its name its own. Exits non-zero otherwise.
// (LEVELS.md is written by scripts/make-levels.mjs, which made the rugs.)
import {levels,pieceById,TIERS,ROOMS,cellsOf,solve} from '../puzzle.js';

let bad=0;const names=new Set();
const rows=levels.map((l,i)=>{const t0=performance.now(),{count}=solve(l,1000),ms=performance.now()-t0,size=l.pieces.reduce((a,id)=>a+(pieceById[id]?.cells.length??0),0),why=[];
 if(!l.pieces.every(id=>pieceById[id]))why.push('unknown piece');if(new Set(l.pieces).size!==l.pieces.length)why.push('a piece twice');
 if(size!==cellsOf(l).length)why.push(`pieces ${size} ≠ cells ${cellsOf(l).length}`);if(!count)why.push('cannot be filled');
 if(l.tier!==l.pieces.length-3)why.push('tier ≠ pieces−3');if(!(l.room in ROOMS))why.push('no such room');if(names.has(l.name))why.push('name used twice');names.add(l.name);
 if(why.length)bad++;return{'#':i+1,name:l.name,tier:TIERS[l.tier],room:l.room,cells:cellsOf(l).length,pieces:l.pieces.join(' '),solutions:count>=1000?'1000+':count,ms:+ms.toFixed(1),ok:why.join(', ')||'ok'};});
console.table(rows);
if(bad){console.error(bad+' rug(s) failed');process.exitCode=1;}else console.log(`all ${levels.length} rugs ok`);
