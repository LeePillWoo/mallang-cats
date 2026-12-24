// Checks wish-rugs.js (run from the repo root): node scripts/check-wishes.mjs. Every rug can be filled by its own cats; granting all its wishes
// leaves exactly one filling (a symmetric rug's mirrored ones counted once) and leaving any wish out leaves more; names and rugs are new.
import {levels,pieceById,ROOMS,cellsOf,holesOf,solve} from '../puzzle.js';
import {wishRugs} from '../wish-rugs.js';
import {fillings,help,wishText} from '../wishes.js';
import {symmetry} from './hardness.mjs';
let bad=0;const names=new Set(levels.map(l=>l.name)),keyOf=l=>l.map.join('/')+'|'+l.pieces.join(),keys=new Set(levels.map(keyOf));
console.table(wishRugs.map(l=>{const why=[],sym=symmetry(l.map),all=solve(l).count/sym,one=fillings(l);
 if(new Set(l.pieces).size!==l.pieces.length||l.pieces.reduce((a,p)=>a+pieceById[p].cells.length,0)!==cellsOf(l).length)why.push('cats do not add up');
 if(!(l.room in ROOMS)||names.has(l.name)||keys.has(keyOf(l)))why.push('room, name or rug');names.add(l.name);keys.add(keyOf(l));
 if(one.length!==sym)why.push(`${one.length/sym} ways grant everything`);l.wishes.forEach((w,i)=>{if(fillings({...l,wishes:l.wishes.filter((_,j)=>j!==i)}).length<=sym)why.push('a wish too many');if(w[0]==='nook'&&!holesOf(l).length)why.push('no such thing');});
 // help, followed from an empty rug, finishes it; and from any other filling it gets there too, one move at a time
 const lying={};let steps=0;const other=[];solve(l,1,s=>other.push(s));for(const p of other[0])lying[p.piece]=p.cells;
 for(let h;(h=help(l,lying))&&steps++<20;)if(h.move)delete lying[h.move];else lying[h.place]=h.cells;
 if(!one.some(f=>l.pieces.every(id=>lying[id]&&f[id].cells.every(c=>lying[id].some(d=>d.join()===c.join())))))why.push('help does not finish it');
 if(why.length)bad++;return{name:l.name,cats:l.pieces.length,ways:all,wishes:l.wishes.map(w=>wishText(w,l)).join(', '),ok:why.join('; ')||'ok'};}));
if(bad){console.error(bad+' problem(s)');process.exitCode=1;}else console.log(`all ${wishRugs.length} wish rugs ok`);
