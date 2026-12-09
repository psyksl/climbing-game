// p3d-0.18.32: 충돌 후 손 입력 → 물리 뻗기 → 접촉 가까이에서 기존 등반으로 연결.
import {Vector3,Quaternion} from 'three';
import {command,ccEnter,impactGripPlans,resumeImpactClimb} from './climb.js';
import {twoBone} from './ik.js';
import {DIM} from './rig.js';
import {K5,ccOn} from './clipclimb.js';
import {IMPACT_CATCH,catchHands,latchImpactHand,releaseImpactHand,catchInfo} from './impactcatch.js';
const V=(...v)=>new Vector3(...v),UP=V(0,1,0);
export const IMPACT_GRAB={gap:.12,upright:Math.cos(40*Math.PI/180),turn:3.5};
function note(D,tick,i,why){D.grabLog ||= [];D.grabLog.push({tick,i,why});if(D.grabLog.length>40)D.grabLog.shift();}
function speed(D){return Math.sqrt(Object.values(D.points).reduce((sum,p)=>sum+p.v.lengthSq(),0)/Object.keys(D.points).length);}
function instantGrabTick(S,inp){
 const D=S.impact,K=S.climb;if(!D||globalThis.OLDIMPACTGRAB)return false;
 D.reaches=[null,null];
 if(!ccOn(S)||!S.opt.ccPick){if((inp.cmd||[]).some(c=>c.type==='hand'))D.grabStatus={state:'failed',why:'동작 중심 손 조작에서 재잡기를 사용'};K.ccAirClicks=null;return false;}
 for(const c of inp.cmd||[])if(c.type==='hand'||c.type==='handCancel'||(c.type==='release'&&c.limb==='hand')){if(c.type==='hand'&&K.ccAirClicks)K.ccAirClicks[c.i]=null;command(S,c);}
 const requests=K.ccAirClicks;if(!requests?.some(Boolean)){D.grabStatus=null;return false;}
 const stop=why=>{for(const c of requests.filter(Boolean))note(D,S.tick,c.i,why);K.ccAirClicks=null;D.grabStatus={state:'failed',why};};
 if(D.hitKinds.includes('floor')){stop('바닥 충돌 뒤에는 R로 다시 시작');return false;}
 const fast=speed(D)>K5.CATCH_V||S.body.vel.length()>K5.CATCH_V;
 const plans=impactGripPlans(S,requests),valid=[];let why='';
 for(const c of requests.filter(Boolean)){
  if(K.tick-c.t>K5.CLICK_T*120){note(D,S.tick,c.i,'재잡기 시간 지남');requests[c.i]=null;continue;}
  const plan=plans[c.i];
  if(typeof plan==='string'){why=plan;if(plan!=='닿지 않음'){note(D,S.tick,c.i,plan);requests[c.i]=null;}continue;}
  if(plan){const w=D.points['hand.'+(plan.i?'R':'L')],clear=Math.max(0,w.r+.015-plan.to.clone().sub(plan.g.p).dot(plan.n));const to=plan.to.clone().addScaledVector(plan.n,clear),f=UP.clone().multiplyScalar(Math.cos(14*Math.PI/180)).addScaledVector(plan.n,-Math.sin(14*Math.PI/180));const shoulder=D.points['upperArm.'+(plan.i?'R':'L')].p,elbowTo=twoBone(shoulder,to,DIM.upperArm,DIM.foreArm,V(0,-1,0).addScaledVector(plan.n,.2)).mid;D.reaches[c.i]={...plan,to,palmTo:to.clone().addScaledVector(f,.12),elbowTo};valid.push(plan);}
 }
 const q=S.rig.bones.hips.getWorldQuaternion(new Quaternion()),up=UP.clone().applyQuaternion(q),F=D.points.neck.p.clone().sub(D.points.hips.p),turn=D.points.neck.v.clone().sub(D.points.hips.v).cross(F).length()/Math.max(.01,F.lengthSq()),upright=up.dot(UP)>=IMPACT_GRAB.upright&&turn<IMPACT_GRAB.turn;
 const close=valid.filter(p=>D.points['hand.'+(p.i?'R':'L')].p.distanceTo(p.to)<=IMPACT_GRAB.gap&&D.points['hand.'+(p.i?'R':'L')].v.length()<=K5.CATCH_V);
 if(fast||!upright||!close.length){D.grabStatus={state:'reaching',why:fast?'속도가 빨라 잡기 대기':!upright?'몸 회전이 커서 잡기 대기':why||'손을 뻗는 중',pending:requests.map(Boolean)};if(!requests.some(Boolean))K.ccAirClicks=null;return false;}
 const original=[...requests];K.ccAirClicks=[null,null];for(const p of close)K.ccAirClicks[p.i]=original[p.i];
 const captureSpeed=speed(D),captureHipSpeed=S.body.vel.length();
 const gaps=close.map(p=>({i:p.i,gap:D.points['hand.'+(p.i?'R':'L')].p.distanceTo(p.to)}));
 if(!ccEnter(S,inp)){K.ccAirClicks=requests;return false;}
 // clearImpact의 reset용 위치 복원은 하지 않는다. 현재 세계 자세에서 섞기 시작한다.
 S.lastImpactGrab={tick:S.tick,impactReason:D.reason,impactTime:D.t,gaps,speed:captureSpeed,hipSpeed:captureHipSpeed,up:up.dot(UP),turn,hands:S.climb.act.hw.map(Boolean),log:[...(D.grabLog||[])]};
 for(const c of original.filter(Boolean))if(!close.some(p=>p.i===c.i))S.lastImpactGrab.log.push({tick:S.tick,i:c.i,why:'반대 손은 아직 닿지 않아 붙이지 않음'});
 S.impact=null;return true;
}

// 새 포착은 물리 상태를 유지한다. 안정된 뒤에만 기존 등반으로 넘긴다.
export function impactGrabTick(S,inp){
 if(S.opt.impactCatch===false||globalThis.OLDIMPACTCATCH){if(S.impact)for(const h of catchHands(S.impact)){releaseImpactHand(S.impact,h.i,'손 지지 옵션 끔',S.tick);S.climb.hands[h.i].st='free';}return instantGrabTick(S,inp);}
 const D=S.impact,K=S.climb;if(!D||globalThis.OLDIMPACTGRAB)return false;
 D.pinHands=S.opt.impactHandPin!==false&&!globalThis.OLDIMPACTHANDPIN;
 D.reaches=[null,null];
 const release=(i,why)=>{releaseImpactHand(D,i,why,S.tick);K.hands[i].st='free';delete K.hands[i].impactFrame;};
 if(!ccOn(S)||!S.opt.ccPick){for(const h of catchHands(D))release(h.i,'조작 모드 변경');K.ccAirClicks=null;return false;}
 for(const c of inp.cmd||[]){
  if(c.type==='release'&&c.limb==='hand')release(c.i,'직접 놓음');
  if(c.type==='hand'&&D.catch?.hands[c.i])continue;
  if(c.type==='hand'||c.type==='handCancel'||(c.type==='release'&&c.limb==='hand')){if(c.type==='hand'&&K.ccAirClicks)K.ccAirClicks[c.i]=null;command(S,c);}
 }
 if(D.hitKinds.includes('floor')){for(const h of catchHands(D))release(h.i,'바닥 충돌');K.ccAirClicks=null;D.grabStatus={state:'failed',why:'바닥 충돌 뒤에는 R로 다시 시작'};return false;}
 const joinOn=!globalThis.OLDIMPACTJOIN&&S.opt.impactJoin!==false,heldBefore=catchHands(D);
 const requests=K.ccAirClicks||[null,null],planning=joinOn?requests:requests.map((c,i)=>c||(D.catch?.hands[i]?{...D.catch.hands[i].request,t:K.tick}:null)),plans=impactGripPlans(S,planning,joinOn?heldBefore.map(h=>h.plan):[]),valid=[];let why='';
 for(const c of requests.filter(Boolean)){
  if(K.tick-c.t>K5.CLICK_T*120){note(D,S.tick,c.i,'재잡기 시간 지남');requests[c.i]=null;continue;}
  const plan=plans[c.i];if(typeof plan==='string'){why=plan;if(plan!=='닿지 않음'){note(D,S.tick,c.i,plan);requests[c.i]=null;}continue;}
  if(plan){const w=D.points['hand.'+(plan.i?'R':'L')],clear=Math.max(0,w.r+.015-plan.to.clone().sub(plan.g.p).dot(plan.n)),to=plan.to.clone().addScaledVector(plan.n,clear),f=UP.clone().multiplyScalar(Math.cos(14*Math.PI/180)).addScaledVector(plan.n,-Math.sin(14*Math.PI/180)),shoulder=D.points['upperArm.'+(plan.i?'R':'L')].p,elbowTo=twoBone(shoulder,to,DIM.upperArm,DIM.foreArm,V(0,-1,0).addScaledVector(plan.n,.2)).mid;D.reaches[c.i]={...plan,to,palmTo:to.clone().addScaledVector(f,.12),elbowTo};valid.push(plan);}
 }
 const up=UP.clone().applyQuaternion(S.rig.bones.hips.getWorldQuaternion(new Quaternion())).dot(UP),F=D.points.neck.p.clone().sub(D.points.hips.p),turn=D.points.neck.v.clone().sub(D.points.hips.v).cross(F).length()/Math.max(.01,F.lengthSq()),rms=speed(D),hipSpeed=S.body.vel.length(),upright=up>=IMPACT_GRAB.upright&&turn<IMPACT_GRAB.turn;
 // 몸의 직립/전체 속도는 등반 복귀 조건이다. 이미 지지 중이면 두 번째
 // 손은 실제 도달·접촉 거리·그 손의 속도로 붙이고 몸 물리를 계속 푼다.
 const supported=joinOn&&heldBefore.length>0;
 if(supported||(rms<=K5.CATCH_V&&hipSpeed<=K5.CATCH_V&&upright))for(const p of valid){const w=D.points['hand.'+(p.i?'R':'L')];if(w.p.distanceTo(p.to)>IMPACT_GRAB.gap||w.v.length()>K5.CATCH_V)continue;
  const h=latchImpactHand(D,p,D.reaches[p.i].to,S.tick,S.rig.bones['hand.'+(p.i?'R':'L')].getWorldQuaternion(new Quaternion()));if(h.pinned)K.hands[p.i].impactFrame={owner:h,edge:p.g.edge,grip:p.g.p.clone(),wrist:h.goal.clone(),q:h.frameQ.clone()};h.capture={gap:w.p.distanceTo(p.to),rms,hipSpeed,up,turn};requests[p.i]=null;D.reaches[p.i]=null;
 }
 K.ccAirClicks=requests.some(Boolean)?requests:null;
 const held=catchHands(D);
 for(const i of [0,1]){const h=D.catch?.hands[i],H=K.hands[i];H.st=h?'hold':'free';if(h){H.grip.copy(h.plan.g.p);H.goal.copy(h.goal);H.w.copy(D.points['hand.'+(i?'R':'L')].p);H.edge=h.plan.g.edge;}S.fing[i]+=((h?1:D.reaches[i]?0:.3)-S.fing[i])*(1-Math.exp(-14/120));}
 if(!held.length){D.grabStatus=K.ccAirClicks?{state:'reaching',why:why||'손을 뻗는 중',pending:requests.map(Boolean)}:null;return false;}
 const stable=upright&&rms<IMPACT_CATCH.settleSpeed&&hipSpeed<IMPACT_CATCH.settleSpeed;
 D.catch.stable=stable?D.catch.stable+1/120:0;
 D.grabStatus={state:'bracing',why:'손으로 충격을 버티는 중',pending:requests.map(Boolean)};
 if(D.t-D.catch.started<IMPACT_CATCH.minTime||D.catch.stable<IMPACT_CATCH.settleTime)return false;
 const pending=K.ccAirClicks;K.ccAirClicks=[null,null];for(const h of held)K.ccAirClicks[h.i]={...h.request,t:K.tick};
 if(!resumeImpactClimb(S,held.map(h=>h.plan))){K.ccAirClicks=pending;return false;}
 K.ccAirClicks=null;K.ccClick=null;
 // 공중 입력을 재예약하지 않는다. 아직 유효한 빈손 입력 하나만 원래
 // 시각 그대로 이어 뻗기에 넘겨, 복귀 뒤 실제 손 도착을 확인한다.
 if(S.opt.impactCarry!==false&&!globalThis.OLDIMPACTCARRY){const c=(pending||[]).filter(c=>c&&!held.some(h=>h.i===c.i)&&K.tick-c.t<=K5.CLICK_T*120).sort((a,b)=>b.t-a.t)[0];if(c)K.act.cmd={k:c.i,p:c.p.clone(),t:c.t,impactCarry:true};}
 S.lastImpactGrab={tick:S.tick,impactReason:D.reason,impactTime:D.t,gaps:held.map(h=>({i:h.i,gap:D.points['hand.'+(h.i?'R':'L')].p.distanceTo(h.plan.to)})),speed:rms,hipSpeed,up,turn,hands:S.climb.act.hw.map(Boolean),log:[...(D.grabLog||[])],recoil:catchInfo(D)};
 S.impact=null;return true;
}
