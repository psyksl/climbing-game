// 동작 재생 전환(p3d-0.17.0, 사용자 지시 2026-11-30 "수치만 갖다 쓰지 말고 상황에 맞게 쓸 수 있는지 확인"):
// 받은 동작(동작 보기용 자료 S.acts — 캡처 빌드와 그 자료가 있는 시험에만 있다)을 게임의 지형에 맞춰 **그대로 튼다**. 시작과 끝이 정해진 전환에만 쓴다(지금은 꼭대기 올라서기).
//   - 맞추기: 동작의 처음 두 손바닥의 가운데 = 실제로 잡은 두 손의 가운데, 동작의 앞(+z) = 벽 쪽. 손은 모서리에 붙어 있는 동안 실제로 잡은 자리에 팔 IK로 붙인다(손 사이 간격이 동작과 달라도 된다).
//   - 물리는 이 동안 돌지 않는다(몸의 자리 = 동작의 자리). 그래서 **시작하기 전에** 동작이 지나갈 자리를 실제 지형과 견줘, 막히면 시작하지 않는다(actStart가 까닭을 돌려준다).
//   - W를 누르는 동안 앞으로 가고, 손이 모서리를 떠나기 전(P.commit)에 W를 떼면 거꾸로 틀어 매달린 자세로 돌아간다. 그 뒤로는 끝까지 간다.
//   - 접촉의 상태(손 잡음·발 디딤)는 손이 실제로 모서리를 떠날 때 푼다.
//   - 올라서는 동작은 윗면에 웅크린 자세로 끝난다. 거기서 선 자세까지도 받은 동작(ACT.STAND — 웅크림 → 일어섬)을 이어 튼다(사용자 지시 2026-11-30 "일어서는 0.3초 흠도 에셋으로":
//     전에는 웅크린 끝 자세에서 지상 자세로 0.3초 섞기만 해서 몸이 통째로 일어서는 모양이었다 — OLDACTSTAND). 이어 붙일 장면은 끝 자세와 가장 가까운 장면(관절 자리)으로 고르고 두 발의 가운데·골반이 향한 쪽을 맞춘다.
//     일어서는 동안 이동 키를 뗐다가 다시 누르거나 점프를 누르면 바로 지상 조작으로 넘긴다(조작을 묶어 두지 않는다). 끝나면 선 자세에서 지상 조작으로 넘긴다
//     (올라서려고 누르고 있던 W로 곧바로 걷지는 않는다 — 한 번 떼고 다시 눌러야 걷는다).
// 그리기(poseAct)는 걸음(stepAct)이 정한 값을 읽기만 한다.
import * as THREE from 'three';
import { DIM, buildCharacter } from './rig.js';
import { poseRaw } from './clipmotion.js';
import { setWorldQuat, worldPos, twoBone } from './ik.js';
import { groundAt } from './world.js';
import { arenaSphereHit, arenaFront, arenaBack, arenaLocal } from './arena.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, UP = V(0, 1, 0), DOWN = V(0, -1, 0), ZERO = V();
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); }, PALM = V(0, -0.08, 0);
export const ACT = { LAND_ANK: 0.106, LAND_MIN: 0.03, LAND_IN: 0.08, LAND_T: 0.15, LAND_MAX: 0.25, TB: 0.30, RATE: 1.0, BACK: 1.5, HOLD_T: 0.15, HOLD_FV: 0.4, HOLD_IN: 0.05, OUT_MAX: 0.32, ATT_D: 0.14, ATT_FADE: 6, PRESS_H: 0.26, PRESS_V: 1.4, PALM_T: 0.022, PALM_IN: 0.07, HAND_L: 0.17, TENT_MAX: 0.14, WRIST: 90 * Math.PI / 180, TILT_MAX: 30 * Math.PI / 180, TILT_V: 4.0, PLANT_W: 0.5, REL_HW: 0.5, AP_W0: 0.1, AP_T: 0.12, HOVER: 0.03, PL_T_AIR: 0.14, HAND_LM: 0.19, SOON_T: 0.45, REPLANT_D: 0.20, LIFT: 0.07, LIFT_MAX: 0.19, AIR_PITCH: 80 * Math.PI / 180, PL_T: 0.14, TILT_SOFT: 20 * Math.PI / 180, SHIFT_MAX: 0.12, SHIFT_V: 0.9, TOE_MAX: 25 * Math.PI / 180, TOE_T: 0.025, LOW_H: 1.80, R_HIP: 0.11, R_CHEST: 0.12, R_HEAD: 0.115, R_ANK: 0.05, R_TOE: 0.03, R_KNEE: 0.055,
  TOP: { hang: ['Climbing (10)', 'Climbing (11)'], low: ['Braced Hang To Crouch', 'Braced Hang To Crouch (1)'] },
  // 산 동작(UTA — 2026-12-04 사용자 구매 · "1번부터 적용할 수 있는거 다 적용해"): 자료에 있고 옵션 topUta(UTATOP · NOUTATOP)가 켜져 있으면 매달린 자세의 올라서기를 이것으로(1.07초 — 끝이 선 자세라 일어서기를 잇지 않는다).
  //   낮은 턱(발이 바닥에 닿는 높이)에 맞는 UTA 동작은 없다(잰 것 — 문서 UTA_적용) → 낮은 턱은 Mixamo 그대로. 자료 이름은 tools/uta_acts.mjs가 'UTA '를 앞에 붙인다
  TOP_UTA: { hang: ['UTA Climb_End_toCliffTop'] }, TOP_NARROW: ['UTA Climb_End_toNarrowEdge_Squat'], NARROW_BACK: [0, 0.03, 0.06], STAND_HIP: 1.1, ARM_R: 0.02, KNEE_BACK: 0.0,
  // 일어서기: 동작 이름 · 이어 붙일 장면을 찾는 범위(f0~f1) · 끝 장면(선 자세) · 앞 동작의 끝 자세와 섞는 시간 · 동작의 발볼이 바닥에서 뜬 만큼 가운데 게임의 선 자세가 갖는 몫
  //   'Stand' = 손을 짚고 웅크린 자세 → 선 자세(두 발이 제자리, 돌지 않음). 장면 0~8은 거의 가만히 웅크린 구간이라 찾는 범위에서 뺐다(낮은 대에서 0.25초 멈춘 듯 보였다). 먼저 고른 'Standing Up (1)'은 일어서며 한 발을 20cm 뒤로 빼서 모서리 끝에서 뒤꿈치가 벽 밖으로 나갔다. EDGE = 발목이 모서리에서 안쪽으로 있어야 하는 거리
  STAND: { name: 'Stand', f0: 9, f1: 14, end: 24, TB: 0.25, GY: 0.015, EDGE: 0.14, EDGE_MAX: 0.15 } };
let scratch = null; const PREP = new Map();
// 동작의 한 장면을 뼈대에 넣고 필요한 점을 잰다(origin = 동작 원점의 세계 자리, yaw = 동작의 앞이 향할 쪽)
function sample(rig, G, c, t, origin, yaw) { poseRaw(rig, G.bones, c, t, origin, yaw); const B = rig.bones, hq = ['L', 'R'].map(s => B[`hand.${s}`].getWorldQuaternion(Q())), fw = V(0, 0, 1).applyQuaternion(B.hips.getWorldQuaternion(Q()));
  return { hips: worldPos(B.hips), wrist: ['L', 'R'].map(s => worldPos(B[`hand.${s}`])), palm: ['L', 'R'].map(s => B[`hand.${s}`].localToWorld(PALM.clone())), sh: ['L', 'R'].map(s => worldPos(B[`upperArm.${s}`])), ank: ['L', 'R'].map(s => worldPos(B[`foot.${s}`])), knee: ['L', 'R'].map(s => worldPos(B[`leg.${s}`])),
    legRoot: ['L', 'R'].map(s => worldPos(B[`upLeg.${s}`])), ball: ['L', 'R'].map(s => worldPos(B[`toe.${s}`])), chest: B.chest.localToWorld(V(0, DIM.chest * 0.45, 0)), head: B.head.localToWorld(V(0, DIM.headR * 0.9, 0.01)), yaw: Math.atan2(fw.x, fw.z), hq, cq: B.chest.getWorldQuaternion(Q()) }; }
// 동작마다 한 번: 장면마다의 점(동작의 틀), 기준(처음 두 손바닥의 가운데), 손이 모서리에 붙어 있는 마지막 장면(att), 끝 자세
export function actPrep(G, name) { const c = G && G.clips && G.clips[name]; if (!c) return null; let P = PREP.get(c); if (P) return P; scratch = scratch || buildCharacter();
  const F = []; for (let f = 0; f < c.n; f++) F.push(sample(scratch, G, c, f / c.fps, ZERO, 0)); const ref = F[0].palm[0].clone().add(F[0].palm[1]).multiplyScalar(0.5);
  const att = [0, 1].map(e => { let last = 0, gap = 0; for (let f = 1; f < c.n; f++) { const d = F[f].palm[e].clone().sub(F[0].palm[e]); if (Math.hypot(d.y, d.z) < ACT.ATT_D && Math.abs(d.x) < 0.16) { last = f; gap = 0; } else if (++gap > 2) break; } return last; });
  const end = F[c.n - 1], mid = end.ank[0].clone().add(end.ank[1]).multiplyScalar(0.5);
  P = { name, c, F, ref, att, commit: Math.max(1, Math.min(att[0], att[1])), dur: (c.n - 1) / c.fps, yawEnd: end.yaw, endMid: mid.sub(ref), hipEnd: end.hips.y - ref.y, hip0: F[0].hips.y - ref.y };
  P.press = pressPrep(P, name === ACT.STAND.name ? [-1, -1] : att); PREP.set(c, P); return P; }
// 손바닥으로 짚는 구간(p3d-0.17.3 — 사용자: "올라갈 때 손바닥이 아니라 손등으로 한다"): 받은 동작의 손은 윗면에서 손끝을 세워 짚거나(손목이 높고 손가락이 아래) 윗면보다 10~20cm 떠 있다 —
//   우리 몸은 손가락이 말린 채라 주먹·손등으로 짚는 것처럼 보였다. 장면마다 손마다 "짚는 무게"(0~1)를 미리 낸다: 동작 안의 윗면 높이(끝에 디딘 발볼의 높이 − 2cm)에서
//   손바닥 가운데나 손끝이 PRESS_H 안이고, 모서리 선보다 윗면 쪽이며, 손이 빠르게 옮겨 가는 중(초속 PRESS_V 넘게)이 아닐 때 1. 모서리를 잡고 있는 동안(att까지)은 0. 앞뒤 2장으로 고르게 한다.
//   그리기(poseAct)가 이 무게만큼 손바닥을 실제 윗면에 평평하게 붙인다(자세만 — 몸의 자리·접촉의 상태는 그대로). OLDACTPALM = 전처럼
function pressPrep(P, att, minF = 0) { const F = P.F, n = F.length, fps = P.c.fps, tail = F.slice(-8), topY = Math.min(...tail.flatMap(Fr => Fr.ball.map(b => b.y))) - 0.02; P.topY = topY - P.ref.y;
  return [0, 1].map(e => { const raw = F.map((Fr, f) => { if (f <= att[e] || f < minF) return 0; const tip = Fr.wrist[e].clone().add(V(0, -0.17, 0).applyQuaternion(Fr.hq[e])), hh = Math.min(Fr.palm[e].y, tip.y) - topY;
      const a = F[Math.max(0, f - 1)].palm[e], c2 = F[Math.min(n - 1, f + 1)].palm[e], v = Math.hypot(c2.x - a.x, c2.z - a.z) * fps / 2;
      return (Fr.palm[e].z - P.ref.z > -0.06 ? 1 : 0) * clamp((ACT.PRESS_H - hh) / 0.08, 0, 1) * clamp((ACT.PRESS_V - v) / 0.6, 0, 1); });
    return raw.map((_, f) => { let t = 0, k = 0; for (let j = Math.max(0, f - 2); j <= Math.min(n - 1, f + 2); j++) { t += raw[j]; k++; } return t / k; }); }); }
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// 두 장면의 자세 거리: 골반에서 본 관절 자리(골반이 향한 쪽을 맞춰)의 차이의 제곱평균제곱근
const relPts = Fr => [Fr.chest, Fr.head, Fr.wrist[0], Fr.wrist[1], Fr.knee[0], Fr.knee[1], Fr.ank[0], Fr.ank[1]].map(p => rotY(p.clone().sub(Fr.hips), -Fr.yaw));
const poseDist = (a, b) => { const A = relPts(a), B = relPts(b); let s = 0; for (let i = 0; i < A.length; i++) s += A[i].distanceToSquared(B[i]); return Math.sqrt(s / A.length); };
// 올라서는 동작 P의 끝 자세에 이어 붙일 일어서기 장면(동작마다 한 번 찾는다). 자료에 그 동작이 없으면 null
// 끝 자세가 이미 선 자세(골반이 윗면 위 STAND_HIP 넘게 — UTA의 올라서기 1.25m)면 잇지 않는다(Mixamo 낮은 대 동작은 0.94m · 벽 꼭대기 0.55m — 처음 둔 0.75m는 낮은 대의 일어서기까지 뺐다)
export function standPick(G, P) { if (P.stand !== undefined) return P.stand; if (P.hipEnd - P.topY > ACT.STAND_HIP) return (P.stand = null); const ST = ACT.STAND, P2 = actPrep(G, ST.name); if (!P2 || P2.c.n <= ST.end) return (P.stand = null);
  // 고르는 잣대: 관절 자리의 차이 + 골반 높이(딛고 있는 면 위)의 차이(두 배로 센다 — 자세만 보고 고르면 골반이 15cm 높은 장면에 붙어 첫 0.1초에 몸이 솟았다)
  const end = P.F[P.c.n - 1], hEnd = end.hips.y - P.ref.y; let fs = ST.f0, best = 9, bd = 0; for (let f = ST.f0; f <= ST.f1; f++) { const d = poseDist(end, P2.F[f]), dh = P2.F[f].hips.y - hEnd, m = Math.hypot(d, 2 * dh); if (m < best) { best = m; bd = d; fs = f; } }
  if (!P2.gy) { const raw = P2.F.map(Fr => Math.min(Fr.ball[0].y, Fr.ball[1].y)); P2.gy = raw.map((_, f) => { const a = raw.slice(Math.max(0, f - 2), f + 3); return a.reduce((x, v) => x + v, 0) / a.length; }); }
  return (P.stand = { P: P2, fs, d: bd, dh: P2.F[fs].hips.y - hEnd }); }
// 공과 상자의 겹침(공의 가운데에서 상자까지의 거리 < r)
// p3d-0.24.2 돌린 상자(비스듬한 바위 면의 손 턱)는 돌린 그대로(둘레 상자로 재면 하켄 암벽 R2 정상 아래 1.2m 크랙이 가슴을 막았다)
const hitBox = (p, r, x) => { if (x.arenaRotation) return arenaSphereHit(x, p, r); const dx = Math.max(x.min.x - p.x, 0, p.x - x.max.x), dy = Math.max(x.min.y - p.y, 0, p.y - x.max.y), dz = Math.max(x.min.z - p.z, 0, p.z - x.max.z); return dx * dx + dy * dy + dz * dz < r * r; };
// 두 끝이 상자 밖이어도 다리 중간이 모서리를 통과할 수 있다.
function legSegmentHits(a, b, radius, box) {
  if (box.arenaRotation) { const h = box.arenaRotation.half; return legSegmentHits(arenaLocal(box, a), arenaLocal(box, b), radius, { min: h.clone().negate(), max: h }); }
  let enter = 0, leave = 1;
  for (const axis of ['x', 'y', 'z']) {
    const lo = box.min[axis] - radius, hi = box.max[axis] + radius;
    const delta = b[axis] - a[axis];
    if (Math.abs(delta) < 1e-8) {
      if (a[axis] <= lo || a[axis] >= hi) return false;
      continue;
    }
    const t0 = (lo - a[axis]) / delta, t1 = (hi - a[axis]) / delta;
    enter = Math.max(enter, Math.min(t0, t1));
    leave = Math.min(leave, Math.max(t0, t1));
    if (enter >= leave) return false;
  }
  return true;
}
const frontOf = (x, n) => x.arenaRotation ? arenaFront(x, V(n.x, 0, n.z)) : Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z); // 상자가 n 쪽으로 가장 멀리 나온 자리(n·p)
// 상자가 벽 쪽(−n)으로 가장 들어온 자리(n·p) — 이보다 몸이 벽 쪽이면 그 상자는 등 뒤에 있다
const backOf = (x, n) => x.arenaRotation ? arenaBack(x, V(n.x, 0, n.z)) : Math.min(x.min.x * n.x, x.max.x * n.x) + Math.min(x.min.z * n.z, x.max.z * n.z);
const TOP_FOOT = { pad: 0.017, approach: 0.095, backFade: 0.13, maxOut: 0.32, toeStep: 0.11, speed: 6.5 };
// 가장 가까운 탈출 면을 매 순간 바꾸면 발이 턱의 위·아래·옆으로 튄다. 바깥 면 가까이에서는 같은 방향으로 미리 비킨다.
function topFootClearance(normal, boxes, points) {
  const sideways = V(normal.z, 0, -normal.x), opposite = sideways.clone().negate();
  const ankle = points[0][0], depth = ankle.dot(normal);
  let clearance = 0;
  for (const box of boxes) {
    if (box.kind === 'floor') continue;
    const front = frontOf(box, normal);
    const outside = sm(1 + (depth - front) / TOP_FOOT.backFade);
    if (outside === 0 || ankle.y > box.max.y + 0.30) continue;
    const sideMin = -frontOf(box, opposite), sideMax = frontOf(box, sideways);
    for (const [point, radius] of points) {
      const r = radius + TOP_FOOT.pad, side = point.dot(sideways);
      const heightGap = Math.max(box.min.y - point.y - r, point.y - box.max.y - r, 0);
      const sideGap = Math.max(sideMin - side - r, side - sideMax - r, 0);
      const push = front + r - point.dot(normal);
      if (push <= 0 || push > TOP_FOOT.maxOut) continue;
      const near = sm(1 - Math.hypot(sideGap, heightGap) / TOP_FOOT.approach);
      clearance = Math.max(clearance, push * near * outside);
    }
  }
  return clearance;
}
// 보이는 마네킹의 굵기와 골목 모서리의 재현 결과에 맞춘 시험값.
const TOP_LEG = { hip: 0.12, thigh: 0.10, shin: 0.06 };
function legRootOut(p, box, n) {
  if (!hitBox(p, TOP_LEG.hip, box)) return 0;
  const edge = frontOf(box, n), depth = p.dot(n) - edge;
  if (depth < -0.09) return 0; // 윗면 안으로 들어온 골반은 다시 바깥으로 끌지 않는다.
  const d = V(p.x - clamp(p.x, box.min.x, box.max.x), p.y - clamp(p.y, box.min.y, box.max.y), p.z - clamp(p.z, box.min.z, box.max.z));
  const room = TOP_LEG.hip ** 2 - Math.max(0, d.lengthSq() - d.dot(n) ** 2);
  return room > 0 ? Math.max(0, Math.sqrt(room) - depth) : 0;
}
// 시작: ctx = { box(올라설 상자), n(모서리가 보는 쪽 — 벽 바깥), lipY, hipY(지금 골반 높이) }. 돌려주는 값: ''(시작함 — K.act) 또는 시작하지 못한 까닭
// 뺀 양을 앞뒤 장면으로 넓히고(±4장의 가장 큰 값) 고르게 편다(±3장 평균)
const smoothOut = out => { const wide = out.map((_, f) => Math.max(...out.slice(Math.max(0, f - 4), f + 5))); return wide.map((_, f) => { const a = wide.slice(Math.max(0, f - 3), f + 4); return a.reduce((s, v) => s + v, 0) / a.length; }); };
export function actStart(S, ctx, api) { const G = S.acts, K = S.climb, b = S.body; if (!G || !G.clips) return '동작 자료 없음';
  const h0 = K.hands[0], h1 = K.hands[1], mid = h0.grip.clone().add(h1.grip).multiplyScalar(0.5), n = ctx.n.clone().setY(0).normalize(), fwd = n.clone().negate(), yawA = Math.atan2(fwd.x, fwd.z), yaw = b.yaw + Math.atan2(Math.sin(yawA - b.yaw), Math.cos(yawA - b.yaw)), W = S.worldAll || S.world;
  // 몸 아래의 바닥까지의 높이로 동작을 고른다: 발이 바닥에 닿는 낮은 턱 = 웅크린 매달림에서 뛰어오르는 동작, 그보다 높으면 매달린 자세에서 올라서는 동작
  const fl = groundAt(W, b.pos.x, b.pos.z, ctx.lipY - 0.5, 0, 0.12, x => x !== ctx.box && (x.kind === 'floor' || (x.max.x - x.min.x > 0.5 && x.max.z - x.min.z > 0.5))), floorY = fl.box ? fl.y : -99;
  // 좌우를 뒤집은 짝까지 재서, 막히지 않고 다리가 주변 지형(옆 벽·홀드)에 덜 걸리는 쪽을 고른다
  const low = ctx.lipY - floorY < ACT.LOW_H, uta = (!!(S.opt && S.opt.topUta) || !!globalThis.UTATOP) && !globalThis.NOUTATOP && !low && ACT.TOP_UTA.hang.every(nm => G.clips[nm]);
  const names = globalThis.ACT_TOP ? [globalThis.ACT_TOP] : uta ? ACT.TOP_UTA.hang : (low ? ACT.TOP.low : ACT.TOP.hang), boxes = S.world.boxes; let pick = null, whyAll = '';
  // p3d-0.21.3 좁은 턱(제4양수장 중간 턱 — 위 통로 0.64m): 보통 올라서기가 막히면 UTA 좁은 모서리 웅크려 올라서기(머리가 덜 나감 · 끝은 웅크림 → 일어서기를 잇는다)
  const utaOn = (!!(S.opt && S.opt.topUta) || !!globalThis.UTATOP) && !globalThis.NOUTATOP, tiers = [names.map(nm => [nm, 0]), utaOn && !globalThis.ACT_TOP ? ACT.TOP_NARROW.filter(nm => G.clips[nm]).flatMap(nm => ACT.NARROW_BACK.map(bk => [nm, bk])) : []];
  //   좁은 턱은 동작 전체를 벽 반대쪽으로 NARROW_BACK만큼 물려서도 본다(머리가 위 통로 벽에 몇 cm 닿는 것 — 손은 IK로 모서리에 남는다)
  for (const tier of tiers) { if (pick) break; for (const [name, back] of tier) { const P = actPrep(G, name); if (!P) { whyAll = whyAll || `동작 없음(${name})`; continue; }
    const O0 = mid.clone().sub(rotY(P.ref, yaw)).addScaledVector(n, back), toW = p => rotY(p, yaw).add(O0);
    // 시작 장면: 지금 골반 높이(모서리 기준)에 가장 가까운 장면(손이 모서리를 떠나기 2장 전까지에서). 처음 장면과 15cm 안이면 처음부터
    let f0 = 0; { const want = ctx.hipY - ctx.lipY; if (Math.abs(P.hip0 - want) > 0.15) { let best = 9; for (let f = 0; f <= Math.max(0, P.commit - 2); f++) { const d = Math.abs(P.F[f].hips.y - P.ref.y - want); if (d < best - 1e-6) { best = d; f0 = f; } } } }
    // 지나갈 자리: 몸통(골반·가슴·머리)이 지형과 겹치는가. 골반이 모서리 아래에 있는 장면에서 벽 앞의 것(벽면·홀드)과 겹치면 그만큼 몸을 벽에서 뺀다(out — 손은 IK로 붙어 있다). 그 밖의 겹침은 막힌 것
    const out = new Array(P.c.n).fill(0); let why = '', legHit = 0;
    for (let f = f0; f < P.c.n && !why; f++) { const Fr = P.F[f], below = Fr.hips.y - P.ref.y < 0.05;
      for (const [p0, r, nm] of [[Fr.hips, ACT.R_HIP, '골반'], [Fr.chest, ACT.R_CHEST, '가슴'], [Fr.head, ACT.R_HEAD, '머리']]) { const p = toW(p0);
        for (const x of boxes) { if (x.kind === 'floor' || !hitBox(p, r, x)) continue; if (x === ctx.box && p.y > ctx.lipY - 0.02) continue;
          // 등 뒤의 상자(벽 쪽 면이 몸 가운데보다 바깥)는 벽에서 빼면 더 든다 → 뺄 수 없다(막힘)
          const s = frontOf(x, n) + r - p.dot(n), behind = x !== ctx.box && backOf(x, n) >= p.dot(n); if (below && !behind && s <= ACT.OUT_MAX) { if (s > out[f]) out[f] = s; } else if (x !== ctx.box || below) { why = `${nm}이(가) 지나갈 자리가 없음(${x.name || '지형'})`; break; } } if (why) break; }
      for (const e of [0, 1]) {
        for (const [p0, r] of [[Fr.ank[e], ACT.R_ANK], [Fr.knee[e], ACT.R_KNEE]]) { const p = toW(p0); if (boxes.some(x => x.kind !== 'floor' && x !== ctx.box && hitBox(p, r, x))) legHit++; }
        // 허벅지 뿌리가 모서리를 지날 여유를 계획에 더한다. 무릎을 돌려도 뿌리는 그대로다.
        if (uta && !globalThis.OLDACTLEGSEG) out[f] = Math.max(out[f], Math.min(ACT.OUT_MAX, legRootOut(toW(Fr.legRoot[e]), ctx.box, n)));
      } }
    if (why) { whyAll = whyAll || why; continue; }
    if (!pick || legHit < pick.legHit) pick = { P, name, O0, f0, out, legHit }; } }
  if (!pick) return whyAll || '동작 없음';
  const { P, name, O0, f0, out } = pick, fps = P.c.fps;
  const outS = smoothOut(out), B = S.rig.bones;
  K.act = { kind: 'top', P, name, t: f0 / fps, t0: f0 / fps, yaw, n, mid, O0, lipY: ctx.lipY, box: ctx.box, floorY, out: outS, w: 0, commit: false, grip: [h0.grip.clone(), h1.grip.clone()], hw: [1, 1], fix: V(), O: O0.clone(), pos0: b.pos.clone(), yaw0: b.yaw, legHit: pick.legHit,
    hipW0: worldPos(B.hips), q0: S.rig.list.map(x => x.quaternion.clone()), off0: worldPos(B.hips).y - b.pos.y, started: K.tick };
  api.note(S, 'mantle', null, 0, '올라서기 시작(받은 동작)', { box: ctx.box.name, clip: name, from: f0 }); return ''; }
const lerpArr = (a, f) => { const i = clamp(Math.floor(f), 0, a.length - 1), j = Math.min(i + 1, a.length - 1); return a[i] + (a[j] - a[i]) * clamp(f - i, 0, 1); };
// ── 짚는 손의 자리·손목(p3d-0.17.9, GPT의 0.17.8 검토 4: "실제 재생된 팔꿈치·아래팔을 기준으로 정상 손바닥의 위치와 방향을 … 유효 지지가 생기는 시점에만 하중을 넘기거나 손을 옮긴다") ──
//   전에는 그리기가 장면마다 동작의 손바닥 자리를 윗면에 붙였다 → 짚은 손이 윗면을 27cm 미끄러졌고(첫발 꼭대기 오른손 2.0~3.2초), 몸이 손 위·앞으로 지나가는 동안 손바닥을 평평하게 둔 채 팔꿈치가 손목을 10~18cm 넘어가
//   손목(손가락–아래팔)이 105~122° 꺾였다. 지금: 걸음(plantStep)이 손마다 상태를 정한다 —
//     짚음(on): 동작의 짚는 무게가 PLANT_W를 넘는 걸음의 자리를 **세계에 고정**한다(미끄러지지 않는다). 손가락 쪽은 그때의 동작 손가락 쪽.
//     뒤쪽 들기(th): 팔이 닿지 않거나 손목이 WRIST(90° — 팔굽혀펴기의 손목)를 넘으면 손끝을 축으로 손바닥 뒤쪽을 든다(TILT_MAX까지 — 손가락으로 밀어내는 모양).
//     뗌(air): 그래도 안 되면 손을 뗀다 — **다른 유효 지지(모서리를 잡은/짚고 있는 다른 손 · 윗면에 올라온 발)가 있을 때만.** 뗀 손은 윗면 위로 들고(LIFT~LIFT_MAX) 손가락을 짚던 쪽에 둔 채 아래로 늘어뜨린다(손바닥은 아래·뒤 — 손등으로 닿지 않는다 · 손끝은 윗면 위 1.5cm 아래로 내려가지 않는다).
//       다른 지지가 없으면 떼지 않고 한계 자세로 버틴다(A.plBad에 걸음 수를 센다 — 시험이 실패로 적는다).
//     다시 짚음: 뗀 뒤 동작의 손바닥이 REPLANT_D 넘게 옮겨 가 있고 평평하게 짚을 수 있을 때.
//   그리기(poseAct)는 A.pl을 읽기만 한다. OLDACTWRIST = 전처럼(장면마다 붙임)
const HM = (() => { const aL = V(0, -1, 0), bL = V(0, 0, 1); return new THREE.Matrix4().makeBasis(aL, bL, aL.clone().cross(bL)).transpose(); })();
const handQuat = (fv, nv) => Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fv, nv, fv.clone().cross(nv)).multiply(HM));
const REACH_K = 0.998;
// 짚은 손의 모양: 손바닥 가운데 tp(윗면 위 PALM_T), 손가락 쪽 fd(수평), 뒤쪽을 든 각 th → 손의 방향 q, 손목 자리 wr(손끝이 축)
function plantGeom(tp, fd, th) { const q0 = handQuat(fd, DOWN), wr0 = tp.clone().sub(PALM.clone().applyQuaternion(q0)); if (!th) return { q: q0, wr: wr0, fdT: fd.clone() };
  const tip = wr0.clone().addScaledVector(fd, ACT.HAND_L), fdT = fd.clone().multiplyScalar(Math.cos(th)).addScaledVector(DOWN, Math.sin(th)), nT = DOWN.clone().multiplyScalar(Math.cos(th)).addScaledVector(fd, -Math.sin(th));
  return { q: handQuat(fdT, nT), wr: tip.addScaledVector(fdT, -ACT.HAND_L), fdT }; }
// 그 모양을 어깨 sh · 팔꿈치 쪽 pole의 팔로 잡을 수 있는가: 닿는가 + 손목 각(손가락 쪽과 아래팔 사이)
function plantEval(sh, pole, tp, fd, th) { const G = plantGeom(tp, fd, th), d = G.wr.distanceTo(sh), reach = (DIM.upperArm + DIM.foreArm) * REACH_K; if (d > reach) return { ok: false, ang: Math.PI, reach: false, G };
  const ik = twoBone(sh, G.wr, DIM.upperArm, DIM.foreArm, pole), fa = G.wr.clone().sub(ik.mid).normalize(), ang = G.fdT.angleTo(fa); return { ok: ang <= ACT.WRIST + 1e-6, ang, reach: true, G }; }
const plantFind = (sh, pole, tp, fd, thMax) => { for (let th = 0; th <= thMax + 1e-6; th += Math.PI / 180) { const r = plantEval(sh, pole, tp, fd, th); if (r.ok) return th; } return -1; };
// 동작의 손바닥이 지금 윗면에서 있을 자리(움직이는 자리)와 손가락 쪽 — 전의 그리기와 같은 식
function plantNow(A, e, palm, hq) { const face = A.mid.dot(A.n), tp = palm.clone(); tp.y = A.lipY + ACT.PALM_T; if (A.kind !== 'stand') { const sin = face - tp.dot(A.n); if (sin < ACT.PALM_IN) tp.addScaledVector(A.n, -(ACT.PALM_IN - sin)); }
  // p3d-0.17.12(GPT 0.17.9 검토 ②, OLDACTSEAM = 전처럼): 손가락 쪽을 문턱(수평 길이 0.45 · 벽 안쪽과 −0.3)에서 갈아 끼우지 않고 그 둘레에서 이어서 섞는다 —
  //   다가가는 왼손의 방향이 한 걸음에 41°·60° 바뀌어 손목이 그 걸음에 3.1·5.1cm 뛰었다(수직 벽 2.79·2.88초, 걸음마다 잰 것 — test/top_hand.mjs TICK)
  const fd = V(0, -1, 0).applyQuaternion(hq).setY(0), fwd = A.n.clone().negate(), fb = fwd.clone().addScaledVector(V(-fwd.z, 0, fwd.x), e ? -0.35 : 0.35).normalize();
  if (globalThis.OLDACTSEAM) { if (fd.length() < 0.45 || (A.kind !== 'stand' && fd.clone().normalize().dot(fwd) < -0.3)) fd.copy(fb); fd.normalize(); return { tp, fd }; }
  const L = fd.length(), u = L < 1e-6 ? 0 : sm((L - 0.3) / 0.3) * (A.kind === 'stand' ? 1 : sm((fd.dot(fwd) / L + 0.5) / 0.4)); fd.multiplyScalar(L < 1e-6 ? 0 : u / L).addScaledVector(fb, 1 - u); if (fd.lengthSq() < 1e-6) fd.copy(fb); fd.normalize(); return { tp, fd }; }
// 걸음마다: s = 동작의 지금 장면(틀 scratch에 넣은 것 — fix를 더하기 전), fix = 몸을 옮긴 양
function plantStep(S, A, s, fix, f, dt) { if (globalThis.OLDACTWRIST || globalThis.OLDACTPALM || !A.P.press) { A.pl = null; return; }
  const K = S.climb, B = scratch.bones, face = A.mid.dot(A.n); A.pl = A.pl || [0, 1].map(() => ({ st: 'none', p: null, fd: null, th: 0, k: 0, last: null })); A.plBad = A.plBad || 0;
  const footOn = [0, 1].some(i => { const b = s.ball[i].clone().add(fix); return b.y > A.lipY - 0.03 && b.y < A.lipY + 0.08 && face - b.dot(A.n) > 0.03; });
  // p3d-0.17.14(읽기용 — 아래 stepAct의 멈춤이 다음 걸음에 읽는다): 윗면에 올라와 **멈춰 있는** 발볼의 수(초속 HOLD_FV 아래 — 올라오는 중인 발은 지지가 아니다)와 그 안쪽 깊이
  { const bw = [0, 1].map(i => s.ball[i].clone().add(fix)), prev = A.ballW; A.footN = 0; A.footIn = 9; for (const i of [0, 1]) { const b = bw[i], on = b.y > A.lipY - 0.06 && b.y < A.lipY + 0.08 && face - b.dot(A.n) > 0.03, // 아래로 6cm까지: 낮은 턱의 뛰어오르는 동작은 끝 자세의 발볼 뼈가 윗면 3~4cm 아래에 맞춰진다(잰 것)
      v = prev ? b.distanceTo(prev[i]) / Math.max(dt, 1e-6) : 9; if (on && v < ACT.HOLD_FV) { A.footN++; A.footIn = Math.min(A.footIn, face - b.dot(A.n)); } } A.ballW = bw; }
  const want = V(); A.plShift = A.plShift || V();
  for (const e of [0, 1]) { const pl = A.pl[e], o = A.pl[1 - e], sd = e ? 'R' : 'L', wC = lerpArr(A.P.press[e], f) * (1 - sm(A.hw[e] || 0)) * (A.kind === 'stand' ? 1 : sm(A.w));
    const sh = s.sh[e].clone().add(fix), pole = worldPos(B[`foreArm.${sd}`]).add(fix).sub(sh).normalize(), now = plantNow(A, e, s.palm[e].clone().add(fix), s.hq[e]);
    let th0 = -1; const other = footOn || (K.hands[1 - e].st === 'hold' && (A.hw[1 - e] || 0) >= 1) || (o.st === 'on' && o.th < ACT.TILT_MAX * 0.5); pl.wC = wC;
    // 진단(읽기만 — 시험이 '다음 유효 지지'로 적는다): 이 손이 떨어져도 되는 까닭이 된 지지
    pl.sup = footOn ? '윗면의 발' : K.hands[1 - e].st === 'hold' && (A.hw[1 - e] || 0) >= 1 ? '잡은 다른 손' : o.st === 'on' && o.th < ACT.TILT_MAX * 0.5 ? '짚은 다른 손' : '';
    if (pl.st === 'on') { const th = wC < 0.05 ? -2 : plantFind(sh, pole, pl.p, pl.fd, ACT.TILT_MAX);
      if (th === -2) { pl.st = 'none'; pl.last = pl.p; }
      else if (th < 0 && other) { pl.st = 'air'; pl.last = pl.p; }
      else { // 다른 지지가 없는데 든 각이 TILT_SOFT를 넘어야 하면 몸(어깨)을 짚은 손 위쪽으로 되돌려 둔다 — 가슴·골반이 손을 넘어가는 길을 그만큼 늦춘다(SHIFT_MAX까지). 그래도 안 되면 한계 자세로 버틴다(plBad)
        if (!other && (th < 0 || th > ACT.TILT_SOFT)) { const back = pl.p.clone().sub(sh).setY(0); let d = 0, ok = false; if (back.lengthSq() > 1e-6) { back.normalize(); for (d = 0.01; d <= ACT.SHIFT_MAX + 1e-6; d += 0.01) { const t2 = plantFind(sh.clone().addScaledVector(back, d), pole, pl.p, pl.fd, ACT.TILT_SOFT); if (t2 >= 0) { ok = true; break; } } if (!ok) d = ACT.SHIFT_MAX; want.addScaledVector(back, d); } }
        if (th < 0) { if (!other) A.plBad++; pl.th = Math.min(ACT.TILT_MAX, pl.th + ACT.TILT_V * dt); } else pl.th += clamp(th - pl.th, -ACT.TILT_V * dt, ACT.TILT_V * dt); } }
    else if (wC >= ACT.PLANT_W && (!pl.last || pl.last.distanceTo(now.tp) > ACT.REPLANT_D || pl.st === 'none') && (th0 = plantFind(sh, pole, now.tp, now.fd, pl.last ? ACT.TILT_SOFT : ACT.TILT_MAX)) >= 0) { pl.st = 'on'; pl.p = now.tp; pl.fd = now.fd; pl.th = th0; }
    else if (pl.st === 'air' && wC < 0.05) pl.st = 'none';
    // k = 짚은 자리로 붙은 몫(짚음 1 · 그 밖 0 — PL_T초에 걸쳐), ka = 뗀 자세의 몫
    // p3d-0.17.12(OLDACTSEAM = 전처럼): ① 떼는 시간 PL_T_AIR는 0.14초 그대로 — 걸음마다 재면 떼는 동안의 손목은 매끈했다(가장 빠른 걸음 1.3m/s). 0.20초로 늘리면 손목 각이 90°를 넘는 걸음이 7 → 11로 늘었다(되돌림)
    //   ② ap = 다시 짚으러 내려가는 몫: 뗀 손의 짚는 무게가 다시 오르는 동안(AP_W0 → PLANT_W), 짚을 자리가 앞의 자리에서 REPLANT_D 넘게 떨어져 있고 그 자리에서 허용 자세(손목 90° · 든 각 TILT_SOFT 안)가 나올 때만.
    //   그리기가 이 몫만큼 뜬 손을 짚을 자리 위 HOVER(3cm)로 내리고 손바닥을 윗면 쪽으로 돌려 둔다 — 전에는 무게가 0.5가 된 걸음부터 0.14초에 손목이 14cm 내려오고 87° 돌았다(가장 빠른 걸음 2.2m/s). 짚은 뒤에는 그 값을 지킨다(섞임이 끝날 때까지)
    const seam = !globalThis.OLDACTSEAM, T = seam && pl.st === 'air' ? ACT.PL_T_AIR : ACT.PL_T;
    if (seam) { const rise = wC > (pl.wLast ?? wC) + 1e-6 ? true : wC < (pl.wLast ?? wC) - 1e-6 ? false : !!pl.rise; pl.rise = rise; pl.wLast = wC;
      const apT = pl.st === 'on' ? (pl.ap || 0) : pl.st === 'air' && rise && pl.last && pl.last.distanceTo(now.tp) > ACT.REPLANT_D && plantFind(sh, pole, now.tp, now.fd, ACT.TILT_SOFT) >= 0 ? sm((wC - ACT.AP_W0) / (ACT.PLANT_W - ACT.AP_W0)) : 0;
      pl.ap = clamp((pl.ap || 0) + clamp(apT - (pl.ap || 0), -dt / ACT.AP_T, dt / ACT.AP_T), 0, 1); } else pl.ap = 0;
    pl.k = clamp(pl.k + (pl.st === 'on' ? 1 : -1) * dt / T, 0, 1); pl.ka = clamp((pl.ka || 0) + (pl.st === 'air' ? 1 : -1) * dt / T, 0, 1); }
  // 몸을 옮기는 양(다음 걸음의 동작 원점에 더한다): 바라는 양으로 SHIFT_V까지 따라간다
  { const d = want.sub(A.plShift), L = d.length(), m = ACT.SHIFT_V * dt; A.plShift.addScaledVector(d, L > m ? m / L : 1); } }
// 지금(앞 걸음에 확정된 값) 몸을 받치는 유효 지지의 이름('' = 없음): 윗면에 멈춰 있는 발 / 손 둘(모서리를 잡은 손 · 평평하게 짚은 손 — 든 각이 TILT_MAX의 절반 아래, 다 붙은 것)
function actSupport(S, A) { if ((A.footN || 0) > 0) return (A.footN >= 2 ? '윗면의 두 발' : '윗면의 발'); const K = S.climb, pl = A.pl, got = [];
  for (const e of [0, 1]) { if (K.hands[e].st === 'hold' && (A.hw[e] || 0) >= 1) got.push('잡은 손'); else if (pl && pl[e].st === 'on' && pl[e].th < ACT.TILT_MAX * 0.5 && pl[e].k >= 1) got.push('짚은 손'); }
  return got.length >= 2 ? got.join(' + ') : ''; }
// 손 e가 붙을 자리(손바닥): 실제로 잡은 자리 + 동작에서 그 손바닥이 처음 자리에서 옮겨 간 만큼(잡는 모양 → 손바닥으로 누르는 모양으로 바뀌는 몇 cm를 그대로 둔다)
function palmGoal(A, e, f) { const F = A.P.F, i = clamp(Math.floor(f), 0, F.length - 1), j = Math.min(i + 1, F.length - 1), p = F[i].palm[e].clone().lerp(F[j].palm[e], clamp(f - i, 0, 1)).sub(F[0].palm[e]); return rotY(p, A.yaw).add(A.grip[e]); }
// 움직이는 클립을 멈춘 시작 자세와 섞지 않고, 시작 시점의 자세 차이만 거둔다.
function topStartPose(S, A) {
  if (A.startPose || A.kind !== 'top') return;
  scratch = scratch || buildCharacter(); poseRaw(scratch, S.acts.bones, A.P.c, A.t0, A.O, A.yaw);
  A.startPose = { q: scratch.list.map((b, i) => A.q0[i].clone().multiply(b.quaternion.clone().invert())), hip: A.hipW0.clone().sub(worldPos(scratch.bones.hips)) };
}
// 걸음마다(stepClimb의 처음): 시각을 옮기고, 몸의 자리(b.pos)와 그리기가 읽을 값(A.O · A.hw · A.w)을 정한다. 접촉의 상태도 여기서만 바꾼다
// p3d-0.18.4 올라선 발 내려놓기(사용자 플레이 0.18.3 — "올라가고 나서 어디에 살짝 떠 있다가 한 칸 내려온 다음 움직여져"): 받은 동작(UTA Climb_End_toCliffTop)의 끝 장면은 손을 모서리에 맞추면
//   두 발목이 윗면 위 27.7cm(선 자세 10.6cm)에 떠 있었다 → 윗면의 발 판정(발볼이 윗면 −6 ~ +8cm)이 안 걸려 '유효 지지'가 없음 → W를 먼저 뗐으면 멈춤도 조작권도 오지 않아 S·A가 먹히지 않음(151초 장면 2.1초 — 183 ~ 585초의 멈춤은 사용자가 아무 키도 누르지 않은 400초였다) → W로 끝나면 바닥 조작이 17cm를 0.5초에 내림.
//   그래서 끝 장면의 두 발목이 선 높이(LAND_ANK)보다 LAND_MIN 넘게 떠 있으면, 두 발볼이 윗면 안쪽(LAND_IN)에 처음 들어온 장면부터 LAND_T초에 걸쳐 동작 전체를 그만큼 내린다(그 전은 그대로 — 모서리를 넘는 발끝이 걸리지 않게).
//   선 자세로 끝나는 동작(TOP_UTA)에만 건다 — Mixamo 동작(Climbing (10))은 웅크린 끝 자세라 발목이 8cm 높은 것이 맞고 일어서기를 잇는다(걸면 8cm를 내렸다 — 잰 것)
//   값: LAND_ANK = 바닥에 선 몸의 그려진 발목 높이(사용자 기록 다시 틀기 155초에서 잰 것) · 나머지는 실험값. OLDACTLAND = 전처럼
function landPlan(S, A, P) { if (globalThis.OLDACTLAND || !ACT.TOP_UTA.hang.includes(A.name)) return null; const fps = P.c.fps, nF = Math.floor(P.dur * fps + 1e-6), face = A.mid.dot(A.n);
  const at = j => sample(scratch, S.acts, P.c, j / fps, A.O0.clone().addScaledVector(A.n, lerpArr(A.out, j)), A.yaw); let f0 = -1;
  for (let j = 0; j <= nF && f0 < 0; j++) { const s = at(j); if ([0, 1].every(i => face - s.ball[i].dot(A.n) > ACT.LAND_IN && s.ball[i].y > A.lipY - 0.06)) f0 = j; }
  const e = at(nF), dy = A.lipY + ACT.LAND_ANK - (e.ank[0].y + e.ank[1].y) / 2; if (dy > -ACT.LAND_MIN) return null; const nf = Math.max(1, ACT.LAND_T * fps);
  return { dy: Math.max(dy, -ACT.LAND_MAX), f0: f0 < 0 ? Math.max(0, nF - nf) : Math.min(f0, Math.max(0, nF - nf)), nf }; }
export function stepAct(S, inp, dt, api) { if (S.climb.act.kind === 'stand') return stepStand(S, inp, dt, api); if (S.climb.act.kind === 'down') return stepDown(S, inp, dt, api);
  const K = S.climb, b = S.body, A = K.act, P = A.P, fps = P.c.fps, up = (inp.cy || 0) > 0 && !inp.auto;
  if (!A.commit && A.t * fps >= P.commit - 1e-6 && up) { A.commit = true; for (const F of K.feet) if (F.st === 'plant') api.liftFoot(S, F.i, '올라서며 뗌'); }
  // p3d-0.17.14 조작권(GPT 0.17.13 검토 — "정상의 3.5초 잠금은 최종 조작으로 유지하지 않는다": 첫 손이 모서리를 떠난 뒤에는 W를 떼어도 끝까지 갔다):
  //   첫 손이 떠난 뒤(commit) W를 떼면 곧바로 되돌리지 않고 **받아 둔다**(A.req). 유효 지지(actSupport — 윗면에 멈춰 있는 발 · 잡은/짚은 손 둘)가 있는 첫 걸음부터 HOLD_T초에 걸쳐 멈추고(A.held),
  //   지지가 아직 없으면 생길 때까지만 이어 간다. 멈춘 뒤 W를 다시 누르면 이어 올라간다. 두 발이 윗면에 멈춰 있을 때는 옆·아래 이동 키나 점프로 바로 지상 조작으로 넘긴다(아래).
  //   지지는 앞 걸음에 확정된 값(A.pl · A.footN)으로 본다. OLDACTHOLD = 전처럼(떠난 뒤에는 끝까지)
  let rate = A.commit || up ? ACT.RATE : -ACT.BACK;
  if (A.commit && !globalThis.OLDACTHOLD) { const sup = actSupport(S, A), r0 = A.rate ?? 1, want = up || !sup ? 1 : 0; A.rate = clamp(r0 + clamp(want - r0, -dt / ACT.HOLD_T, dt / ACT.HOLD_T), 0, 1); rate = ACT.RATE * A.rate; A.sup = sup;
    if (!up && !A.req) { A.req = { t: A.t, tick: K.tick, sup0: K.tick }; A.req.sup0 = sup ? K.tick : -1; api.note(S, 'mantle', null, 0, sup ? `W를 뗌 → 멈춤(지지: ${sup})` : 'W를 뗌 → 유효 지지가 생길 때까지 이어 감', { at: +(A.t - A.t0).toFixed(2) }); }
    if (A.req && A.req.sup0 < 0 && sup) { A.req.sup0 = K.tick; api.note(S, 'mantle', null, 0, `유효 지지가 생김(${sup})`, { at: +(A.t - A.t0).toFixed(2), wait: +((K.tick - A.req.tick) / 120).toFixed(2) }); }
    if (A.req && !A.held && A.rate <= 1e-6) { A.held = true; api.note(S, 'mantle', null, 0, `멈춤 — 조작권 돌아옴(지지: ${sup || '-'})`, { at: +(A.t - A.t0).toFixed(2), wait: +((K.tick - A.req.tick) / 120).toFixed(2), feet: A.footN || 0 }); }
    // p3d-0.18.4: 끝이 선 자세인 받은 동작(UTA — 일어서기를 잇지 않음)은 멈춘 뒤 W도 옆·아래 키처럼 바로 지상 조작으로 넘긴다(전에는 W = "다시 올라감" — 남은 몇 장면을 비율을 올리며 이어 가 짧게 누르면 다시 멈췄다). OLDACTLAND = 전처럼
    const fwdWalk = up && !globalThis.OLDACTLAND && ACT.TOP_UTA.hang.includes(A.name) && !!A.held && (A.footN || 0) >= 2 && A.footIn >= ACT.HOLD_IN && !!A.ankMid;
    if (up && A.req && !fwdWalk) { if (A.held) api.note(S, 'mantle', null, 0, '다시 올라감', { at: +(A.t - A.t0).toFixed(2) }); A.req = null; A.held = false; }
    // 두 발볼이 윗면 안쪽(모서리에서 HOLD_IN 넘게)에 멈춰 있으면 이동 입력을 받는다: 옆·아래 이동 키나 점프 → 그 자리(두 발목의 가운데)에서 지상 조작으로(웅크린 자세에서 0.3초 섞임 — 일어서다 넘길 때와 같은 길)
    A.walk = !!A.held && (A.footN || 0) >= 2 && A.footIn >= ACT.HOLD_IN && !!A.ankMid;
    if (A.walk && (inp.jump || (inp.cx || 0) || (inp.cy || 0) < 0 || fwdWalk) && !inp.auto) { for (const e of [0, 1]) if (K.hands[e].st === 'hold') api.releaseHand(S, e, '올라서며 손을 뗌'); for (const F of K.feet) if (F.st === 'plant') api.liftFoot(S, F.i, '올라서며 뗌');
      // 설 자리 = 두 발목의 가운데. 발목이 모서리에서 EDGE(14cm)보다 가까우면 그만큼 안쪽으로(일어서기와 같은 값 — 받은 동작의 뒤따르는 발은 발볼이 모서리 6~9cm 안에 놓인다. 섞는 0.3초 동안 옮겨진다)
      { const face = A.mid.dot(A.n), lack = Math.max(...A.ankW.map(a => a.dot(A.n))) - (face - ACT.STAND.EDGE); if (lack > 0) A.ankMid.addScaledVector(A.n, -Math.min(lack, ACT.STAND.EDGE_MAX)); }
      b.pos.set(A.ankMid.x, A.lipY, A.ankMid.z); b.vel.set(0, 0, 0); b.yaw = A.hipYaw ?? b.yaw; K.ref.copy(b.pos); K.mtEnd = K.tick; K.act = null; api.note(S, 'mantle', null, 0, '윗면에서 조작으로 넘김(받은 동작)', { clip: A.name }); api.exit(S, true, { y: A.lipY, box: A.box }); return; } }
  A.held = A.held && !globalThis.OLDACTHOLD;
  A.t = clamp(A.t + rate * dt, A.t0, P.dur); A.up = up; const f = A.t * fps;
  // 손을 떼기 전에 W를 놓아 처음으로 돌아왔다 → 그만둔다(매달린 자세 그대로: 손·발의 상태는 건드리지 않았다)
  if (!A.commit && !up && A.t <= A.t0 + 1e-6) { b.pos.copy(A.pos0); b.vel.set(0, 0, 0); K.ref.copy(b.pos); K.act = A.ccBack || null; if (A.ccBack) A.ccBack.resume = true; api.note(S, 'mantle', null, 0, '올라서기를 그만둠(받은 동작)'); return; }
  A.w = clamp((A.t - A.t0) / ACT.TB, 0, 1);
  // p3d-0.23.7 둥근 바위 꼭대기(clipclimb.js tryTopRock): 동작의 뒷부분(반부터 끝까지)에 걸쳐 동작과 윗면 높이(lipY)를 올라선 자리의 바위 높이(A.rise)만큼 올린다
  const uR = A.rise ? sm((A.t - 0.5 * P.dur) / (0.5 * P.dur)) : 0; if (A.rise) A.lipY = A.lip0 + A.rise * uR;
  for (const e of [0, 1]) { A.hw[e] = f <= P.att[e] ? 1 : Math.max(0, 1 - (f - P.att[e]) / ACT.ATT_FADE); if (f > P.att[e] && A.commit && K.hands[e].st === 'hold') api.releaseHand(S, e, '올라서며 손을 뗌'); }
  // 동작 원점의 자리 = 맞춘 자리 + 벽에서 뺀 양. 붙어 있는 손에 팔이 닿지 않으면(손 사이 간격이 동작과 다르거나 몸을 뺀 만큼) 모자란 만큼 몸을 그 손 쪽으로 옮긴다(세 번 되풀이)
  scratch = scratch || buildCharacter(); if (A.land === undefined) A.land = landPlan(S, A, P);
  const O = A.O0.clone().addScaledVector(A.n, lerpArr(A.out, f)); if (A.plShift) O.add(A.plShift); if (A.land) O.y += A.land.dy * sm((f - A.land.f0) / A.land.nf); O.y += A.rise ? A.rise * uR : 0; let s = sample(scratch, S.acts, P.c, A.t, O, A.yaw); const fix = V(), REACH = 0.995 * (DIM.upperArm + DIM.foreArm);
  for (let it = 0; it < 3; it++) { const add = V(); let k = 0; for (const e of [0, 1]) { if (A.hw[e] < 1) continue; const wt = palmGoal(A, e, f).sub(s.palm[e].clone().sub(s.wrist[e])), d = wt.clone().sub(s.sh[e].clone().add(fix)), L = d.length(); if (L > REACH) { add.addScaledVector(d, (L - REACH) / L); k++; } } if (!k) break; fix.addScaledVector(add, 1 / k); }
  A.fix.copy(fix); A.O.copy(O).add(fix); A.f = f; plantStep(S, A, s, fix, f, dt);
  A.ankW = s.ank.map(a => a.clone().add(fix)); A.ankMid = A.ankW[0].clone().add(A.ankW[1]).multiplyScalar(0.5); A.hipYaw = s.yaw;
  // 몸의 자리: 골반(섞기 전후) 아래 — 처음에는 매달린 몸의 원점, 끝에는 윗면을 디딘 두 발의 가운데(지상으로 넘길 자리)
  topStartPose(S, A);
  const wS = sm(A.w), hips = !globalThis.OLDTOPPOSEBLEND && A.startPose ? s.hips.clone().add(fix).addScaledVector(A.startPose.hip, 1 - wS) : A.hipW0.clone().lerp(s.hips.clone().add(fix), wS), u = sm((A.t - 0.5 * P.dur) / (0.5 * P.dur)), endXZ = rotY(P.endMid, A.yaw).add(A.mid);
  b.pos.set(hips.x + (endXZ.x - hips.x) * u, hips.y - (A.off0 + (P.hipEnd - A.off0) * u) + ((A.lip0 ?? A.lipY) - A.mid.y) * u, hips.z + (endXZ.z - hips.z) * u); b.vel.set(0, 0, 0); K.ref.copy(b.pos);
  // p3d-0.17.14: W를 뗀 채 동작의 끝(윗면에 웅크린 자세)에 닿았으면 일어서기로 넘기지 않고 거기서 멈춘다(A.req — 위의 멈춤이 그대로 맡는다: W = 일어서기 · 옆·아래 이동 키·점프 = 지상 조작).
  //   낮은 턱의 뛰어오르는 동작(두 손이 함께 떠남 — 공중에서는 지지가 없어 못 멈춘다)은 착지한 이 자리가 첫 유효 지지다. OLDACTHOLD = 전처럼 곧바로 일어섬
  if (A.t >= P.dur - 1e-6 && A.req && !up && !globalThis.OLDACTHOLD) return;
  if (A.t >= P.dur - 1e-6) { for (const e of [0, 1]) if (K.hands[e].st === 'hold') api.releaseHand(S, e, '올라서며 손을 뗌'); for (const F of K.feet) if (F.st === 'plant') api.liftFoot(S, F.i, '올라서며 뗌');
    b.pos.set(endXZ.x, A.lipY, endXZ.z); b.yaw = A.yaw + P.yawEnd; api.note(S, 'mantle', null, 0, '윗면에 올라섬(받은 동작)', { clip: A.name });
    // 일어서기: 끝 자세(그리기와 같은 함수로 낸 것)를 찍어 두고, 가장 가까운 장면부터 받은 동작을 이어 튼다. 두 발의 가운데와 골반이 향한 쪽을 맞춘다
    const st = globalThis.OLDACTSTAND ? null : standPick(S.acts, P);
    if (!st) { K.mtEnd = K.tick; K.act = null; K.walkHold = !globalThis.OLDACTSTAND && !globalThis.OLDACTWALK; api.exit(S, true, { y: A.lipY, box: A.box }); return; }
    poseAct(S, scratch); const P2 = st.P, F2 = P2.F[st.fs], yaw2 = s.yaw - F2.yaw, m1 = s.ank[0].clone().add(s.ank[1]).multiplyScalar(0.5).add(fix), m2 = rotY(F2.ank[0].clone().add(F2.ank[1]).multiplyScalar(0.5), yaw2), O2 = V(m1.x - m2.x, A.lipY, m1.z - m2.z);
    // 일어서는 동안 발목이 모서리에서 EDGE보다 가까워지면(뒤꿈치가 모서리 밖) 그만큼 안쪽에서 일어선다(섞는 동안 옮겨진다 — EDGE_MAX까지)
    { const face = A.mid.dot(A.n); let mx = -9; for (let f = st.fs; f <= ACT.STAND.end; f++) for (const e of [0, 1]) mx = Math.max(mx, rotY(P2.F[f].ank[e], yaw2).add(O2).dot(A.n)); const lack = mx - (face - ACT.STAND.EDGE); if (lack > 0) O2.addScaledVector(A.n, -Math.min(lack, ACT.STAND.EDGE_MAX)); }
    K.act = { kind: 'stand', P: P2, name: P2.name, from: A.name, t: st.fs / P2.c.fps, t0: st.fs / P2.c.fps, tEnd: ACT.STAND.end / P2.c.fps, f: st.fs, yaw: yaw2, n: A.n, mid: A.mid, O0: O2, O: O2.clone(), lipY: A.lipY, box: A.box, floorY: A.floorY, out: [0], w: 0, commit: true, grip: A.grip, hw: [0, 0], fix: V(), pos0: b.pos.clone(), legHit: A.legHit,
      hipW0: worldPos(scratch.bones.hips), q0: scratch.list.map(x => x.quaternion.clone()), free: false, started: K.tick, d: st.d, pl: A.pl, plBad: A.plBad };
    api.note(S, 'mantle', null, 0, '일어서기 시작(받은 동작)', { clip: P2.name, from: st.fs, d: +st.d.toFixed(3), dh: +st.dh.toFixed(3) }); } }
// 일어서기 단계: 윗면에 웅크린 자세 → 선 자세. 물리는 돌지 않고 몸의 자리는 동작의 골반 아래(윗면 높이). 끝나면 선 자세에서 지상 조작으로 넘긴다
function stepStand(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, P = A.P, ST = ACT.STAND, mv = !!((inp.cx || 0) || (inp.cy || 0) || (inp.mx || 0) || (inp.mz || 0)) && !inp.auto, cut = !!inp.jump || (A.free && mv); if (!mv) A.free = true;
  A.t = Math.min(A.t + ACT.RATE * dt, A.tEnd); A.f = A.t * P.c.fps; A.w = clamp((A.t - A.t0) / ST.TB, 0, 1);
  // 동작의 바닥(발볼의 낮은 쪽)이 윗면에 오게: 웅크린 때 0, 선 자세에서 4cm쯤 뜨는 만큼 내린다
  A.O.copy(A.O0); A.O.y = A.lipY - Math.max(0, lerpArr(P.gy, A.f) - ST.GY);
  scratch = scratch || buildCharacter(); const s = sample(scratch, S.acts, P.c, A.t, A.O, A.yaw), wS = sm(A.w);
  b.pos.set(A.pos0.x + (s.hips.x - A.pos0.x) * wS, A.lipY, A.pos0.z + (s.hips.z - A.pos0.z) * wS); b.vel.set(0, 0, 0); b.yaw = s.yaw; K.ref.copy(b.pos); plantStep(S, A, s, ZERO, A.f, dt);
  if (A.t >= A.tEnd - 1e-6 || cut) { const early = cut && A.t < A.tEnd - 1e-6; if (early && (A.t - A.t0) < 0.5 * (A.tEnd - A.t0)) K.mtEnd = K.tick;
    // 끝까지 일어선 뒤에는 누르고 있던 이동 키(올라서려고 누른 W)로 곧바로 걷지 않는다 — 한 번 뗐다가 다시 눌러야 걷는다(sim.js의 K.walkHold. 벽 윗면은 깊이 1m라 그대로 걸으면 뒤로 떨어진다 — GPT의 0.17.0 검토. OLDACTWALK = 끔)
    K.walkHold = !early && !globalThis.OLDACTWALK; K.act = null; api.note(S, 'mantle', null, 0, early ? '일어서다 조작으로 넘김(받은 동작)' : '일어섬(받은 동작)', { clip: A.name }); api.exit(S, true, { y: A.lipY, box: A.box }); } }
// 두 마디(팔·다리)를 끝 자리에 맞춘다: 가운데 관절은 지금 향한 쪽(pole)을 지키고, 끝 뼈(손·발)의 방향은 그대로 둔다
export function limbTo(B, up, mid, end, root, goal, l1, l2, pole) { const eq = B[end].getWorldQuaternion(Q()), ik = twoBone(root, goal, l1, l2, pole), dirs = [ik.mid.clone().sub(root).normalize(), ik.end.clone().sub(ik.mid).normalize()];
  [up, mid].forEach((bn, j) => { const base = B[bn].getWorldQuaternion(Q()), cur = DOWN.clone().applyQuaternion(base); setWorldQuat(B[bn], Q().setFromUnitVectors(cur, dirs[j]).multiply(base)); }); setWorldQuat(B[end], eq); return ik; }
// p3d-0.17.30: 가운데 관절(팔꿈치·무릎)이 지형에 들면(bad) 뿌리–끝 축을 따라 돌려 빼낸다. 돌린 각은 동작의 방향(pole) 기준이고 걸음마다 이어 간다(st[key] — 같은 걸음에 다시 불리면 같은 앞 값):
//   앞 각이 괜찮으면 0 쪽으로 걸음당 BACK°까지 돌아오고(들지 않는 데까지), 앞 각이 들면 앞 각에서 가까운 쪽으로 가장 적게 더 돈다 — 가장 가까운 해를 걸음마다 새로 고르면 50~100°씩 반대편으로 뒤집혔다.
//   팔을 벽 쪽으로 뻗은 자세(어깨–손목 축이 벽을 향함)에서는 "pole에 벽 바깥을 더함"이 축에 거의 지워져 팔꿈치가 아래(벽 안)로 갔다 — 산 동작 꼭대기 0.21초에 팔꿈치가 앞면 안 1.5~5.6cm
export const CLEARP = { BACK: 3, MAX: 120, STEP: 2.5 };
export function clearPole(st, key, tick, root, goal, l1, l2, pole, bad) { const ax = goal.clone().sub(root); if (ax.lengthSq() < 1e-8) return null; ax.normalize();
  const p0 = pole.clone().addScaledVector(ax, -pole.dot(ax)); if (p0.lengthSq() < 1e-8) return null; p0.normalize(); const w = ax.clone().cross(p0), R = Math.PI / 180, at = a => p0.clone().multiplyScalar(Math.cos(a * R)).addScaledVector(w, Math.sin(a * R)), ok = a => !bad(twoBone(root, goal, l1, l2, at(a)).mid);
  const S0 = st[key], prev = !S0 ? 0 : S0.tick === tick ? S0.prev : S0.a, edge = (good, badA) => { for (let i = 0; i < 6; i++) { const m = (good + badA) / 2; if (ok(m)) good = m; else badA = m; } return good; };
  let a = prev;
  if (ok(prev)) { if (prev !== 0) { const c = prev - Math.sign(prev) * Math.min(Math.abs(prev), CLEARP.BACK); a = ok(c) ? c : edge(prev, c); } }
  else { let f = null; for (let d = CLEARP.STEP; d <= 2 * CLEARP.MAX && f === null; d += CLEARP.STEP) for (const g of (prev > 0 ? [-1, 1] : [1, -1])) { const c = prev + g * d; if (Math.abs(c) > CLEARP.MAX) continue; if (ok(c)) { f = edge(c, c - g * CLEARP.STEP); break; } } a = f === null ? prev : f; }
  st[key] = { a, prev, tick }; return Math.abs(a) < 1e-6 ? null : Object.assign(at(a), { ang: a }); }
// 손목 경로를 맞춘 뒤 팔꿈치의 이전 실제 위치를 새 어깨–손목 원에 투영한다.
// 원본 팔의 방향은 걸음당 3°까지 따라가며, 지형에 막힌 호를 가로질러 섞지 않는다.
function topElbowPath(A, side, tick, root, goal, pole, bad) {
  const states = A.elbowPath || (A.elbowPath = {}), old = states[side];
  const axis = goal.clone().sub(root).normalize(), base = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize();
  if (!old || tick < old.tick) { const mid = twoBone(root, goal, DIM.upperArm, DIM.foreArm, base).mid; states[side] = { tick, mid, start: null }; return base; }
  const previous = tick === old.tick ? old.start : old.mid;
  if (!previous) return base;
  const from = previous.clone().sub(root); from.addScaledVector(axis, -from.dot(axis));
  if (from.lengthSq() < 1e-8) return base; from.normalize();
  const tangent = axis.clone().cross(from), at = angle => from.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tangent, Math.sin(angle));
  const ok = angle => !bad(twoBone(root, goal, DIM.upperArm, DIM.foreArm, at(angle)).mid);
  const wanted = Math.atan2(tangent.dot(base), from.dot(base));
  let angle = clamp(wanted, -3 * Math.PI / 180, 3 * Math.PI / 180);
  if (!ok(0)) {
    let found = null;
    for (let i = 1; i <= 72 && found === null; i++) for (const sign of [1, -1]) { const a = i * Math.PI / 72 * sign; if (ok(a)) { found = a; break; } }
    angle = found ?? wanted; A.elbowEscape = (A.elbowEscape || 0) + 1;
  } else {
    let low = 0, high = 1;
    for (let i = 1; i <= 8; i++) { const t = i / 8; if (!ok(angle * t)) { high = t; break; } low = t; }
    if (low < 1) { for (let i = 0; i < 10; i++) { const t = (low + high) / 2; if (ok(angle * t)) low = t; else high = t; } angle *= low; }
  }
  const out = at(angle), mid = twoBone(root, goal, DIM.upperArm, DIM.foreArm, out).mid;
  states[side] = { tick, mid, start: previous.clone() }; return out;
}
// 그리기: 동작의 자세를 넣고(처음 TB초는 시작할 때의 자세와 섞는다) 손을 실제로 잡은 자리에 붙이고, 다리가 벽·윗면·바닥에 묻히지 않게 발목을 뺀다
export function poseAct(S, rig = S.rig, api = null) { const K = S.climb, A = K.act, P = A.P, B = rig.bones, f = A.f ?? A.t * P.c.fps;
  // 첫 올라서기 프레임도 매달려 있던 발에서 이어 간다.
  const topFeet = A.kind === 'top' && ACT.TOP_UTA.hang.includes(A.name) && rig === S.rig && !globalThis.OLDACTFOOTPATH
    ? (A.topFeet ||= Object.fromEntries(['L', 'R'].map(s => [s, { toeWeight: 0, previous: worldPos(B[`foot.${s}`]) }]))) : null;
  poseRaw(rig, S.acts.bones, P.c, A.t, A.O, A.yaw);
  if (A.w < 1) {
    const w = sm(A.w), tq = Q();
    const inertial = !globalThis.OLDTOPPOSEBLEND && A.kind === 'top' && A.startPose;
    const hw = inertial ? worldPos(B.hips).addScaledVector(A.startPose.hip, 1 - w) : A.hipW0.clone().lerp(worldPos(B.hips), w);
    rig.list.forEach((x, i) => { if (inertial) x.quaternion.premultiply(tq.identity().slerp(A.startPose.q[i], 1 - w)); else x.quaternion.copy(tq.copy(A.q0[i]).slerp(x.quaternion, w)); });
    B.hips.position.set(hw.x - rig.root.position.x, hw.y, hw.z - rig.root.position.z);
  }
  rig.root.updateMatrixWorld(true);
  A.over = A.over || [0, 0];
  for (const e of [0, 1]) { const w = A.hw[e]; A.over[e] = 0; if (w <= 0) continue; const s = e ? 'R' : 'L', hq = B[`hand.${s}`].getWorldQuaternion(Q()), wr = worldPos(B[`hand.${s}`]), sh = worldPos(B[`upperArm.${s}`]), el = worldPos(B[`foreArm.${s}`]);
    const tgt = palmGoal(A, e, f).sub(PALM.clone().applyQuaternion(hq)), goal = wr.clone().lerp(tgt, sm(w)); limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, el.clone().sub(sh).normalize());
    // p3d-0.17.9: 모서리에 붙은 손의 손목이 윗면 위로 올라온 뒤 — 동작의 손가락은 거의 곧게 아래를 향해 손끝이 벽 윗모서리 안(윗면 아래 4.5cm)에 들었다. 손끝이 윗면 위에 오는 만큼만 숙인다(손끝으로 모서리 위를 짚는 모양). OLDACTWRIST = 전처럼
    // p3d-0.17.12(GPT 0.17.9 검토 ②, OLDACTSEAM = 전처럼): 붙은 손의 손목이 윗면 위로 올라오면(1cm → 7cm에 걸쳐) 손을 **윗면을 짚는 쪽**(손가락은 짚을 쪽 · 손바닥은 아래 · 손끝이 윗면에 닿는 만큼 숙임)으로 둔다 — A.over = 그 몫(그림이 읽어 잡던 방향을 그만큼 거둔다).
    //   전에는 놓을 때까지 보이는 손이 "턱 앞면을 보는 손"(손가락은 아래팔에서 70° 안 → 아래 · 손바닥은 벽 쪽)이었고, 놓은 뒤 짚는 손(손바닥 아래·뒤)과는 손가락 축 둘레로 반 바퀴 떨어져 있어
    //   그 사이를 섞는 0.4초 동안 뒤집혔다(0.03초에 100° 두 번 — 섞는 구간을 줄이면 한 걸음에 167°). 모서리 위로 손바닥이 넘어가는 것(60~90°)은 손목이 올라오는 동안 미리 한다
    if (!globalThis.OLDACTSEAM) { const hgt = goal.y - A.lipY, ov = sm((hgt - 0.01) / 0.06) * sm((A.mid.dot(A.n) - goal.dot(A.n) + 0.14) / 0.06) * sm(w); A.over[e] = ov;
      if (ov > 0) { const N = plantNow(A, e, B[`hand.${s}`].localToWorld(PALM.clone()), hq), th = Math.asin(clamp((hgt - 0.005) / ACT.HAND_LM, 0, 0.9)); setWorldQuat(B[`hand.${s}`], hq.clone().slerp(handQuat(N.fd.clone().multiplyScalar(Math.cos(th)).addScaledVector(DOWN, Math.sin(th)), DOWN.clone().multiplyScalar(Math.cos(th)).addScaledVector(N.fd, -Math.sin(th))), ov)); } }
    else if (!globalThis.OLDACTWRIST && goal.y > A.lipY + 0.02) { const fd0 = V(0, -1, 0).applyQuaternion(hq), tip = goal.clone().addScaledVector(fd0, ACT.HAND_L), faceD = A.mid.dot(A.n);
      if (tip.y < A.lipY + 0.005 && faceD - tip.dot(A.n) > 0) { const md = clamp((goal.y - A.lipY - 0.005) / ACT.HAND_L, 0, 1), h = fd0.clone().setY(0).addScaledVector(A.n, -0.2).normalize(), fdN = h.multiplyScalar(Math.sqrt(1 - md * md)).addScaledVector(DOWN, md).normalize();
        setWorldQuat(B[`hand.${s}`], Q().setFromUnitVectors(fd0, fdN).multiply(hq)); } } }
  rig.root.updateMatrixWorld(true);
  const face = A.mid.dot(A.n), inTop = p => p.dot(A.n) < face;
  // 손바닥 짚기(pressPrep의 무게만큼): 손바닥 가운데를 실제 윗면(모서리에서 PALM_IN 안쪽부터) 위 PALM_T에, 손바닥은 아래를 보고 손가락은 동작의 손가락이 가리키는 수평 쪽(거의 세워져 있으면 벽 안쪽)으로.
  //   손의 축(제어 뼈): 손가락 = 지역 −Y, 손바닥이 보는 쪽 = 지역 +Z — 보이는 몸(human.js의 MAP: 손의 둘째 축 FWD ↔ 손바닥)이 그렇게 옮긴다(보이는 손바닥의 방향을 재서 확인 — tools/top_strip.mjs NUM=1의 '손바닥↓' 1.00).
  //   받은 동작의 손은 보이는 몸에서 짚는 동안에도 손바닥이 아래를 보지 않는다(손바닥↓ −0.25~0.12 · 손가락 첫 마디가 윗면 아래 4~9cm) — 그래서 짚는 구간은 손의 방향을 여기서 정한다. A.palm = 그 무게(손가락·돌림·세움을 정하는 데 sim과 human이 읽는다)
  A.palm = A.palm || [0, 0]; A.pre = [0, 0];
  if (P.press && !globalThis.OLDACTPALM && A.pl) for (const e of [0, 1]) { const pl = A.pl[e], w = lerpArr(P.press[e], f) * (1 - sm(A.hw[e] || 0)) * (A.kind === 'stand' ? 1 : sm(A.w)), k = sm(pl.k), ka = sm(pl.ka || 0); A.palm[e] = 0; if (w < 0.01 && k <= 0 && ka <= 0 && (globalThis.OLDACTSEAM || pl.st !== 'none' || pl.last || (A.hw[e] || 0) >= 1)) continue;
    const s = e ? 'R' : 'L', Hb = B[`hand.${s}`], hq = Hb.getWorldQuaternion(Q()), wr = worldPos(Hb), sh = worldPos(B[`upperArm.${s}`]), pole = worldPos(B[`foreArm.${s}`]).sub(sh).normalize(), reach = (DIM.upperArm + DIM.foreArm) * REACH_K;
    // ① 다가가는 손(아직 고정하지 않음 — 동작의 손바닥을 따라가며 윗면에 붙는다. 전의 방식 그대로: 팔이 못 닿으면 뜬 만큼 숙인다)
    let goal = wr.clone(), q = hq.clone(), wA = 0;
    // p3d-0.17.12(OLDACTSEAM = 전처럼): 모서리를 놓고 짚으러 가는 손(SOON_T초 안에 짚는 무게가 0.5를 넘는 손)은 놓은 몫만큼 손의 **방향**을 먼저 짚는 방향(손바닥 아래 · 손가락은 짚을 쪽)으로 둔다 — 자리는 그대로 동작을 따른다.
    //   받은 동작의 그 구간 손은 손가락이 아래 · 손바닥이 옆을 봐서(잡던 방향에서 150°), 보이는 손이 잡던 방향에서 그리로 풀리는 동안(0.4초) 두 번 뒤집혔다(0.03초에 100° — 수직 벽 왼손 2.38·2.55초). 잡던 손(손바닥 아래 · 손가락 앞)에서 짚는 손으로 곧장 간다
    const seam = !globalThis.OLDACTSEAM, soon = seam && pl.st === 'none' && !pl.last && (A.hw[e] || 0) < 1 ? (() => { let m = 0; for (let j = 0, n = Math.ceil(ACT.SOON_T * P.c.fps); j <= n; j++) m = Math.max(m, lerpArr(P.press[e], f + j)); return sm((m - 0.2) / 0.3); })() : 0, pre = soon * sm((1 - (A.hw[e] || 0)) / ACT.REL_HW) * (A.kind === 'stand' ? 1 : sm(A.w)); A.pre[e] = pre * (1 - ka);
    if (w < 0.01 && pre < 0.01 && k <= 0 && ka <= 0) continue;
    if ((w >= 0.01 || pre >= 0.01) && pl.st !== 'air') { const N = plantNow(A, e, Hb.localToWorld(PALM.clone()), hq), wf = N.tp.clone().sub(PALM.clone().applyQuaternion(handQuat(N.fd, DOWN))), dv = wf.clone().sub(sh), wa = dv.length() > reach ? sh.clone().addScaledVector(dv, reach / dv.length()) : wf, hov = Math.max(0, wa.y - wf.y), th = Math.asin(clamp(hov / ACT.HAND_L, 0, 0.9));
      if (globalThis.ACTPLDBG) globalThis.ACTPLDBG.push({ t: A.t, e, w, hov, th, tp: N.tp.toArray(), fd: N.fd.toArray(), wf: wf.toArray(), far: dv.length() > reach, st: pl.st, k: pl.k, ka: pl.ka || 0, hw: A.hw[e] || 0 });
      wA = w * clamp(1 - (hov - ACT.TENT_MAX) / 0.08, 0, 1) * (1 - ka); goal.lerp(wa, wA); q.slerp(handQuat(N.fd.clone().multiplyScalar(Math.cos(th)).addScaledVector(DOWN, Math.sin(th)), DOWN.clone().multiplyScalar(Math.cos(th)).addScaledVector(N.fd, -Math.sin(th))), Math.max(wA, pre * (1 - ka))); }
    // ② 뗀 손: 윗면 위에서는 LIFT만큼 든다. 손의 방향은 팔을 맞춘 뒤 아래팔을 따라가게(아래 ④)
    //   짚었던 손(pl.fd)은 손가락을 짚던 쪽에 둔 채 아래로 늘어뜨린다(아래 ④) — 그 숙인 각만큼 손끝이 윗면에 닿지 않게 더 든다(LIFT_MAX까지). 숙인 각은 동작의 아래팔(팔을 맞추기 전)에 맞춘다
    //   손가락의 수평 쪽은 짚던 쪽에서 아래팔의 수평 쪽으로 따라 돈다(airF — 아래팔이 누울수록 더. 뒤집히지는 않는다: 짚던 쪽과 같은 편) — 팔이 옆에서 오면 손목이 옆으로 36~42° 꺾였다
    const airF = fa => { const h = fa.clone().setY(0); if (h.dot(pl.fd) < 0) h.negate(); return h.addScaledVector(pl.fd, 0.25).normalize(); }, airP = (fa, fh) => clamp(Math.atan2(-fa.y, fa.dot(fh)), 0, ACT.AIR_PITCH); let aP = -1;
    //   p3d-0.17.12(OLDACTSEAM = 전처럼): 손끝의 여유는 보이는 손의 길이(HAND_LM 19cm — 제어 뼈의 손 17cm보다 길다)로 잰다 — 늘어뜨린 손의 손가락이 윗면에 묻혀 그림이 손가락을 주먹처럼 접었다(굽힘 합 24° → 190°, 두 걸음에).
    //   ap(plantStep) = 다시 짚으러 내려가는 몫: 그만큼 숙인 각을 줄이고 손목을 짚을 자리 위 HOVER로 내린다(hovW · hovF — 아래 ④가 방향에 쓴다)
    const LA = seam ? ACT.HAND_LM : ACT.HAND_L, ap = seam ? sm(pl.ap || 0) : 0; let hovF = null;
    if (ka > 0) { const up = wr.clone(), over = face - up.dot(A.n) > -0.03; if (over && pl.fd) { { const fa0 = wr.clone().sub(worldPos(B[`foreArm.${s}`])).normalize(); aP = airP(fa0, airF(fa0)) * (1 - ap); } up.y = Math.max(up.y, A.lipY + Math.min(ACT.LIFT_MAX, Math.max(ACT.LIFT, 0.015 + LA * Math.sin(aP))));
        if (ap > 0) { const N = plantNow(A, e, Hb.localToWorld(PALM.clone()), hq), wf = N.tp.clone().sub(PALM.clone().applyQuaternion(handQuat(N.fd, DOWN))); wf.y += ACT.HOVER; up.lerp(wf, ap); hovF = N.fd; } } else if (over) up.y = Math.max(up.y, A.lipY + ACT.LIFT); goal.lerp(up, ka); }
    // ③ 짚은 손: 고정한 자리 · 뒤쪽을 든 각
    let G = null; if (k > 0) { G = plantGeom(pl.p, pl.fd, pl.th); goal.lerp(G.wr, k); }
    { const dv = goal.clone().sub(sh); if (dv.length() > reach) goal.copy(sh).addScaledVector(dv, reach / dv.length()); }
    const ik = limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, pole);
    // ④ 방향: 뗀 손 = 손가락이 아래팔을 따라가고 손바닥은 아래·몸 쪽(손등으로 윗면에 닿지 않는다)
    //   짚었던 손이 윗면 위에 있으면: 손가락을 짚던 쪽(pl.fd)에 둔 채 아래팔에 맞춰 숙인다(0~AIR_PITCH — 아래팔이 뒤·아래를 향하면 거의 수직으로 늘어지고 손바닥은 뒤를 본다. 손끝은 윗면 위 1.5cm까지만).
    //   손바닥 뒤쪽을 들던 것(th)에서 그대로 이어지는 모양이라 손이 옆으로 돌거나 뒤집히지 않는다. (해 본 것 둘: 손가락이 아래팔을 따라가고 손바닥은 늘 아래 — 아래팔이 수직을 넘어 기운 채 떼면 0.14초에 손이 반 바퀴 돌았고 그 사이 옆으로 35~42°.
    //   옆 축만 지키고 아래팔을 따라감 — 뒤로 끌려가는 손의 손바닥이 위를 봄(손등이 윗면 쪽 7cm 위))
    if (ka > 0 && aP >= 0) { const fa = ik.end.clone().sub(ik.mid).normalize(), fh = airF(fa), ph = Math.min(airP(fa, fh) * (1 - ap), Math.asin(clamp((goal.y - A.lipY - 0.015) / LA, 0, 1))); if (hovF) fh.lerp(hovF, ap).normalize(); q.slerp(handQuat(fh.clone().multiplyScalar(Math.cos(ph)).addScaledVector(DOWN, Math.sin(ph)), DOWN.clone().multiplyScalar(Math.cos(ph)).addScaledVector(fh, -Math.sin(ph))), ka); }
    else if (ka > 0) { let fa = ik.end.clone().sub(ik.mid).normalize();
      if (face - goal.dot(A.n) > -0.05) { const md = clamp((goal.y - A.lipY - 0.015) / ACT.HAND_L, -1, 1); if (-fa.y > md) { const h = fa.clone().setY(0).addScaledVector(A.n, -0.15); if (h.lengthSq() < 1e-6) h.copy(A.n).negate(); fa = h.normalize().multiplyScalar(Math.sqrt(Math.max(0, 1 - md * md))).addScaledVector(DOWN, md).normalize(); } }
      const nr = DOWN.clone().addScaledVector(A.n, 0.5), nv = nr.addScaledVector(fa, -nr.dot(fa)); if (nv.lengthSq() < 1e-6) nv.copy(A.n); q.slerp(handQuat(fa, nv.normalize()), ka); }
    if (G) q.slerp(G.q, k);
    setWorldQuat(Hb, q); A.palm[e] = Math.max(wA, k) * (1 - ka * (1 - k)); }
  else if (P.press && !globalThis.OLDACTPALM) for (const e of [0, 1]) { const w = lerpArr(A.kind === 'down' ? A.D.press[e] : P.press[e], f) * (1 - sm(A.hw[e] || 0)) * (A.kind === 'stand' ? 1 : sm(A.w)); A.palm[e] = w; if (w < 0.01) continue;
    const s = e ? 'R' : 'L', Hb = B[`hand.${s}`], hq = Hb.getWorldQuaternion(Q()), wr = worldPos(Hb), sh = worldPos(B[`upperArm.${s}`]), el = worldPos(B[`foreArm.${s}`]), tp = Hb.localToWorld(PALM.clone());
    tp.y = A.lipY + ACT.PALM_T; if (A.kind !== 'stand') { const sin = face - tp.dot(A.n); if (sin < ACT.PALM_IN) tp.addScaledVector(A.n, -(ACT.PALM_IN - sin)); }
    let fd = V(0, -1, 0).applyQuaternion(hq).setY(0); const fwd = A.n.clone().negate(); if (fd.length() < 0.45 || (A.kind !== 'stand' && fd.clone().normalize().dot(fwd) < -0.3)) fd.copy(fwd).addScaledVector(V(-fwd.z, 0, fwd.x), e ? -0.35 : 0.35); fd.normalize();
    // p3d-0.17.8(GPT G4): 짚는 손가락 쪽을 홀드 누르기와 같은 고르기로(climb.js actPalmDir — 짚기 시작에 한 번, 계산 걸음의 몸에서만 정하고 기억한다). 없으면 위의 옛 방식
    if (api && api.palmDir && rig === S.rig) { A.palmF = A.palmF || [null, null]; if (A.palmF[e] === null || A.palmF[e] === undefined) A.palmF[e] = api.palmDir(S, e, tp, A.n, A.box) || false; if (A.palmF[e]) fd = A.palmF[e].clone(); } else if (A.palmF && A.palmF[e]) fd = A.palmF[e].clone();
    // 팔이 다 펴져도 손목이 윗면에 못 닿으면(어깨가 높다 — 받은 동작의 몸과 우리 몸의 치수가 달라 5~14cm 뜬다) 뜬 만큼 손을 숙여 손가락 끝으로 짚는다(HAND_L = 손목 → 손가락 끝). TENT_MAX보다 더 뜨면 짚기 무게를 뺀다
    const aL = V(0, -1, 0), bL = V(0, 0, 1), mL = new THREE.Matrix4().makeBasis(aL, bL, aL.clone().cross(bL)), quat = (fv, nv) => Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fv, nv, fv.clone().cross(nv)).multiply(mL.clone().transpose()));
    const wf = tp.clone().sub(PALM.clone().applyQuaternion(quat(fd, DOWN))), dv = wf.clone().sub(sh), reach = (DIM.upperArm + DIM.foreArm) * 0.998, wa = dv.length() > reach ? sh.clone().addScaledVector(dv, reach / dv.length()) : wf, hov = Math.max(0, wa.y - wf.y);
    const th = Math.asin(clamp(hov / ACT.HAND_L, 0, 0.9)), w2 = w * clamp(1 - (hov - ACT.TENT_MAX) / 0.08, 0, 1); A.palm[e] = w2; if (w2 < 0.01) continue;
    const qt = quat(fd.clone().multiplyScalar(Math.cos(th)).addScaledVector(DOWN, Math.sin(th)), DOWN.clone().multiplyScalar(Math.cos(th)).addScaledVector(fd, -Math.sin(th))), qb = hq.clone().slerp(qt, w2);
    const goal = wr.clone().lerp(wa, w2); limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, el.clone().sub(sh).normalize()); setWorldQuat(Hb, qb); }
  else A.palm[0] = A.palm[1] = 0;
  rig.root.updateMatrixWorld(true);
  if (A.kind === 'down') { downHands(A, B); rig.root.updateMatrixWorld(true); }
  // 2026-12-04(산 동작 UTA 꼭대기 — Climb_End_toCliffTop): 받은 동작의 손이 모서리를 넘어갈 때 손목이 모퉁이를 대각선으로 잘라 지나가 올라설 상자 안(앞면 뒤 4.7cm · 윗면 아래 1.3cm)에 들었다.
  //   손목이 모서리 안(앞면 뒤 · 윗면 아래)에 들면 가까운 쪽(위 또는 앞면 밖)으로 ARM_R만큼 빼고 손의 방향은 그대로 둔다. 팔꿈치가 모서리 안이면 팔꿈치를 벽 바깥으로 편다(다리의 무릎과 같은 방식). OLDACTARMC = 전처럼
  // 올라설 상자 밖의 다른 상자(옆 벽·홀드 — 바닥은 뺌) 안에 r만큼 든 점인가(p3d-0.17.30)
  const inOther = (p, r) => S.world.boxes.some(x => x !== A.box && x.kind !== 'floor' && p.x > x.min.x - r && p.x < x.max.x + r && p.y > x.min.y - r && p.y < x.max.y + r && p.z > x.min.z - r && p.z < x.max.z + r);
  if (!globalThis.OLDACTARMC) for (const s of ['L', 'R']) { const Hb = B[`hand.${s}`], hq = Hb.getWorldQuaternion(Q()), sh = worldPos(B[`upperArm.${s}`]), wr = worldPos(Hb), el = worldPos(B[`foreArm.${s}`]), r = ACT.ARM_R;
    const inC = p => { const a = face + r - p.dot(A.n), u = A.lipY + r - p.y; return a > 0 && u > 0 && p.y < A.lipY - 0.01 + r ? { a, u } : null; };
    const cw = inC(wr), ce = inC(el) || (!globalThis.OLDACTPOLE && inOther(el, r));
    // 모서리 안에서 가장 가까운 면을 바꾸면 앞면의 손목이 한 걸음에 윗면으로 건너뛴다.
    // 윗면 높이에 닿을 때까지 앞면 밖을 유지하고, 위로 올라온 뒤 높이에 따라 앞쪽 여유를 거둔다.
    const aCorner = Math.max(0, face + r - wr.dot(A.n)), uCorner = Math.max(0, A.lipY + r - wr.y);
    const lift = globalThis.OLDACTWRISTPATH ? 0 : uCorner * sm(aCorner / .10);
    const clearance = globalThis.OLDACTWRISTPATH ? 0 : aCorner * (1 - sm((aCorner - .10) / .12)) * (1 - sm((wr.y - A.lipY - r) / .12));
    const follow = A.kind === 'top' && !globalThis.OLDACTELBOWPATH;
    if (!follow && !cw && !ce && clearance <= 1e-8 && !(A.pS && A.pS[s] && A.pS[s].a)) continue;
    const goal = wr.clone();
    if (!globalThis.OLDACTWRISTPATH) goal.addScaledVector(A.n, clearance).addScaledVector(UP, lift);
    else if (cw) { if (cw.u <= cw.a) goal.y += cw.u; else goal.addScaledVector(A.n, cw.a); }
    let pole = el.clone().sub(sh).normalize(); if (ce && globalThis.OLDACTPOLE) pole.addScaledVector(A.n, 1.5).normalize();
    { const dv = goal.clone().sub(sh), reach = (DIM.upperArm + DIM.foreArm) * REACH_K; if (dv.length() > reach) goal.copy(sh).addScaledVector(dv, reach / dv.length()); }
    // p3d-0.17.30(OLDACTPOLE = 전처럼): 팔꿈치가 모서리 안 · 다른 상자 안이면 어깨–손목 축을 따라 돌려 빼낸다(clearPole)
    if (!globalThis.OLDACTPOLE && rig === S.rig) { A.pS = A.pS || {}; const cp = clearPole(A.pS, s, K.tick, sh, goal, DIM.upperArm, DIM.foreArm, pole, p => !!inC(p) || inOther(p, r)); if (cp) { pole = cp; A.armP = (A.armP || 0) + 1; if (globalThis.ACTPDBG && rig === S.rig) { const m0 = twoBone(sh, goal, DIM.upperArm, DIM.foreArm, el.clone().sub(sh).normalize()).mid; console.log(`  [팔꿈치 돌림] f ${(A.f || 0).toFixed(1)} ${s} ${cp.ang.toFixed(1)}° 모서리 ${inC(m0) ? 'in' : '-'} 다른 ${inOther(m0, 0) ? 'in' : inOther(m0, r) ? 'near' : '-'} y ${(m0.y - A.lipY).toFixed(3)} 앞면 ${(face - m0.dot(A.n)).toFixed(3)}`); } } }
    if (follow && rig === S.rig) pole = topElbowPath(A, s, K.tick, sh, goal, pole, p => !!inC(p) || inOther(p, r));
    limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, pole); setWorldQuat(Hb, hq); A.armC = (A.armC || 0) + 1; }
  rig.root.updateMatrixWorld(true);
  // 다리: 발목·발끝이 올라설 상자의 앞면 뒤(모서리 아래)·윗면 아래·바닥 아래에 들어가면 그만큼 뺀다. 무릎이 앞면 뒤로 들어가면 무릎을 벽 바깥으로 편다
  for (const s of ['L', 'R']) { const hj = worldPos(B[`upLeg.${s}`]), kn = worldPos(B[`leg.${s}`]), ank = worldPos(B[`foot.${s}`]), toe = B[`toe.${s}`].localToWorld(V(0, 0, DIM.toeZ - DIM.ballZ)), ball = worldPos(B[`toe.${s}`]), goal = ank.clone(); let moved = false;
    const pts = [[ank, ACT.R_ANK], [ball, ACT.R_TOE], [toe, ACT.R_TOE]], shift = d => { goal.add(d); for (const [p] of pts) p.add(d); moved = true; };
    const footPath = topFeet?.[s];
    // 올라설 상자: 모서리 아래에서는 앞면 밖으로, 윗면 위에서는 윗면 위로(발목·발볼·발끝을 함께 옮긴다 — 한 점만 옮기면 다른 점이 다음 검사에서 옛 자리로 보인다)
    //   윗면 위쪽 자리(앞면 뒤)에서 윗면 바로 아래에 든 점은 가까운 쪽으로 뺀다 — 위가 더 가까우면 위로(p3d-0.17.1: 전에는 모서리 아래면 늘 앞면 밖으로 뺐다 →
    //   윗면에 올라앉은 끝 자세에서 발끝이 윗면에 1~3cm 묻힌 발이 통째로 모서리까지 25cm 끌려 나왔다. OLDACTFOOT = 옛 방식)
    //   p3d-0.18.0(OLDACTBOXY = 전처럼): 상자의 높이 범위 아래에 있는 점은 보지 않는다 — 튀어나온 판(골목 테라스 갓: 높이 15cm · 벽보다 17cm 앞)을 잡고 올라설 때 1.2m 아래 벽에 붙은 발이 첫 걸음에 판 앞면까지 끌려 나왔다(47cm · 동작 중심 등반에서 넘길 때)
    //   p3d-0.18.0(OLDACTBOXY = 전처럼): 상자의 높이 범위 아래에 있는 점은 보지 않는다 — 튀어나온 판(골목 테라스 갓: 높이 15cm · 벽보다 17cm 앞)을 잡고 올라설 때 1.2m 아래 벽에 붙은 발이 첫 걸음에 판 앞면까지 끌려 나왔다(23 ~ 47cm · 동작 중심 등반에서 넘길 때)
    if (!footPath) for (const [p, r] of pts) { const upD = A.lipY + r - p.y, pen = face + r - p.dot(A.n); if (upD <= 0 || pen <= 0) continue; if (!globalThis.OLDACTBOXY && A.box && p.y < A.box.min.y - r) continue;
      if (p.y < A.lipY - 0.01 && (pen < upD || !inTop(p) || globalThis.OLDACTFOOT)) { if (pen < 1.2) shift(A.n.clone().multiplyScalar(pen)); } else if (inTop(p)) shift(V(0, upD, 0)); }
    if (A.floorY > -90 && goal.y < A.floorY + ACT.R_ANK) shift(V(0, A.floorY + ACT.R_ANK - goal.y, 0));
    if (footPath) {
      const clearance = topFootClearance(A.n, S.world.boxes, pts);
      if (clearance > 0) shift(A.n.clone().multiplyScalar(clearance));
    }
    // 주변의 다른 상자(옆 벽·홀드)에 들어가면 가장 얕은 쪽(옆·벽 바깥·위·아래)으로 뺀다(아래가 없을 때는 홀드 밑에서 발끝만 닿은 발을 위로 밀어 발볼이 홀드 안에 들어갔다). 벽 쪽으로는 빼지 않는다(홀드에서 벽 쪽으로 밀린 발을 벽면이 다시 밀어 내 걸음마다 오갔다)
    if (!footPath) for (const x of S.world.boxes) { if (x === A.box || x.kind === 'floor') continue;
      // 발 전체(발목·발볼·발끝을 싼 상자)로 본다 — 점마다 따로 빼면 얇은 홀드를 가로지른 발이 걸음마다 위아래로 오갔다
      const lo = V(9, 9, 9), hi = V(-9, -9, -9); for (const [p, r] of pts) { lo.x = Math.min(lo.x, p.x - r); lo.y = Math.min(lo.y, p.y - r); lo.z = Math.min(lo.z, p.z - r); hi.x = Math.max(hi.x, p.x + r); hi.y = Math.max(hi.y, p.y + r); hi.z = Math.max(hi.z, p.z + r); }
      if (lo.x >= x.max.x || hi.x <= x.min.x || lo.y >= x.max.y || hi.y <= x.min.y || lo.z >= x.max.z || hi.z <= x.min.z) continue;
      const c = [[hi.x - x.min.x, -1, 0, 0], [x.max.x - lo.x, 1, 0, 0], [hi.z - x.min.z, 0, 0, -1], [x.max.z - lo.z, 0, 0, 1], [x.max.y - lo.y, 0, 1, 0], [hi.y - x.min.y, 0, -1, 0]].filter(v => v[0] > 0 && v[1] * A.n.x + v[3] * A.n.z > -0.5).sort((u, v) => u[0] - v[0])[0]; if (!c || c[0] > 0.6) continue; shift(V(c[1], c[2], c[3]).multiplyScalar(c[0])); }
    // p3d-0.17.3 윗면에 닿은 발(뒤따라 올라온 발이 발끝을 세운 채 0.8초 서 있다가 일어설 때 0.1초에 펴졌다 — 사용자 영상 A 7.4~8.4초): 발끝이 윗면 가까이 오면 발볼을 윗면에 놓고,
    //   뒤꿈치를 든 각은 TOE_MAX까지만 두고(발볼을 축으로 발목을 내린다), 발가락은 윗면에 평평하게 굽힌다(발가락 뼈). 무게 = 발끝의 높이(2 → 10cm에서 1 → 0) × 모서리 안쪽 깊이(0 → 4cm). OLDACTTOE = 전처럼
    //   p3d-0.17.6(GPT 재답변 순서 3, 영상 A 고정 재현 test/scene_repro.mjs SCN=a05): 50°에서는 뒤따르는 발이 발끝으로 선 채 밑창이 비스듬히 보였다 — 25°(그림을 보며 정한 실험값, 35°도 견줌). OLDTOEMAX = 50° · TOEMAXDEG = 비교용 각
    let toeQ = null;
    if (!globalThis.OLDACTTOE) { const Fb = B[`foot.${s}`], fq = Fb.getWorldQuaternion(Q()), fz = V(0, 0, 1).applyQuaternion(fq), fy = V(0, 1, 0).applyQuaternion(fq), tip = pts[2][0], bl = pts[1][0];
      //   p3d-0.18.0(OLDACTBOXY = 전처럼): 발끝이 윗면보다 12cm 넘게 아래면 걸지 않는다(6cm에 걸쳐) — 식이 아래쪽을 자르지 않아 튀어나온 판 아래 1.2m의 발도 무게 1로 윗면 위에 놓였다(위의 앞면 빼기가 발을 앞면 밖에 두는 동안 가려져 있었다)
      const k0 = clamp(1 - (tip.y - A.lipY - ACT.R_TOE - 0.02) / 0.08, 0, 1) * clamp((face - Math.min(tip.dot(A.n), bl.dot(A.n))) / 0.04, 0, 1) * (globalThis.OLDACTBOXY ? 1 : clamp((tip.y - A.lipY + 0.12) / 0.06, 0, 1)), h = fz.clone().multiplyScalar(fy.y).addScaledVector(fy, -fz.y).setY(0);
      let k = sm(k0);
      if (footPath) {
        k = footPath.toeWeight + clamp(k - footPath.toeWeight, -TOP_FOOT.toeStep, TOP_FOOT.toeStep);
        footPath.toeWeight = k;
      }
      if (k > 0.001 && h.length() > 0.2) { h.normalize(); const th = Math.min(Math.atan2(-fz.y, Math.max(1e-6, fy.y)), globalThis.TOEMAXDEG ? globalThis.TOEMAXDEG * Math.PI / 180 : globalThis.OLDTOEMAX ? 50 * Math.PI / 180 : ACT.TOE_MAX), fT = h.clone().multiplyScalar(Math.cos(th)).addScaledVector(DOWN, Math.sin(th)), uT = h.clone().multiplyScalar(Math.sin(th)).addScaledVector(DOWN, -Math.cos(th));
        const qf = fq.clone().slerp(Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(uT.clone().cross(fT), uT, fT)), k), bT = tip.clone().addScaledVector(h, -(DIM.toeZ - DIM.ballZ)); bT.y = A.lipY + ACT.TOE_T; const ins = face - bT.dot(A.n); if (ins < 0.03) bT.addScaledVector(A.n, -(0.03 - ins));
        goal.copy(bl.clone().lerp(bT, k).sub(V(...DIM.oToe).applyQuaternion(qf))); setWorldQuat(Fb, qf); moved = true; toeQ = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0).cross(h), V(0, 1, 0), h)); toeQ.k = k; } }
    if (globalThis.ACTLEG && rig === S.rig) globalThis.ACTLEG(s, A.f, moved, goal.clone().sub(worldPos(B[`foot.${s}`])), hj.distanceTo(goal));
    const kd = (tag) => { if (!globalThis.KNEESTAGE || rig !== S.rig) return; rig.root.updateMatrixWorld(true); const h = worldPos(B[`upLeg.${s}`]), k2 = worldPos(B[`leg.${s}`]), a2 = worldPos(B[`foot.${s}`]), t2 = worldPos(B[`toe.${s}`]), ax = a2.clone().sub(h).normalize(), off = k2.clone().sub(h); off.addScaledVector(ax, -off.dot(ax)); const fw = t2.clone().sub(a2); fw.addScaledVector(ax, -fw.dot(ax)); console.log(`   [다리 단계] f ${(A.f || 0).toFixed(1)} ${s} ${tag} 무릎쪽·발끝쪽 ${off.normalize().dot(fw.normalize()).toFixed(2)} 무릎 앞면 ${(face - k2.dot(A.n)).toFixed(3)} 발목 옮김 ${goal.distanceTo(ank).toFixed(3)}`); };
    kd('동작');
    let pole = kn.clone().sub(hj).normalize(), ik = moved ? limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, pole) : { mid: kn };
    // 무릎이 앞면 앞 R_KNEE 안이면 무릎 쪽에 벽 바깥을 더한다(p3d-0.17.0 — OLDACTPOLE에서만): 몸이 벽에 붙어 오를 때 무릎은 벽 쪽을 볼 수밖에 없어 이 규칙이 무릎을 뒤로 뒤집었다(사용자 지적 2026-12-05 — 산 동작 꼭대기 0.18~0.43초 오른 무릎이 발끝 반대쪽 −0.99 · 벽에 들지도 않은 무릎(벽 밖 5cm)을 43cm 뒤로)
    kd('발 옮김'); if (globalThis.OLDACTPOLE && ik.mid.y < A.lipY - 0.01 && face + ACT.R_KNEE - ik.mid.dot(A.n) > 0) { kd('벽바깥 전'); pole = pole.addScaledVector(A.n, 1.5).normalize(); ik = limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, pole); moved = true; }
    // p3d-0.17.30(OLDACTPOLE = 전처럼): 그래도 무릎이 올라설 상자의 앞면 뒤 · 다른 상자(홀드) 안(2cm 여유)이면 고관절–발목 축을 따라 돌려 빼낸다(clearPole) — 받은 동작의 무릎이 모서리 82cm 아래 홀드(빨강 6)에 4~8cm 들었다
    if (!globalThis.OLDACTPOLE && rig === S.rig) {
      const checkLeg = A.kind === 'top' && !globalThis.OLDACTLEGSEG;
      const gl = checkLeg ? ik.end || ank : moved ? goal : ank;
      const footDir = worldPos(B[`toe.${s}`]).sub(worldPos(B[`foot.${s}`]));
      const reach = DIM.thigh + DIM.shin + TOP_LEG.thigh;
      const near = checkLeg ? S.world.boxes.filter(box => box.kind !== 'floor' && hitBox(hj, reach, box)) : [];
      // 먼저 발목을 고정하고 무릎만 돌린다. 무릎이 발끝 반대로 굽는 후보는 제외한다.
      const solve = (foot, state) => {
        const axis = foot.clone().sub(hj).normalize(), front = footDir.clone().addScaledVector(axis, -footDir.dot(axis));
        const hasFront = front.lengthSq() > 1e-6;
        front.normalize();
        const bad = p => {
          const bend = p.clone().sub(hj);
          bend.addScaledVector(axis, -bend.dot(axis));
          return (p.y < A.lipY - 0.01 && face + ACT.ARM_R - p.dot(A.n) > 0) || inOther(p, ACT.ARM_R)
            || (hasFront && bend.lengthSq() > 1e-6 && bend.normalize().dot(front) < ACT.KNEE_BACK)
            || near.some(box => legSegmentHits(hj, p, TOP_LEG.thigh, box) || legSegmentHits(p, foot, TOP_LEG.shin, box));
        };
        const turn = clearPole(state, 'k' + s, K.tick, hj, foot, DIM.thigh, DIM.shin, pole, bad);
        return { foot, turn, bad: bad(twoBone(hj, foot, DIM.thigh, DIM.shin, turn || pole).mid) };
      };
      A.pS = A.pS || {};
      let chosen = solve(gl, A.pS);
      // 두 마디가 겹칠 만큼 접힌 공중 발은 발목을 아래·벽 바깥으로 보내 공간을 확보한다.
      if (checkLeg && chosen.bad && !toeQ && gl.y < A.lipY - ACT.R_ANK) {
        const directions = [DOWN, DOWN.clone().add(A.n).normalize(), A.n];
        for (let d = 0.03; d <= 0.21 && chosen.bad; d += 0.03) for (const direction of directions) {
          const next = gl.clone().addScaledVector(direction, d);
          if (next.distanceTo(hj) >= (DIM.thigh + DIM.shin) * REACH_K || next.y < A.floorY + ACT.R_ANK) continue;
          if (near.some(box => hitBox(next, ACT.R_ANK, box) || hitBox(next.clone().add(footDir), ACT.R_TOE, box))) continue;
          const state = { ...A.pS }, trial = solve(next, state);
          if (!trial.bad) { chosen = trial; A.pS = state; break; }
        }
      }
      if (chosen.turn || chosen.foot !== gl) {
        A.legP = (A.legP || 0) + 1;
        if (globalThis.ACTPDBG) console.log(`  [무릎 돌림] f ${(A.f || 0).toFixed(1)} ${s} ${(chosen.turn?.ang || 0).toFixed(1)}°`);
        limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, chosen.foot, DIM.thigh, DIM.shin, chosen.turn || pole);
      }
    }
    kd('끝');
    if (toeQ) { const Tb = B[`toe.${s}`]; setWorldQuat(Tb, Tb.getWorldQuaternion(Q()).slerp(toeQ, toeQ.k)); }
    // 남은 급격한 이동도 계산 걸음당 제한하고 다리 길이를 유지한 채 발목을 맞춘다.
    if (footPath) {
      const name = `foot.${s}`, position = worldPos(B[name]);
      const maxStep = TOP_FOOT.speed / 120;
      if (position.distanceToSquared(footPath.previous) > maxStep * maxStep) {
        const delta = position.sub(footPath.previous).setLength(maxStep);
        const limit = footPath.previous.clone().add(delta);
        const bend = worldPos(B[`leg.${s}`]).sub(hj).normalize();
        limbTo(B, `upLeg.${s}`, `leg.${s}`, name, hj, limit, DIM.thigh, DIM.shin, bend);
      }
      footPath.previous = worldPos(B[name]);
    }
  }
  rig.root.updateMatrixWorld(true);
  if (globalThis.ACTDBG && rig === S.rig) globalThis.ACTDBG(S, A); }
// 시험·문서용: 동작 하나를 지형에 맞춰 처음부터 끝까지 틀었을 때의 어긋남(팔이 닿지 않아 몸을 옮긴 가장 큰 양 · 발목을 뺀 가장 큰 양은 시험이 뼈대에서 직접 잰다)
export const actInfo = K => (K.act ? { kind: K.act.kind, name: K.act.name, t: K.act.t, held: !!K.act.held, walk: !!K.act.walk, rate: K.act.rate ?? 1, sup: K.act.sup || '', footN: K.act.footN || 0, footIn: K.act.footIn === undefined || K.act.footIn > 8 ? null : +K.act.footIn.toFixed(3), dur: K.act.kind === 'stand' ? K.act.tEnd : K.act.P.dur, commit: K.act.commit, w: K.act.w, fix: K.act.fix.length(), out: lerpArr(K.act.out, K.act.f ?? 0), from: K.act.t0, pl: K.act.pl ? K.act.pl.map(p => ({ st: p.st, th: +(p.th * 180 / Math.PI).toFixed(1), k: +p.k.toFixed(2), ka: +(p.ka || 0).toFixed(2), wC: +(p.wC || 0).toFixed(2), sup: p.sup || '' })) : null, plBad: K.act.plBad || 0, over: K.act.over ? K.act.over.map(x => +x.toFixed(2)) : null, hw: K.act.hw ? K.act.hw.map(x => +(x || 0).toFixed(2)) : null, plShift: K.act.plShift ? +K.act.plShift.length().toFixed(3) : 0 } : null);
// ── 꼭대기에서 내려가 매달리기(2026-12-04 — 산 동작 UTA의 Climb_Start_fromCliffTop, 옵션 topDown · 기본 끔 · 키 임시) ──
//   윗면에 서서 모서리 쪽으로 다가가면(웅크린 채 움직임 — climb.js downTick) 그 모서리에 맞춰 받은 동작을 튼다: 웅크림 → 돌아서며 손을 짚음 → 한 발씩 내려감 → 두 손으로 모서리에 매달림(2.2초).
//   맞추기: 동작의 윗면(처음 두 발볼 − 2cm) = 실제 윗면, 동작의 모서리 면(끝에 매달린 두 손바닥의 앞쪽) = 실제 모서리 면, 동작의 바깥(+z) = 모서리가 보는 쪽, 옆 = 지금 선 자리.
//   손: 윗면을 짚는 동안은 꼭대기 올라서기와 같은 짚기(pressPrep 대신 downPress — 동작의 윗면 기준), 모서리에 닿을 무렵부터(손바닥이 모서리 면 10cm 안 · 윗면 6cm 안) 실제로 잡을 자리(anchorAt)로 IK.
//   손이 닿지 않으면 모자란 만큼 몸을 그 손 쪽으로 옮긴다(올라서기와 같은 방식). 끝: 그 자리에서 두 손을 잡은 채 벽 문맥으로 넘긴다(climb.js downEnd — 그 뒤는 물리).
//   첫 발이 윗면을 떠나기 전(COMMIT_F)에 웅크리기를 떼면 거꾸로 돌아가 선 자세로 그만둔다. 그 뒤는 끝까지 간다(1.7초 — "긴 조작 잠금" 결정 대기 · 꼭대기 올라서기와 같은 갈래).
export const DOWNA = { name: 'UTA Climb_Start_fromCliffTop', DROP: 1.7, D_MIN: 0.12, D_MAX: 0.55, CORNER: 0.06, COMMIT_F: 7, GW_D: 0.10, GW_Y: 0.06, GW_F: 4, RETRY: 12, R_ARM: 0.04, STOP: 0.18, HOLD_T: 0.25 };
//   STOP·HOLD_T(p3d-0.17.31 — 실험값): 높은 모서리 앞에서 멈추는 거리(몸 가운데 — D_MIN~D_MAX 안) · 그 모서리 쪽으로 이동 키를 계속 눌러야 내려가기를 시작하는 시간
function downPrep(P) { if (P.down) return P.down; const F = P.F, n = F.length, end = F[n - 1], topY = Math.min(F[0].ball[0].y, F[0].ball[1].y) - 0.02, faceZ = Math.min(end.palm[0].z, end.palm[1].z) - 0.01, fps = P.c.fps;
  // 손이 모서리에 닿는 장면(그 뒤로 실제로 잡을 자리로 IK) · 짚는 무게(윗면 위 PRESS_H 안 · 모서리 면 뒤 · 빠르게 옮겨 가는 중이 아님 · 잡기 전)
  const g0 = [0, 1].map(e => { for (let f = 0; f < n; f++) if (F[f].palm[e].z >= faceZ - DOWNA.GW_D && F[f].palm[e].y <= topY + DOWNA.GW_Y && f > DOWNA.COMMIT_F) return f; return n - 1; });
  const press = [0, 1].map(e => { const raw = F.map((Fr, f) => { if (f >= g0[e]) return 0; const a = F[Math.max(0, f - 1)].palm[e], c2 = F[Math.min(n - 1, f + 1)].palm[e], v = Math.hypot(c2.x - a.x, c2.z - a.z) * fps / 2;
      return (Fr.palm[e].z < faceZ - 0.02 ? 1 : 0) * clamp((ACT.PRESS_H - (Fr.palm[e].y - topY)) / 0.08, 0, 1) * clamp((ACT.PRESS_V - v) / 0.6, 0, 1); });
    return raw.map((_, f) => { let t = 0, k = 0; for (let j = Math.max(0, f - 2); j <= Math.min(n - 1, f + 2); j++) { t += raw[j]; k++; } return t / k; }); });
  const lowBall = Math.min(...end.ball.map(b => b.y)) - topY;
  return (P.down = { topY, faceZ, g0, press, lowBall, endPalm: end.palm.map(p => p.clone()) }); }
// 시작: ctx = { box(선 상자), n(모서리가 보는 쪽 — 바깥), lipY } · api = { resolveGrip, anchorAt }. 돌려주는 값: { act } 또는 시작하지 못한 까닭(문자열)
export function downStart(S, ctx, api) { const G = S.acts; if (!G || !G.clips || !G.clips[DOWNA.name]) return '동작 없음'; const P = actPrep(G, DOWNA.name), D = downPrep(P), b = S.body, box = ctx.box, n = ctx.n.clone().setY(0).normalize();
  const yaw = Math.atan2(n.x, n.z), face = frontOf(box, n), t = V(n.z, 0, -n.x), lat = b.pos.dot(t), E0 = n.clone().multiplyScalar(face).addScaledVector(t, lat).setY(ctx.lipY);
  const O0 = E0.clone().sub(rotY(V(0, D.topY, D.faceZ), yaw)), toW = p => rotY(p, yaw).add(O0), W = S.worldAll || S.world;
  // 두 손이 걸 자리: 동작의 끝 손바닥의 옆 자리를 실제 모서리 위에. 모서리(상자의 옆 끝)에서 CORNER 안이어야 한다
  const lo = Math.min(box.min.x * t.x + box.min.z * t.z, box.max.x * t.x + box.max.z * t.z), hi = Math.max(box.min.x * t.x + box.min.z * t.z, box.max.x * t.x + box.max.z * t.z), g = [], anc = [];
  for (const e of [0, 1]) { const p = toW(D.endPalm[e]), l = p.dot(t); if (l < lo + DOWNA.CORNER || l > hi - DOWNA.CORNER) return '모서리 끝이라 두 손을 걸 자리가 없음';
    const pt = n.clone().multiplyScalar(face).addScaledVector(t, l).setY(ctx.lipY), gg = api.resolveGrip(S.world, pt), q = pt.clone().addScaledVector(n, 0.05), fr = S.world.boxes.find(x => x !== box && x.kind !== 'floor' && hitBox(q, 0.03, x) && x.max.y > ctx.lipY - 0.3); if (fr) return `모서리 앞이 막혀 있음(${fr.name || '지형'})`; if (gg && gg.edge.box !== box) return `모서리 앞이 막혀 있음(${gg.edge.box.name || '지형'})`; if (!gg || gg.p.distanceTo(pt) > 0.05) return '잡을 모서리를 찾지 못함'; g.push(gg); anc.push(api.anchorAt(S, e, gg)); }
  // 아래: 매달린 끝 자세의 발이 바닥에 닿지 않을 만큼 높아야 한다
  const fl = groundAt(W, E0.x + n.x * 0.5, E0.z + n.z * 0.5, ctx.lipY - 0.05, 0, 0.12), floorY = fl.box ? fl.y : -99;
  if (ctx.lipY - floorY < DOWNA.DROP) return `아래가 낮음(${(ctx.lipY - floorY).toFixed(2)}m) — 내려가 매달리지 않음`;
  // 지나갈 자리: 몸통(골반·가슴·머리). 선 상자의 윗면 위는 지나도 된다. 모서리 아래에서 선 상자의 앞면에 든 만큼은 벽에서 뺀다(out — 올라서기와 같은 방식, OUT_MAX까지). 그 밖의 겹침은 막힌 것
  const out = new Array(P.c.n).fill(0); let legHit = 0;
  for (let f = 0; f < P.c.n; f++) { const Fr = P.F[f];
    for (const [p0, r, nm] of [[Fr.hips, ACT.R_HIP, '골반'], [Fr.chest, ACT.R_CHEST, '가슴'], [Fr.head, ACT.R_HEAD, '머리']]) { const p = toW(p0);
      for (const x of S.world.boxes) { if (x.kind === 'floor' || !hitBox(p, r, x)) continue; if (x === box && p.y > ctx.lipY - 0.02) continue;
        const s = frontOf(x, n) + r - p.dot(n); if (x === box && s <= ACT.OUT_MAX) { if (s > out[f]) out[f] = s; } else return `${nm}이(가) 지나갈 자리가 없음(${x.name || '지형'})`; } }
    for (const e of [0, 1]) for (const [p0, r] of [[Fr.ank[e], ACT.R_ANK], [Fr.knee[e], ACT.R_KNEE]]) { const p = toW(p0); if (S.world.boxes.some(x => x.kind !== 'floor' && x !== box && hitBox(p, r, x))) legHit++; }
    //   매달리는 팔: 손이 모서리에 닿은 뒤(g0)는 어깨에서 잡을 자리까지 — 모서리 바로 아래의 볼륨·홀드를 팔뚝이 지나가면 시작하지 않는다(볼더링 벽 x −2.2: 20cm 아래 볼륨 65에 왼팔이 들어 잡자마자 "팔이 벽·턱을 지나감 → 놓침"이었다). OLDDOWNARM = 보지 않음
    if (!globalThis.OLDDOWNARM) for (const e of [0, 1]) { if (f < D.g0[e]) continue; const sh = toW(Fr.sh[e]), d = anc[e].clone().sub(sh);
      for (let k = 1; k <= 8; k++) { const p = sh.clone().addScaledVector(d, k / 8), x = S.world.boxes.find(x => x.kind !== 'floor' && x !== box && hitBox(p, DOWNA.R_ARM, x)); if (x) return `팔이 지나갈 자리가 없음(${x.name || '지형'})`; } } }
  const wide = out.map((_, f) => Math.max(...out.slice(Math.max(0, f - 4), f + 5))), outS = wide.map((_, f) => { const a = wide.slice(Math.max(0, f - 3), f + 4); return a.reduce((s, v) => s + v, 0) / a.length; });
  const B = S.rig.bones;
  return { act: { kind: 'down', P, D, name: DOWNA.name, t: 0, t0: 0, yaw, n, mid: E0, O0, O: O0.clone(), lipY: ctx.lipY, box, floorY, out: outS, w: 0, commit: false, g, anc, gw: [0, 0], hw: [0, 0], fix: V(), pos0: b.pos.clone(), yaw0: b.yaw, legHit,
    hipW0: worldPos(B.hips), q0: S.rig.list.map(x => x.quaternion.clone()), started: S.climb.tick } }; }
// 걸음: 웅크리기를 누르고 있는 동안 나아간다(첫 발이 떠나기 전에 떼면 거꾸로). 몸의 자리 = 동작의 골반 아래
// p3d-0.17.31: 나아가는 키 = 내려가기를 시작한 이동 키(지상 문맥에서 누른 채인 이동 키 — main.js downMove · 스크립트 입력은 이동 값). OLDDOWNKEY2 = 웅크리기(C)
function stepDown(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, P = A.P, D = A.D, fps = P.c.fps, hold = globalThis.OLDDOWNKEY2 ? !!inp.crouch : !!inp.downMove || Math.hypot(inp.mx || 0, inp.mz || 0) > 0.3;
  if (!A.commit && A.t * fps >= DOWNA.COMMIT_F && hold) { A.commit = true; api.note(S, 'mantle', null, 0, '내려가기 — 첫 발이 윗면을 떠남(끝까지 감)'); for (const F of K.feet) if (F.st === 'plant') api.liftFoot(S, F.i, '내려가며 뗌'); }
  const rate = A.commit || hold ? ACT.RATE : -ACT.BACK; A.t = clamp(A.t + rate * dt, 0, P.dur); const f = A.t * fps; A.f = f; A.w = clamp(A.t / ACT.TB, 0, 1);
  if (!A.commit && !hold && A.t <= 1e-6) { b.pos.copy(A.pos0); b.yaw = A.yaw0; b.vel.set(0, 0, 0); K.ref.copy(b.pos); K.act = null; api.note(S, 'mantle', null, 0, '내려가기를 그만둠'); api.exit(S, true, { y: A.lipY, box: A.box }); return; }
  for (const e of [0, 1]) A.gw[e] = f < D.g0[e] ? 0 : clamp((f - D.g0[e]) / DOWNA.GW_F, 0, 1);
  // 동작 원점 = 맞춘 자리 + 벽에서 뺀 양 + 손이 닿지 않는 만큼(세 번 되풀이 — 잡으러 가는 손의 무게만큼)
  const O = A.O0.clone().addScaledVector(A.n, lerpArr(A.out, f)); scratch = scratch || buildCharacter(); const s = sample(scratch, S.acts, P.c, A.t, O, A.yaw), fix = V(), REACH = 0.995 * (DIM.upperArm + DIM.foreArm);
  for (let it = 0; it < 3; it++) { const add = V(); let k = 0; for (const e of [0, 1]) { const w = sm(A.gw[e]); if (w <= 0) continue; const wt = s.wrist[e].clone().add(fix).lerp(A.anc[e], w), d = wt.clone().sub(s.sh[e].clone().add(fix)), L = d.length(); if (L > REACH) { add.addScaledVector(d, (L - REACH) / L); k++; } } if (!k) break; fix.addScaledVector(add, 1 / k); }
  A.fix.copy(fix); A.O.copy(O).add(fix); const hips = A.hipW0.clone().lerp(s.hips.clone().add(fix), sm(A.w));
  b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); K.ref.copy(b.pos);
  if (A.t >= P.dur - 1e-6) { api.note(S, 'mantle', null, 0, '꼭대기에서 내려가 매달림(받은 동작)', { clip: A.name }); api.downEnd(S, A); } }
// 그리기: 잡으러 가는 손을 실제로 잡을 자리로(손의 방향은 동작 그대로)
function downHands(A, B) { for (const e of [0, 1]) { const w = sm(A.gw[e]); if (w <= 0) continue; const s = e ? 'R' : 'L', Hb = B[`hand.${s}`], hq = Hb.getWorldQuaternion(Q()), sh = worldPos(B[`upperArm.${s}`]), el = worldPos(B[`foreArm.${s}`]), goal = worldPos(Hb).lerp(A.anc[e], w);
    const dv = goal.clone().sub(sh), reach = (DIM.upperArm + DIM.foreArm) * REACH_K; if (dv.length() > reach) goal.copy(sh).addScaledVector(dv, reach / dv.length());
    limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, el.sub(sh).normalize().addScaledVector(A.n, 0.5).normalize()); setWorldQuat(Hb, hq); } }
