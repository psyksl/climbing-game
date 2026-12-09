// 실제 외부 클립으로 잡기·올라서기 전환의 팔·손목 경로를 전후 비교한다.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {buildCharacter,DIM} from '../src/rig.js';
import {buildHuman,makeRetarget} from '../src/human.js';
import {makeSim} from '../src/sim.js';
import {makeAlleyWorld} from '../src/alley.js';
import {makeGymData,groundWalk} from '../src/world.js';
import {bodyStart,bodyOptions,bodyInputs,bodyWallData,prepareBodyTerrace} from './body_sequence_scene.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
if(!process.env.ACTSF||!process.env.CLIPS)throw Error('ACTSF와 CLIPS가 필요하다');
const acts=read(process.env.ACTSF),clips=read(process.env.CLIPS),doc=new URL('../docs/골목_p3d-0.17.38/',import.meta.url);
const alley={map:read(new URL('alley-map.json',doc)),coll:read(new URL('alley-collision.json',doc))};
const V=()=>new Vector3(),P=b=>b.getWorldPosition(V());
function setup(name,angle=0){
 const world=name==='simpleTop'?makeGymData({면:{},벽:[{이름:'테라스',최소:[-2,0,-2],최대:[2,3.5,.202]}],따로선것:[]}):name==='alley'||name==='terrace'?makeAlleyWorld(alley,{gripAll:true}):makeGymData(bodyWallData(angle));
 const rig=buildCharacter(),sim=makeSim(rig,world,clips,acts);sim.noStat=true;sim.reset(bodyStart);Object.assign(sim.opt,bodyOptions);
 if(name==='terrace'||name==='simpleTop')prepareBodyTerrace(sim);
 const human=buildHuman(),retarget=makeRetarget(rig,human);retarget.bind(sim);return {sim,rig,human,retarget,world};
}
const switches=['OLDACTWRISTPATH','OLDACTELBOWPATH','OLDTOPPOSEBLEND','OLDARMSURFACEPATH'];
function replay(name,old){
 for(const key of switches)globalThis[key]=old;
 const top=name==='terrace'||name==='simpleTop',angle=name==='slab'?-12:name==='overhang'?12:0;
 const {sim,rig,human,retarget}=setup(name,angle),inputs=top?Array.from({length:420},(_,i)=>({cy:i<180?1:0,mz:i>=200&&i<260?-1:0})):bodyInputs(angle);
 let previous=null;const max={elbow:0,wrist:0,skin:0,wall:0,pin:0,handGap:0,surfaceEscape:0,topEscape:0};
 for(const input of inputs){sim.step(input);const A=sim.climb.act;
  const points=['l','r'].flatMap(side=>[P(human.bones['lowerarm_'+side]),P(human.bones['hand_'+side])]);
  if(previous){for(let i=0;i<4;i++){const speed=points[i].distanceTo(previous[i])*120,key=i%2?'wrist':'elbow';if(speed>max[key]){max[key]=speed;max[key+'At']=[sim.tick,A?.mode||A?.kind||'ground'];}}}previous=points;
  for(const [e,side]of ['l','r'].entries()){
   const detail=retarget.info.surface?.[side];if(detail){max.skin=Math.max(max.skin,detail.final.overlap);max.wall=Math.max(max.wall,detail.final.wall);max.surfaceEscape+=+!!detail.surfaceEscape;}
   max.handGap=Math.max(max.handGap,P(human.bones['hand_'+side]).distanceTo(P(rig.bones['hand.'+(e?'R':'L')])));
   if(top&&A?.kind==='top'&&A.hw[e]>=.999&&sim.climb.hands[e].st==='hold'){const palm=rig.bones['hand.'+(e?'R':'L')].localToWorld(new Vector3(0,-.08,0));max.pin=Math.max(max.pin,palm.distanceTo(A.grip[e]));}
  }
  max.topEscape=Math.max(max.topEscape,A?.elbowEscape||0);
 }
 return {name,old,max,ground:sim.body.onGround,on:sim.climb.on,pos:sim.body.pos.toArray()};
}
try{
 const result=[];
 for(const name of ['alley','slab','overhang','terrace','simpleTop']){
  const before=replay(name,true),after=replay(name,false);
  assert.ok(after.max.handGap<.001,name+': 화면 손 접점');
  assert.ok(after.max.elbow<=before.max.elbow+.15,name+': 팔꿈치 최고 속도 악화 없음');
  assert.ok(after.max.skin<=before.max.skin+.002,name+': 가슴 근사 영역 겹침 악화 한계');
  assert.ok(after.max.wall<=before.max.wall+.0005,name+': 지형 표본 겹침 악화 한계');
  if(name==='terrace'||name==='simpleTop'){assert.ok(after.ground&&Math.abs(after.pos[1]-3.5)<.01,'올라서기 뒤 지상 이동');assert.ok(after.max.wrist<before.max.wrist*.65,'모서리 손목 순간 이동 감소');assert.ok(after.max.pin<=before.max.pin+.003,'잡은 손 접촉 유지');}
  result.push({before,after});if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(result,null,2)+'\n');
 }
 console.log(JSON.stringify(result));if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(result,null,2)+'\n');
}finally{for(const key of switches)delete globalThis[key];}
