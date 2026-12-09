// p3d-0.18.30: 강한 추락 충돌 뒤에만 켜는 PBD 시험. 일반 등반/걷기 자세는 건드리지 않는다.
// 고정 120Hz, 내부 4분할. 관절점 질량 + 길이/굽힘 제약 + 연속 구 충돌.
// 의료용 인체 모델/완성 래그돌이 아니다. 몸통은 단단한 한 묶음, 손가락/로프/일어나기는 후속.
import {Vector3,Quaternion,Matrix3,Matrix4,MathUtils} from 'three';
import {DIM} from './rig.js';
import {catchEnergy,beginCatchSubstep,solveCatch,endCatchSubstep,catchInfo,catchHands,IMPACT_CATCH,impactMass,pinReaction} from './impactcatch.js';
import {aimBone,setWorldQuat,worldPos,twoBone} from './ik.js';
import {arenaLocal,arenaVector} from './arena.js';
const V=(x=0,y=0,z=0)=>new Vector3(x,y,z), UP=V(0,1,0), clamp=MathUtils.clamp;
export const IMPACT={threshold:5.5,substeps:4,iterations:18,restitution:.08,friction:.65,hipSwing:80,hipDamping:24,kneeDamping:14};
const torso=['hips','spine','chest','neck','head','shoulder.L','upperArm.L','shoulder.R','upperArm.R','upLeg.L','upLeg.R','headC'];
const radius=n=>n==='headC'?.15:n==='head'?.07:n==='hips'?.15:n==='chest'?.17:n==='spine'?.13:n.startsWith('upLeg')?.105:n.startsWith('leg.')?.09:n.startsWith('foot.')?.095:n.startsWith('toe.')?.11:n.startsWith('hand.')?.10:n.startsWith('foreArm.')?.09:.075;
const mass=n=>n==='hips'?12:n==='chest'?13:n==='spine'?8:n==='head'?5:n.startsWith('upLeg')?5:n.startsWith('leg.')?3:1.5;
function constraint(a,b,len=a.p.distanceTo(b.p),min=len,max=len){return{a,b,min,max};}
function solveLink(c){const d=c.b.p.clone().sub(c.a.p),len=d.length(),target=clamp(len,c.min,c.max);if(len<1e-9||len===target)return;const wa=impactMass(c.a),wb=impactMass(c.b);if(!wa&&!wb)return;const s=(len-target)/(len*(wa+wb));pinReaction(c.a,d.clone().multiplyScalar(-s));pinReaction(c.b,d.clone().multiplyScalar(s));c.a.p.addScaledVector(d,s*wa);c.b.p.addScaledVector(d,-s*wb);}
// 구의 연속 충돌은 상자의 지역 좌표에서 계산한다. 회전 홀드는 회전된 면을 쓴다.
function frame(box,p){return box.arenaRotation?arenaLocal(box,p):p.clone().sub(box.min.clone().add(box.max).multiplyScalar(.5));}
function half(box){return box.arenaRotation?.half||box.max.clone().sub(box.min).multiplyScalar(.5);}
function vector(box,p){return box.arenaRotation?arenaVector(box,p):p;}
// old→p와 반지름을 넓힌 상자의 첫 교차. 모서리는 보수적인 근사다.
export function impactContact(box,old,p,r){
 const a=frame(box,old),q=frame(box,p),h=half(box),e=h.clone().addScalar(r),d=q.clone().sub(a);let entry=0,exit=1,axis=-1,sgn=0;
 const startsOutside=['x','y','z'].some(k=>Math.abs(a[k])>e[k]+1e-8);
 if(startsOutside){for(const [i,k]of ['x','y','z'].entries()){
  if(Math.abs(d[k])<1e-12){if(Math.abs(a[k])>e[k]){exit=-1;break;}continue;}
  let lo=(-e[k]-a[k])/d[k],hi=(e[k]-a[k])/d[k],sign=-1;if(lo>hi){[lo,hi]=[hi,lo];sign=1;}
  if(lo>entry){entry=lo;axis=i;sgn=sign;}exit=Math.min(exit,hi);if(entry>exit)break;
 }if(axis>=0&&entry<=exit&&entry>=0&&entry<=1){const n=V();n.setComponent(axis,sgn);const hit=a.clone().addScaledVector(d,entry),rest=q.clone().sub(hit);hit.add(rest.addScaledVector(n,-Math.min(0,rest.dot(n))));return{delta:vector(box,hit.sub(q)),n:vector(box,n)};}}
 const closest=q.clone().clamp(h.clone().negate(),h),out=q.clone().sub(closest),dist=out.length();if(dist>=r-1e-9)return null;
 let n;if(dist>1e-9)n=out.multiplyScalar(1/dist);else{const gaps=['x','y','z'].map(k=>h[k]-Math.abs(q[k])),i=gaps.indexOf(Math.min(...gaps));n=V();n.setComponent(i,q.getComponent(i)<0?-1:1);return{delta:vector(box,n.clone().multiplyScalar(gaps[i]+r)),n:vector(box,n)};}
 return{delta:vector(box,n.clone().multiplyScalar(r-dist)),n:vector(box,n)};
}
function collidePoint(D,point,old,boxes){if(point.pin)return;for(const box of boxes){if(point.p.x+point.r<box.min.x||point.p.x-point.r>box.max.x||point.p.y+point.r<box.min.y||point.p.y-point.r>box.max.y||point.p.z+point.r<box.min.z||point.p.z-point.r>box.max.z){ // swept broad phase
  if(Math.max(old.x,point.p.x)+point.r<box.min.x||Math.min(old.x,point.p.x)-point.r>box.max.x||Math.max(old.y,point.p.y)+point.r<box.min.y||Math.min(old.y,point.p.y)-point.r>box.max.y||Math.max(old.z,point.p.z)+point.r<box.min.z||Math.min(old.z,point.p.z)-point.r>box.max.z)continue;
 }const hit=impactContact(box,old,point.p,point.r);if(!hit)continue;point.p.add(hit.delta);if(!point.contacts.some(n=>n.dot(hit.n)>.99))point.contacts.push(hit.n);if(!D.hitKinds.includes(box.kind))D.hitKinds.push(box.kind);
 const speed=point.v?-point.v.dot(hit.n):0;if(speed>1&&D.hits.length<48&&!D.hits.some(e=>e.box===box.name&&D.t-e.time<.12))D.hits.push({time:D.t,box:box.name,kind:box.kind,part:point.name||'shaft',normal:hit.n.toArray(),position:point.p.toArray(),speed});}}
function basis(D){const p=D.points,x=p['upperArm.L'].p.clone().sub(p['upperArm.R'].p).normalize(),y=p.neck.p.clone().sub(p.hips.p);y.addScaledVector(x,-y.dot(x)).normalize();const z=x.clone().cross(y).normalize();return{x,y,z,q:new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z))};}
function kneeSide(D,s){
 const P=D.points,a=P['upLeg.'+s],b=P['leg.'+s],c=P['foot.'+s],u=c.p.clone().sub(a.p).normalize(),f=basis(D).z;
 f.addScaledVector(u,-f.dot(u));if(f.lengthSq()<1e-8)return;f.normalize();
 const C=b.p.clone().sub(a.p.clone().add(c.p).multiplyScalar(.5)).dot(f);if(C>=0)return;
 const lambda=Math.min(.004,-C)/(b.w+.25*(a.w+c.w));b.p.addScaledVector(f,lambda*b.w);a.p.addScaledVector(f,-.5*lambda*a.w);c.p.addScaledVector(f,-.5*lambda*c.w);
}
function shaftContacts(D,boxes){for(const {a,b,c}of D.pairs)for(const [u,v]of [[a,b],[b,c]])for(const t of [.25,.5,.75]){
 const pt={p:u.p.clone().lerp(v.p,t),r:Math.min(u.r,v.r),v:u.v.clone().lerp(v.v,t),name:'shaft',contacts:[]},old=u.old.clone().lerp(v.old,t),before=pt.p.clone();collidePoint(D,pt,old,boxes);
 const move=pt.p.sub(before),uw=impactMass(u),vw=impactMass(v),w=uw*(1-t)**2+vw*t*t;if(move.lengthSq()&&w){u.p.addScaledVector(move,uw*(1-t)/w);v.p.addScaledVector(move,vw*t/w);for(const n of pt.contacts){if(!u.contacts.some(k=>k.dot(n)>.99))u.contacts.push(n);if(!v.contacts.some(k=>k.dot(n)>.99))v.contacts.push(n);}}
}}
// 두 점을 잇는 방향의 상대 속도만 감쇠한다. 반대 방향의 충격을 질량에 따라
// 나누므로 선운동량/각운동량을 보존하고 운동 에너지를 추가하지 않는다.
export function dampImpactJoint(link,dt){const{a,b,rate}=link,n=b.p.clone().sub(a.p).normalize(),speed=b.v.clone().sub(a.v).dot(n),wa=impactMass(a),wb=impactMass(b);if(!wa&&!wb)return;const j=speed*(1-Math.exp(-rate*dt))/(wa+wb);pinReaction(a,n.clone().multiplyScalar(-j*dt));pinReaction(b,n.clone().multiplyScalar(j*dt));a.v.addScaledVector(n,j*wa);b.v.addScaledVector(n,-j*wb);}
const energy=pts=>pts.reduce((e,p)=>e+(.5*p.v.lengthSq()+9.81*p.p.y)/p.w,0);
function startImpact(S,velocity,reason,firstHit=null){
 const rig=S.rig,points={},rest={},links=[],pairs=[],dampLinks=[],v=velocity.clone();rig.root.updateMatrixWorld(true);
 for(const b of rig.list){const p=worldPos(b);rest[b.name]=b.position.clone();points[b.name]={name:b.name,p,old:p.clone(),v:v.clone(),r:radius(b.name)+.015,w:1/mass(b.name),contacts:[]};}
 const hc=worldPos(rig.bones.head).add(new Vector3(...DIM.headC).applyQuaternion(rig.bones.head.getWorldQuaternion(new Quaternion())));
 points.headC={name:"headC",p:hc,old:hc.clone(),v:v.clone(),r:.165,w:1/3,contacts:[]};
 for(const side of ['L','R']){const b=rig.bones['hand.'+side],hp=worldPos(b).add(V(0,-.12,0).applyQuaternion(b.getWorldQuaternion(new Quaternion())));points['palm.'+side]={name:'palm.'+side,p:hp,old:hp.clone(),v:v.clone(),r:.14,w:1,contacts:[]};}
 const p=points;
 // 몸통의 삼차원 거리망에서 방향을 복원한다.
 for(let i=0;i<torso.length;i++)for(let j=i+1;j<torso.length;j++)links.push(constraint(p[torso[i]],p[torso[j]]));
 for(const s of ['L','R']){
  for(const names of [[`upperArm.${s}`,`foreArm.${s}`,`hand.${s}`],[`upLeg.${s}`,`leg.${s}`,`foot.${s}`]]){
   const[a,b,c]=names.map(n=>p[n]),l1=a.p.distanceTo(b.p),l2=b.p.distanceTo(c.p),maxBend=(names[0].startsWith('upLeg')?145:145)*Math.PI/180;
   links.push(constraint(a,b),constraint(b,c),constraint(a,c,0,Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(maxBend)),(l1+l2)*.9999));pairs.push({a,b,c,l1,l2});
  }
  if(!globalThis.OLDIMPACTLEGS){
   const hip=p['upLeg.'+s],knee=p['leg.'+s],foot=p['foot.'+s],neck=p.neck,upper=hip.p.distanceTo(knee.p),trunk=hip.p.distanceTo(neck.p);
   // 목-무릎 거리의 하한으로 몸통에 대한 고관절의 과도한 접힘을 제한한다.
   links.push(constraint(neck,knee,0,Math.sqrt(trunk*trunk+upper*upper+2*trunk*upper*Math.cos(IMPACT.hipSwing*Math.PI/180)),Infinity));
   dampLinks.push({a:neck,b:knee,rate:IMPACT.hipDamping},{a:p['upLeg.'+(s==='L'?'R':'L')],b:knee,rate:IMPACT.hipDamping},{a:hip,b:foot,rate:IMPACT.kneeDamping});
  }
  const wrist=p['hand.'+s],palm=p['palm.'+s],elbow=p['foreArm.'+s],al=elbow.p.distanceTo(wrist.p);
  links.push(constraint(wrist,palm),constraint(elbow,palm,0,Math.sqrt(al*al+.12**2+2*al*.12*Math.cos(Math.PI/4)),al+.12));
  // 발의 길이를 유지하고 방향은 정강이에서 복원한다.
  const foot=p['foot.'+s],toe=p['toe.'+s],knee=p['leg.'+s],fl=foot.p.distanceTo(toe.p),sl=knee.p.distanceTo(foot.p);
  links.push(constraint(foot,toe),constraint(knee,toe,0,Math.sqrt(sl*sl+fl*fl+2*sl*fl*Math.cos(110*Math.PI/180)),Math.sqrt(sl*sl+fl*fl+2*sl*fl*Math.cos(30*Math.PI/180))));
 }
 // 팔다리 끝과 몸통의 간단한 자체 충돌. 정밀 메시 충돌은 아니다.
 for(const [name,pt]of Object.entries(p))if(/^(foreArm|hand|palm|leg|foot|toe)\./.test(name))for(const core of ['hips','spine','chest','headC'])links.push(constraint(pt,p[core],0,(pt.r-(/^(foreArm|hand)\./.test(name)?.04:.015)+p[core].r-.015)*.95,Infinity));
 const initialQ=Object.fromEntries(torso.filter(n=>rig.bones[n]).map(n=>[n,rig.bones[n].getWorldQuaternion(new Quaternion())]));
 const D=S.impact={points,rest,links,pairs,dampLinks,initialQ,t:0,reason,initialSpeed:v.length(),firstHit,hits:[],supportContact:false,hitKinds:[],settled:false,quiet:0,startTick:S.tick};
 D.frame0=basis(D).q.clone().invert();
 S.climb.ccClick=null;S.climb.ccAirClicks=[null,null];S.climb.act=null;for(const h of S.climb.hands)h.st='free';S.climb.events.length=0;S.body.onGround=false;S.body.push=null;S.body.pj=null;S.body.charging=false;
 S.fing=[.3,.3];S.pron=[0,0];S.gw=[0,0];S.tc=null;S.pw=null;S.poleS=null;
 // 전환 시 초기 겹침을 고친 거리는 속도에 더하지 않는다.
 for(const pt of Object.values(p)){collidePoint(D,pt,pt.p.clone(),S.worldAll.boxes);pt.old.copy(pt.p);pt.contacts=[];}
 return D;
}
// 빠른 하강 중 실제 몸의 구/구간이 닿은 면을 찾는다. 컨트롤러 기준점만 보면
// 발 아래로 이미 지나간 차양에 가슴이 부딪혀도 수직 충돌이 누락될 수 있다.
function sweepBody(S,before){
 if(!before.probes)return null;
 const delta=before.vel.clone().multiplyScalar(before.dt);delta.y-=.5*9.81*before.dt*before.dt;
 let best=null;
 for(const p of before.probes)for(const box of S.worldAll.boxes){
  const to=p.p.clone().add(delta);if(Math.max(p.p.x,to.x)+p.r<box.min.x||Math.min(p.p.x,to.x)-p.r>box.max.x||Math.max(p.p.y,to.y)+p.r<box.min.y||Math.min(p.p.y,to.y)-p.r>box.max.y||Math.max(p.p.z,to.z)+p.r<box.min.z||Math.min(p.p.z,to.z)-p.r>box.max.z)continue;
  const hit=impactContact(box,p.p,to,p.r);if(!hit)continue;const speed=-before.vel.dot(hit.n);if(speed<2.5)continue;
  if(!best||speed>best.speed)best={box:box.name,kind:box.kind,part:p.name,normal:hit.n.toArray(),position:to.add(hit.delta).toArray(),speed};
 }
 return best;
}
export function observeImpact(S,before){
 if(!S.opt.impactPhysics||S.climb.on)return false;
 const b=S.body,hit=!globalThis.OLDIMPACTSWEEP?sweepBody(S,before):null,land=b.events.find(e=>e.type==='land'),side=!before.ground&&b.sideT===b.t,loss=Math.hypot(before.vel.x-b.vel.x,before.vel.z-b.vel.z);
 const reason=hit?(hit.kind==='floor'?'floor':hit.kind==='wall'?'wall':'obstacle'):land&&land.impact>=IMPACT.threshold?'floor':side&&loss>=2.5&&before.vel.y<-2&&before.vel.length()>=IMPACT.threshold?'wall':null;
 if(reason){startImpact(S,before.vel,reason,hit);return true;}return false;
}
// 초기 자세의 지역 위치를 reset 때 복원한다.
export function clearImpact(S){if(S.impact)for(const b of S.rig.list)b.position.copy(S.impact.rest[b.name]);S.impact=null;}
export function watchImpact(S,dt=1/120){
 const b=S.body,watch={vel:b.vel.clone(),ground:b.onGround,dt};
 if(globalThis.OLDIMPACTSWEEP||b.onGround||S.climb.on||b.vel.y>=-2||b.vel.length()<IMPACT.threshold)return watch;
 const B=S.rig.bones;watch.probes=S.rig.list.map(b=>({name:b.name,p:worldPos(b),r:radius(b.name)+.015}));
 watch.probes.push({name:'headC',p:worldPos(B.head).add(V(...DIM.headC).applyQuaternion(B.head.getWorldQuaternion(new Quaternion()))),r:.165});
 for(const side of ['L','R']){const h=B['hand.'+side];watch.probes.push({name:'palm.'+side,p:worldPos(h).add(V(0,-.12,0).applyQuaternion(h.getWorldQuaternion(new Quaternion()))),r:.14});
 for(const [a,c]of [[`upperArm.${side}`,`foreArm.${side}`],[`foreArm.${side}`,`hand.${side}`],[`upLeg.${side}`,`leg.${side}`],[`leg.${side}`,`foot.${side}`]])for(const t of [.25,.5,.75])watch.probes.push({name:'shaft',p:worldPos(B[a]).lerp(worldPos(B[c]),t),r:Math.min(radius(a),radius(c))+.015});}
 return watch;
}
// 손을 뻗는 내부 힘: 손목의 충격과 어깨의 반작용, 몸통의 반대 토크를 함께 적용한다.
// 접촉 전 클릭만으로 몸 전체가 공중 추진되지 않게 선/각운동량을 보존한다.
export function driveImpactHands(D,dt){
 const active=(D.reaches||[]).filter(Boolean);if(!active.length)return false;
 const pts=torso.map(n=>D.points[n]),cm=V();let mass=0;
 for(const p of pts){const m=1/p.w;mass+=m;cm.addScaledVector(p.p,m);}cm.divideScalar(mass);
 let xx=0,yy=0,zz=0,xy=0,xz=0,yz=0;
 for(const p of pts){const r=p.p.clone().sub(cm),m=1/p.w;xx+=m*(r.y*r.y+r.z*r.z);yy+=m*(r.x*r.x+r.z*r.z);zz+=m*(r.x*r.x+r.y*r.y);xy-=m*r.x*r.y;xz-=m*r.x*r.z;yz-=m*r.y*r.z;}
 const inverse=new Matrix3().set(xx,xy,xz,xy,yy,yz,xz,yz,zz).invert(),torque=V();
 for(const target of active){const s=target.i?'R':'L',sh=D.points['upperArm.'+s];for(const [name,goal,cap]of [['hand.'+s,target.to,55],['palm.'+s,target.palmTo,45],['foreArm.'+s,target.elbowTo,60]]){if(!goal)continue;const w=D.points[name],want=goal.clone().sub(w.p).multiplyScalar(12).clampLength(0,2.5),dv=want.sub(w.v).multiplyScalar(1-Math.exp(-18*dt)).clampLength(0,cap*dt),J=dv.clone().divideScalar(w.w);w.v.add(dv);sh.v.addScaledVector(J,-sh.w);torque.sub(w.p.clone().sub(sh.p).cross(J));}}
 const omega=torque.applyMatrix3(inverse);for(const p of pts)p.v.add(omega.clone().cross(p.p.clone().sub(cm)));
 return true;
}
export function stepImpact(S,dt){
 const D=S.impact;if(!D)return;D.t+=dt;const pts=Object.values(D.points),boxes=S.worldAll.boxes,h=dt/IMPACT.substeps;
 if(!D.settled)for(let sub=0;sub<IMPACT.substeps;sub++){
  for(const i of [0,1]){const p=D.points['palm.'+(i?'R':'L')],goal=D.catch?.hands[i]||D.reaches?.[i]?.palmTo?.distanceTo(p.p)<.45?.055:.14;p.r+=clamp(goal-p.r,-.8*h,.8*h);}
  let budget=energy(pts)+catchEnergy(D);if(driveImpactHands(D,h))budget=Math.max(budget,energy(pts)+catchEnergy(D));beginCatchSubstep(D,h);
  for(const p of pts){p.old.copy(p.p);p.contacts=[];if(p.pin)continue;p.v.y-=9.81*h;p.v.multiplyScalar(Math.exp(-.12*h));p.p.addScaledVector(p.v,h);}
  for(let iter=0;iter<IMPACT.iterations;iter++){
   for(const c of D.links)solveLink(c);for(const s of ['L','R'])kneeSide(D,s);
   for(const grip of catchHands(D))if(grip.pinned){const side=grip.i?'R':'L';solveLink({a:D.points['upperArm.'+side],b:D.points['hand.'+side],min:0,max:DIM.upperArm+DIM.foreArm-.012});}
   if(iter%3===0)shaftContacts(D,boxes);
   solveCatch(D,h);for(const p of pts)collidePoint(D,p,p.old,boxes);
  }
  // 법선은 작은 반발, 접선은 마찰로 감속한다. 회전을 무작위로 넣지 않는다.
  for(const p of pts){if(p.pin){p.v.set(0,0,0);continue;}const oldV=p.v.clone();p.v.copy(p.p).sub(p.old).multiplyScalar(1/h);for(const n of p.contacts){const vn=p.v.dot(n),inV=oldV.dot(n);if(vn<0)p.v.addScaledVector(n,-vn);if(inV<-.8)p.v.addScaledVector(n,Math.max(0,-IMPACT.restitution*inV-p.v.dot(n)));const tangent=p.v.clone().addScaledVector(n,-p.v.dot(n)),speed=tangent.length(),drop=IMPACT.friction*Math.max(0,-inV);if(speed>0)p.v.addScaledVector(tangent,-Math.min(1,drop/speed));}}
  for(const link of D.dampLinks)dampImpactJoint(link,h);
  for(const grip of catchHands(D)){const s=grip.i?'R':'L';for(const [a,b]of [['neck','foreArm.'+s],['hips','hand.'+s],['chest','hand.'+s]])dampImpactJoint({a:D.points[a],b:D.points[b],rate:IMPACT_CATCH.braceDamping},h);}
  endCatchSubstep(D,h,S.tick);
  const potential=catchEnergy(D)+pts.reduce((sum,p)=>sum+9.81*p.p.y/p.w,0),kinetic=pts.reduce((sum,p)=>sum+.5*p.v.lengthSq()/p.w,0),allow=Math.max(0,budget-potential);
  if(kinetic>allow&&kinetic>1e-12){const k=Math.sqrt(allow/kinetic);for(const p of pts)p.v.multiplyScalar(k);}
 }
 D.supportContact=pts.some(p=>p.contacts.some(n=>n.y>.5));
 const speed=Math.sqrt(pts.reduce((sum,p)=>sum+p.v.lengthSq(),0)/pts.length);if(D.hitKinds.length&&speed<.13)D.quiet+=dt;else D.quiet=0;if(D.quiet>.6){D.settled=true;for(const p of pts)p.v.set(0,0,0);}
 const hip=D.points.hips;S.body.pos.copy(hip.p).add(V(0,-DIM.hipY,0));S.body.vel.copy(hip.v);S.body.onGround=false;
 poseImpact(S);D.speed=speed;
}
export function poseImpact(S){
 const D=S.impact,P=D.points,B=S.rig.bones,F=basis(D);S.rig.root.position.set(0,0,0);S.rig.root.quaternion.identity();S.rig.root.updateMatrixWorld(true);
 const delta=F.q.clone().multiply(D.frame0);
 B.hips.position.copy(P.hips.p);setWorldQuat(B.hips,delta.clone().multiply(D.initialQ.hips));
 // 몸통의 지역 위치는 유지한다. 거리망의 작은 오차로 보이는 뼈를 늘리지 않는다.
 for(const n of torso.filter(n=>n!=='hips'&&B[n])){B[n].position.copy(D.rest[n]);setWorldQuat(B[n],delta.clone().multiply(D.initialQ[n]));}
 for(const s of ['L','R']){
  for(const names of [[`upperArm.${s}`,`foreArm.${s}`,`hand.${s}`],[`upLeg.${s}`,`leg.${s}`,`foot.${s}`]]){
   let[a,b,c]=names.map(n=>P[n].p);const grip=names[0].startsWith('upperArm')&&D.catch?.hands[s==='R'?1:0];if(grip?.pinned){a=worldPos(B[names[0]]);const fit=twoBone(a,grip.goal,DIM.upperArm,DIM.foreArm,b.clone().sub(a),.99999);b=fit.mid;c=fit.end;}const normal=b.clone().sub(a).cross(c.clone().sub(b));const hint=normal.lengthSq()>1e-7?normal.normalize().cross(b.clone().sub(a)).normalize():F.z;
   aimBone(B[names[0]],b.clone().sub(a),hint);aimBone(B[names[1]],c.clone().sub(b),hint);
   setWorldQuat(B[names[2]],B[names[1]].getWorldQuaternion(new Quaternion()));
  }
  const hand=B['hand.'+s],hq=hand.getWorldQuaternion(new Quaternion()),hf=V(0,-1,0).applyQuaternion(hq),ht=P['palm.'+s].p.clone().sub(P['hand.'+s].p).normalize();const grip=D.catch?.hands[s==='R'?1:0];setWorldQuat(hand,grip?.pinned?grip.frameQ:new Quaternion().setFromUnitVectors(hf,ht).multiply(hq));
  const foot=B['foot.'+s],q=foot.getWorldQuaternion(new Quaternion()),from=D.rest['toe.'+s].clone().normalize().applyQuaternion(q),to=P['toe.'+s].p.clone().sub(P['foot.'+s].p).normalize();
  setWorldQuat(foot,new Quaternion().setFromUnitVectors(from,to).multiply(q));B['toe.'+s].quaternion.identity();
 }
 S.rig.root.updateMatrixWorld(true);
}
export function impactInfo(S){const D=S.impact;return D?{on:true,reason:D.reason,time:D.t,speed:D.speed||0,initialSpeed:D.initialSpeed,settled:D.settled,hitKinds:[...D.hitKinds],startTick:D.startTick,firstHit:D.firstHit,hits:D.hits.map(e=>({...e})),supportContact:D.supportContact,grab:D.grabStatus||null,grabLog:D.grabLog||[],catch:catchInfo(D)}: S.lastImpactGrab?{on:false,lastGrab:S.lastImpactGrab}:{on:false};}
