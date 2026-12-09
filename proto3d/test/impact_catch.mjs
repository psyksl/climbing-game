import fs from 'node:fs';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {Vector3,Quaternion} from 'three';
import {buildCharacter} from '../src/rig.js';import {makeSim} from '../src/sim.js';import {buildHuman,makeRetarget} from '../src/human.js';import {makeGymData} from '../src/world.js';import {impactInfo} from '../src/impact.js';import {latchImpactHand,IMPACT_CATCH} from '../src/impactcatch.js';import {impactRegrabMap,impactRegrabStart} from './impact_regrab_scene.mjs';
if(!process.env.ACTSF||!process.env.CLIPS)throw Error('ACTSF/CLIPS가 필요하다');const read=p=>JSON.parse(fs.readFileSync(p)),clips=read(process.env.CLIPS),acts=read(process.env.ACTSF),V=(...v)=>new Vector3(...v),rows=[];
function record(r){rows.push(r);if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(rows,null,2));console.log(JSON.stringify(r));}
function make(c={}){const q=new Quaternion().setFromAxisAngle(V(0,1,0),c.yaw??0),dy=c.dy??0,world=makeGymData(impactRegrabMap({height:(c.height??4)+dy}));if(c.yaw)for(const b of world.boxes){if(b.kind==='floor')continue;const corners=[];for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z])corners.push(V(x,y,z).applyQuaternion(q));b.min.copy(corners[0]);b.max.copy(corners[0]);for(const p of corners){b.min.min(p);b.max.max(p);}b.face?.applyQuaternion(q);}
 const rig=buildCharacter(),S=(c.make||makeSim)(rig,world,clips,acts),human=buildHuman();makeRetarget(rig,human).bind(S);S.reset({pos:V(...impactRegrabStart.pos).add(V(0,dy,0)).applyQuaternion(q).toArray(),yaw:impactRegrabStart.yaw+(c.yaw??0)});Object.assign(S.opt,{impactPhysics:true,impactCatch:!c.old,clipClimb:true,ccPick:true,topUta:true});S.body.onGround=false;S.body.vel.copy(V(...impactRegrabStart.velocity).applyQuaternion(q));return{S,rig,transform:p=>V(...p).add(V(0,dy,0)).applyQuaternion(q).toArray()};}
function run(c){const {S,rig,transform}=make(c),trace=[];let sent=null,latch=null,handoff=null,latchHip=null,hipDrop=0,maxStretch=0,maxForce=0,minV=Infinity,maxStep=0,previous=rig.bones.hips.getWorldPosition(V()),maxBodyStep=0,previousBody=S.body.pos.clone(),events=[],releasedAfter=false,releaseV=null,final=null;
 for(let tick=0;tick<1000;tick++){
  let cmd=[];if(handoff!==null&&tick===handoff+12&&c.releaseAfter){cmd=[{type:'release',limb:'hand',i:0},{type:'release',limb:'hand',i:1}];releasedAfter=true;}if(!c.noInput&&sent===null&&S.impact&&S.impact.t>=(c.wait??0)){sent=tick;cmd=[{type:'hand',i:c.hand??0,p:[c.x??0,c.height??4,.18]}];}
  if(c.cancel&&sent!==null&&tick===sent+1)cmd=[{type:'handCancel',i:c.hand??0}];
  if(latch!==null&&tick===latch+12&&c.release){releaseV=S.body.vel.length();cmd=[{type:'release',limb:'hand',i:c.hand??0}];}
  if(latch!==null&&tick===latch+12&&c.missOther)cmd=[{type:'hand',i:1,p:[9,4,.18]}];
  if(latch!==null&&tick===latch+12&&c.disable)S.opt.impactCatch=false;
  if(latch!==null&&tick===latch+12&&c.cancelLatched)cmd=[{type:'handCancel',i:c.hand??0}];
  if(latch!==null&&tick===latch+12&&c.overload)for(const p of Object.values(S.impact.points))p.v.y-=8;
  S.step({cmd:cmd.map(z=>z.p?{...z,p:transform(z.p)}:z)});
  const D=S.impact,held=D?.catch?.hands.filter(Boolean)||[];if(held.length&&latch===null){latch=tick;latchHip=S.body.pos.y;minV=S.body.vel.length();assert.ok(minV>1,'포착 직후 몸 속도가 0이 아님');}
  if(latch!==null&&handoff===null){hipDrop=Math.max(hipDrop,latchHip-S.body.pos.y);maxStep=Math.max(maxStep,rig.bones.hips.getWorldPosition(V()).distanceTo(previous));maxBodyStep=Math.max(maxBodyStep,S.body.pos.distanceTo(previousBody));}
  for(const h of held){maxStretch=Math.max(maxStretch,D.points['hand.'+(h.i?'R':'L')].p.distanceTo(h.goal));maxForce=Math.max(maxForce,h.peak);}
  if(D?.catch)events=D.catch.log.map(e=>({...e}));if(S.lastImpactGrab?.recoil){if(handoff===null)assert.ok(!S.climb.ccAirClicks?.some(Boolean),'복귀 뒤 예약 입력 제거');handoff??=tick;events=S.lastImpactGrab.recoil.log;}
  if(handoff!==null&&tick===handoff+100){if(c.releaseAfter)assert.ok(releasedAfter&&!S.climb.on&&!S.climb.ccAirClicks?.some(Boolean),'복귀 직후 놓기 뒤 자동 재잡기 없음');else assert.ok(!S.climb.act.fb.some(Boolean),'복귀만으로 발 자동 부착 없음');final={pos:S.body.pos.toArray(),hands:S.climb.act?.hw?.map(Boolean)||null};break;}
  previous=rig.bones.hips.getWorldPosition(V());previousBody=S.body.pos.clone();trace.push([...S.body.pos.toArray(),...S.body.vel.toArray(),...rig.bones.hips.quaternion.toArray()].map(x=>+x.toFixed(8)));
 }
 const r={name:c.name,sent,latch,handoff,hipDrop,maxStretch,maxForce,firstLatchSpeed:minV===Infinity?null:minV,maxStep,maxBodyStep,releaseV,events,final,traceHash:createHash('sha256').update(JSON.stringify(trace)).digest('hex')};
 if(c.expect){assert.ok(latch!==null&&handoff!==null,c.name+': 물리 지지 → 등반');assert.ok(handoff-latch>=IMPACT_CATCH.minTime*120);assert.ok(hipDrop>.4,'몸 처짐');assert.ok(maxStretch<IMPACT_CATCH.stretch+.01);assert.ok(maxStep<.10,JSON.stringify({name:c.name,maxStep,maxBodyStep}));assert.ok(!events.some(e=>e.event==='release'));}
 if(c.release){assert.ok(releaseV>1);assert.ok(events.some(e=>e.event==='release'&&e.why==='직접 놓음'));assert.equal(handoff,null);}
 if(c.overload){assert.ok(events.some(e=>e.event==='release'&&e.why==='충격 하중으로 놓침'),'과부하 놓침');assert.equal(handoff,null);}
 if(c.cancel||c.noInput)assert.equal(latch,null);
 if(c.disable){assert.ok(events.some(e=>e.event==='release'&&e.why==='손 지지 옵션 끔'));assert.equal(handoff,null);}
 S.reset({pos:[0,0,2],yaw:0});assert.equal(S.impact,null);for(let k=0;k<100;k++)S.step({mx:1});assert.ok(S.body.onGround&&S.body.pos.x>.3);return r;
}
for(const c of [{name:'left',expect:true},{name:'release_after_handoff',releaseAfter:true,expect:true},{name:'right',height:3.95,wait:.15,x:.4,hand:1,expect:true},{name:'yaw90',yaw:Math.PI/2,expect:true},{name:'yaw180',yaw:Math.PI,expect:true},{name:'elevated',dy:1.1,expect:true},{name:'cancel_before',cancel:true},{name:'cancel_latched',cancelLatched:true,expect:true},{name:'miss_other',missOther:true,expect:true},{name:'disable_latched',disable:true},{name:'release_swing',release:true},{name:'overload_impulse',overload:true},{name:'no_input',noInput:true}])record(run(c));
if(process.env.BASELINE_SIM){const {makeSim:oldMake}=await import(pathToFileURL(process.env.BASELINE_SIM).href);const old=run({name:'independent_0_18_32',noInput:true,make:oldMake});assert.equal(old.traceHash,rows.find(x=>x.name==='no_input').traceHash);record({name:'independent_0_18_32',sameTrace:true,traceHash:old.traceHash});}
// 포착 사건 자체는 위치/속도를 바꾸지 않는다. 지지 반력은 다음 물리 계산이 적용한다.
{const {S}=make();while(!S.impact)S.step({cmd:[]});const D=S.impact,before=Object.values(D.points).map(p=>[...p.p.toArray(),...p.v.toArray()]);latchImpactHand(D,{i:0,click:{i:0,p:V(0,4,.18)}},D.points['hand.L'].p,S.tick);assert.deepEqual(Object.values(D.points).map(p=>[...p.p.toArray(),...p.v.toArray()]),before);record({name:'latch_keeps_positions_velocities',pass:true});}
console.log('PASS catch recoil, release, overload, transformed scenes, reset');
