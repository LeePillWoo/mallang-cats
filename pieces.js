// The twelve pieces, one cat each (colour = shape). Shared by the puzzle (puzzle.js, game.js, the level generator) and the cats (cats.js).
// cells: the squares the cat lies on, top-left (0,0), x right, y down — the same as the 점유 좌표 table in cats-v3/notes.md.
// Ubongo rules: a piece may be turned and flipped (mirrored left-right), and a rug never uses the same piece twice.
// cat: the cat's id, 0..11 in the order of the notes.md table. Its model is assets/cat-<cat>.glb, drawn by cats.js makeCat(gltf,id,mirror);
// a cat without a model yet is drawn by game.js as a soft cushion in its colour.
export const PIECES=[
 {id:'L4',cells:[[0,0],[0,1],[0,2],[1,2]],cat:0,name:'살구',color:'#F28A30'},
 {id:'O4',cells:[[0,0],[1,0],[0,1],[1,1]],cat:1,name:'모카',color:'#BD3540'},
 {id:'I3',cells:[[0,0],[0,1],[0,2]],cat:2,name:'후추',color:'#B8AFB8'},
 {id:'I4',cells:[[0,0],[0,1],[0,2],[0,3]],cat:3,name:'밤',color:'#51404C'},
 {id:'S4',cells:[[1,0],[2,0],[0,1],[1,1]],cat:4,name:'토리',color:'#FF786B'},
 {id:'T4',cells:[[0,0],[1,0],[2,0],[1,1]],cat:5,name:'민트',color:'#77CDB0'},
 {id:'I2',cells:[[0,0],[0,1]],cat:6,name:'소라',color:'#73BDE8'},
 {id:'L3',cells:[[0,0],[0,1],[1,1]],cat:7,name:'자두',color:'#91539C'},
 {id:'P5',cells:[[0,0],[1,0],[0,1],[1,1],[0,2]],cat:8,name:'로지',color:'#D77E98'},
 {id:'L5',cells:[[0,0],[0,1],[0,2],[0,3],[1,3]],cat:9,name:'겨자',color:'#E9BE48'},
 {id:'N5',cells:[[0,0],[1,0],[1,1],[2,1],[3,1]],cat:10,name:'다리',color:'#4569B3'},
 {id:'T5',cells:[[0,0],[1,0],[2,0],[1,1],[1,2]],cat:11,name:'콩이',color:'#669044'}];
export const pieceById=Object.fromEntries(PIECES.map(p=>[p.id,p]));
