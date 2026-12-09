// 계산 장면과 영상이 같은 입력을 사용한다. 동작 자료는 외부 assets_local에서 읽는다.
import { Vector3 } from 'three';
import { DIM } from '../src/rig.js';
import { actPrep, actStart } from '../src/clipact.js';
import { poseRaw } from '../src/clipmotion.js';
import { surfOff } from '../src/world.js';
import ROUTE from './body_sequence_input.json' with { type: 'json' };
export const bodyStart = ROUTE.start;
export const bodyOptions = ROUTE.opts;
export function bodyWallData(tilt = 12) {
  const F = { tilt, step: .15, h: 3 }, base = surfOff(F, .001);
  const rail = surfOff(F, 1.489) - base, foot = surfOff(F, .749) - base;
  return { 면: { test: { 원점: [0, 0, .032 - base], 오른쪽: [1, 0, 0], 바깥: [0, 0, 1], 가로범위: [-4, .6], 높이: 3, 기울기_도: tilt, 조각높이: .15 } },
    벽: [{ 이름: '경사 시험 벽', 최소: [-4, 0, -.588 - base], 최대: [.6, 3, .032 - base] }],
    따로선것: [
      { 이름: '낮은 받침', 최소: [-2.91, .012, .08], 최대: [-2.08, .282, .64], 바깥: [0, 0, 1], 색: '#879cad' },
      { 이름: '손잡이', 최소: [-2.54, 1.36, -.074 + rail], 최대: [-.77, 1.491, .29 + rail], 바깥: [0, 0, 1], 종류: 'ledge', 색: '#cf7a19' },
      { 이름: '왼발판', 최소: [-2.67, .659, .01 + foot], 최대: [-2.32, .751, .20 + foot], 바깥: [0, 0, 1], 종류: 'foothold', 색: '#237b67' },
    ], 시작자리: { 자리: bodyStart.pos, 방향_도: 180 } };
}
export function bodyInputs(tilt = 0) {
  const F = { tilt, step: .15, h: 3 }, base = surfOff(F, .001);
  const rail = surfOff(F, 1.489) - base, foot = surfOff(F, .749) - base;
  const out = [];
  for (const [n, input] of ROUTE.inputs) for (let j = 0; j < n; j++) {
    const k = out.length, depth = k >= 300 && k < 440 ? foot : rail;
    const point = p => Array.isArray(p) ? [p[0], p[1], p[2] + depth] : p;
    out.push({ ...input, look: point(input.look), aimHand: point(input.aimHand), reach: input.reach?.map(point), cmd: input.cmd?.map(c => ({ ...c, p: point(c.p) })) });
  }
  out.push({ cmd: [{ type: 'release', limb: 'foot', i: 0 }, { type: 'release', limb: 'foot', i: 1 }] });
  for (let i = 0; i < 360; i++) out.push({});
  return out;
}
// 올라서기만 분리해 검사하는 시작 자세다. 지상에서 여기까지 플레이했다는 뜻이 아니다.
export function prepareBodyTerrace(sim, { x = .5, height = 3.5, front = .202 } = {}) {
  const V = (...v) => new Vector3(...v), rig = sim.rig, normal = V(0, 0, 1);
  const P = actPrep(sim.acts, 'UTA Climb_End_toCliffTop');
  if (!P) throw new Error('UTA 올라서기 자료 없음');
  const O = V(x, height, front).sub(P.ref.clone().applyAxisAngle(V(0, 1, 0), Math.PI));
  poseRaw(rig, sim.acts.bones, P.c, 0, O, Math.PI);
  const hip = rig.bones.hips.getWorldPosition(V());
  sim.body.pos.copy(hip).add(V(0, -DIM.hipY, 0)); sim.body.yaw = Math.PI; sim.body.onGround = false;
  sim.climb.on = true; sim.climb.ref.copy(sim.body.pos);
  const box = sim.worldAll.boxes.find(b => Math.abs(b.max.y - height) < .002 && x >= b.min.x && x <= b.max.x && front >= b.min.z - .01 && front <= b.max.z + .01);
  if (!box) throw new Error('올라설 지형 없음');
  for (const [i, h] of sim.climb.hands.entries()) {
    h.st = 'hold'; h.grip.set(x + (i ? .21 : -.21), height, front); h.n.copy(normal);
    h.edge = { box, n: normal.clone(), a: V(box.min.x, height, front), b: V(box.max.x, height, front) };
    h.goal.copy(rig.bones['hand.' + (i ? 'R' : 'L')].getWorldPosition(V())); h.w.copy(h.goal);
  }
  const why = actStart(sim, { box, n: normal, lipY: height, hipY: hip.y }, { note() {} });
  if (why) throw new Error(why);
}
