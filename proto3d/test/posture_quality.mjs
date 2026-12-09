// 실제 외부 클립으로 낮은 턱의 바닥 지지·높은 곳의 매달림·지상 손 방향을 검사한다.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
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
const V=()=>new Vector3(),Q=()=>new Quaternion(),P=b=>b.getWorldPosition(V());
function setup(name,angle=0){
 const world=name==='alley'||name==='terrace'?makeAlleyWorld(alley,{gripAll:true}):makeGymData(bodyWallData(angle));
 const rig=buildCharacter(),sim=makeSim(rig,world,clips,acts);sim.noStat=true;sim.reset(bodyStart);Object.assign(sim.opt,bodyOptions);
 if(name==='terrace')prepareBodyTerrace(sim);
 const human=buildHuman(),retarget=makeRetarget(rig,human);retarget.bind(sim);return {sim,rig,human,retarget,world};
}
function palmDot(H,s){const b=H.bones['hand_'+s],p=P(b),N=V().set(0,-1,0).applyQuaternion(H.bindQ[b.name].clone().invert()).applyQuaternion(b.getWorldQuaternion(Q()));const inward=P(H.bones.pelvis).sub(p).setY(0).normalize();return N.dot(inward);}
function legValues(rig,e){const s=e?'R':'L',hj=P(rig.bones['upLeg.'+s]),kn=P(rig.bones['leg.'+s]),an=P(rig.bones['foot.'+s]),toe=P(rig.bones['toe.'+s]);return {toe,knee:180-hj.clone().sub(kn).angleTo(an.clone().sub(kn))*180/Math.PI,up:new Vector3(0,1,0).applyQuaternion(rig.bones['foot.'+s].getWorldQuaternion(Q())).y};}
const output={release:[],hands:[]};
try{
 for(const name of ['alley','slab','overhang'])for(const old of [true,false]){
  globalThis.OLDFLOORREST=old;globalThis.OLDGROUNDHAND=old;
  const {sim,rig,world}=setup(name,name==='slab'?-12:name==='overhang'?12:0);
  const inputs=bodyInputs(name==='slab'?-12:name==='overhang'?12:0);let previous=null,releaseSpeed=0,releaseAt=0;
  for(const inp of inputs){sim.step(inp);if(sim.tick>=666){const toes=[0,1].map(e=>legValues(rig,e).toe);if(previous){const speed=Math.max(...toes.map((p,i)=>p.distanceTo(previous[i])*120));if(speed>releaseSpeed){releaseSpeed=speed;releaseAt=sim.tick;}}previous=toes;}}
  const A=sim.climb.act,feet=[0,1].map(e=>{const v=legValues(rig,e),floor=groundWalk(world,v.toe.x,v.toe.z,P(rig.bones.hips).y,0,.025);return {knee:v.knee,up:v.up,gap:v.toe.y-floor.y,targetError:v.toe.distanceTo(A.ft[e])};});
  output.release.push({name,old,hip:P(rig.bones.hips).toArray(),support:!!A.floorRest,feet,releaseSpeed,releaseAt});
  if(!old){assert.ok(A.floorRest?.every(Boolean),name+': 바닥 지지');assert.deepEqual(A.fb,[null,null],name+': 놓은 발을 벽 홀드에 재부착하지 않음');for(const v of feet){assert.ok(v.knee<65,name+': 다리를 과하게 접지 않음');assert.ok(v.up>.99,name+': 발바닥 수평');assert.ok(v.gap>=.008&&v.gap<.035,name+': 제어 발끝 바닥 접촉 여유');assert.ok(v.targetError<.006,name+': 발 목표 일치');}}
 }
 // 지형과 매달린 시작 자세를 함께 높인 별도 시험이다. 지상부터 오른 경로로 보고하지 않는다.
 globalThis.OLDFLOORREST=false;globalThis.OLDGROUNDHAND=false;
 for(const power of [false,true])for(const jump of [false,true]){
  const {sim}=setup('alley');for(const input of bodyInputs(0))sim.step(input);
  sim.opt.relJump=true;sim.opt.powerJump=power;
  if(power&&jump){for(let i=0;i<30;i++)sim.step({jump:true});for(const e of [0,1])assert.ok(legValues(sim.rig,e).knee<125,'힘주기 중 다리 접힘 한계');}
  const before=sim.body.pos.y,release={cmd:[{type:'release',limb:'hand',i:0},{type:'release',limb:'hand',i:1}]};
  sim.step({...release,jump:power&&jump});sim.step(jump?{jump:!power}:{});
  if(jump){assert.ok(!sim.climb.on&&sim.body.vel.y>1,'바닥에 디딘 발로 양손 놓고 뛰기');}
  else{for(let i=0;i<60;i++)sim.step({});assert.ok(!sim.climb.on&&sim.body.onGround,'양손 놓고 바닥에 섬');assert.ok(Math.abs(sim.body.pos.y-.282)<.01,'받침 높이에 섬');}
  output.release.push({name:jump?'ground-release-jump':'ground-release-stand',power,ground:sim.body.onGround,pos:sim.body.pos.toArray(),vy:sim.body.vel.y,before});
 }
 globalThis.OLDFLOORREST=false;globalThis.OLDGROUNDHAND=false;
 for(const angle of [-12,0,12]){
  const {sim,rig,world}=setup('wall',angle);for(const input of bodyInputs(angle))sim.step(input);
  const A=sim.climb.act,seen=new Set(),shift=v=>{if(v?.isVector3&&!seen.has(v)){seen.add(v);v.y+=2;}};
  for(const list of [A.hw,A.ht,A.hf,A.ff,A.ft,A.plan.hw1,A.plan.fb1,A.fit?.J,A.fit?.T])list?.forEach(shift);
  for(const g of A.g)if(g){shift(g.p);shift(g.edge.a);shift(g.edge.b);}
  for(const p of [A.Ob,A.O,A.plan.O0,A.hipW0,A.fit?.O,sim.body.pos,sim.climb.ref])shift(p);
  for(const h of sim.climb.hands)for(const p of [h.goal,h.w,h.grip])shift(p);
  for(const box of world.boxes)if(box.kind!=='floor'){shift(box.min);shift(box.max);}
  // 시작 받침은 치워서 손 아래에 실제로 빈 공간이 있는 높은 매달림을 만든다.
  for(let i=world.boxes.length-1;i>=0;i--)if(world.boxes[i].name==='낮은 받침')world.boxes.splice(i,1);
  A.floorRest=null;
  for(let i=0;i<360;i++)sim.step({});
  const feet=[0,1].map(e=>legValues(rig,e));
  assert.ok(!A.floorRest,'높은 매달림에 가짜 바닥 지지 없음');
  for(const foot of feet){assert.ok(foot.knee<65,'높은 매달림 다리를 과하게 접지 않음');assert.ok(foot.toe.y>1,'바닥 위 공중 유지');}
  output.release.push({name:'high-hang',angle,hip:P(rig.bones.hips).toArray(),feet:feet.map(v=>({toe:v.toe.toArray(),knee:v.knee})),prepared:true});
 }
 globalThis.OLDFLOORREST=false;
 for(const old of [true,false]){
  globalThis.OLDGROUNDHAND=old;const {sim,human}=setup('terrace');let dots=[];
  for(let i=0;i<420;i++){sim.step({cy:i<180?1:0,mz:i>=200&&i<260?-1:0});if(i>380)dots.push(...['l','r'].map(s=>palmDot(human,s)));}
  output.hands.push({name:'terrace',old,min:Math.min(...dots),last:['l','r'].map(s=>palmDot(human,s))});if(!old)assert.ok(Math.min(...dots)>.6,'올라선 뒤 서기: 손바닥 안쪽');
 }
 globalThis.OLDGROUNDHAND=false;
 for(const yaw of [0,.7,Math.PI,-1.3])for(const walking of [false,true]){
  const {sim,human}=setup('wall');sim.reset({pos:[2,0,2],yaw});let dots=[];
  for(let i=0;i<240;i++){sim.step(walking?{mz:-.5}:{});if(i>180)dots.push(...['l','r'].map(s=>palmDot(human,s)));}
  output.hands.push({name:walking?'walk':'idle',yaw,min:Math.min(...dots)});assert.ok(Math.min(...dots)>.5,'방향을 바꾼 서기/걷기: 손바닥 안쪽');
 }
 console.log(JSON.stringify(output));if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(output,null,2)+'\n');
}finally{delete globalThis.OLDFLOORREST;delete globalThis.OLDGROUNDHAND;}
