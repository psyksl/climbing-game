import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Vector3} from 'three';
import {buildCharacter} from '../src/rig.js';
import {makeSim} from '../src/sim.js';
import {buildHuman,makeRetarget} from '../src/human.js';
import {makeGymData} from '../src/world.js';
import {catchWall,prepareFalling,catchHand,fallingStart} from './fall_regrab_scene.mjs';
if(!process.env.ACTSF||!process.env.CLIPS)throw Error('ACTSF와 CLIPS가 필요하다');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),acts=read(process.env.ACTSF),clips=read(process.env.CLIPS),V=()=>new Vector3();
const invalid=i=>catchHand(i,[8,3.15,.3]);
const cases=[
 {name:'samePointYaw90',yaw:Math.PI/2,cmd:[catchHand(0,[0,3.15,.3]),catchHand(1,[0,3.15,.3])],hands:[true,true]},
 {name:'pairYaw180',yaw:Math.PI,cmd:[catchHand(0),catchHand(1)],hands:[true,true]},
 {name:'raisedPair',dy:1.25,cmd:[catchHand(0),catchHand(1)],hands:[true,true]},
 {name:'left',cmd:[catchHand(0)],hands:[true,false]},
 {name:'right',cmd:[catchHand(1)],hands:[false,true]},
 {name:'pairLR',cmd:[catchHand(0),catchHand(1)],hands:[true,true]},
 {name:'pairRL',cmd:[catchHand(1),catchHand(0)],hands:[true,true]},
 {name:'blockedMatch',blocked:true,cmd:[catchHand(0,[0,3.15,.3]),catchHand(1,[0,3.15,.3])],hands:[true,false]},
 {name:'samePoint',cmd:[catchHand(0,[0,3.15,.3]),catchHand(1,[0,3.15,.3])],hands:[true,true]},
 {name:'leftValidRightMiss',cmd:[catchHand(0),invalid(1)],hands:[true,false]},
 {name:'leftMissRightValid',cmd:[catchHand(1),invalid(0)],hands:[false,true]},
 {name:'replaceSameHand',cmd:[invalid(0),catchHand(0)],hands:[true,false]},
 {name:'latestSameHandMiss',cmd:[catchHand(0),invalid(0)],hands:null},
 {name:'bothMiss',cmd:[invalid(0),invalid(1)],hands:null},
 {name:'tooFast',cmd:[catchHand(0),catchHand(1)],vy:-6,hands:null},
 {name:'joinAfter60ms',cmd:[catchHand(0)],later:[8,catchHand(1)],hands:[true,true]},
 {name:'joinRightThenLeft',cmd:[catchHand(1)],later:[8,catchHand(0)],hands:[true,true]},
 {name:'narrowOneHand',width:.11,cmd:[catchHand(0,[0,3.15,.3]),catchHand(1,[0,3.15,.3])],hands:[true,false]},
 {name:'cancelBoth',start:{pos:[0,8,.65],yaw:Math.PI},cmd:[catchHand(0),catchHand(1)],cancel:[1,[{type:'handCancel',i:0},{type:'handCancel',i:1}]],hands:null},
 {name:'releaseBoth',start:{pos:[0,8,.65],yaw:Math.PI},cmd:[catchHand(0),catchHand(1)],cancel:[1,[{type:'release',limb:'hand',i:0},{type:'release',limb:'hand',i:1}]],hands:null},
 {name:'expiry',start:{pos:[0,8,.65],yaw:Math.PI},cmd:[catchHand(0)],hands:null},
 {name:'waitUntilReach',start:{pos:[0,2.2,.65],yaw:Math.PI},cmd:[catchHand(0)],hands:[true,false]},
 {name:'cancelLeftKeepRight',start:{pos:[0,2.2,.65],yaw:Math.PI},cmd:[catchHand(0),catchHand(1)],cancel:[1,[{type:'handCancel',i:0}]],hands:[false,true]},
 {name:'landingClears',start:{pos:[0,.08,.65],yaw:Math.PI},cmd:[catchHand(0)],hands:null},
];
function run(c,old){
 globalThis.OLDCCTWOCATCH=old;
 const data=catchWall({width:c.width,height:3.15+(c.dy||0)});if(c.blocked)data.따로선것.push({이름:'오른손 공간 막힘',최소:[.07,3.13,.25],최대:[.13,3.25,.4],바깥:[0,0,1]});
 const rig=buildCharacter(),world=makeGymData(data),yaw=c.yaw||0,axis=new Vector3(0,1,0);
 const transform=p=>new Vector3(...p).add(new Vector3(0,c.dy||0,0)).applyAxisAngle(axis,yaw).toArray();
 if(yaw)for(const b of world.boxes){const lo=b.min.clone(),hi=b.max.clone(),points=[];for(const x of [lo.x,hi.x])for(const y of [lo.y,hi.y])for(const z of [lo.z,hi.z])points.push(new Vector3(x,y,z).applyAxisAngle(axis,yaw));b.min.copy(points[0]);b.max.copy(points[0]);for(const p of points){b.min.min(p);b.max.max(p);}b.face?.applyAxisAngle(axis,yaw);}
 const sim=makeSim(rig,world,clips,acts);sim.noStat=true;const baseStart=c.start||fallingStart;prepareFalling(sim,{start:{pos:transform(baseStart.pos),yaw:baseStart.yaw+yaw},vy:c.vy});
 const human=buildHuman(),retarget=makeRetarget(rig,human);retarget.bind(sim);
 let caughtAt=null,groundAt=null,minY=Infinity,handGap=0,allHandGap=0,gripGap=0,seenBoth=false,landedPending=null;const trace=[];
 for(let tick=0;tick<300;tick++){
  const cmd=tick===0?c.cmd:c.later?.[0]===tick?[c.later[1]]:c.cancel?.[0]===tick?c.cancel[1]:[];
  sim.step({cmd:cmd.map(x=>x.p?{...x,p:transform(x.p)}:x)});const A=sim.climb.act;
  trace.push([...sim.body.pos.toArray(),...sim.body.vel.toArray(),...['hand.L','hand.R'].flatMap(n=>rig.bones[n].getWorldPosition(V()).toArray())].map(x=>+x.toFixed(8)));minY=Math.min(minY,sim.body.pos.y);
  if(sim.climb.on&&caughtAt===null)caughtAt=sim.tick;
  if(sim.body.onGround&&groundAt===null){groundAt=sim.tick;landedPending=!!(sim.climb.ccClick||sim.climb.ccAirClicks?.some(Boolean));}
  if(A?.hw?.every(Boolean))seenBoth=true;
  for(const [i,s]of ['l','r'].entries()){
   const w=human.bones['hand_'+s].getWorldPosition(V()),control=rig.bones['hand.'+(i?'R':'L')].getWorldPosition(V());allHandGap=Math.max(allHandGap,w.distanceTo(control));if(A?.hw?.[i]&&sim.tick>caughtAt+30)handGap=Math.max(handGap,w.distanceTo(control));
   if(A?.hw?.[i]&&sim.tick>caughtAt+60)gripGap=Math.max(gripGap,control.distanceTo(A.hw[i]));
  }
 }
 const hands=sim.climb.act?.hw?.map(Boolean)||null,x=sim.body.pos.x;
 if(!sim.climb.on)for(let i=0;i<60;i++)sim.step({mx:.7});
 const result={name:c.name,old,traceHash:createHash('sha256').update(JSON.stringify(trace)).digest('hex'),caughtAt,groundAt,hands,seenBoth,minY,handGap,allHandGap,gripGap,pending:!!(sim.climb.ccClick||sim.climb.ccAirClicks?.some(Boolean)),landedPending,walked:sim.body.pos.x-x,ground:sim.body.onGround,events:sim.climb.log.map(e=>e.why).filter(Boolean)};
 if(!old){assert.deepEqual(hands,c.hands,c.name+': 손별 결과');assert.ok(handGap<.001,c.name+': 화면 손 접점');assert.ok(minY>=-.001,c.name+': 바닥 통과 없음');if(c.hands){assert.equal(groundAt,null,c.name+': 재잡기 후 추락 정지');assert.ok(gripGap<.025,c.name+': 잡은 손 유지');}else{assert.ok(result.ground&&Math.abs(result.walked)>.2,c.name+': 착지 뒤 걷기');assert.equal(result.pending,false,c.name+': 낡은 공중 명령 없음');}}
 return result;
}
const out=[];
try{for(const c of cases){const before=run(c,true),after=run(c,false);if(['left','right','bothMiss','tooFast'].includes(c.name))assert.equal(after.traceHash,before.traceHash,c.name+': 기존 한 손 잡기/추락 경로 유지');out.push({before,after});if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(out,null,2)+'\n');console.log(c.name,JSON.stringify({before,after}));}
 const left=out.find(x=>x.after.name==='leftValidRightMiss'),right=out.find(x=>x.after.name==='leftMissRightValid');assert.equal(left.before.caughtAt,null,'이전 뒤쪽 빗나감 재현');assert.equal(right.before.caughtAt,null,'반대 순서도 이전 결함 재현');
}finally{delete globalThis.OLDCCTWOCATCH;}
