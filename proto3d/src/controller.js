// 지상 이동 물리(W1). 이동·점프·착지는 입력과 이 물리가 정한다. 애니메이션은 몸을 옮기지 않는다(제자리 모션 + 발 고정).
// 단위 m·s. 고정 간격 1/120초. 점프 속도는 사람의 제자리 점프(무게중심 0.2~0.5m 상승) 범위로 둔다.
import * as THREE from 'three';
import { groundWalk as groundAt, pushOut } from './world.js';

export const PHY = {
  DT: 1 / 120, G: 9.81, R: 0.26, HEIGHT: 1.75, STEP_UP: 0.32,
  // W1.1: 사람은 한두 걸음에 걸쳐 속도를 낸다(전에는 0.16초 만에 걷는 속도 → 출발 첫 걸음에 뒤에 남은 발이 끌렸다)
  // p3d-0.17.37(GPT 0.17.34 검토 4절의 첫 시안 — 사용자 "걷기 느리고 어색" · 실험값): 걷기 1.4 → 1.9m/s · 가속 4 → 7 · 감속 6 → 9m/s² · 도는 빠르기 6 → 3π rad/s(540°/s — 90°에 0.17초).
  //   OLDWALK = 옛 값(LOCO_OLD) · WALKV = 걷기 빠르기만 바꿔 보기(1.7 · 2.1 비교 — 화면 ?sw=WALKV=1.7)
  //   TURN_STILL = 거의 서 있을 때(수평 0.5m/s 아래)의 도는 빠르기 — 옛 값 그대로 6rad/s(344°/s): 540°/s로 제자리에서 돌면 디딘 발이 고쳐 디디기(0.24초)를 못 따라가 끌렸다(motion_check '뒤로 돌기' 이탈 0.45 → 49.6mm · 7rad/s도 4.4mm)
  //   진단용 숫자 스위치 LTURN · LTURNS · LACC · LDEC = 그 값만 바꿔 봄
  WALK: 1.9, RUN: 4.2, CROUCH: 0.8, CHARGE_MOVE: 0.4, ACC: 7, DEC: 9,
   AIR_ACC: 1.5, TURN: 3 * Math.PI, TURN_STILL: 6, FACE_LEAD: 40, // TURN = 몸이 도는 빠르기(rad/s)
  TUCK: 0.24, TUCK_T: 0.12, // 공중에서 무릎을 당겨 발이 몸보다 더 올라가는 몫(m)과 그때까지 걸리는 시간
  JUMP_H0: 0.6, JUMP_H1: 1.0, // 방향을 누른 채 뛰면 그쪽으로 0.6~1.6m/s(제자리 멀리뛰기 범위 안)
  PUSH_T: 0.08, LOW_G: 2.4, // p3d-0.6.0(사용자 결정 "언제나 즉시 점프"): 누르면 0.08초 뒤에 JUMP_V1로 뜬다. 오르는 동안 누르고 있지 않으면 중력을 LOW_G배로 받아 낮게 뛴다(바로 떼면 약 0.2m, 끝까지 누르면 약 0.49m)
  PUSH_T0: 0.14, PUSH_T1: 0.24, // 밀기: 떼고 나서 발을 디딘 채 다리를 펴는 시간(짧게 모으면 0.14초, 다 모으면 0.24초). 이 동안 발은 땅에 있다. 다 모았을 때 펴는 끝 빠르기 ≈ 뛰는 속도가 되게 맞춘 값
  CHARGE_MAX: 0.6, JUMP_V0: 2.0, JUMP_V1: 3.1, // 짧게 누르면 2.0m/s(약 0.2m), 0.6초 모으면 3.1m/s(약 0.49m)
  // p3d-0.17.17 파워 점프(옵션 powerJump — 사용자 결정 2026-12-02: "Space를 뗀 시점에 동작 · 짧게 눌렀다 떼면 짧게 · 일정 시간 넘게 누르면 게이지 → 떼면 그만큼 · 누르면 앉고 떼면 점프 · 누른 시간으로 무릎을 더 굽히지 않는다"). 모두 실험값:
  //   PJ_SIT_T = 앉는 데 걸리는 시간(누른 시간이 깊이를 정하지 않는다 — 앉는 동작이 끝나면 그대로다) · PJ_SPLIT = 이보다 길게 누르면 게이지 · PJ_PERIOD = 게이지가 0 → 1 → 0으로 한 번 오가는 시간(고른 빠르기 — GPT 0.17.15 검토의 1.6초)
  //   PJ_PUSH0·1 = 떼고 나서 다리를 펴는 시간의 범위(앉은 깊이 × 2 / 뛰는 속도 — 고르게 빨라지며 펼 때 뜨는 순간의 빠르기가 뛰는 속도가 되는 시간) · PJ_MOVE = 게이지가 뜬 뒤의 걷는 빠르기(앉은 채)
  PJ_SIT_T: 0.25, PJ_SPLIT: 0.10, PJ_PERIOD: 1.6, PJ_PUSH0: 0.10, PJ_PUSH1: 0.28, PJ_MOVE: 0.8,
  // p3d-0.19.1 점프 규칙(사용자 2026-12-09): 게이지는 0.1초부터(PJ_SPLIT 0.30 → 0.10) · 걷거나 달리며 뛰면 게이지 없이 누르는 순간 늘 최대 — 높이보다 멀리(MJ_*) · 제자리는 높이.
  //   MJ_V = 이 수평 빠르기(m/s)를 넘으면 움직이며 뛰기 · MJ_VY = 그때 뛰는 위 빠르기 · MJ_ADD = 앞으로 더하는 빠르기 · MJ_MIN = 앞으로의 가장 낮은 빠르기 · MJ_PUSH = 미는 시간(짧게)
  //   REACH_D = 제자리 점프 때 앞에 이 거리 안의 벽(머리보다 높은 면)이 있으면 두 손을 위로 뻗고 뛴다(body.reach — 그림이 읽는다)
  MJ_V: 0.7, MJ_VY: 3.3, MJ_ADD: 0.6, MJ_MIN: 2.4, MJ_PUSH: 0.10, REACH_D: 1.3,
  // p3d-0.19.2(사용자 "게임이니 100%면 더 높이"): 제자리 게이지 100%의 뛰는 빠르기 PJ_V1 3.1 → 3.9m/s(무게중심 0.49 → 0.78m — 농구 선수의 제자리 뛰기쯤) · 움직이며 뛰기 MJ_VY 2.9 → 3.3(0.43 → 0.56m) · 벽 앞 판정 REACH_D 0.9 → 1.3m.
  //   앉는 깊이(dep)는 옛 JUMP_V1 식 그대로(더 깊이 앉지 않는다). Space를 누르고 있는 동안(제자리)은 몸이 움직이지 않는다 — 방향키는 돌아서 그쪽으로 뛸 방향만 정한다.
  PJ_V1: 3.9,
};
export const LOCO_OLD = { WALK: 1.4, ACC: 4, DEC: 6, TURN: 6 }; // p3d-0.17.36까지(옛 값 — 반 바퀴 약 0.5초)
const loco = () => { const P = PHY; if (globalThis.OLDWALK) return LOCO_OLD; const w = +globalThis.WALKV, G = globalThis, o = v => +v > 0 ? +v : 0;
  if (!(w > 0) && !o(G.LTURN) && !o(G.LACC) && !o(G.LDEC)) return P;
  return { ...P, WALK: w > 0 ? w : P.WALK, ACC: o(G.LACC) || P.ACC, DEC: o(G.LDEC) || P.DEC, TURN: o(G.LTURN) || P.TURN }; };
// 파워 점프의 게이지(지상·벽이 같은 식): 누른 시간 t초 → 0~1. PJ_SPLIT 전에는 null(게이지 없음 = 짧은 점프)
export const pjGauge = t => { if (t < PHY.PJ_SPLIT) return null; const u = ((t - PHY.PJ_SPLIT) / (PHY.PJ_PERIOD / 2)) % 2; return u < 1 ? u : 2 - u; };

// 제자리 점프의 앞에 벽이 있나: 몸이 보는 쪽으로 d 안에 머리보다 높이 올라간 면(바닥 아닌 상자)이 있으면 참
function wallAhead(b, world, d) { const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), p = b.pos;
  for (const x of world.boxes || []) { if (x.kind === 'floor' || x.max.y < p.y + 1.5 || x.min.y > p.y + 2.6) continue;
    for (let s = 0.1; s <= d + 1e-6; s += 0.1) { const qx = p.x + fx * s, qz = p.z + fz * s; if (qx > x.min.x && qx < x.max.x && qz > x.min.z && qz < x.max.z) return true; } }
  return false; }

export function makeBody(pos = new THREE.Vector3(0, 0, 4), yaw = 0) { // 처음에는 벽을 등지고 넓은 쪽을 본다
  return { pos: pos.clone(), vel: new THREE.Vector3(), yaw, onGround: true, ground: 0, charge: 0, charging: false, airT: 0, landImpact: 0, events: [], t: 0, stepT: 0 };
}

// input: { mx, mz (세계 기준 이동 방향, 길이 0~1), run, crouch, jump (누르고 있음) }
export function stepBody(b, input, world) {
  const P = PHY, dt = P.DT, LC = loco(); b.events.length = 0; b.t += dt;
  const want = new THREE.Vector2(input.mx || 0, input.mz || 0); if (want.length() > 1) want.normalize();
  const pressed = !!input.jump && !b.jumpHeld; b.jumpHeld = !!input.jump;
  const pjG = input.pj && b.pj && b.onGround && !b.push; // 파워 점프(p3d-0.19.2): 제자리에서 누르고 있는 동안은 움직이지 않는다(방향키 = 뛸 방향 — 몸만 그쪽으로 돈다)
  const top = pjG ? 0 : input.crouch ? P.CROUCH : input.run ? P.RUN : LC.WALK;
  const yawErr = want.lengthSq() > 0.01 ? Math.abs(Math.atan2(Math.sin(Math.atan2(want.x, want.y) - b.yaw), Math.cos(Math.atan2(want.x, want.y) - b.yaw))) : 0;
  const turnK = b.onGround ? Math.max(0.03, THREE.MathUtils.clamp((Math.cos(yawErr) + 0.2) / 1.2, 0, 1) ** 2) : 1; // 뒤로 돌 때는 먼저 돌고 나서 속도를 낸다(사람처럼 돌며 걸음을 고쳐 디딘다)
  const tv = want.clone().multiplyScalar(top * turnK), hv = new THREE.Vector2(b.vel.x, b.vel.z);
  if (b.onGround) { const dv = tv.clone().sub(hv), acc = tv.lengthSq() > hv.lengthSq() ? LC.ACC : LC.DEC, m = Math.min(dv.length(), acc * dt); if (dv.lengthSq() > 1e-12) hv.add(dv.normalize().multiplyScalar(m)); }
  else if (want.lengthSq() > 0.01) { const dv = tv.clone().sub(hv), m = Math.min(dv.length(), P.AIR_ACC * dt); if (dv.lengthSq() > 1e-12) hv.add(dv.normalize().multiplyScalar(m)); } // 공중: 방향을 누를 때만 그쪽으로 조금 바꾼다. 누르지 않으면 수평 속도는 그대로(W2: 손을 놓거나 뛴 뒤 속도가 사라지지 않게. 전에는 입력이 없으면 1.5m/s²로 줄였다)
  b.vel.x = hv.x; b.vel.z = hv.y;
  // 몸의 방향: 움직이려는 쪽으로 돈다(땅에 있을 때)
  // p3d-0.17.37: 막힌 때(0.2초 안에 옆면에 밀림)만 실제로 움직이는 쪽을 본다 — 그 밖에는 누른 쪽으로 돈다(걷다가 90°: 속도가 따라 돌기를 기다려 0.31초였다 · GPT 0.17~0.22초). OLDFACEVEL = 늘 움직이는 쪽
  const blocked = globalThis.OLDFACEVEL || (b.sideT !== undefined && b.t - b.sideT < 0.2);
  const hvNow = new THREE.Vector2(b.vel.x, b.vel.z); let face = blocked && hvNow.length() > 0.35 && hvNow.dot(want) > 0 ? hvNow : want; // 몸은 실제로 움직이는 쪽을 본다(벽에 막혀 옆으로 미끄러질 때 벽을 보지 않게)
  // 움직이는 중에는 몸이 실제 움직임보다 FACE_LEAD(40° 실험값 · FACELEAD=도로 바꿔 봄)까지만 앞서 돈다 — 달리다 90°에 몸만 먼저 돌아 옆으로 미끄러져 가지 않게 · 뒤로 돌기(움직임과 반대쪽)는 전처럼 바로 누른 쪽으로
  const lead = (+globalThis.FACELEAD || P.FACE_LEAD) * Math.PI / 180;
  if (!blocked && hvNow.length() > 0.35 && hvNow.dot(want) > 0) { const va = Math.atan2(hvNow.x, hvNow.y), dw = Math.atan2(Math.sin(Math.atan2(want.x, want.y) - va), Math.cos(Math.atan2(want.x, want.y) - va)), fa = va + THREE.MathUtils.clamp(dw, -lead, lead); face = new THREE.Vector2(Math.sin(fa), Math.cos(fa)); }
  if (b.onGround && face.lengthSq() > 0.01 && want.lengthSq() > 0.01) { const ty = Math.atan2(face.x, face.y); let d = ty - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const tr = hvNow.length() < 0.5 && LC.TURN_STILL ? (+globalThis.LTURNS > 0 ? +globalThis.LTURNS : LC.TURN_STILL) : LC.TURN; b.yaw += THREE.MathUtils.clamp(d, -tr * dt, tr * dt); }
  // 점프: 누르는 순간 밀기 시작(달리던 속도는 그대로), 0.08초 뒤에 뜬다. 모으기는 없다(b.charging은 늘 거짓 — 옛 코드와 시험이 읽는 값이라 남겨 둔다)
  if (!input.pj) { b.charging = false; b.charge = 0; b.pj = null; }
  // 웅크린 채 눌러도 서 있을 때와 같이 0.08초 뒤에 뜬다(다 펴지 못한 다리는 공중에서 편다 — 자세 쪽 처리). crouchK는 자세가 읽는다
  b.crouchK = (b.crouchK || 0) + ((input.crouch && b.onGround ? 1 : 0) - (b.crouchK || 0)) * (1 - Math.exp(-7 * dt));
  // p3d-0.17.17 파워 점프(input.pj — 옵션 powerJump): 누르는 순간이 아니라 **떼는 순간** 뛴다. 누르는 동안 앉고(b.charging — 동작 쪽의 '모으기' 길: 깊이는 PJ_SIT_T에 정해진 자세까지, 누른 시간으로 더 깊어지지 않는다),
  //   PJ_SPLIT 전에 떼면 짧은 점프(JUMP_V0), 넘겨 누르면 게이지(b.pj.g)가 오가고 떼는 때의 값만큼(JUMP_V0 ~ JUMP_V1). 떼면 발을 디딘 채 다리를 펴고(b.push) 그 끝에 뜬다. 공중에서 누르고 있는 것은 높이를 바꾸지 않는다.
  //   걸어서 떨어지면 취소한다. 끔(옛 규칙) = 누르면 0.08초 뒤에 뜨고 누르는 시간이 높이
  if (input.pj) {
    // 움직이며 뛰기: 누르는 순간 밀기 시작(게이지 없음 · 늘 최대 · 멀리). 제자리는 전처럼 누르는 동안 앉고 떼면 뜀
    const moving = hv.length() > P.MJ_V || want.lengthSq() > 0.25;
    if (pressed && b.onGround && !b.push && !b.pj && moving) { b.push = { t: 0, k: 1, dur: P.MJ_PUSH, v: P.MJ_VY, pj: true, tap: false, move: true }; b.events.push({ type: 'push', k: 1, t: b.t, pj: true, tap: false }); }
    else if (pressed && b.onGround && !b.push && !b.pj) b.pj = { t: 0, g: null };
    if (b.pj && !b.onGround) b.pj = null;
    if (b.pj && !b.push) {
      if (input.jump) { b.pj.t += dt; b.pj.g = pjGauge(b.pj.t); const u = Math.min(1, b.pj.t / P.PJ_SIT_T); b.charging = true; b.charge = P.CHARGE_MAX * u * u * (3 - 2 * u); }
      else { const tap = b.pj.g === null, k = b.pj.g ?? 0, v = P.JUMP_V0 + (P.PJ_V1 - P.JUMP_V0) * k, kd = b.charge / P.CHARGE_MAX, dep = (P.JUMP_V0 + (P.JUMP_V1 - P.JUMP_V0) * kd) * (P.PUSH_T0 + (P.PUSH_T1 - P.PUSH_T0) * kd) / 2; b.pj = null; // dep = 앉은 깊이(동작 쪽 clipmotion.js의 pushD와 같은 식)
        b.reach = wallAhead(b, world, P.REACH_D); b.push = { t: 0, k, dur: THREE.MathUtils.clamp(2 * dep / v, P.PJ_PUSH0, P.PJ_PUSH1), v, pj: true, tap }; b.events.push({ type: 'push', k, t: b.t, pj: true, tap: b.push.tap }); }
    }
    if (b.push && b.onGround && !b.pj) { if ((b.push.t += dt) >= b.push.dur) { const k = b.push.k, v = b.push.v ?? P.JUMP_V1, mv = !!b.push.move; b.push = null; b.vel.y = v;
        const hz = new THREE.Vector2(b.vel.x, b.vel.z), d = want.lengthSq() > 0.01 ? want.clone().normalize() : hz.lengthSq() > 1e-4 ? hz.clone().normalize() : null;
        if (d && mv) { const along = b.vel.x * d.x + b.vel.z * d.y, to = Math.max(P.MJ_MIN, along + P.MJ_ADD); b.vel.x += d.x * (to - along); b.vel.z += d.y * (to - along); }
        else if (d && want.lengthSq() > 0.01) { const along = b.vel.x * d.x + b.vel.z * d.y, need = P.JUMP_H0 + P.JUMP_H1 * k; if (along < need) { b.vel.x += d.x * (need - along); b.vel.z += d.y * (need - along); } }
        if (mv) b.reach = false; b.onGround = false; b.airT = 0; b.events.push({ type: 'takeoff', k, vy: b.vel.y, t: b.t, move: mv, reach: b.reach }); } }
    else if (b.push && !b.onGround) b.push = null;
    if (!b.pj) { b.charging = false; if (!b.push) b.charge = 0; }
  }
  else if (pressed && b.onGround && !b.push) { b.push = { t: 0, k: 1, dur: P.PUSH_T, held: true }; b.events.push({ type: 'push', k: 1, t: b.t }); }
  else if (b.push && b.onGround) {
    if (!input.jump) b.push.held = false;
    if ((b.push.t += dt) >= b.push.dur) { const k = b.push.held ? 1 : 0; b.push = null; b.vel.y = P.JUMP_V1; b.jumpRise = true; if (want.lengthSq() > 0.01) { const d = want.clone().normalize(), along = b.vel.x * d.x + b.vel.z * d.y, need = P.JUMP_H0 + P.JUMP_H1 * k; if (along < need) { b.vel.x += d.x * (need - along); b.vel.z += d.y * (need - along); } } b.onGround = false; b.airT = 0; b.events.push({ type: 'takeoff', k, vy: b.vel.y, t: b.t }); }
  } else if (b.push) b.push = null;
  if (b.onGround || b.vel.y <= 0 || input.pj) b.jumpRise = false;
  // 적분
  if (!b.onGround) { b.vel.y -= P.G * dt * (b.jumpRise && !input.jump ? P.LOW_G : 1); b.airT += dt; }
  b.pos.addScaledVector(b.vel, dt);
  if (b.onGround) b.noTuck = false; // 벽에서 놓고 떨어질 때는 다리를 당기지 않는다(당긴 발 높이로 옆의 발판 위에 올라서 버리지 않게)
  const tuck = b.onGround || b.noTuck ? 0 : P.TUCK * Math.min(1, b.airT / P.TUCK_T); b.tuck = tuck; // 공중: 발 높이 = 몸 자리 + 당긴 몫
  if (b.r !== undefined && (b.r += 0.4 * dt) >= P.R) b.r = undefined; // 벽에서 막 내려온 몸: 벽에 붙어 있던 만큼만 가깝다가 천천히 지상 반지름으로 돌아간다(한 걸음에 튀어나오지 않게)
  const side = pushOut(world, b.pos, b.r ?? P.R, b.pos.y + tuck, b.pos.y + P.HEIGHT, P.STEP_UP);
  if (side) { b.sideT = b.t; const vn = b.vel.x * side.nx + b.vel.z * side.nz; if (vn < 0) { b.vel.x -= vn * side.nx; b.vel.z -= vn * side.nz; } }
  // 공중: 이번 걸음에 내려온 만큼은 지나친 면도 찾는다(다리를 당기지 않고 빠르게 떨어질 때 바닥을 지나쳐 버리지 않게)
  const g = groundAt(world, b.pos.x, b.pos.z, b.pos.y + tuck, b.onGround ? P.STEP_UP : 0.02 + Math.max(0, -b.vel.y) * dt);
  if (b.onGround) {
    if (g.y > -Infinity && b.pos.y - g.y < 0.35) { if (g.y > b.pos.y + 0.01) b.stepT = b.t; b.pos.y = g.y; b.vel.y = 0; b.ground = g.y; }
    else { b.onGround = false; b.airT = 0; b.events.push({ type: 'walkoff', t: b.t }); }
  } else if (b.vel.y <= 0 && g.y > -Infinity && b.pos.y <= g.y) { // 당긴 발이 윗면 위에 있으면 그 면에 내려선다(발을 당겨 단 위로 뛰어오르기)
    const impact = -b.vel.y; b.pos.y = g.y; b.vel.y = 0; b.onGround = true; b.ground = g.y; b.landImpact = THREE.MathUtils.clamp(impact / 4.5, 0.15, 1);
    b.events.push({ type: 'land', impact, t: b.t, airT: b.airT });
    b.reach = false;
  }
  b.landImpact = Math.max(0, b.landImpact - dt * 2.2);
  return b;
}
