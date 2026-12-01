export const designs=[
 {name:'살구',color:'#edbc8c',light:'#ffe0b3',ink:'#8d654c',cells:[[0,0],[0,1],[0,2],[1,2]],pitch:540,pattern:'stripe'},
 {name:'우유',color:'#eee2cf',light:'#fff9eb',ink:'#8b7864',cells:[[0,0],[1,0],[0,1],[1,1]],pitch:680,pattern:'patch'},
 {name:'라일락',color:'#bdb3d9',light:'#e5def5',ink:'#746887',cells:[[0,0],[0,1],[0,2]],pitch:770,pattern:'star'},
 {name:'쑥떡',color:'#a9bca0',light:'#dbe8c9',ink:'#667d60',cells:[[1,0],[1,1],[1,2],[1,3],[0,3]],pitch:440,pattern:'freckle'},
 {name:'분홍콩',color:'#e9b4bc',light:'#ffe0df',ink:'#a17179',cells:[[2,0],[0,1],[1,1],[2,1]],pitch:880,pattern:'heart'}
];
export const levels=[
 {name:'햇살 한 조각',w:5,h:4,spots:[[0,0],[1,0],[3,0],[3,0],[0,2]]},
 {name:'창가의 긴 낮잠',w:4,h:5,spots:[[0,0],[0,0],[0,0],[0,0],[0,0]],turn:true},
 {name:'작은 발자국 정원',w:6,h:4,spots:[[0,0],[1,0],[4,0],[4,0],[1,2]]},
 {name:'달빛 아래 모여요',w:5,h:5,spots:[[0,0],[1,0],[3,1],[3,1],[0,3]]}
];
export function normalize(cells){const x=Math.min(...cells.map(c=>c[0])),y=Math.min(...cells.map(c=>c[1]));return cells.map(c=>[c[0]-x,c[1]-y]);}
export function rotate(cells){return normalize(cells.map(([x,y])=>[-y,x]));}
export function solution(n){if(!levels[n].turn)return designs.map((d,i)=>d.cells.map(([x,y])=>[x+levels[n].spots[i][0],y+levels[n].spots[i][1]]));return solution(0).map(cs=>cs.map(([x,y])=>[3-y,x]));}
