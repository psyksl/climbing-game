import fs from 'node:fs';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import {Vector3,Quaternion} from 'three';
import {buildCharacter} from '../src/rig.js';import {makeSim} from '../src/sim.js';import {buildHuman,makeRetarget} from '../src/human.js';import {makeGymData} from '../src/world.js';import {K5} from '../src/clipclimb.js';import {impactRegrabMap,impactRegrabStart} from './impact_regrab_scene.mjs';
if(!process.env.ACTSF||!process.env.CLIPS)throw Error('ACTSF/CLIPS 필요');const read=p=>JSON.parse(fs.readFileSync(p)),acts=read(process.env.ACTSF),clips=read(process.env.CLIPS),V=(...a)=>new Vector3(...a),out=[];
const baseline=process.env.BASELINE_SIM?(await import(pathToFileURL(process.env.BASELINE_SIM).href)).makeSim:null;
function make(c){const q=new Quaternion().setFromAxisAngle(V(0,1,0),c.yaw||0),dy=c.dy||0,world=makeGymData(impactRegrabMap({height:4+dy}));if(c.yaw)for(const b of world.boxes){if(b.kind==='floor')continue;const pts=[];for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z])pts.push(V(x,y,z).applyQuaternion(q));b.min.copy(pts[0]);b.max.copy(pts[0]);for(const p of pts){b.min.min(p);b.max.max(p);}b.face?.applyQuaternion(q);}
 const rig=buildCharacter(),human=buildHuman(),S=(c.baseline?baseline:makeSim)(rig,world,clips,acts);makeRetarget(rig,human).bind(S);Object.assign(S.opt,{impactPhysics:true,impactCarry:!c.old,clipClimb:true,ccPick:true,topUta:true});const tx=p=>V(c.mirror?-p[0]:p[0],p[1],p[2]).add(V(0,dy,0)).applyQuaternion(q).toArray();S.reset({pos:tx(impactRegrabStart.pos),yaw:impactRegrabStart.yaw+(c.yaw||0)});S.body.onGround=false;const velocity=V(...impactRegrabStart.velocity);if(c.mirror)velocity.x*=-1;S.body.vel.copy(velocity.applyQuaternion(q));return{S,rig,human,tx};}
function run(c){const{S,rig,human,tx}=make(c),i=c.mirror?1:0,j=1-i,ls=i?'r':'l',rs=j?'r':'l';let sent=false,latch=null,second=null,handoff=null,carryAt=null,carryTime=null,reachAt=null,attach=null,attachGap=null,queueEnd=null,interrupted=null,replaced=false,pin0=null,pinDrift=0,peakHand=0,previous=null,postTarget=null,settledHand=null,settledQ=null,heldDrift=0,heldTurn=0,carryPin0=null,carryPinDrift=0;const rows=[],notes=[];
 for(let t=0;t<650;t++){
  const cmd=[];if(!sent&&S.impact){sent=true;cmd.push({type:'hand',i,p:tx([0,4,.18])});}
  if(latch!==null&&t===latch+(c.delay??210)){second=t;cmd.push({type:'hand',i:j,p:tx([c.x??.3,4,.18])});}
  const cancelBefore=c.cancelBefore&&second!==null&&t===second+1;
  const after=handoff!==null&&t===handoff+1;
  const during=reachAt!==null&&t===reachAt+4;
  if(cancelBefore||(c.cancelAfter&&after)||(c.cancelReach&&during)){cmd.push({type:'handCancel',i:j});interrupted=t;}
  if(c.releasePending&&after){cmd.push({type:'release',limb:'hand',i:j});interrupted=t;}
  if(c.releaseSupport&&after){cmd.push({type:'release',limb:'hand',i});interrupted=t;}
  if(c.replace&&during){cmd.push({type:'hand',i:j,p:tx([.1,4,.18])});replaced=true;interrupted=t;}
  const prevW=rig.bones['hand.'+(j?'R':'L')].getWorldPosition(V());S.step({cmd});const A=S.climb.act,hs=S.impact?.catch?.hands;
  if(hs?.[i])latch??=t;if(S.lastImpactGrab?.recoil)handoff??=t;
  if(A?.cmd?.impactCarry){carryAt??=t;carryTime??=A.cmd.t;assert.equal(A.cmd.t,second,'유효시간 원래 클릭 기준');assert.ok(t-second<=K5.CLICK_T*120,'입력 수명 연장 없음');}
  if(carryAt!==null&&!A?.cmd?.impactCarry)queueEnd??=t;
  if(A?.carryReach)reachAt??=t;
  if(A?.hw?.[j]&&attach===null){attach=t;postTarget=A.hw[j].toArray();attachGap=prevW.distanceTo(A.hw[j]);}
  const w=human.bones['hand_'+ls].getWorldPosition(V());if(latch!==null&&interrupted===null){pin0??=w.clone();pinDrift=Math.max(pinDrift,w.distanceTo(pin0));}
  if(handoff!==null&&interrupted===null){carryPin0??=w.clone();carryPinDrift=Math.max(carryPinDrift,w.distanceTo(carryPin0));}
  const rw=human.bones['hand_'+rs].getWorldPosition(V());if(handoff!==null&&t>handoff+1&&previous)peakHand=Math.max(peakHand,rw.distanceTo(previous)*120);previous=rw;
  if(attach!==null&&t>=attach+30){settledHand??=rw.clone();const q=human.bones['hand_'+rs].getWorldQuaternion(new Quaternion()).normalize();heldDrift=Math.max(heldDrift,rw.distanceTo(settledHand));if(settledQ)heldTurn=Math.max(heldTurn,q.angleTo(settledQ)*180/Math.PI);settledQ=q;}
  notes.push(...S.climb.events.map(e=>({...e})));
  if(t%12===0)rows.push({t,pos:S.body.pos.toArray(),on:S.climb.on,hw:A?.hw?.map(Boolean)||null,carry:A?.cmd?.impactCarry?{t:A.cmd.t,k:A.cmd.k}:null,reach:!!A?.carryReach,wrist:rw.toArray()});
  if(handoff!==null&&t===handoff+170)break;
 }
 const data={name:c.name,latch,second,handoff,carryAt,carryTime,reachAt,attach,attachGap,queueEnd,interrupted,pinDrift,carryPinDrift,peakHand,heldDrift,heldTurn,replaced,postTarget,notes,samples0p1:rows};
 assert.ok(latch!==null&&handoff!==null,'첫 손 포착/복귀 유지');
 if(c.expect){assert.ok(carryAt!==null&&reachAt!==null&&attach>reachAt,c.name+': 이어 뻗은 뒤 잡음');assert.ok(attachGap<.02001,'실제 손 도착 뒤 붙임');if(!c.mirror)assert.ok(pinDrift<.001,'기존 손 접점 고정');assert.ok(carryPinDrift<.001,'복귀 뒤 기존 손 접점 유지');assert.ok(peakHand<5,'복귀 뒤 실제 손 최고 속도 5m/s');assert.ok(heldDrift<.001&&heldTurn<.5,'새 손도 정지 접점 유지 '+JSON.stringify({heldDrift,heldTurn}));}
 if(c.old||c.baseline||c.cancelBefore||c.cancelAfter||c.cancelReach||c.releasePending||c.releaseSupport||c.expired||c.unreachable)assert.equal(attach,null,c.name+': 자동 재잡기 없음');
 if(c.cancelBefore||c.expired)assert.equal(carryAt,null,'이월할 입력 없음');
 if(c.unreachable){assert.ok(carryAt!==null&&queueEnd<=second+K5.CLICK_T*120+1);assert.ok(!S.climb.act?.resv,'새 2초 예약 없음');}
 if(c.replace){assert.ok(replaced);if(attach!==null)assert.ok(V(...postTarget).distanceTo(V(...tx([.1,3.9409745817465054,.234])))<.03,'새 목표로만 잡음');}
 S.reset({pos:[0,0,2],yaw:0});assert.equal(S.impact,null);for(let t=0;t<100;t++)S.step({mx:1});assert.ok(S.body.pos.x>.3);out.push(data);if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(out,null,2));console.log(JSON.stringify({...data,notes:undefined,samples0p1:undefined}));return data;
}
const old=run({name:'old',old:true}),current=run({name:'current',expect:true});
if(baseline){const b=run({name:'independent_0_18_35',baseline:true});for(const k of['latch','second','handoff','attach','samples0p1'])assert.deepEqual(b[k],old[k],k+': 구판과 비교 스위치 일치');}
for(const c of[{name:'yaw90',yaw:Math.PI/2},{name:'yaw180',yaw:Math.PI},{name:'elevated',dy:1.1},{name:'x0p1',x:.1},{name:'later',delay:230}])run({...c,expect:true});
const mirrorOld=run({name:'mirror_old',mirror:true,old:true}),mirror=run({name:'mirror',mirror:true,expect:true});assert.equal(mirror.pinDrift,mirrorOld.pinDrift,'좌우 반전의 기존 초기 3.14mm 변화 유지');assert.ok(mirror.pinDrift>.001,'기존 초기 접점 한계도 기록');
for(const c of[{name:'cancel_before',cancelBefore:true},{name:'cancel_after',cancelAfter:true},{name:'cancel_reach',cancelReach:true},{name:'release_pending',releasePending:true},{name:'release_support',releaseSupport:true},{name:'expired',expired:true,delay:120},{name:'unreachable',unreachable:true,x:.5},{name:'replace',replace:true}])run(c);
console.log('PASS pending input continuity, actual arrival, lifetime, cancellation, release, transformed scenes, reset');
