// 동작 재생 전환(p3d-0.17.0, 사용자 지시 2026-11-30 "수치만 갖다 쓰지 말고 상황에 맞게 쓸 수 있는지 확인"):
// 받은 동작(동작 보기용 자료 S.acts — 캡처 빌드와 그 자료가 있는 시험에만 있다)을 게임의 지형에 맞춰 **그대로 튼다**. 시작과 끝이 정해진 전환에만 쓴다(지금은 꼭대기 올라서기).
//   - 맞추기: 동작의 처음 두 손바닥의 가운데 = 실제로 잡은 두 손의 가운데, 동작의 앞(+z) = 벽 쪽. 손은 모서리에 붙어 있는 동안 실제로 잡은 자리에 팔 IK로 붙인다(손 사이 간격이 동작과 달라도 된다).
//   - 물리는 이 동안 돌지 않는다(몸의 자리 = 동작의 자리). 그래서 **시작하기 전에** 동작이 지나갈 자리를 실제 지형과 견줘, 막히면 시작하지 않는다(actStart가 까닭을 돌려준다).
//   - W를 누르는 동안 앞으로 가고, 손이 모서리를 떠나기 전(P.commit)에 W를 떼면 거꾸로 틀어 매달린 자세로 돌아간다. 그 뒤로는 끝까지 간다.
//   - 접촉의 상태(손 잡음·발 디딤)는 손이 실제로 모서리를 떠날 때 푼다. 끝나면 지상 조작으로 넘긴다(윗면에 웅크린 자세 → 지상의 웅크림에서 일어섬).
// 그리기(poseAct)는 걸음(stepAct)이 정한 값을 읽기만 한다.
import * as THREE from 'three';
import { DIM, buildCharacter } from './rig.js';
import { poseRaw } from './clipmotion.js';
import { setWorldQuat, worldPos, twoBone } from './ik.js';
import { groundAt } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, UP = V(0, 1, 0), DOWN = V(0, -1, 0), ZERO = V();
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); }, PALM = V(0, -0.08, 0);
export const ACT = { TB: 0.30, RATE: 1.0, BACK: 1.5, OUT_MAX: 0.32, ATT_D: 0.14, ATT_FADE: 6, LOW_H: 1.80, R_HIP: 0.11, R_CHEST: 0.12, R_HEAD: 0.115, R_ANK: 0.05, R_TOE: 0.03, R_KNEE: 0.055,
  TOP: { hang: ['Climbing (10)', 'Climbing (11)'], low: ['Braced Hang To Crouch', 'Braced Hang To Crouch (1)'] } };
let scratch = null; const PREP = new Map();
// 동작의 한 장면을 뼈대에 넣고 필요한 점을 잰다(origin = 동작 원점의 세계 자리, yaw = 동작의 앞이 향할 쪽)
function sample(rig, G, c, t, origin, yaw) { poseRaw(rig, G.bones, c, t, origin, yaw); const B = rig.bones, hq = ['L', 'R'].map(s => B[`hand.${s}`].getWorldQuaternion(Q())), fw = V(0, 0, 1).applyQuaternion(B.hips.getWorldQuaternion(Q()));
  return { hips: worldPos(B.hips), wrist: ['L', 'R'].map(s => worldPos(B[`hand.${s}`])), palm: ['L', 'R'].map(s => B[`hand.${s}`].localToWorld(PALM.clone())), sh: ['L', 'R'].map(s => worldPos(B[`upperArm.${s}`])), ank: ['L', 'R'].map(s => worldPos(B[`foot.${s}`])), knee: ['L', 'R'].map(s => worldPos(B[`leg.${s}`])),
    chest: B.chest.localToWorld(V(0, DIM.chest * 0.45, 0)), head: B.head.localToWorld(V(0, DIM.headR * 0.9, 0.01)), yaw: Math.atan2(fw.x, fw.z), hq }; }
// 동작마다 한 번: 장면마다의 점(동작의 틀), 기준(처음 두 손바닥의 가운데), 손이 모서리에 붙어 있는 마지막 장면(att), 끝 자세
export function actPrep(G, name) { const c = G && G.clips && G.clips[name]; if (!c) return null; let P = PREP.get(c); if (P) return P; scratch = scratch || buildCharacter();
  const F = []; for (let f = 0; f < c.n; f++) F.push(sample(scratch, G, c, f / c.fps, ZERO, 0)); const ref = F[0].palm[0].clone().add(F[0].palm[1]).multiplyScalar(0.5);
  const att = [0, 1].map(e => { let last = 0, gap = 0; for (let f = 1; f < c.n; f++) { const d = F[f].palm[e].clone().sub(F[0].palm[e]); if (Math.hypot(d.y, d.z) < ACT.ATT_D && Math.abs(d.x) < 0.16) { last = f; gap = 0; } else if (++gap > 2) break; } return last; });
  const end = F[c.n - 1], mid = end.ank[0].clone().add(end.ank[1]).multiplyScalar(0.5);
  P = { name, c, F, ref, att, commit: Math.max(1, Math.min(att[0], att[1])), dur: (c.n - 1) / c.fps, yawEnd: end.yaw, endMid: mid.sub(ref), hipEnd: end.hips.y - ref.y, hip0: F[0].hips.y - ref.y }; PREP.set(c, P); return P; }
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// 공과 상자의 겹침(공의 가운데에서 상자까지의 거리 < r)
const hitBox = (p, r, x) => { const dx = Math.max(x.min.x - p.x, 0, p.x - x.max.x), dy = Math.max(x.min.y - p.y, 0, p.y - x.max.y), dz = Math.max(x.min.z - p.z, 0, p.z - x.max.z); return dx * dx + dy * dy + dz * dz < r * r; };
const frontOf = (x, n) => Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z); // 상자가 n 쪽으로 가장 멀리 나온 자리(n·p)
// 시작: ctx = { box(올라설 상자), n(모서리가 보는 쪽 — 벽 바깥), lipY, hipY(지금 골반 높이) }. 돌려주는 값: ''(시작함 — K.act) 또는 시작하지 못한 까닭
export function actStart(S, ctx, api) { const G = S.acts, K = S.climb, b = S.body; if (!G || !G.clips) return '동작 자료 없음';
  const h0 = K.hands[0], h1 = K.hands[1], mid = h0.grip.clone().add(h1.grip).multiplyScalar(0.5), n = ctx.n.clone().setY(0).normalize(), fwd = n.clone().negate(), yawA = Math.atan2(fwd.x, fwd.z), yaw = b.yaw + Math.atan2(Math.sin(yawA - b.yaw), Math.cos(yawA - b.yaw)), W = S.worldAll || S.world;
  // 몸 아래의 바닥까지의 높이로 동작을 고른다: 발이 바닥에 닿는 낮은 턱 = 웅크린 매달림에서 뛰어오르는 동작, 그보다 높으면 매달린 자세에서 올라서는 동작
  const fl = groundAt(W, b.pos.x, b.pos.z, ctx.lipY - 0.5, 0, 0.12, x => x !== ctx.box && (x.kind === 'floor' || (x.max.x - x.min.x > 0.5 && x.max.z - x.min.z > 0.5))), floorY = fl.box ? fl.y : -99;
  // 좌우를 뒤집은 짝까지 재서, 막히지 않고 다리가 주변 지형(옆 벽·홀드)에 덜 걸리는 쪽을 고른다
  const names = globalThis.ACT_TOP ? [globalThis.ACT_TOP] : (ctx.lipY - floorY < ACT.LOW_H ? ACT.TOP.low : ACT.TOP.hang), boxes = S.world.boxes; let pick = null, whyAll = '';
  for (const name of names) { const P = actPrep(G, name); if (!P) { whyAll = whyAll || `동작 없음(${name})`; continue; }
    const O0 = mid.clone().sub(rotY(P.ref, yaw)), toW = p => rotY(p, yaw).add(O0);
    // 시작 장면: 지금 골반 높이(모서리 기준)에 가장 가까운 장면(손이 모서리를 떠나기 2장 전까지에서). 처음 장면과 15cm 안이면 처음부터
    let f0 = 0; { const want = ctx.hipY - ctx.lipY; if (Math.abs(P.hip0 - want) > 0.15) { let best = 9; for (let f = 0; f <= Math.max(0, P.commit - 2); f++) { const d = Math.abs(P.F[f].hips.y - P.ref.y - want); if (d < best - 1e-6) { best = d; f0 = f; } } } }
    // 지나갈 자리: 몸통(골반·가슴·머리)이 지형과 겹치는가. 골반이 모서리 아래에 있는 장면에서 벽 앞의 것(벽면·홀드)과 겹치면 그만큼 몸을 벽에서 뺀다(out — 손은 IK로 붙어 있다). 그 밖의 겹침은 막힌 것
    const out = new Array(P.c.n).fill(0); let why = '', legHit = 0;
    for (let f = f0; f < P.c.n && !why; f++) { const Fr = P.F[f], below = Fr.hips.y - P.ref.y < 0.05;
      for (const [p0, r, nm] of [[Fr.hips, ACT.R_HIP, '골반'], [Fr.chest, ACT.R_CHEST, '가슴'], [Fr.head, ACT.R_HEAD, '머리']]) { const p = toW(p0);
        for (const x of boxes) { if (x.kind === 'floor' || !hitBox(p, r, x)) continue; if (x === ctx.box && p.y > ctx.lipY - 0.02) continue;
          const s = frontOf(x, n) + r - p.dot(n); if (below && s <= ACT.OUT_MAX) { if (s > out[f]) out[f] = s; } else if (x !== ctx.box || below) { why = `${nm}이(가) 지나갈 자리가 없음(${x.name || '지형'})`; break; } } if (why) break; }
      for (const e of [0, 1]) for (const [p0, r] of [[Fr.ank[e], ACT.R_ANK], [Fr.knee[e], ACT.R_KNEE]]) { const p = toW(p0); if (boxes.some(x => x.kind !== 'floor' && x !== ctx.box && hitBox(p, r, x))) legHit++; } }
    if (why) { whyAll = whyAll || why; continue; }
    if (!pick || legHit < pick.legHit) pick = { P, name, O0, f0, out, legHit }; }
  if (!pick) return whyAll || '동작 없음';
  const { P, name, O0, f0, out } = pick, fps = P.c.fps;
  // 뺀 양을 앞뒤 장면으로 넓히고(±4장의 가장 큰 값) 고르게 편다(±3장 평균)
  const wide = out.map((_, f) => Math.max(...out.slice(Math.max(0, f - 4), f + 5))), outS = wide.map((_, f) => { const a = wide.slice(Math.max(0, f - 3), f + 4); return a.reduce((s, v) => s + v, 0) / a.length; });
  const B = S.rig.bones;
  K.act = { kind: 'top', P, name, t: f0 / fps, t0: f0 / fps, yaw, n, mid, O0, lipY: ctx.lipY, box: ctx.box, floorY, out: outS, w: 0, commit: false, grip: [h0.grip.clone(), h1.grip.clone()], hw: [1, 1], fix: V(), O: O0.clone(), pos0: b.pos.clone(), yaw0: b.yaw, legHit: pick.legHit,
    hipW0: worldPos(B.hips), q0: S.rig.list.map(x => x.quaternion.clone()), off0: worldPos(B.hips).y - b.pos.y, started: K.tick };
  api.note(S, 'mantle', null, 0, '올라서기 시작(받은 동작)', { box: ctx.box.name, clip: name, from: f0 }); return ''; }
const lerpArr = (a, f) => { const i = clamp(Math.floor(f), 0, a.length - 1), j = Math.min(i + 1, a.length - 1); return a[i] + (a[j] - a[i]) * clamp(f - i, 0, 1); };
// 손 e가 붙을 자리(손바닥): 실제로 잡은 자리 + 동작에서 그 손바닥이 처음 자리에서 옮겨 간 만큼(잡는 모양 → 손바닥으로 누르는 모양으로 바뀌는 몇 cm를 그대로 둔다)
function palmGoal(A, e, f) { const F = A.P.F, i = clamp(Math.floor(f), 0, F.length - 1), j = Math.min(i + 1, F.length - 1), p = F[i].palm[e].clone().lerp(F[j].palm[e], clamp(f - i, 0, 1)).sub(F[0].palm[e]); return rotY(p, A.yaw).add(A.grip[e]); }
// 걸음마다(stepClimb의 처음): 시각을 옮기고, 몸의 자리(b.pos)와 그리기가 읽을 값(A.O · A.hw · A.w)을 정한다. 접촉의 상태도 여기서만 바꾼다
export function stepAct(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, P = A.P, fps = P.c.fps, up = (inp.cy || 0) > 0 && !inp.auto;
  if (!A.commit && A.t * fps >= P.commit - 1e-6 && up) { A.commit = true; for (const F of K.feet) if (F.st === 'plant') api.liftFoot(S, F.i, '올라서며 뗌'); }
  A.t = clamp(A.t + (A.commit || up ? ACT.RATE : -ACT.BACK) * dt, A.t0, P.dur); A.up = up; const f = A.t * fps;
  // 손을 떼기 전에 W를 놓아 처음으로 돌아왔다 → 그만둔다(매달린 자세 그대로: 손·발의 상태는 건드리지 않았다)
  if (!A.commit && !up && A.t <= A.t0 + 1e-6) { b.pos.copy(A.pos0); b.vel.set(0, 0, 0); K.ref.copy(b.pos); K.act = null; api.note(S, 'mantle', null, 0, '올라서기를 그만둠(받은 동작)'); return; }
  A.w = clamp((A.t - A.t0) / ACT.TB, 0, 1);
  for (const e of [0, 1]) { A.hw[e] = f <= P.att[e] ? 1 : Math.max(0, 1 - (f - P.att[e]) / ACT.ATT_FADE); if (f > P.att[e] && A.commit && K.hands[e].st === 'hold') api.releaseHand(S, e, '올라서며 손을 뗌'); }
  // 동작 원점의 자리 = 맞춘 자리 + 벽에서 뺀 양. 붙어 있는 손에 팔이 닿지 않으면(손 사이 간격이 동작과 다르거나 몸을 뺀 만큼) 모자란 만큼 몸을 그 손 쪽으로 옮긴다(세 번 되풀이)
  const O = A.O0.clone().addScaledVector(A.n, lerpArr(A.out, f)); scratch = scratch || buildCharacter(); let s = sample(scratch, S.acts, P.c, A.t, O, A.yaw); const fix = V(), REACH = 0.995 * (DIM.upperArm + DIM.foreArm);
  for (let it = 0; it < 3; it++) { const add = V(); let k = 0; for (const e of [0, 1]) { if (A.hw[e] < 1) continue; const wt = palmGoal(A, e, f).sub(s.palm[e].clone().sub(s.wrist[e])), d = wt.clone().sub(s.sh[e].clone().add(fix)), L = d.length(); if (L > REACH) { add.addScaledVector(d, (L - REACH) / L); k++; } } if (!k) break; fix.addScaledVector(add, 1 / k); }
  A.fix.copy(fix); A.O.copy(O).add(fix); A.f = f;
  // 몸의 자리: 골반(섞기 전후) 아래 — 처음에는 매달린 몸의 원점, 끝에는 윗면을 디딘 두 발의 가운데(지상으로 넘길 자리)
  const wS = sm(A.w), hips = A.hipW0.clone().lerp(s.hips.clone().add(fix), wS), u = sm((A.t - 0.5 * P.dur) / (0.5 * P.dur)), endXZ = rotY(P.endMid, A.yaw).add(A.mid);
  b.pos.set(hips.x + (endXZ.x - hips.x) * u, hips.y - (A.off0 + (P.hipEnd - A.off0) * u) + (A.lipY - A.mid.y) * u, hips.z + (endXZ.z - hips.z) * u); b.vel.set(0, 0, 0); K.ref.copy(b.pos);
  if (A.t >= P.dur - 1e-6) { for (const e of [0, 1]) if (K.hands[e].st === 'hold') api.releaseHand(S, e, '올라서며 손을 뗌'); for (const F of K.feet) if (F.st === 'plant') api.liftFoot(S, F.i, '올라서며 뗌');
    b.pos.set(endXZ.x, A.lipY, endXZ.z); b.yaw = A.yaw + P.yawEnd; K.mtEnd = K.tick; K.act = null; api.note(S, 'mantle', null, 0, '윗면에 올라섬(받은 동작)', { clip: A.name }); api.exit(S, true, { y: A.lipY, box: A.box }); } }
// 두 마디(팔·다리)를 끝 자리에 맞춘다: 가운데 관절은 지금 향한 쪽(pole)을 지키고, 끝 뼈(손·발)의 방향은 그대로 둔다
export function limbTo(B, up, mid, end, root, goal, l1, l2, pole) { const eq = B[end].getWorldQuaternion(Q()), ik = twoBone(root, goal, l1, l2, pole), dirs = [ik.mid.clone().sub(root).normalize(), ik.end.clone().sub(ik.mid).normalize()];
  [up, mid].forEach((bn, j) => { const base = B[bn].getWorldQuaternion(Q()), cur = DOWN.clone().applyQuaternion(base); setWorldQuat(B[bn], Q().setFromUnitVectors(cur, dirs[j]).multiply(base)); }); setWorldQuat(B[end], eq); return ik; }
// 그리기: 동작의 자세를 넣고(처음 TB초는 시작할 때의 자세와 섞는다) 손을 실제로 잡은 자리에 붙이고, 다리가 벽·윗면·바닥에 묻히지 않게 발목을 뺀다
export function poseAct(S) { const K = S.climb, A = K.act, P = A.P, rig = S.rig, B = rig.bones, f = A.f ?? A.t * P.c.fps;
  poseRaw(rig, S.acts.bones, P.c, A.t, A.O, A.yaw);
  if (A.w < 1) { const w = sm(A.w), tq = Q(), hw = A.hipW0.clone().lerp(worldPos(B.hips), w); rig.list.forEach((x, i) => { x.quaternion.copy(tq.copy(A.q0[i]).slerp(x.quaternion, w)); }); B.hips.position.set(hw.x - rig.root.position.x, hw.y, hw.z - rig.root.position.z); }
  rig.root.updateMatrixWorld(true);
  for (const e of [0, 1]) { const w = A.hw[e]; if (w <= 0) continue; const s = e ? 'R' : 'L', hq = B[`hand.${s}`].getWorldQuaternion(Q()), wr = worldPos(B[`hand.${s}`]), sh = worldPos(B[`upperArm.${s}`]), el = worldPos(B[`foreArm.${s}`]);
    const tgt = palmGoal(A, e, f).sub(PALM.clone().applyQuaternion(hq)), goal = wr.clone().lerp(tgt, sm(w)); limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, el.clone().sub(sh).normalize()); }
  rig.root.updateMatrixWorld(true);
  // 다리: 발목·발끝이 올라설 상자의 앞면 뒤(모서리 아래)·윗면 아래·바닥 아래에 들어가면 그만큼 뺀다. 무릎이 앞면 뒤로 들어가면 무릎을 벽 바깥으로 편다
  const face = A.mid.dot(A.n), inTop = p => p.dot(A.n) < face;
  for (const s of ['L', 'R']) { const hj = worldPos(B[`upLeg.${s}`]), kn = worldPos(B[`leg.${s}`]), ank = worldPos(B[`foot.${s}`]), toe = B[`toe.${s}`].localToWorld(V(0, 0, DIM.toeZ - DIM.ballZ)), ball = worldPos(B[`toe.${s}`]), goal = ank.clone(); let moved = false;
    const pts = [[ank, ACT.R_ANK], [ball, ACT.R_TOE], [toe, ACT.R_TOE]], shift = d => { goal.add(d); for (const [p] of pts) p.add(d); moved = true; };
    // 올라설 상자: 모서리 아래에서는 앞면 밖으로, 윗면 위에서는 윗면 위로(발목·발볼·발끝을 함께 옮긴다 — 한 점만 옮기면 다른 점이 다음 검사에서 옛 자리로 보인다)
    for (const [p, r] of pts) { if (p.y < A.lipY - 0.01) { const pen = face + r - p.dot(A.n); if (pen > 0 && pen < 1.2) shift(A.n.clone().multiplyScalar(pen)); } else if (inTop(p) && p.y < A.lipY + r) shift(V(0, A.lipY + r - p.y, 0)); }
    if (A.floorY > -90 && goal.y < A.floorY + ACT.R_ANK) shift(V(0, A.floorY + ACT.R_ANK - goal.y, 0));
    // 주변의 다른 상자(옆 벽·홀드)에 들어가면 가장 얕은 쪽(옆·벽 바깥·위·아래)으로 뺀다(아래가 없을 때는 홀드 밑에서 발끝만 닿은 발을 위로 밀어 발볼이 홀드 안에 들어갔다). 벽 쪽으로는 빼지 않는다(홀드에서 벽 쪽으로 밀린 발을 벽면이 다시 밀어 내 걸음마다 오갔다)
    for (const x of S.world.boxes) { if (x === A.box || x.kind === 'floor') continue;
      // 발 전체(발목·발볼·발끝을 싼 상자)로 본다 — 점마다 따로 빼면 얇은 홀드를 가로지른 발이 걸음마다 위아래로 오갔다
      const lo = V(9, 9, 9), hi = V(-9, -9, -9); for (const [p, r] of pts) { lo.x = Math.min(lo.x, p.x - r); lo.y = Math.min(lo.y, p.y - r); lo.z = Math.min(lo.z, p.z - r); hi.x = Math.max(hi.x, p.x + r); hi.y = Math.max(hi.y, p.y + r); hi.z = Math.max(hi.z, p.z + r); }
      if (lo.x >= x.max.x || hi.x <= x.min.x || lo.y >= x.max.y || hi.y <= x.min.y || lo.z >= x.max.z || hi.z <= x.min.z) continue;
      const c = [[hi.x - x.min.x, -1, 0, 0], [x.max.x - lo.x, 1, 0, 0], [hi.z - x.min.z, 0, 0, -1], [x.max.z - lo.z, 0, 0, 1], [x.max.y - lo.y, 0, 1, 0], [hi.y - x.min.y, 0, -1, 0]].filter(v => v[0] > 0 && v[1] * A.n.x + v[3] * A.n.z > -0.5).sort((u, v) => u[0] - v[0])[0]; if (!c || c[0] > 0.6) continue; shift(V(c[1], c[2], c[3]).multiplyScalar(c[0])); }
    if (globalThis.ACTLEG) globalThis.ACTLEG(s, A.f, moved, goal.clone().sub(worldPos(B[`foot.${s}`])), hj.distanceTo(goal));
    let pole = kn.clone().sub(hj).normalize(), ik = moved ? limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, pole) : { mid: kn };
    if (ik.mid.y < A.lipY - 0.01 && face + ACT.R_KNEE - ik.mid.dot(A.n) > 0) { pole = pole.addScaledVector(A.n, 1.5).normalize(); limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, pole); } }
  rig.root.updateMatrixWorld(true);
  if (globalThis.ACTDBG) globalThis.ACTDBG(S, A); }
// 시험·문서용: 동작 하나를 지형에 맞춰 처음부터 끝까지 틀었을 때의 어긋남(팔이 닿지 않아 몸을 옮긴 가장 큰 양 · 발목을 뺀 가장 큰 양은 시험이 뼈대에서 직접 잰다)
export const actInfo = K => (K.act ? { name: K.act.name, t: K.act.t, dur: K.act.P.dur, commit: K.act.commit, w: K.act.w, fix: K.act.fix.length(), out: lerpArr(K.act.out, K.act.f ?? 0), from: K.act.t0 } : null);
