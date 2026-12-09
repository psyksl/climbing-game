// 성공률을 높이도록 목표를 조정하지 않는 24조건 진단. 실패도 그대로 기록한다.
import {buildHuman,makeRetarget} from '../src/human.js';
import fs from'node:fs';import{buildCharacter}from'../src/rig.js';import{makeSim}from'../src/sim.js';import{makeGymData}from'../src/world.js';
const read=p=>JSON.parse(fs.readFileSync(p));if(!process.env.ACTSF||!process.env.CLIPS||!process.env.OUT)throw Error('ACTSF/CLIPS/OUT가 필요하다');const clips=read(process.env.CLIPS),acts=read(process.env.ACTSF),rows=[];
for(const height of[3.95,4,4.05])for(const wait of[0,.05,.1,.15])for(const hand of[0,1]){
 const x=hand?.4:0;const world=makeGymData({면:{},벽:[{이름:'벽',최소:[-3,0,-.4],최대:[3,8,0]}],따로선것:[{이름:'구조 턱',최소:[-.7,height-.12,0],최대:[.7,height,.18],종류:'ledge',바깥:[0,0,1]}]});
 const rig=buildCharacter(),S=makeSim(rig,world,clips,acts),human=buildHuman();makeRetarget(rig,human).bind(S);S.reset({pos:[0,4,1.2],yaw:Math.PI});Object.assign(S.opt,{impactPhysics:true,clipClimb:true,ccPick:true,topUta:true});S.body.onGround=false;S.body.vel.set(.8,-3,-4);let sent=false,caught=null,latched=null,first=null,minGap=100;let status=[];
 for(let i=0;i<1000;i++){
  const cmd=[];if(!sent&&S.impact&&S.impact.t>=wait){sent=true;cmd.push({type:'hand',i:hand,p:[x,height,.18]});}
  S.step({cmd});if(S.impact?.catch?.hands.some(Boolean)&&!latched)latched={tick:i,hipSpeed:S.body.vel.length()};if(S.impact&&!first)first={tick:i,why:S.impact.reason};if(S.impact?.reaches)for(const p of S.impact.reaches.filter(Boolean))minGap=Math.min(minGap,S.impact.points['hand.'+(p.i?'R':'L')].p.distanceTo(p.to));if(S.lastImpactGrab&&!caught)caught={...S.lastImpactGrab};if(S.impact?.grabStatus&&i%10===0)status.push(S.impact.grabStatus);
 }
 rows.push({height,wait,x,hand,sent,first,caught,latched,heldAtEnd:S.impact?.catch?.hands.some(Boolean)||false,on:S.climb.on,hands:S.climb.act?.hw?.map(Boolean),minGap,status,log:S.impact?.grabLog});
}
fs.writeFileSync(process.env.OUT,JSON.stringify(rows,null,2));console.log(rows.filter(r=>r.caught).map(r=>({height:r.height,wait:r.wait,x:r.x,hand:r.hand,on:r.on,hands:r.hands,caught:r.caught})));console.log('total',rows.length,'latched',rows.filter(r=>r.latched).length,'returned',rows.filter(r=>r.caught).length,'held',rows.filter(r=>r.heldAtEnd).length);
