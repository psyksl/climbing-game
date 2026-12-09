import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {buildCharacter,DIM} from '../src/rig.js';
import {buildHuman,makeRetarget} from '../src/human.js';
import {makeArmTorso} from '../src/armtorso.js';
import {makeSim} from '../src/sim.js';
import {makeAlleyWorld} from '../src/alley.js';
import {makeGymData} from '../src/world.js';
import {bodyStart,bodyOptions,bodyInputs,bodyWallData} from './body_sequence_scene.mjs';
if(!process.env.ACTSF||!process.env.CLIPS)throw Error('ACTSF와 CLIPS가 필요하다');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),acts=read(process.env.ACTSF),clips=read(process.env.CLIPS),V=()=>new Vector3(),P=b=>b.getWorldPosition(V());
const dir=new URL('../docs/골목_p3d-0.17.38/',import.meta.url),alley={map:read(new URL('alley-map.json',dir)),coll:read(new URL('alley-collision.json',dir))};
const cases=[{name:'alley',alley:true,tilt:0},{name:'slab',tilt:-12},{name:'overhang',tilt:12},{name:'slab8',tilt:-8},{name:'vertical',tilt:0},{name:'overhang8',tilt:8},{name:'railHigh',tilt:0,dy:.06},{name:'railLow',tilt:0,dy:-.06}];
function run(c,old){
 globalThis.OLDCCENTRYARM=old;
 const wall=bodyWallData(c.tilt),inputs=bodyInputs(c.tilt).slice(0,c.alley||Math.abs(c.tilt)===12?undefined:400);
 if(c.dy){wall.따로선것[1].최소[1]+=c.dy;wall.따로선것[1].최대[1]+=c.dy;for(let k=100;k<inputs.length;k++)if(k<300||k>=440){const inp=inputs[k],point=p=>Array.isArray(p)?[p[0],p[1]+c.dy,p[2]]:p;inp.look=point(inp.look);inp.aimHand=point(inp.aimHand);inp.reach=inp.reach?.map(point);inp.cmd=inp.cmd?.map(x=>({...x,p:point(x.p)}));}}
 const rig=buildCharacter(),world=c.alley?makeAlleyWorld(alley,{gripAll:true}):makeGymData(wall),sim=makeSim(rig,world,clips,acts);sim.noStat=true;sim.reset(bodyStart);Object.assign(sim.opt,bodyOptions);
 const H=buildHuman(),retarget=makeRetarget(rig,H);retarget.bind(sim);const torso=makeArmTorso(H);
 const samples=H.meshes.flatMap(mesh=>{const a=mesh.geometry.attributes,out=[];for(let i=0;i<a.position.count;i+=2){let s=0;for(let k=1;k<4;k++)if(a.skinWeight.getComponent(i,k)>a.skinWeight.getComponent(i,s))s=k;const name=mesh.skeleton.bones[a.skinIndex.getComponent(i,s)].name;if(/^(upperarm|lowerarm)_[lr]$/.test(name)&&a.skinWeight.getComponent(i,s)>.8)out.push({mesh,i,name});}return out;});
 let previous=null,start=null,startSpeed=0,entrySpeed=0,allSpeed=0,hullDepth=0,preDepth=0,boxDepth=0,wallDepth=0,handGap=0,heldElbowHigh=0,coverage=0,firstHold=false,repeatGap=0;
 for(const input of inputs){if(process.env.TRACE&&sim.tick%50===0)console.log('tick',c.name,old,sim.tick);sim.step(input);const A=sim.climb.act,elbows=['l','r'].map(s=>P(H.bones['lowerarm_'+s]));
  const speed=previous?Math.max(...elbows.map((p,i)=>p.distanceTo(previous[i])*120)):0;previous=elbows;allSpeed=Math.max(allSpeed,speed);
  if(A?.mode==='enter'){if(start===null){start=sim.tick;startSpeed=speed;}entrySpeed=Math.max(entrySpeed,speed);}
  for(const [i,s]of ['l','r'].entries()){handGap=Math.max(handGap,P(H.bones['hand_'+s]).distanceTo(P(rig.bones['hand.'+(i?'R':'L')])));if(A?.mode==='enter'&&sim.climb.hands[i].st==='hold')heldElbowHigh=Math.max(heldElbowHigh,P(H.bones['lowerarm_'+s]).y-P(H.bones['hand_'+s]).y);}
  if(A?.mode==='idle'&&sim.climb.hands.every(h=>h.st==='hold'))firstHold=true;
  if(sim.tick%4===0||sim.tick===start){torso.refit();const info=torso.info();assert.ok(info.vertices>100&&info.faces>10,'유효한 흉곽 충돌체');assert.ok(info.maxOutside<1e-5,'흉곽 표본 전체를 포함');coverage=Math.max(coverage,info.maxOutside);const center=info.bounds.min.clone().lerp(info.bounds.max,.5);assert.ok(torso.depth(center)>.025,'몸통 내부 탐지');assert.equal(torso.depth(info.bounds.max.clone().addScalar(.5)),0,'외부 점');
   for(const s of samples){const point=s.mesh.getVertexPosition(s.i,V()).applyMatrix4(s.mesh.matrixWorld),root=P(H.bones['upperarm_'+s.name.at(-1)]);if(s.name.startsWith('upper')&&point.distanceTo(root)<.105)continue;const d=torso.depth(point);hullDepth=Math.max(hullDepth,d);if(start===null)preDepth=Math.max(preDepth,d);const p=rig.bones.chest.worldToLocal(point.clone());boxDepth=Math.max(boxDepth,Math.min(...DIM.boxChest.h.map((h,k)=>h-Math.abs(p.getComponent(k)-DIM.boxChest.c[k]))));for(const b of world.boxes)if(b.kind!=='floor')wallDepth=Math.max(wallDepth,Math.min(point.x-b.min.x,b.max.x-point.x,point.y-b.min.y,b.max.y-point.y,point.z-b.min.z,b.max.z-point.z));}
  }
  if(sim.tick===180){retarget.apply(sim.fing,sim.pron,sim.climb,sim.world,sim.gw);repeatGap=Math.max(...elbows.map((p,i)=>p.distanceTo(P(H.bones['lowerarm_'+['l','r'][i]]))));}
 }
 return{name:c.name,start,startSpeed,entrySpeed,allSpeed,hullDepth,preDepth,boxDepth,wallDepth,handGap,heldElbowHigh,firstHold,repeatGap,coverage,final:{on:sim.climb.on,pos:sim.body.pos.toArray(),mode:sim.climb.act?.mode}};
}
const results=[];
try{for(const c of cases){const before=run(c,true),after=run(c,false);results.push({before,after});if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(results,null,2)+'\n');assert.equal(after.firstHold,before.firstHold,c.name+': 잡기 결과');assert.ok(after.start!==null,c.name+': 잡기 실행');assert.ok(after.startSpeed<before.startSpeed*.6,c.name+': 첫 걸음 튐 감소');assert.ok(after.entrySpeed<=before.entrySpeed+.15,c.name+': 전환 전체 속도 악화 없음');assert.ok(after.hullDepth<=before.hullDepth+.002,c.name+': 동일 흉곽 기준 악화 한계');assert.ok(after.wallDepth<=before.wallDepth+.001,c.name+': 지형 표본');assert.ok(after.handGap<.001&&after.repeatGap<1e-6,c.name+': 접점과 재조회');assert.ok(after.heldElbowHigh<=Math.max(before.heldElbowHigh,.001)+.002,c.name+': 붙은 팔꿈치');console.log(c.name,JSON.stringify({before,after}));}}finally{delete globalThis.OLDCCENTRYARM;}
