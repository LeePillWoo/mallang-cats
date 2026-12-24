// The rug is full: everybody is happy together for a moment (a photograph is taken of it), then one by one they nod off as the room goes dim.
// The photographs are kept in this browser only, one per rug, small; the stage list shows them. Without storage there are simply none.
import {say,doze} from './cats.js';
import {sound} from './sound.js';
// what each cat (by id, pieces.js) says before it falls asleep
const NIGHT=['살구: "딱 맞네, 딱 맞아! 나 하나도 안 졸려… 음냐."','모카: "…이제 아무도 깨우지 말기."','후추: "다 같이 있으니까… 안 무서워요."','밤: "흠. 나쁘지 않은 자리야."',
 '토리: "조금만 자고 또 놀자~!"','민트: "꿈에서 이어서 만나요…"','소라: "소라 자리, 여기 맞죠? 헤헤…"','자두: "꽃잎도 안 흐트러졌고, 완벽해."',
 '로지: "다들 포근하니? 그럼 잘 자렴."','겨자: "이 배치, 내 다음 그림으로 하지."','다리: "오늘 탐험은 여기까지! 쿨쿨."','콩이: "햇볕 한 줌, 고양이 한 줌… 잘 자요."'];
const KEY='mallang-photo:',SMILE=2.2,view=document.querySelector('#viewport');let nap=null;
const shoot=()=>{if(!nap?.shot){if(nap)nap.shot=true;try{localStorage.setItem(KEY+nap.key,nap.snap());}catch{}}};
export const photo=key=>{try{return localStorage.getItem(KEY+key);}catch{return null;}};
// snap: draws the photograph (a data URL); status: the line under the rug
export function start(cats,t,key,snap,status){nap={cats,t0:t,key,snap,status,n:0,slept:0,shot:false};view.classList.remove('napping');}
export function stop(leaving){if(!nap)return;if(leaving)shoot();nap=null;view.classList.remove('napping');}
// Every frame, after the neighbours (social.js) have had their say.
export function update(t){if(!nap)return;const e=t-nap.t0,{cats}=nap;
 while(nap.n<cats.length&&e>.35+nap.n*.22){const c=cats[nap.n++];say(c,'heart',1.7);c.wob=1.2;c.sqv=-2;if(nap.n%2)sound('happy',c.id);} // a little hop of joy each, in turn
 if(e<SMILE)for(const c of cats)c.soc??={face:'content'};
 if(e>1.5)shoot();
 if(e>SMILE&&!nap.said){nap.said=true;view.classList.add('napping');nap.status(NIGHT[cats[Math.random()*cats.length|0].id]);}
 while(nap.slept<cats.length&&e>SMILE+.3+nap.slept*.45){const c=cats[nap.slept++];if(!c.cushion&&!c.soc){doze(c);c.next=t+25;}}}
