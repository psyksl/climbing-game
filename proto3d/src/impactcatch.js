import {Vector3,Quaternion} from 'three';
// p3d-0.18.34: 잡은 손의 접점/방향 고정. 구판 탄성 지지는 비교용으로 유지한다.
export const IMPACT_CATCH={stiffness:250000,slack:.005,damping:12,braceDamping:50,strength:7000,overload:.035,stretch:.08,minTime:.35,settleTime:.15,settleSpeed:.75};
export const catchHands=D=>(D.catch?.hands||[]).filter(Boolean);
export const impactMass=p=>p.pin?0:p.w;
export function pinReaction(p,delta){if(p.pin)p.pin.grip.reaction.add(delta);}
export function latchImpactHand(D,plan,goal,tick,frameQ=null){
 D.catch ||= {hands:[null,null],started:D.t,tick,log:[],stable:0};
 if(!catchHands(D).length){D.catch.started=D.t;D.catch.tick=tick;D.catch.stable=0;}
 const h={active:true,i:plan.i,plan,goal:goal.clone(),request:{...plan.click},lambda:0,force:0,peak:0,over:0,started:D.t};
 h.pinned=!!D.pinHands;if(h.pinned){const side=plan.i?'R':'L';h.goal=D.points['hand.'+side].p.clone();h.palmGoal=D.points['palm.'+side].p.clone();h.frameQ=frameQ?.clone()||new Quaternion();h.reaction=new Vector3();for(const [name,to]of [['hand.'+side,h.goal],['palm.'+side,h.palmGoal]])D.points[name].pin={grip:h,goal:to};}
 D.catch.hands[plan.i]=h;D.catch.log.push({event:'latch',i:plan.i,time:D.t,tick,speed:D.points['hand.'+(plan.i?'R':'L')].v.length()});D.settled=false;D.quiet=0;return h;
}
export function releaseImpactHand(D,i,why,tick){
 const h=D.catch?.hands[i];if(!h)return;h.active=false;
 if(h.pinned)for(const name of ['hand.','palm.'])delete D.points[name+(i?'R':'L')].pin;
 D.catch.log.push({event:'release',i,time:D.t,tick,why,peak:h.peak,force:h.force});D.catch.hands[i]=null;D.catch.stable=0;D.settled=false;D.quiet=0;
}
export function catchEnergy(D){return catchHands(D).reduce((e,h)=>e+(h.pinned?0:.5*IMPACT_CATCH.stiffness*Math.max(0,D.points['hand.'+(h.i?'R':'L')].p.distanceTo(h.goal)-IMPACT_CATCH.slack)**2),0);}
export function beginCatchSubstep(D,dt){
 for(const h of catchHands(D)){
  h.lambda=0;h.force=0;
  if(h.pinned){h.reaction.set(0,0,0);for(const name of ['hand.','palm.']){const p=D.points[name+(h.i?'R':'L')];h.reaction.addScaledVector(p.v,-dt/p.w);p.p.copy(p.pin.goal);p.v.set(0,0,0);}continue;}
  const p=D.points['hand.'+(h.i?'R':'L')],n=p.p.clone().sub(h.goal).normalize(),speed=p.v.dot(n),dv=-speed*(1-Math.exp(-IMPACT_CATCH.damping*dt));
  p.v.addScaledVector(n,dv);h.dampingForce=Math.abs(dv)/(p.w*dt);
 }
}
export function solveCatch(D,dt){
 for(const h of catchHands(D)){
  if(h.pinned){for(const name of ['hand.','palm.']){const p=D.points[name+(h.i?'R':'L')];p.p.copy(p.pin.goal);}continue;}
  const p=D.points['hand.'+(h.i?'R':'L')],d=p.p.clone().sub(h.goal),len=d.length();if(len<1e-9)continue;
  const C=len-IMPACT_CATCH.slack,alpha=1/(IMPACT_CATCH.stiffness*dt*dt),next=Math.min(0,h.lambda+(-C-alpha*h.lambda)/(p.w+alpha)),dl=next-h.lambda;h.lambda=next;p.p.addScaledVector(d,dl*p.w/len);
 }
}
export function endCatchSubstep(D,dt,tick){
 for(const h of catchHands(D)){
  const p=D.points['hand.'+(h.i?'R':'L')];h.force=h.pinned?h.reaction.length()/(dt*dt):Math.abs(h.lambda)/(dt*dt)+(h.dampingForce||0);h.peak=Math.max(h.peak,h.force);h.over=h.force>IMPACT_CATCH.strength?h.over+dt:Math.max(0,h.over-dt*2);
  if(h.pinned)h.shock=Math.max(0,(h.shock||0)+(h.force-IMPACT_CATCH.strength)*dt);
  if((h.pinned?h.shock>=IMPACT_CATCH.strength*IMPACT_CATCH.overload:h.over>=IMPACT_CATCH.overload)||p.p.distanceTo(h.goal)>IMPACT_CATCH.stretch)releaseImpactHand(D,h.i,'충격 하중으로 놓침',tick);
 }
}
export function catchInfo(D){return D.catch?{time:D.t-D.catch.started,stable:D.catch.stable,hands:D.catch.hands.map(h=>h?{i:h.i,pinned:h.pinned,force:h.force,peak:h.peak,stretch:D.points['hand.'+(h.i?'R':'L')].p.distanceTo(h.goal),goal:h.goal.toArray()}:null),log:D.catch.log.map(e=>({...e}))}:null;}
