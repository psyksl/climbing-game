import fs from'node:fs';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{pathToFileURL}from'node:url';import{Vector3,Quaternion}from'three';
import{buildCharacter}from'../src/rig.js';import{makeSim}from'../src/sim.js';import{makeGymData}from'../src/world.js';import{makeAlleyWorld}from'../src/alley.js';import{impactContact,dampImpactJoint}from'../src/impact.js';import{impactWallMap,impactBeamMap,impactStarts}from'./impact_obstacles_scene.mjs';
// 사용자 영상의 캡처 동작 자세를 기준으로 수치가 정해진 재현 검사다.
if((!process.env.CLIPS||!process.env.ACTSF)&&!process.env.PROC_DIAG)throw Error('ACTSF와 CLIPS에 실제 캡처 동작 자료를 지정한다. 캡처 없는 일반 검사는 impact_physics.mjs를 사용한다.');
const V=(...a)=>new Vector3(...a),read=p=>JSON.parse(fs.readFileSync(p)),clips=process.env.CLIPS?read(process.env.CLIPS):null,acts=process.env.ACTSF?read(process.env.ACTSF):null,doc=new URL('../docs/골목_p3d-0.17.38/',import.meta.url),alley=()=>makeAlleyWorld({map:read(new URL('alley-map.json',doc)),coll:read(new URL('alley-collision.json',doc))},{gripAll:true}),results=[];
function record(r){results.push(r);if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(results,null,2));console.log(JSON.stringify(r));return r;}
function run({name,world,start,oldLegs=false,oldSweep=false,make=makeSim,dy=0,yaw=0}){
 globalThis.OLDIMPACTLEGS=oldLegs;globalThis.OLDIMPACTSWEEP=oldSweep;
 const q=new Quaternion().setFromAxisAngle(V(0,1,0),yaw);if(dy||yaw)for(const b of world.boxes){if(b.kind==='floor')continue;const corners=[];for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z])corners.push(V(x,y+dy,z).applyQuaternion(q));b.min.copy(corners[0]);b.max.copy(corners[0]);for(const p of corners){b.min.min(p);b.max.max(p);}b.face?.applyQuaternion(q);}
 const S=make(buildCharacter(),world,clips,acts);S.reset({pos:V(...start.pos).add(V(0,dy,0)).applyQuaternion(q).toArray(),yaw:start.yaw+yaw});S.opt.impactPhysics=true;S.body.onGround=false;S.body.vel.copy(V(...start.velocity).applyQuaternion(q));
 let maxSwing=0,maxFoot=0,maxLength=0,maxPen=0,maxEnergyGain=0,previousEnergy=null,afterObstacleAir=false,firstObstacleY=null,minAfter=Infinity,trigger=null,settledAt=null;const trace=[];let inputGroundAtTrigger=null;
 for(let tick=0;tick<1200;tick++){
  const groundBefore=S.body.onGround;S.step({});trace.push([...S.body.pos.toArray(),...S.body.vel.toArray(),...S.rig.bones.hips.quaternion.toArray()].map(x=>+x.toFixed(8)));if(!S.impact)continue;
  const D=S.impact,P=D.points,qi=S.rig.bones.hips.getWorldQuaternion(new Quaternion()).invert();if(!trigger){trigger={reason:D.reason,firstHit:D.firstHit||null,tick};inputGroundAtTrigger=groundBefore;}
  for(const s of['L','R']){const u=P['leg.'+s].p.clone().sub(P['upLeg.'+s].p).normalize().applyQuaternion(qi);maxSwing=Math.max(maxSwing,Math.acos(Math.max(-1,Math.min(1,-u.y)))*180/Math.PI);maxFoot=Math.max(maxFoot,P['foot.'+s].p.clone().sub(P.hips.p).applyQuaternion(qi).y);}
  for(const c of D.links){const len=c.a.p.distanceTo(c.b.p);maxLength=Math.max(maxLength,c.min-len,len-c.max);}
  let energy=0;for(const p of Object.values(P)){assert.ok(Number.isFinite(p.p.lengthSq())&&Number.isFinite(p.v.lengthSq()),name+': finite');energy+=(.5*p.v.lengthSq()+9.81*p.p.y)/p.w;for(const b of world.boxes){const hit=impactContact(b,p.p,p.p,p.r);if(hit)maxPen=Math.max(maxPen,hit.delta.length());}}
  if(previousEnergy!==null)maxEnergyGain=Math.max(maxEnergyGain,energy-previousEnergy);previousEnergy=energy;
  const obstacle=D.hits?.find(h=>h.kind!=='floor'&&h.kind!=='wall'),floor=D.hits?.find(h=>h.kind==='floor');
  if(obstacle&&firstObstacleY===null)firstObstacleY=P.hips.p.y;
  if(firstObstacleY!==null){minAfter=Math.min(minAfter,P.hips.p.y);if(!floor&&!D.supportContact&&P.hips.p.y<firstObstacleY-.1)afterObstacleAir=true;}
  if(D.settled){settledAt??=tick;if(tick-settledAt>32)break;}
 }
 const D=S.impact,r={name,trigger,maxSwing,maxFoot,maxLength,maxPen,maxEnergyGain,afterObstacleAir,drop:firstObstacleY===null?null:firstObstacleY-minAfter,hits:D?.hits||[],settled:!!D?.settled,inputGroundAtTrigger,traceHash:createHash('sha256').update(JSON.stringify(trace)).digest('hex')};
 assert.ok(maxPen<1e-6,name+': 충돌 구 관통');assert.ok(maxEnergyGain<.02,name+': 에너지 증가');assert.ok(maxLength<.03,name+': 길이/제약');return r;
}
try{
 const old=record(run({name:'wall_before_0_18_30',world:makeGymData(impactWallMap()),start:impactStarts.wall,oldLegs:true,oldSweep:true}));
 if(process.env.BASELINE_SIM){const {makeSim:oldMake}=await import(pathToFileURL(process.env.BASELINE_SIM).href);const exact=run({name:'independent_0_18_30',world:makeGymData(impactWallMap()),start:impactStarts.wall,make:oldMake,oldLegs:true,oldSweep:true});assert.equal(exact.traceHash,old.traceHash,'독립 0.18.30과 비교 스위치의 궤적');record({name:exact.name,sameTrace:true,traceHash:exact.traceHash});}
 const onlyLeg=record(run({name:'wall_leg_fix_only',world:makeGymData(impactWallMap()),start:impactStarts.wall,oldSweep:true}));
 const all=record(run({name:'wall_after',world:makeGymData(impactWallMap()),start:impactStarts.wall}));
 assert.ok(old.maxSwing>140&&old.maxFoot>.6,'사용자 지적 재현');assert.ok(onlyLeg.maxSwing<100&&onlyLeg.maxFoot<.4,'같은 전환 시점에서 다리 솟음 제한');assert.ok(all.maxSwing<100&&all.maxFoot<.4,'새 충돌 전환에서도 유지');
 const before=record(run({name:'beam_before_sweep',world:makeGymData(impactBeamMap()),start:impactStarts.beam,oldSweep:true}));
 const after=record(run({name:'beam_after',world:makeGymData(impactBeamMap()),start:impactStarts.beam}));
 assert.equal(before.trigger.reason,'floor','이전 중간 보 통과 뒤 착지까지 미전환');assert.equal(after.trigger.reason,'obstacle');assert.equal(after.trigger.firstHit.box,'중간 돌출보');assert.equal(after.inputGroundAtTrigger,false,'공중 중간 충돌');assert.ok(after.afterObstacleAir&&after.drop>2&&after.hits.some(h=>h.kind==='floor'),'보 충돌→공중→바닥');
 for(const [name,start,dy,yaw]of[['beam_shifted',{...impactStarts.beam,pos:[.1,6,.9],velocity:[0,-1,-.1]},.6,0],['beam_yaw90',impactStarts.beam,0,Math.PI/2],['beam_yaw180',impactStarts.beam,0,Math.PI]]){const r=record(run({name,world:makeGymData(impactBeamMap()),start,dy,yaw}));assert.ok(r.hits.some(h=>h.box==='중간 돌출보')&&r.hits.some(h=>h.kind==='floor')&&r.afterObstacleAir,name+': 중간 충돌 뒤 추락');}
 for(const [name,start]of[['awning',impactStarts.awning],['awning_x_shift',{...impactStarts.awning,pos:[-3.1,5.2,.85]}],['awning_speed',{...impactStarts.awning,velocity:[0,-1,.4]}]]){const r=record(run({name,world:alley(),start}));const awning=r.hits.find(e=>e.box.startsWith('처마')),floor=r.hits.find(e=>e.kind==='floor');assert.ok(awning&&floor&&awning.time<floor.time&&r.afterObstacleAir&&r.drop>2,name+': 처마→공중→바닥');assert.ok(r.settled,name+': 안정');}
 // 관절 감쇠의 선/각운동량과 에너지 불변식. 외력 없이 임의의 서로 다른 질량/자세에서 검사한다.
 for(let i=0;i<20;i++){const a={p:V(i*.03,.2,-.4),v:V(2-i*.1,-1,.3),w:1/(1+i*.13)},b={p:V(-.3,.4+i*.02,.6),v:V(-.4,2,i*.11),w:1/(2+i*.17)},momentum=()=>a.v.clone().multiplyScalar(1/a.w).addScaledVector(b.v,1/b.w),angular=()=>a.p.clone().cross(a.v).multiplyScalar(1/a.w).add(b.p.clone().cross(b.v).multiplyScalar(1/b.w)),energy=()=>a.v.lengthSq()/a.w+b.v.lengthSq()/b.w,p=momentum(),j=angular(),e=energy();dampImpactJoint({a,b,rate:24},1/480);assert.ok(momentum().distanceTo(p)<1e-12&&angular().distanceTo(j)<1e-12&&energy()<=e+1e-12);}
 record({name:'joint_damping_invariants',cases:20,pass:true});
 console.log('PASS leg lift, obstacle/awning fall sequences, transformed scenes, damping invariants');
}finally{delete globalThis.OLDIMPACTLEGS;delete globalThis.OLDIMPACTSWEEP;}
