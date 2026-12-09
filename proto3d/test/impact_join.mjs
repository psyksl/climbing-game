import fs from 'node:fs';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import {Vector3,Quaternion} from 'three';
import {buildCharacter} from '../src/rig.js';import {makeSim} from '../src/sim.js';import {buildHuman,makeRetarget} from '../src/human.js';import {makeGymData} from '../src/world.js';import {impactGripPlans} from '../src/climb.js';import {PK,K5} from '../src/clipclimb.js';import {IMPACT_GRAB} from '../src/impactgrab.js';import {impactRegrabMap,impactRegrabStart} from './impact_regrab_scene.mjs';
if(!process.env.ACTSF||!process.env.CLIPS)throw Error('ACTSF/CLIPS가 필요하다');
const read=p=>JSON.parse(fs.readFileSync(p)),clips=read(process.env.CLIPS),acts=read(process.env.ACTSF),V=(...a)=>new Vector3(...a),Q=a=>new Quaternion(...a).normalize(),out=[];
const oldMake=process.env.BASELINE_SIM?(await import(pathToFileURL(process.env.BASELINE_SIM).href)).makeSim:null;
function make(c){const q=new Quaternion().setFromAxisAngle(V(0,1,0),c.yaw||0),dy=c.dy||0,world=makeGymData(impactRegrabMap({height:4+dy}));
 if(c.yaw)for(const b of world.boxes){if(b.kind==='floor')continue;const pts=[];for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z])pts.push(V(x,y,z).applyQuaternion(q));b.min.copy(pts[0]);b.max.copy(pts[0]);for(const p of pts){b.min.min(p);b.max.max(p);}b.face?.applyQuaternion(q);}
 const rig=buildCharacter(),human=buildHuman(),S=(c.baseline?oldMake:makeSim)(rig,world,clips,acts);makeRetarget(rig,human).bind(S);Object.assign(S.opt,{impactPhysics:true,impactJoin:!c.old,clipClimb:true,ccPick:true,topUta:true});const tx=p=>V(...p).add(V(0,dy,0)).applyQuaternion(q).toArray();S.reset({pos:tx(impactRegrabStart.pos),yaw:impactRegrabStart.yaw+(c.yaw||0)});S.body.onGround=false;S.body.vel.copy(V(...impactRegrabStart.velocity).applyQuaternion(q));return{S,rig,human,tx};
}
function run(c){const{S,rig,human,tx}=make(c),first=[null,null],prev=[null,null],stats=[0,1].map(()=>({drift:0,turn:0,fingerStep:0})),latches=[null,null],captures=[null,null],rows=[];let sent=null,second=null,two=null,handoff=null,log=[],releaseTick=null,drop=0,hip0=null,maxStep=0,prevHip=rig.bones.hips.getWorldPosition(V()),remainingAfterRelease=0;
 for(let t=0;t<800;t++){
  const cmd=[];if(sent===null&&S.impact){sent=t;cmd.push({type:'hand',i:0,p:tx([0,4,.18])});}
  if(sent!==null&&t===sent+c.delay){second=t;cmd.push({type:'hand',i:1,p:tx([c.x??.6,4,.18])});}
  if(c.cancel&&t===second+1&&second!==null)cmd.push({type:'handCancel',i:1});
  if(c.miss&&second!==null&&t===second+1)cmd.push({type:'hand',i:1,p:tx([9,4,.18])});
  if(c.releaseOne&&two!==null&&t===two+12){releaseTick=t;cmd.push({type:'release',limb:'hand',i:1});}
  if(c.releaseBoth&&two!==null&&t===two+12){releaseTick=t;cmd.push({type:'release',limb:'hand',i:0},{type:'release',limb:'hand',i:1});}
  S.step({cmd});const D=S.impact,hs=D?.catch?.hands;
  if(hs?.every(Boolean))two??=t;
  if(D?.catch)log=D.catch.log.map(x=>({...x}));if(S.lastImpactGrab?.recoil){handoff??=t;log=S.lastImpactGrab.recoil.log;}
  const hip=rig.bones.hips.getWorldPosition(V());if(hs?.some(Boolean)){hip0??=hip.y;drop=Math.max(drop,hip0-hip.y);}maxStep=Math.max(maxStep,hip.distanceTo(prevHip));prevHip=hip;
  for(const i of[0,1]){if(hs?.[i]&&latches[i]===null){latches[i]=t;captures[i]={...hs[i].capture};}const active=hs?.[i]||(!D&&S.climb.on&&S.climb.hands[i].impactFrame?.owner.active);if(!active)continue;const side=i?'r':'l',w=human.bones['hand_'+side].getWorldPosition(V()).toArray(),q=human.bones['hand_'+side].getWorldQuaternion(new Quaternion()).toArray(),f=human.bones['middle_03_'+side].getWorldPosition(V()).toArray();const s={w,q,f};first[i]??=s;stats[i].drift=Math.max(stats[i].drift,V(...w).distanceTo(V(...first[i].w)));if(prev[i]&&t-latches[i]>15){stats[i].turn=Math.max(stats[i].turn,Q(q).angleTo(Q(prev[i].q))*180/Math.PI);stats[i].fingerStep=Math.max(stats[i].fingerStep,V(...f).distanceTo(V(...prev[i].f)));}prev[i]=s;}
  if(c.releaseOne&&releaseTick!==null&&t>releaseTick&&hs?.[0]&&!hs[1])remainingAfterRelease++;
  if(t%12===0)rows.push({t,hands:hs?.map(Boolean)||S.climb.act?.hw?.map(Boolean)||[false,false],hip:hip.toArray(),wrist:[...prev.map(x=>x?.w||null)]});
  if(c.releaseBoth&&releaseTick!==null&&t===releaseTick+100){assert.ok(!S.climb.on&&!hs?.some(Boolean),'양손 놓기 뒤 자동 재잡기 없음');assert.ok(S.body.vel.y<-.5||D?.hitKinds.includes('floor'),'놓기 뒤 중력/충돌');break;}
  if(handoff!==null&&t===handoff+120)break;
 }
 const data={name:c.name,delay:c.delay,x:c.x??.6,sent,second,latches,captures,two,handoff,drop,maxStep,stats,remainingAfterRelease,events:log,samples0p1:rows};
 if(c.expect){assert.ok(two!==null&&latches.every(x=>x!==null),c.name+': 두 손 물리 지지');assert.ok(drop>.1,'몸을 멈춰 붙이지 않음');if(!c.releaseBoth)assert.ok(handoff!==null,c.name+': 등반 복귀');for(const s of stats){assert.ok(s.drift<.001,'포착/복귀 접점 1mm 유지 '+JSON.stringify(s));assert.ok(s.turn<.5&&s.fingerStep<.005,'잡은 손의 회전/손끝 유지');}assert.ok(maxStep<.1,'몸통 순간 이동 없음');}
 if(c.releaseOne){assert.ok(remainingAfterRelease>30,'반대 손은 계속 유지');assert.ok(log.some(x=>x.event==='release'&&x.i===1&&x.why==='직접 놓음'));}
 if(c.cancel||c.miss){assert.equal(latches[1],null,'취소/빗나감');assert.ok(latches[0]!==null&&handoff!==null,'기존 손 유지/복귀');}
 S.reset({pos:[0,0,2],yaw:0});assert.equal(S.impact,null);for(let t=0;t<100;t++)S.step({mx:1});assert.ok(S.body.pos.x>.3,'초기화/보행');out.push(data);if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(out,null,2));console.log(JSON.stringify({...data,samples0p1:undefined}));return data;
}

// Same 12 inputs: do not hide the four close targets that still fail to attach.
let oldRows=[],newRows=[];
for(const delay of[1,4,8,12])for(const x of[.2,.4,.6])oldRows.push(run({name:`old_${delay}_${x}`,delay,x,old:true}));
for(const delay of[1,4,8,12])for(const x of[.2,.4,.6])newRows.push(run({name:`new_${delay}_${x}`,delay,x,expect:x>=.4}));
const improved=newRows.find(x=>x.delay===4&&x.x===.6).captures[0];assert.ok(improved.up<IMPACT_GRAB.upright||improved.turn>=IMPACT_GRAB.turn||improved.rms>K5.CATCH_V||improved.hipSpeed>K5.CATCH_V,'옛 전신 조건으로 거부되던 실제 접촉');assert.ok(improved.gap<=IMPACT_GRAB.gap,'공간 판정 유지');
assert.equal(oldRows.filter(x=>x.two!==null).length,5);assert.equal(newRows.filter(x=>x.two!==null).length,8);
for(let i=0;i<12;i++)if(oldRows[i].two!==null)assert.ok(newRows[i].two!==null,'기존 양손 성공 보존');
if(oldMake){const b=run({name:'independent_0_18_34',delay:4,x:.6,baseline:true}),a=oldRows.find(x=>x.delay===4&&x.x===.6);for(const k of['sent','second','latches','two','handoff','drop','maxStep','events','samples0p1'])assert.deepEqual(b[k],a[k],k+': 직전 독립 소스와 비교 스위치 일치');}
for(const c of[{name:'yaw90',yaw:Math.PI/2},{name:'yaw180',yaw:Math.PI},{name:'elevated',dy:1.1},{name:'release_one',releaseOne:true},{name:'release_both',releaseBoth:true}])run({...c,delay:4,expect:true});
run({name:'cancel_second',delay:4,cancel:true});run({name:'miss_second',delay:4,miss:true});

// Planner context must preserve the held plan and match only the new contact.
{const{S,tx}=make({});let sent=false;for(let t=0;t<100;t++){S.step({cmd:!sent&&S.impact?(sent=true,[{type:'hand',i:0,p:tx([0,4,.18])}]):[]});if(S.impact?.catch?.hands[0])break;}const h=S.impact.catch.hands[0],before={goal:h.goal.toArray(),grip:h.plan.g.p.toArray()},click={type:'hand',i:1,p:V(...tx([0,4,.18])),t:S.climb.tick},plans=impactGripPlans(S,[null,click],[h.plan]);assert.ok(plans[1]&&typeof plans[1]!=='string');assert.ok(plans[1].g.p.distanceTo(h.plan.g.p)>=PK.MATCH_D-1e-9,'새 손만 옆 자리로 맞잡기');assert.deepEqual(h.goal.toArray(),before.goal);assert.deepEqual(h.plan.g.p.toArray(),before.grip);out.push({name:'held_plan_immutable',separation:plans[1].g.p.distanceTo(h.plan.g.p)});if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(out,null,2));}
console.log('PASS sequential physical grips, fixed hands, transformed scenes, release/cancel/miss/reset');
