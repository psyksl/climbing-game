// ACTSF=/path/to/acts_merged.json CLIPS=/path/to/clips_uta.json node test/cc_sloped_brace.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { buildCharacter, DIM } from '../src/rig.js';
import { makeSim } from '../src/sim.js';
import { makeGymData, surfOff } from '../src/world.js';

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

function replay(tilt, old) {
  globalThis.OLDCCBRACEAPPROACH = old;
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
  let chestDepth = 0, stepChest = null, stepChestSwing = 0;
  function ticks(count, input = {}) {
    for (let i = 0; i < count; i++) {
      sim.step(input);
      if (!sim.climb.on) continue;
      if (sim.climb.act?.mode === 'move' && sim.climb.act.plan.stepQ) {
        const q = rig.bones.chest.getWorldQuaternion(rig.bones.chest.quaternion.clone());
        stepChest ??= q.clone();
        stepChestSwing = Math.max(stepChestSwing, q.angleTo(stepChest));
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
  return { attached, planted, moved, chestDepth, stepChestSwing };
}
try {
  for (const tilt of [-12, -8, 0, 8, 12]) {
    const result = replay(tilt, false);
    assert.ok(result.attached && result.planted && result.moved && result.chestDepth < 0.02 && result.stepChestSwing < 0.001,
      `${tilt}° ${JSON.stringify(result)}`);
    console.log(`통과 · ${tilt}° · 양손 → 왼발 → 오른손 · 가슴 근사 상자의 팔 뼈 최대 겹침 ${(result.chestDepth * 100).toFixed(2)}cm`);
  }
  assert.equal(replay(-12, true).attached, false, '슬랩의 이전 첫 잡기 거부');
  const overhang = replay(12, true);
  assert.ok(overhang.attached && !overhang.planted && overhang.chestDepth >= 0.02, '오버행의 이전 디딤 거부와 팔 겹침');
} finally {
  delete globalThis.OLDCCBRACEAPPROACH;
}
