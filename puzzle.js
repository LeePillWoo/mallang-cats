// Five characters, five nap shapes. Which cat gets which shape is shuffled on every run (game.js).
export const cats=[
 {name:'살구',color:'#f2983c',pitch:540,nag:'살구: "어어, 여긴 내 자리야! 저기 옆에 비었잖아, 저기!"'},
 {name:'모카',color:'#9c6b43',pitch:680,nag:'모카: "…으응, 자리 있어요. 귀찮게…"'},
 {name:'후추',color:'#93898b',pitch:770,nag:'후추: "히익…! 누, 누르지 마세요…"'},
 {name:'밤',color:'#473340',pitch:440,nag:'밤: "실례. 여긴 만석이야." (앞발로 밀어냄)'},
 {name:'토리',color:'#ee7468',pitch:880,nag:'토리: "에잇, 저리 가~!" (장난스럽게 밀어냄)'}
];
// Cells are listed head first, in the order the spine runs through them (the 2x2 is a loaf, handled as a blob).
export const shapes=[
 [[0,0],[0,1],[0,2],[1,2]],
 [[0,0],[1,0],[0,1],[1,1]],
 [[0,0],[0,1],[0,2]],
 [[1,0],[1,1],[1,2],[1,3],[0,3]],
 [[2,0],[2,1],[1,1],[0,1]]
];
export const levels=[
 {name:'햇살 한 조각',w:5,h:4,spots:[[0,0],[1,0],[3,0],[3,0],[0,2]]},
 {name:'창가의 긴 낮잠',w:4,h:5,spots:[[0,0],[0,0],[0,0],[0,0],[0,0]],turn:true},
 {name:'작은 발자국 정원',w:6,h:4,spots:[[0,0],[1,0],[4,0],[4,0],[1,2]]},
 {name:'달빛 아래 모여요',w:5,h:5,spots:[[0,0],[1,0],[3,1],[3,1],[0,3]]}
];
export function normalize(cells){const x=Math.min(...cells.map(c=>c[0])),y=Math.min(...cells.map(c=>c[1]));return cells.map(c=>[c[0]-x,c[1]-y]);}
export function rotate(cells){return normalize(cells.map(([x,y])=>[-y,x]));}
// Solved board per shape index.
export function solution(n){if(!levels[n].turn)return shapes.map((d,i)=>d.map(([x,y])=>[x+levels[n].spots[i][0],y+levels[n].spots[i][1]]));return solution(0).map(cs=>cs.map(([x,y])=>[3-y,x]));}
