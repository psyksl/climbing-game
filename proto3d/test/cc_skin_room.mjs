// ACTSF=/path/to/acts_merged.json CLIPS=/path/to/clips_uta.json node test/cc_sloped_brace.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { buildCharacter, DIM } from '../src/rig.js';
import { makeSim } from '../src/sim.js';
import { makeGymData, surfOff } from '../src/world.js';

import { buildHuman, makeRetarget } from '../src/human.js';
import { armExcess } from '../src/anat.js';

const actsFile = process.env.ACTSF || new URL('../assets_local/uta/acts_merged.json', import.meta.url);
const clipsFile = process.env.CLIPS || [
  '../assets_local/uta/clips_uta.json', '../assets_local/clips.json',
].map(name => new URL(name, import.meta.url)).find(existsSync);
if (!existsSync(actsFile)) {
  console.log('건너뜀 · 외부 UTA 동작 자료 없음 (ACTSF)');
  process.exit(0);
}
const json = f => JSON.parse(readFileSync(f, 'utf8'));
const acts = json(actsFile), clips = clipsFile ? json(clipsFile) : null;

function replay(tilt, old, heightTrace = null) {
  globalThis.OLDCCSKINROOM = old;
  const face = { tilt, h: 3, step: 0.15 };
  const base = surfOff(face, 0.001);
  const rail = surfOff(face, 1.489) - base;
  const foot = surfOff(face, 0.749) - base;
  const world = makeGymData({
    면: { test: { 원점: [0, 0, 0.032 - base], 오른쪽: [1, 0, 0], 바깥: [0, 0, 1],
      가로범위: [-4, 0.6], 높이: 3, 기울기_도: tilt, 조각높이: 0.15 } },
    벽: [{ 이름: '경사 시험 벽', 최소: [-4, 0, -0.588 - base], 최대: [0.6, 3, 0.032 - base] }],
    따로선것: [
      { 이름: '받침', 최소: [-2.91, 0.012, 0.08], 최대: [-2.08, 0.282, 0.64], 바깥: [0, 0, 1] },
      { 이름: '손잡이', 종류: 'ledge', 최소: [-2.54, 1.36, -0.074 + rail], 최대: [-0.77, 1.491, 0.29 + rail], 바깥: [0, 0, 1] },
      { 이름: '발판', 종류: 'foothold', 최소: [-2.67, 0.659, 0.01 + foot], 최대: [-2.32, 0.751, 0.20 + foot], 바깥: [0, 0, 1] },
    ],
  });
  const rig = buildCharacter(), sim = makeSim(rig, world, clips, acts);
  sim.reset({ pos: [-2.73, 0, 1.25], yaw: Math.PI });
  Object.assign(sim.opt, {
    clipClimb: true, ccPick: true, bodyUse: true, bodyPass: true, bodyKeys: true,
    grabAssist: true, softGrip: true, pickBack: true, handMode: 2,
  });
  const tmp = world.boxes[0].min.clone();
  const at = n => rig.bones[n].getWorldPosition(tmp.clone());
  const H = buildHuman(), retarget = makeRetarget(rig,H);
  const selected = H.meshes.map(mesh => {
    const a = mesh.geometry.attributes, out = [];
    for (let i = 0; i < a.position.count; i+=2) {
      let slot=0;
      for(let j=1;j<4;j++) if (a.skinWeight.getComponent(i,j)>a.skinWeight.getComponent(i,slot)) slot=j;
      const name = mesh.skeleton.bones[a.skinIndex.getComponent(i,slot)].name;
      if (/^(upperarm|lowerarm)_[lr]$/.test(name) && a.skinWeight.getComponent(i,slot)>.8) out.push([i,name]);
    }
    return out;
  });
  let skinDepth=0, wallDepth=0, chestDepth = 0, wristGap=0, elbowSpeed=0, prior=null, repeatGap=0, heldElbowHigh=0, enteringHeldElbowHigh=0, enteringArmExcess=0;
  function depth(p){
    const v = rig.bones.chest.worldToLocal(p.clone()).toArray();
    return Math.min(...DIM.boxChest.h.map((h, k) => h - Math.abs(v[k] - DIM.boxChest.c[k])));
  }
  function ticks(count, input = {}) {
    for (let i = 0; i < count; i++) {
      sim.step(input);
      if (!sim.climb.on) continue;
      if (heightTrace && sim.climb.act?.mode === 'enter') heightTrace.push([sim.tick, at('chest').y, at('hips').y]);
      if (sim.climb.act?.mode === 'enter') {
        retarget.apply(sim.fing,sim.pron,sim.climb,sim.world,sim.gw);
        // 잡기 동작이 아직 진행 중이어도 이미 붙은 양팔의 높이를 검사한다.
        if (sim.climb.act?.mode === 'enter') for (const [index, side] of ['l', 'r'].entries()) {
          if (sim.climb.hands[index].st !== 'hold') continue;
          const controlSide = index ? 'R' : 'L';
          enteringArmExcess = Math.max(enteringArmExcess, armExcess(
            rig.bones.chest.getWorldQuaternion(rig.bones.chest.quaternion.clone()).toArray(),
            at('upperArm.' + controlSide).toArray(), at('foreArm.' + controlSide).toArray(),
            at('hand.' + controlSide).toArray(), index ? -1 : 1));
          enteringHeldElbowHigh = Math.max(enteringHeldElbowHigh,
            H.bones['lowerarm_' + side].getWorldPosition(tmp.clone()).y - H.bones['hand_' + side].getWorldPosition(tmp.clone()).y);
        }
      }
      if (sim.tick%3===0) {
        retarget.apply(sim.fing,sim.pron,sim.climb,sim.world,sim.gw);
        if(sim.tick >= 300 && sim.tick <= 490) {
          const elbow = H.bones.lowerarm_l.getWorldPosition(tmp.clone());
          const wrist = H.bones.hand_l.getWorldPosition(tmp.clone());
          heldElbowHigh = Math.max(heldElbowHigh, elbow.y - wrist.y);
        }
        const elbows=['l','r'].map(s=>H.bones['lowerarm_'+s].getWorldPosition(tmp.clone()));
        if(prior) elbowSpeed=Math.max(elbowSpeed,...elbows.map((p,i)=>p.distanceTo(prior[i])*40));
        prior=elbows;
        if(sim.tick===180) {
          retarget.apply(sim.fing,sim.pron,sim.climb,sim.world,sim.gw);
          repeatGap=Math.max(...elbows.map((p,i)=>p.distanceTo(H.bones['lowerarm_'+['l','r'][i]].getWorldPosition(tmp.clone()))));
        }
        for(const [h,s] of [['l','L'],['r','R']]) wristGap=Math.max(wristGap,H.bones['hand_'+h].getWorldPosition(tmp.clone()).distanceTo(at('hand.'+s)));
        H.meshes.forEach((mesh, i) => {
          mesh.updateMatrixWorld(true);
          for (const [j,name] of selected[i]) {
            const p=mesh.getVertexPosition(j,tmp).applyMatrix4(mesh.matrixWorld);
            if (name.startsWith('upper') && p.distanceTo(H.bones['upperarm_'+name.at(-1)].getWorldPosition(tmp.clone()))<.105) continue;
            skinDepth=Math.max(skinDepth,depth(p));
            for (const b of world.boxes) if (b.kind!=='floor') wallDepth=Math.max(wallDepth,Math.min(p.x-b.min.x,b.max.x-p.x,p.y-b.min.y,b.max.y-p.y,p.z-b.min.z,b.max.z-p.z));
          }
        });
      }
      for (const s of ['L', 'R']) {
        const sh = at('upperArm.' + s), el = at('foreArm.' + s), wr = at('hand.' + s);
        for (const [a, b, start] of [[sh, el, 3], [el, wr, 0]]) {
          for (let j = start; j <= 10; j++) {
            const p = rig.bones.chest.worldToLocal(tmp.copy(a).lerp(b, j / 10)).toArray();
            const depth = Math.min(...DIM.boxChest.h.map((h, k) => h - Math.abs(p[k] - DIM.boxChest.c[k])));
            chestDepth = Math.max(chestDepth, depth);
          }
        }
      }
    }
  }
  ticks(20);
  ticks(32, { mx: Math.SQRT1_2, mz: -Math.SQRT1_2 });
  ticks(24, { mz: -1 });
  ticks(60);
  const p = [-2.4241278620717694, 1.491, 0.29 + rail];
  ticks(1, { look: p, aimHand: p, reach: [p, null], cmd: [{ type: 'hand', i: 0, p, hold: true }] });
  ticks(1, { look: p, aimHand: p, reach: [p, null] });
  ticks(1, { look: p, aimHand: p, cmd: [{ type: 'handUp', i: 0 }] });
  ticks(187, { look: p, aimHand: p });

  const attached = sim.climb.act?.mode === 'idle' && sim.climb.hands.every(h => h.st === 'hold');
  if (!attached) return { attached, planted: false, moved: false, chestDepth };
  const step = [-2.402360790023681, 0.7382572372379852, 0.20 + foot];
  ticks(1, { look: step, cmd: [{ type: 'foot', i: 0, p: step, hold: false }] });
  ticks(179, { look: step });
  const point = sim.climb.act?.fb?.[0];
  const planted = !!point && Math.abs(point.y - 0.776) < 0.02 && at('toe.L').distanceTo(point) < 0.02;
  const before = sim.climb.act?.hw[1]?.clone();
  const right = [-1.9689256157566906, 1.491, 0.29 + rail];
  ticks(1, { look: right, aimHand: right, cmd: [{ type: 'hand', i: 1, p: right, pick: true }] });
  ticks(93, { look: right, aimHand: right });
  const act = sim.climb.act;
  const moved = !!before && act?.mode === 'idle' && act.hw[1].distanceTo(before) > 0.08 &&
    sim.climb.hands[1].st === 'hold' && at('hand.R').distanceTo(act.hw[1]) < 0.015;
  return { attached, planted, moved, chestDepth, skinDepth, wallDepth, wristGap, elbowSpeed, repeatGap, heldElbowHigh, enteringHeldElbowHigh, enteringArmExcess };
}
// 이 검사의 옛 상자 대비 개선율·과거 결함 재현은 0.18.27 경로에서 유지한다.
// 0.18.28 기본 경로와 같은 흉곽 기준의 전후 검사는 grab_entry_quality.mjs가 맡는다.
const savedEntryArm = globalThis.OLDCCENTRYARM;
globalThis.OLDCCENTRYARM = true;
try {
  for (const tilt of [-12, 0, 12]) {
    const old = replay(tilt, true), current = replay(tilt, false);
    assert.ok(current.attached && current.planted && current.moved);
    assert.ok(current.heldElbowHigh < 0.001, '지지한 왼팔꿈치는 손보다 아래');
    assert.ok(current.wristGap < 0.001, '화면 모델 손목 접촉 유지');
    assert.ok(current.repeatGap < 0.000001, '같은 상태 다시 그리기');
    assert.ok(current.wallDepth <= old.wallDepth + 0.001, '팔 표본 지형 겹침');
    assert.ok(current.elbowSpeed < 6, '3걸음 표본의 팔꿈치 속도');
    if (tilt >= 0) assert.ok(current.skinDepth < old.skinDepth * 0.75, '팔 표면의 가슴 근사 상자 겹침 감소');
    console.log(JSON.stringify({tilt, old, current}));
  }
  globalThis.OLDCCREACHSTART = true;
  const beforeReach = replay(-12, false);
  delete globalThis.OLDCCREACHSTART;
  const afterReach = replay(-12, false);
  assert.ok(afterReach.attached && afterReach.planted && afterReach.moved, '잡기 전환 뒤 접촉 순서');
  assert.ok(afterReach.skinDepth < beforeReach.skinDepth * 0.85, '슬랩 잡기 전환의 팔 표면 겹침 감소');
  assert.ok(afterReach.wallDepth <= beforeReach.wallDepth + 0.001, '잡기 전환의 지형 겹침');
  assert.ok(afterReach.wristGap < 0.001 && afterReach.heldElbowHigh < 0.001, '접촉과 낮은 팔꿈치 유지');
  console.log(JSON.stringify({beforeReach, afterReach}));
  globalThis.OLDCCREACHSHOULDER = true;
  const beforeShoulder = replay(-12, false);
  delete globalThis.OLDCCREACHSHOULDER;
  const afterShoulder = replay(-12, false);
  assert.ok(afterShoulder.skinDepth < beforeShoulder.skinDepth * 0.8, '어깨 전진 보정의 슬랩 팔 표면 겹침 감소');
  assert.ok(afterShoulder.attached && afterShoulder.planted && afterShoulder.moved);
  assert.ok(afterShoulder.wallDepth <= beforeShoulder.wallDepth + 0.001);
  assert.ok(afterShoulder.heldElbowHigh < 0.001 && afterShoulder.wristGap < 0.001);
  console.log(JSON.stringify({beforeShoulder, afterShoulder}));
  globalThis.OLDCCREACHELBOW = true;
  const beforeEnterElbow = replay(12, false);
  delete globalThis.OLDCCREACHELBOW;
  const afterEnterElbow = replay(12, false);
  assert.ok(beforeEnterElbow.enteringHeldElbowHigh > 0.20, '오버행 잡기 전환의 이전 높은 팔꿈치 재현');
  assert.ok(afterEnterElbow.enteringHeldElbowHigh < 0.001, '전환 중 이미 붙은 양팔의 낮은 팔꿈치');
  assert.ok(afterEnterElbow.enteringArmExcess < 0.001, '오버행 전환 중 제어 팔의 관절 범위');
  assert.ok(afterEnterElbow.attached && afterEnterElbow.planted && afterEnterElbow.moved, '전환 수정 뒤 접촉 순서');
  assert.ok(afterEnterElbow.wristGap < 0.001 && afterEnterElbow.wallDepth < 0.001, '손목 접촉과 표본 팔의 지형 여유');
  assert.ok(afterEnterElbow.skinDepth <= beforeEnterElbow.skinDepth + 0.003, '근사 가슴 겹침이 크게 늘지 않음');
  assert.ok(afterEnterElbow.elbowSpeed < 6 && afterEnterElbow.repeatGap < 0.000001);
  console.log(JSON.stringify({beforeEnterElbow, afterEnterElbow}));
  const beforeHeight = [], afterHeight = [];
  globalThis.OLDCCBRACETORSO = true;
  const beforeBraceTorso = replay(0, false, beforeHeight);
  delete globalThis.OLDCCBRACETORSO;
  const afterBraceTorso = replay(0, false, afterHeight);
  assert.ok(beforeBraceTorso.enteringHeldElbowHigh > 0.07, '수직 잡기 전환의 이전 높은 팔꿈치 재현');
  assert.ok(afterBraceTorso.enteringHeldElbowHigh < 0.02, '수직 잡기 전환의 팔꿈치 상승 2cm 미만');
  assert.ok(afterBraceTorso.attached && afterBraceTorso.planted && afterBraceTorso.moved);
  assert.ok(afterBraceTorso.wristGap < 0.001 && afterBraceTorso.wallDepth < 0.001);
  assert.ok(afterBraceTorso.skinDepth <= beforeBraceTorso.skinDepth + 0.003);
  assert.equal(beforeHeight.length, afterHeight.length);
  assert.ok(beforeHeight.length > 100);
  const heightDifference = Math.max(...beforeHeight.flatMap((row, i) => row.map((v, k) => Math.abs(v - afterHeight[i][k]))));
  assert.ok(heightDifference < 0.000001, '수직 잡기 전환의 가슴·골반 높이 곡선 유지');
  console.log(JSON.stringify({beforeBraceTorso, afterBraceTorso, heightDifference}));
} finally {
  if (savedEntryArm === undefined) delete globalThis.OLDCCENTRYARM; else globalThis.OLDCCENTRYARM = savedEntryArm;
  delete globalThis.OLDCCBRACETORSO;
  delete globalThis.OLDCCREACHELBOW;
  delete globalThis.OLDCCREACHSHOULDER;
  delete globalThis.OLDCCREACHSTART;
  delete globalThis.OLDCCSKINROOM;
}
