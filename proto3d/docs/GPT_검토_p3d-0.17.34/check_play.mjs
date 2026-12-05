import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const [file,fixtureRoot]=process.argv.slice(2);
if(!file) throw Error('Usage: node check_play.mjs <0.17.34 play HTML> [0.17.27 terrain handoff directory]');
const html=fs.readFileSync(file,'utf8');
const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
assert.equal(scripts.length,2);
const [data,game]=scripts;
for(const script of scripts)new vm.Script(script);
const coreEnd=game.indexOf('var K3="p3d-0.17.34"');
assert.ok(coreEnd>0);

class Target {
  constructor(parent=null){this.parent=parent;this.l=new Map();this.children=[];this.style={setProperty(){}};}
  append(...children){for(const item of children){if(item instanceof Target)item.parent=this;this.children.push(item);}}
  appendChild(item){this.append(item);return item;}
  setAttribute(){}
  addEventListener(type,fn,opts){let callbacks=this.l.get(type)||[];callbacks.push({fn,capture:opts===true||opts?.capture});this.l.set(type,callbacks);}
}
function setup(variant='original'){
  const root=new Target();
  const doc=new Target(root);
  doc.documentElement=new Target(doc);
  doc.head=new Target(doc.documentElement);
  doc.body=new Target(doc.documentElement);
  doc.createElement=()=>new Target();
  let clock=0;
  function dispatch(target,type,props={}){
    const chain=[];
    for(let current=target;current;current=current.parent)chain.push(current);
    let stopped=false,ev={...props,target,type,preventDefault(){},stopPropagation(){stopped=true;}};
    for(const current of [...chain].reverse()){
      for(const callback of current.l.get(type)||[])if(callback.capture)callback.fn(ev);
      if(stopped)return;
    }
    for(const current of chain){
      for(const callback of current.l.get(type)||[])if(!callback.capture)callback.fn(ev);
      if(stopped)return;
    }
  }
  const ctx=vm.createContext({console,Math,document:doc,performance:{now:()=>clock},
         addEventListener:(...args)=>root.addEventListener(...args)});
  vm.runInContext(data,ctx);
  assert.ok(!ctx.P3D_DRILL,'This should be the directly opened play build');
  let core=game.slice(0,coreEnd);
  if(variant==='capture'){
    const old='addEventListener("keyup",m=>{s(m.code)})';
    assert.equal(core.split(old).length,2);
    core=core.replace(old,'addEventListener("keyup",m=>{s(m.code)},{capture:true})');
  }
  const native=vm.runInContext(core+'return {xg,Tg,Rd,mg,O5,Wc,N,G6,C8};})()',ctx);
  const canvas=doc.body.appendChild(new Target());
  const inputs=native.xg(canvas);
  const menu=native.Tg(ctx.P3D_ARENA,()=>true);
  assert.equal(ctx.P3D_ARENA.routes.length,5);
  return {ctx,native,inputs,menu,canvas,doc,dispatch,advance:ms=>clock+=ms};
}
function keyMenu(variant){
  const {inputs,doc,menu,dispatch,advance}=setup(variant);
  dispatch(doc.body,'keydown',{code:'KeyW',repeat:false});
  assert.equal(inputs.isDown('moveF'),true);
  inputs.endFrame();
  advance(180);
  dispatch(menu.children[0],'keyup',{code:'KeyW'});
  const downAfterMenuKeyup=inputs.isDown('moveF');
  const trackedAfter=inputs.peek();
  dispatch(doc.body,'keydown',{code:'KeyW',repeat:false});
  advance(80);
  dispatch(doc.body,'keyup',{code:'KeyW'});
  return {variant,downAfterMenuKeyup,trackedAfter,downAfterFreshKeyCycle:inputs.isDown('moveF')};
}
const original=keyMenu('original');
const capture=keyMenu('capture');
assert.equal(original.downAfterMenuKeyup,true);
assert.equal(original.downAfterFreshKeyCycle,false);
assert.equal(capture.downAfterMenuKeyup,false);

const {ctx,native,inputs,menu,doc,dispatch,advance}=setup();
const {Rd,G6,C8}=native;
function gameSim(api,targetWorld){
 const sim=api.mg(api.O5(),targetWorld,api.Wc);
 Object.assign(sim.opt,{footAssist:false,grabAssist:true,poseAssist:true,easy:true,autoBody:true,
   linkPose:true,planReach:true,autoGuard:true,hipOver:true,bodyUse:true,bodyKeys:true,softGrip:true,
   bodyPass:true,sideStep:true,pickBack:true,kneeRoom:true,topClip:true,relJump:true,powerJump:true,wallRest:true,footSnap:true});
 return sim;
}
const world=Rd(ctx.P3D_WALL);
function walk(which){
 const sim=gameSim(native,world);
 const startZ=which==='toward-wall'?-5.6:-4.5;
 sim.reset({pos:[0,0,startZ],yaw:Math.PI});
 dispatch(doc.body,'keydown',{code:'KeyW',repeat:false});
 for(let i=0;i<15;i++)sim.step({mx:0,mz:inputs.isDown('moveF')?-1:0,cmd:[]});
 inputs.endFrame();
 const afterTap=sim.body.pos.toArray();
 advance(125);
 dispatch(which==='normal-release'?doc.body:menu.children[0],'keyup',{code:'KeyW'});
 const stillDown=inputs.isDown('moveF');
 let minZ=Infinity;
 for(let i=0;i<360;i++){
   sim.step({mx:0,mz:inputs.isDown('moveF')?-1:0,cmd:[]});
   minZ=Math.min(minZ,sim.body.pos.z);
 }
 const out={which,stillDown,startZ,afterTap,after3s:sim.body.pos.toArray(),velocity:sim.body.vel.toArray(),minZ};
 dispatch(doc.body,'keyup',{code:'KeyW'});inputs.endFrame();
 return out;
}
const normal=walk('normal-release');
const stuck=walk('toward-wall');
assert.equal(normal.stillDown,false);
assert.equal(stuck.stillDown,true);
assert.ok(stuck.minZ>=-7.06);
function jumpAcrossMenu(){
 const kit=setup('capture'), w=kit.native.Rd(kit.ctx.P3D_WALL), sim=gameSim(kit.native,w);
 sim.reset(w.spawn);
 kit.dispatch(kit.doc.body,'keydown',{code:'Space',repeat:false});
 for(let i=0;i<60;i++)sim.step({jump:kit.inputs.isDown('jump'),cmd:[]});
 kit.inputs.endFrame();
 kit.advance(500);
 kit.dispatch(kit.menu.children[0],'keyup',{code:'Space'});
 let apex=0;
 for(let i=0;i<135;i++){sim.step({jump:kit.inputs.isDown('jump'),cmd:[]});apex=Math.max(apex,sim.body.pos.y);}
 return {apex,releaseIssuedPowerJump:!!sim.pjLast};
}
function mouseAcrossMenu(){
 const kit=setup();
 kit.dispatch(kit.canvas,'mousedown',{button:0,clientX:12,clientY:12});
 kit.dispatch(kit.menu.children[0],'mouseup',{button:0});
 return {leftButtonStillDown:kit.inputs.isDown('limbL')};
}
function foot11(height){
 const map=JSON.parse(JSON.stringify(ctx.P3D_WALL));
 const previous=map.코스.find(c=>c.id==='switchback').발판[10].윗면높이;
 map.코스.find(c=>c.id==='switchback').발판[10].윗면높이=height??previous;
 const w=Rd(map);
 const box=w.boxes.find(b=>b.name==='가로지르기 발11');
 const r=box.arenaRotation;
 const point=r.origin.clone().addScaledVector(r.v,r.half.y).addScaledVector(r.normal,r.half.z-.015);
 const pad=G6(w,point,Math.PI);
 return {height:height??previous,selected:pad?.box.name??null};
}
const exactFoot=[foot11(),foot11(1.938)];
assert.equal(exactFoot[0].selected,null);
assert.equal(exactFoot[1].selected,'가로지르기 발11');
const jump=jumpAcrossMenu();
assert.equal(jump.releaseIssuedPowerJump,true);
const stat={
  build:'p3d-0.17.34', inputModel:'HTML handlers with synthetic capture/bubble propagation',
  original,capture,normal,stuck,jump,mouse:mouseAcrossMenu(),exactFoot,
  courseCount:ctx.P3D_ARENA.routes.length,
  startPos:world.spawn.pos,courseIds:world.courses.map(c=>c.id),
};
if(fixtureRoot){
 const read=name=>JSON.parse(fs.readFileSync(fixtureRoot+'/'+name,'utf8'));
 const mf=read('fixture-manifest.json');
 let loaded=0;
 for(const item of mf.cases){
   const wall=read(item.wall_file),fixture=Rd(wall);
   assert.equal(fixture.courses[0].id,item.course_id);
   assert.equal(fixture.courses[0].holds.length,wall.코스[0].손홀드.length);
   assert.equal(fixture.courses[0].footholds.length,wall.코스[0].발판.length);
   loaded++;
 }
 const b3=[];
 for(const item of mf.cases.filter(c=>c.group==='B3')){
   const fixture=Rd(read(item.wall_file)), course=fixture.courses[0], row=[];
   for(const delay of [30,60,90,120]){
     const sim=gameSim(native,fixture);
     sim.reset({pos:course.startPos,yaw:course.startYaw});
     sim.climb.oldPose=true;
     const tick=()=>sim.step({cmd:[]});
     for(let k=0;k<delay;k++)tick();
     const box=course.holds[0];
     const y=box.max.y,z=box.max.z;
     const point=new native.N(.10,y,z);
     const preview=C8(sim,1,point).ok;
     sim.step({cmd:[{type:'hand',i:1,p:point.toArray()}]});
     for(let k=0;k<300;k++){tick();if(sim.climb.hands[1].st==='hold')break;}
     const catchOK=sim.climb.hands[1].st==='hold'&&sim.climb.hands[1].edge?.box===box;
     row.push({delay,preview,catch:catchOK});
   }
   b3.push({id:item.id,height:item.sweep_value,row});
 }
 stat.fixtures={loaded,b3,note:'Headless exact native hand commands; first hand only; browser and setup-dependent right/left/both pending.'};
}
console.log(JSON.stringify(stat,null,2));
