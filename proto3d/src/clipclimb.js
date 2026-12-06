// 동작 중심 등반(p3d-0.18.0 — 사용자 결정 2026-12-05 "1번으로 진행해": 골목을 직접 해 보고 "수식으로만 계산해 만든 동작이 아무 의미 없다").
//   손발을 하나씩 물리로 옮기는 대신, 홀드에서 홀드로 옮기는 동작을 받은 동작(UTA — 산 동작, 캡처 빌드의 동작 자료에만 있다)으로 틀고 손발만 실제 자리에 맞춘다.
//   설계: docs/동작중심_등반_설계_p3d-0.18.0.md · 옵션 clipClimb(?cc=1 — 끔 = 0.17.38 그대로). 키는 개발 쪽 임시(GPT 시안 필요).
//
// 상태(K.act.kind = 'cc' — 벽 문맥(K.on)이고 물리는 돌지 않는다. climb.js의 stepClimb·poseClimb가 이리로 넘긴다):
//   mode 'enter'(바닥에서 붙기) → 'idle'(네 손발로 쉬기, 되풀이) ⇄ 'move'(한 번 옮기기) → 'exit'(바닥으로 내려서기) · 꼭대기는 이미 있는 받은 동작 올라서기(clipact.js actStart — topUta)로 넘긴다.
// 옮기기 = 방향 → 동작 고르기 → 손발 자리 맞추기:
//   ① 동작의 첫 장면 두 손목의 가운데 = 지금 잡은 두 손목의 가운데(동작의 앞 = 벽 쪽)로 동작을 놓는다(O0).
//   ② 동작이 끝날 때의 손목 자리 가까이(SNAP 안)에 잡을 수 있는 모서리(지형의 손 모서리 — 위로 열린 앞 모서리)가 있으면 그 자리로 맞춘다. 손 하나라도 없으면 그 동작은 안 고른다.
//   ③ 맞춘 자리와 동작 자리의 차의 평균(D)만큼 동작 전체(골반)를 옮겨 간다(동작 시간에 걸쳐 고르게). 손발은 동작 자료의 접촉 표시(eff)로 떠 있는 구간에만 옛 자리 → 새 자리로 옮기고,
//      붙어 있는 동안은 그 자리에 고정한다(팔·다리 IK). 발은 어디든 디딘다(사용자 결정 ⑥): 동작이 놓는 발 자리에서 벽 쪽으로 가장 가까운 면.
//   ④ 지나갈 몸(골반·가슴·머리)이 지형에 들면 그만큼 벽에서 빼고(OUT_MAX까지), 더 들면 그 동작은 안 고른다. 관절 범위·당기는 방향 같은 거부는 쓰지 않는다(받은 동작이 이미 사람의 동작).
// 그리기(ccPose)는 걸음(ccStep)이 정한 값(A.O·A.ht·A.ft)을 읽기만 한다.
import * as THREE from 'three';
import { DIM } from './rig.js';
import { poseRaw } from './clipmotion.js';
import { worldPos, setWorldQuat } from './ik.js';
import { actPrep, limbTo, actStart, clearPole } from './clipact.js';
import { armExcess, kneeExcess, midAt } from './anat.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, UP = V(0, 1, 0);
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// 값은 모두 실험값(그림을 보며 정함 — 결과 문서에 적는다)
//   SNAP = 동작이 놓는 손목 자리에서 잡을 모서리를 찾는 거리 · SNAP_IN = 바닥에서 붙을 때(높이 차를 더 받는다) · TB = 앞 자세에서 섞는 시간 · HAND_W = 동작의 벽 면을 손 쪽(1)과 발 쪽(0) 사이 어디에 둘지
//   DEPTH_W = 잡을 곳 거리에서 앞뒤(벽에서 튀어나온 정도)의 무게 · DEPTH_MAX = 앞뒤 차의 한계(턱 너머 윗면의 것을 잡지 않게) · FOOT_OFF = 발볼 뼈가 벽면에서 떨어진 거리(동작의 손바닥·발볼이 같은 면 z 0.37에 있고 그 면이 벽에서 4cm쯤) · OUT_MAX = 몸통이 지형에 들 때 벽에서 빼는 한계 · SEP = 두 손 사이 최소
export const CC = { CLEAR_MAX: 0.30, CLEAR_RH: 0.03, CLEAR_RF: 0.04, CLEAR_V: 1.5, SNAP: 0.25, DEPTH_W: 0.35, DEPTH_MAX: 0.30, SNAP_IN: 0.45, TB: 0.16, TB_IN: 0.30, HAND_W: 0.65, FOOT_OFF: 0.045, OUT_MAX: 0.25, SEP: 0.14, RATE: 1.0, R_HIP: 0.13, R_CHEST: 0.14, R_HEAD: 0.11, NEAR_FLOOR: 0.55, WALL_D: 0.75,
  IDLE: 'UTA Wall_Climb_4Limbs_Hold_Idle', ENTER: ['UTA Wall_Climb_Start_fromStanding', 'UTA Movement_Jump_InPlace_to_Wall_Climb_4Limbs_Hold_Idle'], EXIT: 'UTA Wall_Climb_End_toStanding' };
// 방향(동작 틀의 x = 몸의 왼쪽, y = 위) → 동작 이름(온 거리 · 반 거리). 위·아래는 앞서는 손을 번갈아(L/R)
const MV = { up: ['Up_LeftHand', 'Up_RightHand'], down: ['Down_LeftHand', 'Down_RightHand'], left: ['Left'], right: ['Right'], upLeft: ['UpLeft'], upRight: ['UpRight'], downLeft: ['DownLeft'], downRight: ['DownRight'] };
const clipName = (m, half) => `UTA Wall_Climb_${m}${half ? '_HalfDistance' : ''}`;
export const ccOn = S => !!(S.opt && S.opt.clipClimb) && !!S.acts && !!S.acts.clips && !!S.acts.clips[CC.IDLE];

// ── 지형 읽기 ──
const inBox = (p, x, r = 0) => p.x > x.min.x - r && p.x < x.max.x + r && p.y > x.min.y - r && p.y < x.max.y + r && p.z > x.min.z - r && p.z < x.max.z + r;
const solid = (W, p, r = 0) => W.boxes.find(x => x.kind !== 'floor' && inBox(p, x, r));
// p3d-0.18.0(OLDCCCLEAR = 전처럼): 옮기는 손발의 목표가 지형(바닥 밖)에 들면 벽 바깥쪽(n)으로 뺀다 — 동작이 그리는 손의 길은 평평한 벽을 전제해서, 튀어나온 판(테라스 갓) 아래를 옆으로 옮길 때 손목이 판 속을 58걸음 · 7cm까지 지나갔다. 한 번에 CLEAR_MAX까지
//   빼는 양은 걸음마다 CLEAR_V(m/s)까지만 바뀐다(상자 모서리를 넘는 걸음에 한 번에 17cm 바뀌어 발이 튀었다) — 그동안은 조금 든다. A.clr[k] = 그 손발이 지금 빼고 있는 양
const clearNeed = (W, p0, n, r) => { const p = p0.clone(); for (let it = 0; it < 3; it++) { const x = W.boxes.find(b => b.kind !== 'floor' && inBox(p, b, r)); if (!x) break; const fr = Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z), s = fr + r - p.dot(n); if (s <= 0 || s > CC.CLEAR_MAX) break; p.addScaledVector(n, s + 1e-3); } return p.sub(p0).dot(n); };
const clearOut = (W, A, k, p, n, r, dt) => { if (globalThis.OLDCCCLEAR) return p; A.clr = A.clr || [0, 0, 0, 0]; const want = clearNeed(W, p, n, r), dv = CC.CLEAR_V * dt; A.clr[k] += Math.max(-dv, Math.min(dv, want - A.clr[k])); return p.addScaledVector(n, A.clr[k]); };
// 반직선과 상자들: 가장 가까운 면(t · 면의 바깥 방향)
function rayBoxes(W, o, d, maxT, skipFloor = true) { let best = null;
  for (const x of W.boxes) { if (skipFloor && x.kind === 'floor') continue; let t0 = 0, t1 = maxT, ax = -1, sg = 0;
    for (const [k, i] of [['x', 0], ['y', 1], ['z', 2]]) { const dk = d[k], ok = o[k]; if (Math.abs(dk) < 1e-9) { if (ok < x.min[k] || ok > x.max[k]) { t0 = 9; break; } continue; }
      let a = (x.min[k] - ok) / dk, b = (x.max[k] - ok) / dk; if (a > b) [a, b] = [b, a]; if (a > t0) { t0 = a; ax = i; sg = dk > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 > t1) break; }
    if (t0 <= t1 && t0 < maxT && ax >= 0 && (!best || t0 < best.t)) { const n = V(); n.setComponent(ax, sg); best = { t: t0, n, box: x }; } }
  return best; }
// 발을 바닥 위로 올리는 기준 = 걷는 바닥(kind 'floor')만. 전에는 손 아래의 가장 높은 윗면이라 창턱·간판 윗면으로 발을 올려 발이 골반보다 위였다(OLDCCFLOOR = 전처럼)
const floorBelow = (W, p) => { let y = -99, box = null; for (const x of W.boxes) if ((globalThis.OLDCCFLOOR || x.kind === 'floor') && p.x >= x.min.x && p.x <= x.max.x && p.z >= x.min.z && p.z <= x.max.z && x.max.y <= p.y + 0.05 && x.max.y > y) { y = x.max.y; box = x; } return { y, box }; };
// 잡을 수 있는 모서리 위의 점(target 가까이 r 안): 지형의 위로 열린 앞 모서리(바깥 방향이 n 쪽), 손이 들어갈 자리(모서리 위·앞)가 비어 있어야 한다. 돌려주는 값 { edge, p, n, d }
// 거리 = 벽 면 안의 거리 + 앞뒤(벽에서 튀어나온 정도)는 DEPTH_W배로 — 동작의 손은 벽 면 하나에 있고 실제 턱은 벽에서 튀어나온 정도가 저마다 다르다(앞뒤는 HAND_W로 메운다)
function gripNear(S, api, target, n, r, skip = null) { const W = S.worldAll || S.world; let best = null;
  for (const e of api.gripEdges(W)) { if (e.n.dot(n) < 0.7 || (skip && skip(e))) continue; const ab = e.b.clone().sub(e.a), len = ab.length(); if (len < 0.08) continue;
    const m = Math.min(0.06, len / 2) / len, t = clamp(target.clone().sub(e.a).dot(ab) / (len * len), m, 1 - m), p = e.a.clone().addScaledVector(ab, t), dv = p.clone().sub(target), dn = dv.dot(n), d = Math.hypot(dv.addScaledVector(n, -dn).length(), dn * CC.DEPTH_W); if (Math.abs(dn) > CC.DEPTH_MAX) continue; if (d > r || (best && d >= best.d)) continue;
    // 손가락이 걸칠 윗면 위(3cm)와 손목이 올 앞(아래 4cm · 앞 5cm)이 다른 상자로 막혀 있지 않은가
    const top = p.clone().addScaledVector(UP, 0.03).addScaledVector(e.n, -0.02), front = p.clone().addScaledVector(UP, -0.04).addScaledVector(e.n, 0.05);
    if (solid(W, top) || solid(W, front)) continue; best = { edge: e, p, n: e.n.clone(), d }; }
  return best; }
// 발이 디딜 자리: 동작이 놓는 발볼 자리에서 벽 쪽(−n)으로 가장 가까운 면. 없으면 null(발이 뜬다)
function footOn(S, p, n, floorY) { const W = S.worldAll || S.world, q = p.clone(); q.y = Math.max(q.y, floorY + 0.05); const h = rayBoxes(W, q.clone().addScaledVector(n, 0.45), n.clone().negate(), 0.45 + CC.WALL_D);
  if (!h || h.n.dot(n) < 0.5) return null; return q.addScaledVector(n, 0.45 - h.t + CC.FOOT_OFF); }

// ── 동작 자료 ──
const lerpF = (P, key, f, e) => { const F = P.F, i = clamp(Math.floor(f), 0, F.length - 1), j = Math.min(i + 1, F.length - 1), u = clamp(f - i, 0, 1), a = e === undefined ? F[i][key] : F[i][key][e], b = e === undefined ? F[j][key] : F[j][key][e]; return a.clone().lerp(b, u); };
// 손발마다 떠 있는 구간 [fa, fb](eff의 첫 '0'부터 마지막 '0'까지 — 마지막 장면까지 '0'이면 fb = 끝 장면). 떠 있지 않으면 null
function phases(P) { if (P.ccPh) return P.ccPh; const c = P.c, n = c.n; P.ccPh = [0, 1, 2, 3].map(k => { const s = c.eff && c.eff[k]; if (!s) return null; const a = s.indexOf('0'), b = s.lastIndexOf('0'); if (a < 0) return null; return [a, b >= n - 1 ? n - 1 : b + 1]; }); return P.ccPh; }
// 붙어 있던 자리 S0 → 새 자리 S1을 떠 있는 구간에 옮긴다(동작의 손발이 그리는 길의 모양을 더해서)
function limbAt(P, key, e, ph, f, S0, S1, yaw) { if (!ph) return S0 ? S0.clone() : null; const [fa, fb] = ph; if (f <= fa) return S0.clone(); if (f >= fb) return S1.clone();
  const C = g => rotY(lerpF(P, key, g, e), yaw), cf = C(f), u = sm((f - fa) / Math.max(1e-6, fb - fa)); return S0.clone().add(cf.clone().sub(C(fa))).lerp(S1.clone().add(cf.sub(C(fb))), u); }

// ── 계획: 동작 하나를 지금 손발 자리에 놓아 본다 ──
// st = { hw:[손목 둘] (잡은 손목 자리), g:[잡은 자리 둘], fb:[발볼 둘 | null] } · yaw = 동작의 앞(벽 쪽)이 향할 쪽 · n = 벽 바깥
// 돌려주는 값: { P, O0, D, depth0, depth1, out[], hw1, g1, fb1 } 또는 { why }
function planMove(S, api, name, st, yaw, n, opt = {}) { const G = S.acts, P = actPrep(G, name); if (!P) return { why: `동작 없음(${name})` };
  const F0 = P.F[0], Fe = P.F[P.c.n - 1], W = S.worldAll || S.world;
  const mid0 = st.hw[0].clone().add(st.hw[1]).multiplyScalar(0.5), cm0 = rotY(F0.wrist[0].clone().add(F0.wrist[1]).multiplyScalar(0.5), yaw), O0 = mid0.clone().sub(cm0);
  const fl = floorBelow(W, mid0), floorY = fl.y;
  // 동작이 끝날 때의 손목 → 가까운 잡을 자리(손마다). 두 손이 너무 붙으면 안 고른다
  const hw1 = [], g1 = []; for (const e of [0, 1]) { const pe = rotY(Fe.wrist[e], yaw).add(O0), pp = rotY(Fe.palm[e], yaw).add(O0), g = gripNear(S, api, pp, n, opt.snap || CC.SNAP, opt.skip); if (!g) return { why: `${e ? '오른' : '왼'}손이 잡을 곳 없음`, pe: pp };
    g1.push(g); hw1.push(api.anchorAt(S, e, g)); }
  if (hw1[0].distanceTo(hw1[1]) < CC.SEP) return { why: '두 손이 너무 붙음' };
  const D = hw1[0].clone().sub(rotY(Fe.wrist[0], yaw).add(O0)).add(hw1[1].clone().sub(rotY(Fe.wrist[1], yaw).add(O0))).multiplyScalar(0.5);
  // 발: 처음 자리(st.fb)와 끝 자리(동작의 끝 발볼 + D를 벽면에)
  const fb1 = [0, 1].map(e => footOn(S, rotY(Fe.ball[e], yaw).add(O0).add(D), n, floorY));
  // 동작의 벽 면을 손 면과 발 면 사이에(HAND_W): 처음·끝 각각 — 동작의 손발은 같은 면에 있는데 실제 턱은 벽에서 튀어나와 있다
  const dep = (hw, fb, Oc, Fr) => { const ff = fb.filter(Boolean); if (!ff.length) return 0; const hD = (hw[0].dot(n) + hw[1].dot(n)) / 2, fD = ff.reduce((s, p) => s + p.dot(n), 0) / ff.length,
      chD = (rotY(Fr.wrist[0], yaw).add(Oc).dot(n) + rotY(Fr.wrist[1], yaw).add(Oc).dot(n)) / 2, cfD = [0, 1].map(e => rotY(Fr.ball[e], yaw).add(Oc).dot(n)).reduce((s, v) => s + v, 0) / 2;
    return (1 - CC.HAND_W) * ((fD - cfD) - (hD - chD)); };
  const depth0 = st.fb ? dep(st.hw, st.fb, O0, F0) : 0, depth1 = dep(hw1, fb1, O0.clone().add(D), Fe);
  // 지나갈 몸통: 지형에 든 만큼 벽에서 뺀다
  const nF = P.c.n, out = new Array(nF).fill(0); for (let f = 0; f < nF; f++) { const w = sm(f / (nF - 1)), Oc = O0.clone().addScaledVector(D, w).addScaledVector(n, depth0 + (depth1 - depth0) * w), Fr = P.F[f];
    for (const [p0, r, nm] of [[Fr.hips, CC.R_HIP, '골반'], [Fr.chest, CC.R_CHEST, '가슴'], [Fr.head, CC.R_HEAD, '머리']]) { const p = rotY(p0, yaw).add(Oc);
      for (const x of W.boxes) { if (x.kind === 'floor' || !inBox(p, x, r)) continue; const fr = Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z), s = fr + r - p.dot(n);
        if (s <= CC.OUT_MAX) out[f] = Math.max(out[f], s); else return { why: `${nm}이 지나갈 자리가 없음(${x.name || '지형'})` }; } } }
  const wide = out.map((_, f) => Math.max(...out.slice(Math.max(0, f - 3), f + 4))), outS = wide.map((_, f) => { const a = wide.slice(Math.max(0, f - 2), f + 3); return a.reduce((s, v) => s + v, 0) / a.length; });
  return { P, name, O0, D, depth0, depth1, out: outS, hw1, g1, fb1, floorY, cost: g1.reduce((s, g) => s + g.d, 0) }; }

// ── 상태 바꾸기 ──
function setHands(S, A, st) { const K = S.climb; for (const e of [0, 1]) { const H = K.hands[e], g = A.g[e]; if (!g) { H.st = 'free'; H.edge = null; continue; }
    H.edge = g.edge; H.grip.copy(g.p); H.n.copy(g.n); H.goal.copy(A.hw[e]); H.w.copy(A.ht && A.ht[e] ? A.ht[e] : A.hw[e]); H.st = st ? st[e] : 'hold'; } }
function begin(S, A, mode, P, plan, tb) { const B = S.rig.bones; A.mode = mode; A.P = P; A.name = P.name; A.t = 0; A.f = 0; A.w = 0; A.tb = tb; A.plan = plan;
  A.q0 = S.rig.list.map(x => x.quaternion.clone()); A.hipW0 = worldPos(B.hips); A.started = S.climb.tick; }
// 쉬기: 지금 손발 자리에 되풀이 동작을 놓는다
function toIdle(S, api, A, tb = CC.TB) { if (A.pick) return pickIdle(S, api, A, tb); const P = actPrep(S.acts, CC.IDLE), st = { hw: A.hw, fb: A.fb }, F0 = P.F[0];
  const O0 = A.hw[0].clone().add(A.hw[1]).multiplyScalar(0.5).sub(rotY(F0.wrist[0].clone().add(F0.wrist[1]).multiplyScalar(0.5), A.yaw));
  const ff = A.fb.filter(Boolean); let depth = 0; if (ff.length) { const hD = (A.hw[0].dot(A.n) + A.hw[1].dot(A.n)) / 2, fD = ff.reduce((s, p) => s + p.dot(A.n), 0) / ff.length, chD = (rotY(F0.wrist[0], A.yaw).add(O0).dot(A.n) + rotY(F0.wrist[1], A.yaw).add(O0).dot(A.n)) / 2, cfD = [0, 1].map(e => rotY(F0.ball[e], A.yaw).add(O0).dot(A.n)).reduce((s, v) => s + v, 0) / 2; depth = (1 - CC.HAND_W) * ((fD - cfD) - (hD - chD)); }
  begin(S, A, 'idle', P, { O0, D: V(), depth0: depth, depth1: depth, out: [A.out || 0], hw1: A.hw, g1: A.g, fb1: A.fb, st }, tb); setHands(S, A); }

// 바닥에서 붙기: 벽 쪽으로 걷다(W·이동 방향이 벽을 향함) 벽이 앞 WALL_REACH 안이면 붙는 동작을 놓아 본다. 시작하면 true
export function ccEnterTick(S, inp, api) { if (!ccOn(S)) return false; const K = S.climb, b = S.body; if (K.on || !b.onGround || inp.auto) return false;
  const m = V(inp.mx || 0, 0, inp.mz || 0); if (m.length() < 0.3) { K.ccWhy = null; return false; } m.normalize(); const W = S.worldAll || S.world;
  if (K.ccRetry && S.tick < K.ccRetry) return false;
  const h = rayBoxes(W, V(b.pos.x, b.pos.y + 1.0, b.pos.z), m, 0.6); if (!h || h.n.dot(m) > -0.7 || Math.abs(h.n.y) > 0.1) return false;
  const n = h.n.clone().setY(0).normalize(), yaw = Math.atan2(-n.x, -n.z), floorY = b.pos.y; let best = null, why = '';
  // 앞 동작(바닥에서 붙기)이 잡을 곳을 찾으면 뒤 동작(뛰어 붙기)은 보지 않는다 — 손이 닿는 낮은 턱이 먼저
  for (const name of CC.ENTER) { if (best) break; const P = actPrep(S.acts, name); if (!P) continue; const F0 = P.F[0], Fe = P.F[P.c.n - 1];
    // 동작 원점: 지금 골반의 옆·앞뒤 자리 · 높이는 바닥(동작의 첫 장면은 선 자세 — 발볼이 동작 틀의 바닥 0.02)
    const hip0 = rotY(F0.hips, yaw), O0 = V(b.pos.x - hip0.x, floorY, b.pos.z - hip0.z);
    const hw1 = [], g1 = []; let bad = '';
    for (const e of [0, 1]) { const pp = rotY(Fe.palm[e], yaw).add(O0), g = gripNear(S, api, pp, n, CC.SNAP_IN); if (!g) { bad = '잡을 곳 없음'; break; } g1.push(g); hw1.push(api.anchorAt(S, e, g)); }
    if (bad) { why = why || bad; continue; } if (hw1[0].distanceTo(hw1[1]) < CC.SEP) { why = why || '두 손이 너무 붙음'; continue; }
    const D = hw1[0].clone().sub(rotY(Fe.wrist[0], yaw).add(O0)).add(hw1[1].clone().sub(rotY(Fe.wrist[1], yaw).add(O0))).multiplyScalar(0.5), cost = g1.reduce((s, g) => s + g.d, 0);
    if (!best || cost < best.cost) best = { P, name, O0, D, hw1, g1, cost }; }
  if (!best) { if (K.ccWhy !== why) { K.ccWhy = why; api.note(S, 'cc', null, 0, `붙지 못함: ${why}`); } K.ccRetry = S.tick + 12; return false; }
  const { P, O0, D, hw1, g1 } = best, Fe = P.F[P.c.n - 1], fb0 = ['L', 'R'].map(s => worldPos(S.rig.bones[`toe.${s}`])), fb1 = [0, 1].map(e => footOn(S, rotY(Fe.ball[e], yaw).add(O0).add(D), n, floorY));
  const hw0 = ['L', 'R'].map(s => worldPos(S.rig.bones[`hand.${s}`]));
  // 벽 문맥으로(물리는 돌지 않는다 — K.act). 지상의 웅크림·점프 상태는 지운다
  K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
  for (const F of K.feet) { F.st = 'free'; F.load = 0; }
  const A = K.act = { kind: 'cc', pick: ccPickOn(S), yaw, n, hw: hw0, g: [null, null], fb: fb0, lead: 0, out: 0, floorY, ht: hw0.map(p => p.clone()), ft: fb0.map(p => p.clone()), O: O0.clone(), w: 0, hw1: null };
  begin(S, A, 'enter', P, { O0, D, depth0: 0, depth1: 0, out: [0], hw1, g1, fb1, free: true }, CC.TB_IN);
  for (const e of [0, 1]) { K.hands[e].st = 'reach'; K.hands[e].edge = g1[e].edge; K.hands[e].goal.copy(hw1[e]); K.hands[e].w.copy(hw0[e]); }
  api.note(S, 'cc', null, 0, '벽에 붙음(받은 동작)', { clip: best.name, d: +best.cost.toFixed(3) }); K.ccWhy = null; return true; }

// 방향 입력 → 동작 이름 후보들(앞 것부터 본다). 좌우는 화면에서 보이는 쪽(cxSign — 물리 방식과 같다)
function wanted(A, inp) { const cx = (inp.cx || 0) * (inp.cxSign || 1), cy = inp.cy || 0; if (!cx && !cy) return null; const L = cx < 0, R = cx > 0, U = cy > 0, Dn = cy < 0, lead = A.lead ? [1, 0] : [0, 1], C = [];
  const add = (m, i, grp = m) => { for (const half of [false, true]) C.push({ m, half, name: clipName(MV[m][i ?? 0], half), lead: i, grp }); };
  if (U && L) add('upLeft'); else if (U && R) add('upRight'); else if (Dn && L) add('downLeft'); else if (Dn && R) add('downRight');
  if (U) lead.forEach(i => add('up', i)); if (Dn) lead.forEach(i => add('down', i)); if (L) add('left'); if (R) add('right');
  // 너그럽게(설계 3 · 실험): 누른 쪽에 잡을 곳이 없으면 옆으로 기운 쪽을 본다 — 위 → 위 대각 둘 · 옆 → 그 옆의 위·아래 대각(앞 무리가 안 되면 다음 무리 · OLDCCFALL = 끔)
  if (!globalThis.OLDCCFALL && !(L || R) !== !(U || Dn)) { const F = 'fall'; if (U) { add('upLeft', undefined, F); add('upRight', undefined, F); } else if (Dn) { add('downLeft', undefined, F); add('downRight', undefined, F); } else if (L) { add('upLeft', undefined, F); add('downLeft', undefined, F); } else if (R) { add('upRight', undefined, F); add('downRight', undefined, F); } }
  return C; }

// ── 걸음 ──
export function ccStep(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, P = A.P, fps = P.c.fps, nF = P.c.n;
  if (A.resume) { A.resume = false; for (const e of [0, 1]) { const H = K.hands[e], g = A.g[e]; if (g) { H.st = 'hold'; H.edge = g.edge; H.grip.copy(g.p); H.n.copy(g.n); } } toIdle(S, api, A, 0.2); return; }
  A.t += CC.RATE * dt; A.w = clamp((A.t) / A.tb, 0, 1);
  if (A.pick) { if (pickTick(S, inp, dt, api, A)) return; }
  else if (A.mode === 'idle') { // 쉬는 동안 방향 입력을 본다
    const C = wanted(A, inp); if (C && !inp.auto) { let pick = null, why = '';
      const up0 = (inp.cy || 0) > 0; let topTried = false;
      for (const c of C) { if (pick && c.grp !== pick.c.grp) break;
        // 너그러운 대각(fall)을 보기 전에 꼭대기 올라서기부터(맨 위 턱에서 W는 올라서기 — 턱 너머의 다른 것을 잡으러 가지 않는다)
        if (c.grp === 'fall' && !pick && up0 && !topTried) { topTried = true; A.topWhy = null; if (tryTop(S, api, A)) return; } const pl = planMove(S, api, c.name, { hw: A.hw, fb: A.fb }, A.yaw, A.n); if (pl.why) { why = why || pl.why; continue; } if (!pick || pl.cost < pick.pl.cost - 0.02) pick = { c, pl }; }
      if (pick) { begin(S, A, 'move', pick.pl.P, pick.pl, CC.TB); if (pick.c.lead !== undefined) A.lead = 1 - pick.c.lead; A.moveM = pick.c.m; api.note(S, 'cc', null, 0, `옮김: ${pick.c.m}${pick.c.half ? '(반)' : ''}`, { clip: pick.pl.name, d: +pick.pl.cost.toFixed(3), D: pick.pl.D.toArray().map(v => +v.toFixed(3)) }); K.ccWhy = null; }
      else { // 위로 잡을 곳이 없으면 꼭대기 올라서기 · 아래로 바닥이 가까우면 내려서기
        const up = (inp.cy || 0) > 0, dn = (inp.cy || 0) < 0;
        A.topWhy = null; if (up && tryTop(S, api, A)) return; if (A.topWhy) why = `${why} · 올라서기: ${A.topWhy}`;
        if (dn && tryExit(S, api, A)) return;
        if (K.ccWhy !== why) { K.ccWhy = why; api.note(S, 'cc', null, 0, `못 옮김: ${why || '-'}`); } } }
  }
  if (A.mode === 'move' && A.plan.seg) { segStep(S, dt, api, A); return; }
  const f = A.mode === 'idle' ? (A.t * fps) % (nF - 1) : Math.min(A.t * fps, nF - 1); A.f = f;
  const pl = A.plan, u = A.mode === 'idle' ? 0 : sm(f / (nF - 1)), ph = phases(P);
  const depth = pl.depth0 + (pl.depth1 - pl.depth0) * u, out = pl.out.length > 1 ? pl.out[Math.min(pl.out.length - 1, Math.round(f))] : pl.out[0];
  A.O = pl.O0.clone().addScaledVector(pl.D, u).addScaledVector(A.n, depth + out);
  // 손발의 목표(그리기가 읽는다)
  const ccw = (k, e) => (A.mode === 'idle' ? null : ph[k]);
  if (A.mode === 'exit') { // 내려서기: 처음 떠나는 장면까지만 붙인다(그 뒤는 동작 그대로)
    for (const e of [0, 1]) { const p0 = ph[e]; A.ht[e] = p0 && f < p0[0] ? A.hw[e].clone() : null; const q0 = ph[2 + e]; A.ft[e] = A.fb[e] && q0 && f < q0[0] ? A.fb[e].clone() : null; } }
  else for (const e of [0, 1]) { A.ht[e] = A.mode === 'enter' && (!ph[e] || f >= ph[e][1]) ? pl.hw1[e].clone() : A.mode === 'enter' ? (f <= ph[e][0] ? null : limbAt(P, 'wrist', e, ph[e], f, rotY(lerpF(P, 'wrist', ph[e][0], e), A.yaw).add(pl.O0), pl.hw1[e], A.yaw)) : limbAt(P, 'wrist', e, ccw(e), f, A.hw[e], pl.hw1[e], A.yaw);
    const s0 = A.fb[e], s1 = pl.fb1[e], q = ccw(2 + e, e);
    A.ft[e] = !s0 && !s1 ? null : !s0 ? (q && f >= q[1] ? s1.clone() : null) : !s1 ? (q && f >= q[0] ? null : s0.clone()) : limbAt(P, 'ball', e, A.mode === 'enter' ? ph[2 + e] : q, f, s0, s1, A.yaw);
    // 떠 있는 동안의 손발 목표만(붙은 자리는 잡을 곳·벽면에서 이미 정했다)
    const W = S.worldAll || S.world, hp = A.mode === 'idle' ? null : ph[e], fp = A.mode === 'idle' ? null : ph[2 + e];
    if (A.ht[e] && hp && f > hp[0] && f < hp[1]) clearOut(W, A, e, A.ht[e], A.n, CC.CLEAR_RH, dt); else if (A.clr) A.clr[e] = 0;
    if (A.ft[e] && fp && f > fp[0] && f < fp[1]) clearOut(W, A, 2 + e, A.ft[e], A.n, CC.CLEAR_RF, dt); else if (A.clr) A.clr[2 + e] = 0; }
  // 손의 상태(그림의 손 모양): 떠 있는 동안 '뻗음', 붙으면 '잡음'
  if (A.mode !== 'idle' && A.mode !== 'exit') for (const e of [0, 1]) { const H = K.hands[e], p0 = ph[e], fr = p0 && f > p0[0] && f < p0[1];
    if (fr) { H.st = 'reach'; H.edge = pl.g1[e].edge; H.goal.copy(pl.hw1[e]); if (A.ht[e]) H.w.copy(A.ht[e]); } else if (!p0 || f >= p0[1]) { H.st = 'hold'; H.edge = pl.g1[e].edge; H.grip.copy(pl.g1[e].p); H.n.copy(pl.g1[e].n); H.goal.copy(pl.hw1[e]); H.w.copy(pl.hw1[e]); } }
  // 몸의 자리 = 동작의 골반 아래(카메라·다른 계산이 읽는다)
  const hips = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O); b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  if (A.mode === 'idle' || f < nF - 1 - 1e-6) return;
  // 동작이 끝남: 새 자리를 확정하고 쉬기로(또는 내려서기면 바닥으로)
  if (A.mode === 'exit') { const end = P.F[nF - 1], mid = rotY(end.ball[0].clone().add(end.ball[1]).multiplyScalar(0.5), A.yaw).add(A.O);
    for (const H of K.hands) { H.st = 'free'; H.edge = null; } b.pos.set(mid.x, A.floorY, mid.z); b.yaw = A.yaw + end.yaw; K.ref.copy(b.pos); api.note(S, 'cc', null, 0, '바닥으로 내려섬(받은 동작)');
    api.exit(S, true, { y: A.floorY, box: null }); return; }
  A.hw = pl.hw1.map(p => p.clone()); A.g = pl.g1.slice(); A.fb = pl.fb1.map(p => p && p.clone()); A.out = out;
  toIdle(S, api, A, 0.12); }

// 꼭대기 올라서기: 두 손이 같은 높이의 모서리를 잡고 있고 그 윗면이 안쪽으로 이어지며 위가 비어 있으면 이미 있는 받은 동작 올라서기(clipact.js actStart)로 넘긴다
function tryTop(S, api, A) { const K = S.climb, g = A.g; if (!g[0] || !g[1]) return false; const W = S.worldAll || S.world, n = A.n, y = g[0].p.y;
  const no = why => { A.topWhy = why; return false; }; if (Math.abs(g[1].p.y - y) > 0.03) return no('두 손의 높이가 다름');
  for (const e of [0, 1]) { for (let d = 0.08; d <= 0.5; d += 0.07) { const q = g[e].p.clone().addScaledVector(n, -d); q.y = y - 0.01; if (!solid(W, q)) return no('윗면이 안쪽으로 이어지지 않음'); for (const hh of [0.15, 0.6, 1.2, 1.7]) { const x = solid(W, q.clone().setY(y + hh)); if (x) return no(`위가 막힘(${x.name || '지형'})`); } } }
  for (const e of [0, 1]) { const H = K.hands[e]; H.grip.copy(g[e].p); H.edge = g[e].edge; H.n.copy(g[e].n); H.st = 'hold'; }
  const hipY = worldPos(S.rig.bones.hips).y, keep = K.act; K.act = null; const why = actStart(S, { box: g[0].edge.box, n, lipY: y, hipY }, api);
  if (why) { K.act = keep; A.topWhy = why; return false; }
  K.act.ccBack = keep; // W를 일찍 떼어 그만두면 이 동작 중심 상태(쉬기)로 돌아온다(clipact.js)
  api.note(S, 'cc', null, 0, '꼭대기 올라서기로 넘김'); return true; }
// 바닥으로 내려서기: 발이 바닥 가까이(NEAR_FLOOR)일 때 아래 입력
function tryExit(S, api, A) { const ff = A.fb.filter(Boolean); if (!ff.length) return false; const low = Math.min(...ff.map(p => p.y)); if (low - A.floorY > CC.NEAR_FLOOR) return false;
  const P = actPrep(S.acts, CC.EXIT); if (!P) return false; const F0 = P.F[0], Fe = P.F[P.c.n - 1];
  const O0 = A.hw[0].clone().add(A.hw[1]).multiplyScalar(0.5).sub(rotY(F0.wrist[0].clone().add(F0.wrist[1]).multiplyScalar(0.5), A.yaw));
  // 동작 틀의 바닥(y 0 — 끝 자세의 발볼이 그 위 4cm)을 실제 바닥에. 끝 자세의 발이 벽·턱에 들면 그만큼 벽에서 뺀다
  const D = V(0, A.floorY - O0.y, 0);
  for (const p of Fe.ball.map(q => rotY(q, A.yaw).add(O0).add(D))) { const x = solid(S.worldAll || S.world, p, 0.05); if (x) { const fr = Math.max(x.min.x * A.n.x, x.max.x * A.n.x) + Math.max(x.min.z * A.n.z, x.max.z * A.n.z); D.addScaledVector(A.n, Math.max(0, fr + 0.06 - p.dot(A.n))); } }
  begin(S, A, 'exit', P, { O0, D, depth0: 0, depth1: 0, out: [0], hw1: A.hw, g1: A.g, fb1: A.fb }, CC.TB); api.note(S, 'cc', null, 0, '내려서기 시작(받은 동작)'); return true; }

// ── p3d-0.18.1 손발 고르기(옵션 ccPick — 사용자 "1번부터 해봐": 지금은 WASD로 옮기는 것뿐이라 고를 것이 없다) ──
//   벽에서: 마우스로 누른 홀드 = 그 손(왼/오른 단추)이 받은 동작으로 옮겨 감 · Shift + 누름 = 그 발 · WASD = 몸의 자리(손발은 그대로, 몸만 — 닿는 범위 안).
//   받은 동작(UTA)에는 손발 하나만 옮기는 벽 동작이 없다(모두 대각선의 손 + 발이 짝으로 — 반 구간씩). 그래서 고른 손발이 떠 있는 구간 하나를 틀고,
//   같은 구간에 동작이 함께 옮기는 짝 손발은 제자리에 고정한다(팔·다리 IK). 몸(골반)은 앞 자리 → 끝 자리를 잇고 동작의 골반 흔들림을 SHAPE만큼 더한다.
//   끝 자리 = 지금 몸 자리에서 네 손발이 닿는 데까지 가장 적게 옮긴 자리(MOVE_MAX 넘게 옮겨야 닿으면 거부하고 "몸을 ○쪽으로 옮기면 닿아요"를 알린다 — 큰 몸 이동은 WASD).
//   값은 모두 실험값: V_BODY = WASD로 몸을 옮기는 빠르기(m/s) · MOVE_MAX = 손발을 고를 때 몸이 저절로 따라가는 한계 · SHAPE = 동작의 골반 흔들림을 얼마나 · R_HAND/R_FOOT = 누른 자리에서 잡을 곳·디딜 곳을 찾는 거리
//   LEAN_IN = 손발이 닿게 하려고 몸을 쉬는 자리보다 벽 쪽으로 붙이는 한계(낮게 잡은 손 위로 몸을 올릴 때 — 쉬는 동작의 어깨는 손목보다 벽에서 20~30cm 뒤라 몸을 올리면 낮은 손이 먼저 닿지 않았다)
//   LEAN_V = WASD로 옮기는 동안 벽 쪽으로 붙이는 양이 바뀌는 빠르기(m/s — 한 걸음에 15cm 바뀌어 골반이 6m/s로 튀었다)
//   CHEST_UP = 가슴이 가장 높은 손보다 이만큼 위로는 안 감 · FOOT_HIP = 발이 골반보다 높아지지 않게(골반 − 발볼 최소) · TOP_T = 위로 더 못 가는데 W를 누르고 있으면 꼭대기 올라서기를 보는 시간 · CMD_T = 옮기는 중에 누른 것을 기다려 주는 시간 · SEG_T/SEG_V = 옮기는 구간의 최소 시간(초) · 손발 평균 빠르기 한계 · SEG_VPEAK = 가장 빠른 토막의 한계(m/s)
export const PK = { V_BODY: 0.45, MOVE_MAX: 0.20, SHAPE: 0.5, R_HAND: 0.15, R_FOOT: 0.20, CHEST_UP: 0.12, FOOT_HIP: 0.05, TOP_T: 0.25, SEG_T: 0.3, SEG_V: 1.5, SEG_VPEAK: 2.5, CMD_T: 0.8, SEP_PICK: 0.10, MATCH_D: 0.09, MATCH_SEP: 0.06, REACH: 0.995, LEAN_IN: 0.15, LEAN_V: 0.4, JX_TOL: 3 * Math.PI / 180, JX_N: 16, JX_STEP: 0.03, JX_IT: 8 };
export const ccPickOn = S => ccOn(S) && !!S.opt.ccPick;
const LIMB = ['왼손', '오른손', '왼발', '오른발'];
const MOVES = [...new Set(Object.values(MV).flat())].flatMap(m => [clipName(m, false), clipName(m, true)]);
// 손발 k가 떠 있는 구간들([fa, fb] — 첫 '0'부터 마지막 '0' 다음 장면까지, 이어진 것마다)
function runs(P, k) { P.ccRuns = P.ccRuns || []; if (P.ccRuns[k]) return P.ccRuns[k]; const s = P.c.eff && P.c.eff[k], n = P.c.n, R = [];
  if (s) { let a = -1; for (let f = 0; f <= n; f++) { const fr = f < n && s[f] === '0'; if (fr && a < 0) a = f; if (!fr && a >= 0) { if (f - a >= 3) R.push([a, Math.min(f, n - 1)]); a = -1; } } }
  return (P.ccRuns[k] = R); }
// 쉬는 동작의 첫 장면: 어깨·고관절(동작 틀)
function idleRef(S) { const P = actPrep(S.acts, CC.IDLE), F = P.F[0]; if (!P.ccHj) P.ccHj = [0, 1].map(e => F.hips.clone().add(rotY(V(e ? -DIM.hipW : DIM.hipW, -DIM.hipDrop, DIM.hipZ || 0), F.yaw))); return { P, F, hj: P.ccHj }; }
const planeOf = (v, n) => v.clone().addScaledVector(n, -v.dot(n));
// 몸 자리 맞추기: 벽 면 안의 자리 Op → 쉬는 동작의 원점 O(앞뒤는 toIdle과 같은 식 — 손 면과 발 면 사이) + 몸통이 지형에 든 만큼 뺌. 네 손발이 닿는 거리에서 넘친 양(ex)과 몸의 위아래 한계 넘침(lim)
// 손발 고르기의 몸통 공: 벽 쪽(n)으로 얼마나 빼야 상자에서 벗어나나 — 공으로 잰다(상자를 r만큼 키운 네모로 재면 상자 끝을 지나는 걸음에 뺀 양이 5cm에서 0으로 끊겨 골반이 튀었다). 벗어나 있으면 0 · OLDCCSPH = 네모로
const sphOut = (p, x, r, n) => { if (globalThis.OLDCCSPH) return inBox(p, x, r) ? Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z) + r - p.dot(n) : 0; if (!inBox(p, x, r)) return 0;
  const d = V(p.x - clamp(p.x, x.min.x, x.max.x), p.y - clamp(p.y, x.min.y, x.max.y), p.z - clamp(p.z, x.min.z, x.max.z)), dl2 = d.lengthSq() - d.dot(n) ** 2; if (dl2 >= r * r) return 0;
  return Math.max(0, Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z) + Math.sqrt(r * r - dl2) - p.dot(n)); };
function bodyFit(S, A, Op, hw, fb) { const { F, hj } = idleRef(S), n = A.n, y = A.yaw, W = S.worldAll || S.world;
  const cw = (rotY(F.wrist[0], y).dot(n) + rotY(F.wrist[1], y).dot(n)) / 2, cb = (rotY(F.ball[0], y).dot(n) + rotY(F.ball[1], y).dot(n)) / 2, hD = (hw[0].dot(n) + hw[1].dot(n)) / 2, ff = fb.filter(Boolean);
  const depth = ff.length ? (1 - CC.HAND_W) * (ff.reduce((s, p) => s + p.dot(n), 0) / ff.length - cb - hD + cw) : 0;
  const lean = clamp(Op.dot(n), -PK.LEAN_IN, 0), O = planeOf(Op, n).addScaledVector(n, hD - cw + depth + lean); let out = 0, why = '';
  for (const [p0, r, nm] of [[F.hips, CC.R_HIP, '골반'], [F.chest, CC.R_CHEST, '가슴'], [F.head, CC.R_HEAD, '머리']]) { const p = rotY(p0, y).add(O);
    for (const x of W.boxes) { if (x.kind === 'floor') continue; const s2 = sphOut(p, x, r, n); if (s2 <= 0) continue; if (s2 <= CC.OUT_MAX) out = Math.max(out, s2); else why = `${nm}이 들어갈 자리가 없음(${x.name || '지형'})`; } }
  O.addScaledVector(n, out);
  const ar = (DIM.upperArm + DIM.foreArm) * PK.REACH, lr = (DIM.thigh + DIM.shin) * PK.REACH, J = [rotY(F.sh[0], y).add(O), rotY(F.sh[1], y).add(O), rotY(hj[0], y).add(O), rotY(hj[1], y).add(O)], T = [hw[0], hw[1], fb[0], fb[1]];
  const ex = T.map((t, k) => (t ? t.distanceTo(J[k]) - (k < 2 ? ar : lr) : -1));
  const hipY = rotY(F.hips, y).add(O).y, chY = rotY(F.chest, y).add(O).y, lim = Math.max(0, chY - (Math.max(hw[0].y, hw[1].y) + PK.CHEST_UP)) - Math.max(0, (ff.length ? Math.max(...ff.map(p => p.y)) + PK.FOOT_HIP : -99) - hipY);
  const jx = jointOn(A) ? [0, 1].map(k => (hw[k] ? armRoom(chestQ(F, y), J[k], hw[k], k ? -1 : 1, W) : -1)) : [-1, -1];
  return { O, out, why, ex, J, T, lim, jx }; }
// 손발 고르기의 관절 범위 3단계(몸 자리): 잡은 손 하나의 팔이 팔꿈치를 어디로 돌려도 남는 넘침(rad — 어깨의 방향 · 위팔 비틀림. 안이면 음수).
//   팔꿈치 방향(그리기의 anatPole)으로는 못 고치는 넘침 = 어깨에서 손으로 가는 방향 자체가 범위 밖(손이 가슴을 가로질러 반대쪽 어깨 높이 등) — 몸의 자리로만 고친다.
//   가슴의 틀 = 쉬는 동작 첫 장면의 가슴(그리기의 가슴은 쉬는 동작을 따라 조금 움직인다 — 어림). OLDCCJOINT = 몸 자리는 닿는 거리만 본다(0.18.1 그대로)
const jointOn = A => A.pick && !globalThis.OLDCCJOINT && !globalThis.OLDCCANAT;
const chestQ = (F, y) => Q().setFromAxisAngle(UP, y).multiply(F.cq);
function armRoom(qC, sh, goal, sx, W = null) { const ax = goal.clone().sub(sh), L = ax.length(); if (L < 1e-6) return -1; ax.normalize();
  const a = Math.abs(ax.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0), p0 = a.addScaledVector(ax, -a.dot(ax)).normalize(), w = ax.clone().cross(p0), s0 = [sh.x, sh.y, sh.z], g0 = [goal.x, goal.y, goal.z], qq = [qC.x, qC.y, qC.z, qC.w];
  let best = Infinity, bestA = Infinity; for (let i = 0; i < PK.JX_N; i++) { const th = 2 * Math.PI * i / PK.JX_N, pl = [p0.x * Math.cos(th) + w.x * Math.sin(th), p0.y * Math.cos(th) + w.y * Math.sin(th), p0.z * Math.cos(th) + w.z * Math.sin(th)];
    const m = midAt(s0, g0, DIM.upperArm, DIM.foreArm, pl).mid, c = armExcess(qq, s0, m, g0, sx); if (c < bestA) bestA = c; if (c < best && !(W && solid(W, V(m[0], m[1], m[2]), 0.04))) best = c; }
  return best < Infinity ? best : bestA; }
// 넘친 팔의 넘침을 줄이는 몸의 옮김(벽 면 안 · 한 번에 JX_STEP까지): 어깨만 옮겨 보는 차분(1cm). ax = 누른 방향이면 그 성분은 뺀다
function jointStep(S, fit, A, ax) { const { F } = idleRef(S), W = S.worldAll || S.world, qC = chestQ(F, A.yaw), r = A.n.clone().negate().cross(UP), mv = V();
  for (const k of [0, 1]) { const e = fit.jx[k]; if (!(e > PK.JX_TOL)) continue; const sx = k ? -1 : 1, g = V();
    for (const u of [r, UP]) { const h = 0.01, d = armRoom(qC, fit.J[k].clone().addScaledVector(u, h), fit.T[k], sx, W) - armRoom(qC, fit.J[k].clone().addScaledVector(u, -h), fit.T[k], sx, W); g.addScaledVector(u, d / (2 * h)); }
    if (ax) g.addScaledVector(ax, -g.dot(ax)); const g2 = g.lengthSq(); if (g2 < 1e-6) continue; mv.addScaledVector(g, -(e - PK.JX_TOL * 0.5) / g2); }
  if (mv.length() > PK.JX_STEP) mv.setLength(PK.JX_STEP); return mv; }
// 닿게 하는 가장 적은 옮김(벽 면 안): 넘친 손발 쪽으로 넘친 만큼씩 되풀이
//   Op = 벽 면 안의 자리 + 벽 쪽으로 붙인 양(n 성분 — 0 ~ −LEAN_IN). leanOnly = 붙이는 양만 바꾼다(WASD로 옮길 때 — 누른 쪽과 다른 쪽으로 미끄러지지 않게)
//   ax = 누른 방향(WASD): 그 방향의 옮김은 두고 나머지 방향(옆·앞뒤)으로만 비킨다 — 막히면 그만두지 않고 닿는 쪽으로 미끄러져 간다(사용자 원칙 2026-11-28 "막혀서 못 간다로 끝내지 않는다")
function project(S, A, Op0, hw, fb, leanOnly = false, ax = null, jt = null) { const n = A.n; let Op = planeOf(Op0, n).addScaledVector(n, clamp(Op0.dot(n), -PK.LEAN_IN, 0)), fit = bodyFit(S, A, Op, hw, fb);
  for (let it = 0; it < 24; it++) { const mv = V(); let bad = false;
    fit.ex.forEach((e, k) => { if (e > 1e-4) { bad = true; mv.add(fit.T[k].clone().sub(fit.J[k]).normalize().multiplyScalar(e)); } });
    if (Math.abs(fit.lim) > 1e-4) { bad = true; mv.y -= fit.lim; }
    if (!bad) break; if (ax) mv.addScaledVector(ax, -mv.dot(ax)); else if (leanOnly) { const dn = mv.dot(n); mv.copy(n).multiplyScalar(dn); } Op.add(mv.multiplyScalar(0.8)); Op.addScaledVector(n, clamp(Op.dot(n), -PK.LEAN_IN, 0) - Op.dot(n)); fit = bodyFit(S, A, Op, hw, fb); }
  const ok = !fit.why && fit.ex.every(e => e <= 2e-3) && Math.abs(fit.lim) <= 2e-3; let res = { Op, fit, ok };
  // 관절(jt — 쉬기·옮기기의 끝 자리): 닿는 자리를 찾은 뒤, 잡은 팔이 범위를 넘으면 넘침이 줄어드는 쪽으로 몸을 옮기며 다시 닿게 맞춘다 — 닿음이 깨지거나 넘침이 줄지 않으면 그만둔다.
  //   base·cap = 옮김의 기준 자리와 한계(닿는 자리가 cap 안이었으면 관절 때문에 cap을 넘지 않는다 — 관절이 새 "못 옮김"을 만들지 않게)
  if (jt && ok && jointOn(A)) for (let it = 0; it < PK.JX_IT; it++) { const m0 = Math.max(...res.fit.jx); if (!(m0 > PK.JX_TOL)) break; const d = jointStep(S, res.fit, A, ax); if (d.lengthSq() < 1e-8) break;
    const c = project(S, A, res.Op.clone().add(d), hw, fb, false, ax); if (!c.ok || Math.max(...c.fit.jx) >= m0 - 1e-4) break;
    if (jt.base && planeOf(c.Op.clone().sub(jt.base), n).length() > jt.cap && planeOf(res.Op.clone().sub(jt.base), n).length() <= jt.cap) break; res = c; }
  if (globalThis.CCJXDBG && jt) console.log(`  [관절 자리] jx ${fit.jx.map(v => (v * 180 / Math.PI).toFixed(1))} → ${res.fit.jx.map(v => (v * 180 / Math.PI).toFixed(1))} 옮김 ${planeOf(res.Op.clone().sub(Op), n).length().toFixed(3)}`);
  return res; }
const dirWord = (A, v) => { const r = A.n.clone().negate().cross(UP), x = v.dot(r), y = v.y; return Math.abs(y) >= Math.abs(x) ? (y > 0 ? '위로' : '아래로') : (x > 0 ? '오른쪽으로' : '왼쪽으로'); };
function pickIdle(S, api, A, tb) { const R = idleRef(S); let Op = A.Ob; if (!Op) Op = A.hw[0].clone().add(A.hw[1]).multiplyScalar(0.5).sub(rotY(R.F.wrist[0].clone().add(R.F.wrist[1]).multiplyScalar(0.5), A.yaw));
  const pj = project(S, A, Op, A.hw, A.fb, false, null, {}); A.Ob = pj.Op; A.fit = pj.fit; begin(S, A, 'idle', R.P, { O0: pj.fit.O, D: V(), depth0: 0, depth1: 0, out: [0], hw1: A.hw, g1: A.g, fb1: A.fb }, tb); setHands(S, A); }
// 발이 디딜 자리(누른 자리에서 벽 쪽으로 가장 가까운 면) + 그 상자
function footAt(S, p, n, floorY) { const W = S.worldAll || S.world, q = p.clone(); q.y = Math.max(q.y, floorY + 0.05); const h = rayBoxes(W, q.clone().addScaledVector(n, 0.45), n.clone().negate(), 0.45 + CC.WALL_D);
  if (!h || h.n.dot(n) < 0.5) return null; return { p: q.addScaledVector(n, 0.45 - h.t + CC.FOOT_OFF), box: h.box }; }
// 같은 홀드 맞잡기(p3d-0.18.4 — 사용자 플레이 0.18.3: 아치 받침(폭 21.6cm)에 오른손을 둔 채 왼손을 누르면 두 손목 자리가 10cm 안이라 58번 "다른 손과 너무 붙음"이었다):
//   다른 손이 잡은 모서리와 같은 모서리를 눌러 두 손목이 SEP_PICK 안이 되면(누른 자리가 떨어져 있으면 전처럼 누른 자리) 그 손 옆에 MATCH_D 떨어뜨려 나란히 둔다 — 왼손은 왼쪽 · 오른손은 오른쪽(벽을 보고). 그쪽에 자리가 없으면 누른 쪽 · 둘 다 없으면 "두 손이 들어갈 자리가 없음".
//   MATCH_D = 두 손 잡는 자리의 사이(손바닥 폭쯤 · 실험값) · MATCH_SEP = 그때 두 손목의 최소 사이. OLDCCMATCH = 전처럼(10cm 안이면 거부)
const sameEdge = (a, b) => !!(a && b && (a === b || (a.box === b.box && a.a.distanceTo(b.a) < 1e-4 && a.b.distanceTo(b.b) < 1e-4)));
const matchOn = (A, g, e) => !globalThis.OLDCCMATCH && A.g[1 - e] && sameEdge(g.edge, A.g[1 - e].edge);
function matchGrip(S, api, A, g, e, T) { const E = g.edge, ab = E.b.clone().sub(E.a), len = ab.length(), u = ab.clone().divideScalar(len), o = A.g[1 - e].p, to0 = o.clone().sub(E.a).dot(u), mg = Math.min(0.06, len / 2);
  const r = A.n.clone().negate().cross(UP), want = (e ? 1 : -1) * Math.sign(u.dot(r) || 1), tc = T.clone().sub(E.a).dot(u) >= to0 ? 1 : -1;
  for (const sd of want === tc ? [want] : [want, tc]) { const t = to0 + sd * PK.MATCH_D; if (t < mg - 1e-6 || t > len - mg + 1e-6) continue; const p = E.a.clone().addScaledVector(u, t), g2 = { ...g, p }; return { to: api.anchorAt(S, e, g2), g: g2 }; }
  return { why: '두 손이 들어갈 자리가 없음' }; }
// 고른 손발 하나를 옮기는 계획. 돌려주는 값 { seg, P, ... } 또는 { why }
function pickPlan(S, api, A, k, T) { const n = A.n, hw1 = A.hw.map(p => p.clone()), g1 = A.g.slice(), fb1 = A.fb.map(p => p && p.clone()), e = k % 2; let to;
  if (k < 2) { const g = gripNear(S, api, T, n, PK.R_HAND); if (!g) return { why: '잡을 곳 없음' }; to = api.anchorAt(S, e, g);
    const m = matchOn(A, g, e) && to.distanceTo(A.hw[1 - e]) < PK.SEP_PICK ? matchGrip(S, api, A, g, e, T) : null; if (m && m.why) return m; let sep = PK.SEP_PICK; if (m) { to = m.to; g1[e] = m.g; sep = PK.MATCH_SEP; } else g1[e] = g;
    if (to.distanceTo(A.hw[e]) < 0.03) return { why: '이미 잡고 있음' }; if (to.distanceTo(A.hw[1 - e]) < sep) return { why: '다른 손과 너무 붙음' }; hw1[e] = to; }
  else { const f = footAt(S, T, n, A.floorY); if (!f) return { why: '디딜 곳 없음' }; to = f.p;
    // 발볼 공이 지형에 들면(튀어나온 판 바로 밑 · 턱 윗면에 걸침) 6cm 안에서 가까운 쪽부터 위·아래로 틈을 찾는다 — 그 자리에 두면 끝 걸음에 빼던 발이 10cm 튀었다. OLDCCFOOTGAP = 전처럼
    if (!globalThis.OLDCCFOOTGAP && solid(S.worldAll || S.world, to, CC.CLEAR_RF)) { let ok = false; for (let i = 1; i <= 12 && !ok; i++) { const dy = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.01, f2 = footAt(S, T.clone().setY(to.y + dy), n, A.floorY); if (f2 && !solid(S.worldAll || S.world, f2.p, CC.CLEAR_RF)) { to = f2.p; ok = true; } } if (!ok) return { why: '발 넣을 틈이 없음' }; }
    // 손이 잡고 있는 홀드의 발 면은 막는다(사용자 결정 ⑤ — 손을 놓은 뒤엔 쓸 수 있다)
    if (A.g.some(g => g && g.edge && g.edge.box === f.box)) return { why: '손이 잡고 있는 홀드' };
    const o = A.fb[1 - e]; if (o && to.distanceTo(o) < 0.08) return { why: '다른 발과 너무 붙음' }; if (A.fb[e] && to.distanceTo(A.fb[e]) < 0.03) return { why: '이미 디디고 있음' }; fb1[e] = to; }
  const pj = project(S, A, A.Ob, hw1, fb1, false, null, { base: A.Ob, cap: PK.MOVE_MAX }); if (globalThis.CCDBG && !pj.ok) console.log(`  [못 닿음] ${LIMB[k]} ex ${pj.fit.ex.map(v => v.toFixed(3))} lim ${pj.fit.lim.toFixed(3)} ${pj.fit.why} out ${pj.fit.out.toFixed(3)} J ${pj.fit.J.map(p => p.toArray().map(v => v.toFixed(2)).join(",")).join(" ")} T ${pj.fit.T.map(p => p ? p.toArray().map(v => v.toFixed(2)).join(",") : "-").join(" ")}`); if (!pj.ok) { if (pj.fit.why) return { why: pj.fit.why };
    // 무엇이 막는지: 다 펴진(넘침 −2cm 안) 다른 손발 · 몸 높이 한계(임시 문구)
    const taut = [0, 1, 2, 3].filter(i => i !== k && pj.fit.T[i] && pj.fit.ex[i] > -0.02), ft = taut.filter(i => i >= 2).length, hd = taut.filter(i => i < 2).length;
    const by = ft ? (ft === 2 ? '두 발이 낮아요' : `${LIMB[taut.find(i => i >= 2)]}이 다 펴졌어요`) : hd ? `${LIMB[taut[0]]}이 다 펴졌어요` : Math.abs(pj.fit.lim) > 2e-3 ? '몸을 더 올릴 수 없어요' : '';
    return { why: `${LIMB[k]}이 닿지 않음${by ? ' — ' + by : '(몸을 옮겨도)'}`, taut }; }
  const mv = planeOf(pj.Op.clone().sub(A.Ob), n); if (mv.length() > PK.MOVE_MAX) return { why: `몸을 ${dirWord(A, mv)} 옮기면 닿아요(${(mv.length() * 100).toFixed(0)}cm)`, hint: mv };
  // 받은 동작의 구간: 그 손발이 떠 있는 구간 가운데 동작 속 옮김이 바라는 옮김과 가장 가까운 것
  const key = k < 2 ? 'wrist' : 'ball', from = k < 2 ? A.hw[e] : A.fb[e], d = from ? to.clone().sub(from) : V(); let best = null;
  for (const nm of MOVES) { const P = actPrep(S.acts, nm); if (!P) continue; for (const [fa, fb] of runs(P, k)) { const dC = rotY(P.F[fb][key][e].clone().sub(P.F[fa][key][e]), A.yaw), c = dC.distanceTo(d); if (!best || c < best.c) best = { P, nm, fa, fb, c }; } }
  if (!best) return { why: '동작 없음' };
  // 몸(골반)의 길: 지금 골반 → 끝 자리의 쉬는 골반, 동작의 골반 흔들림을 더해서 · 지나갈 몸통이 지형에 들면 그만큼 뺀다
  // 시작 골반 = 지난 걸음의 몸 자리(b.pos는 늘 그 걸음의 골반 − hipY). 옮김이 끝난 바로 다음 걸음에 기다리던 클릭이 나가면 쉬기 걸음이 한 번도 돌지 않아 A.O가 앞 동작의 원점이었다 —
  //   "쉬기 동작의 골반 + 앞 동작의 원점"에서 출발해 몸이 한 걸음 16 ~ 61cm 튀고 0.3초 동안 돌아왔다(사용자 기록 p3d-0.18.2 90초에 8번). OLDCCHS = 전처럼
  const b0 = S.body.pos, R = idleRef(S), Hs = globalThis.OLDCCHS ? rotY(lerpF(A.P, 'hips', A.f), A.yaw).add(A.O) : V(b0.x, b0.y + DIM.hipY, b0.z), He = rotY(R.F.hips, A.yaw).add(pj.fit.O), P = best.P, W = S.worldAll || S.world, out = [];
  for (let f = best.fa; f <= best.fb; f++) { const O = segO(A, P, best.fa, best.fb, f, Hs, He), Fr = P.F[f]; let o = 0;
    for (const [p0, r, nm] of [[Fr.hips, CC.R_HIP, '골반'], [Fr.chest, CC.R_CHEST, '가슴'], [Fr.head, CC.R_HEAD, '머리']]) { const p = rotY(p0, A.yaw).add(O);
      for (const x of W.boxes) { if (x.kind === 'floor') continue; const s2 = sphOut(p, x, r, n); if (s2 <= 0) continue; if (s2 <= CC.OUT_MAX) o = Math.max(o, s2); else return { why: `${nm}이 지나갈 자리가 없음(${x.name || '지형'})` }; } }
    out.push(o); }
  // 틀 빠르기: 동작 구간이 짧고 옮김이 크면(0.2초에 37cm — 발 4.8m/s) 늦춘다. 구간 ≥ SEG_T · 손발 평균 ≤ SEG_V(실험값). OLDCCRATE = 동작 빠르기 그대로
  const segT = (best.fb - best.fa) / P.c.fps, needT = Math.max(PK.SEG_T, d.length() / PK.SEG_V), rate0 = Math.min(1, segT / needT);
  // 동작 속 손발이 앞쪽에 몰려 움직이면(0.1초에 32cm) 평균만으로는 부족 — 길을 12토막으로 재어 가장 빠른 토막도 SEG_VPEAK 아래로
  let pk = 0; { const S1 = k < 2 ? hw1[e] : fb1[e]; if (from) { let q0 = limbAt(best.P, key, e, [best.fa, best.fb], best.fa, from, S1, A.yaw); for (let i = 1; i <= 12; i++) { const ff = best.fa + (best.fb - best.fa) * i / 12, q = limbAt(best.P, key, e, [best.fa, best.fb], ff, from, S1, A.yaw); pk = Math.max(pk, q.distanceTo(q0) / ((best.fb - best.fa) / 12 / P.c.fps)); q0 = q; } } }
  const rate = globalThis.OLDCCRATE ? 1 : Math.min(rate0, pk > PK.SEG_VPEAK ? PK.SEG_VPEAK / pk : 1);
  // 몸통 빼기는 장면마다 따로 재서 한 장면에 17cm가 0이 되기도 했다(골반 한 걸음 20m/s) — 앞뒤로 CLEAR_V 기울기를 넘지 않게 넓힌다. 끝에 남은 양은 쉬는 자세로 섞이며 거둔다. OLDCCOUTENV = 전처럼
  // 옮기는 손발의 길이 튀어나온 판을 지날 때 걸음마다 빼면 늦다(발끝이 띠에 6.8cm) — 길을 장면마다 재어 앞뒤로 CLEAR_V 기울기로 넓힌 양을 미리 뺀다. OLDCCCLRPLAN = 전처럼
  let cpl = null; if (!globalThis.OLDCCCLRPLAN && from) { const S1 = k < 2 ? hw1[e] : fb1[e], r = k < 2 ? CC.CLEAR_RH : CC.CLEAR_RF, sl = CC.CLEAR_V / (P.c.fps * rate), c0 = [];
    for (let f = best.fa; f <= best.fb; f++) c0.push(Math.min(CC.CLEAR_MAX, clearNeed(W, limbAt(best.P, key, e, [best.fa, best.fb], f, from, S1, A.yaw), n, r)));
    cpl = c0.map((_, i) => Math.min(i * sl, (c0.length - 1 - i) * sl, Math.max(...c0.map((c, j) => c - Math.abs(i - j) * sl)))); }
  if (!globalThis.OLDCCOUTENV) { const sl = CC.CLEAR_V / (P.c.fps * rate), o0 = out.slice(); for (let i = 0; i < out.length; i++) for (let j = 0; j < o0.length; j++) out[i] = Math.max(out[i], o0[j] - Math.abs(i - j) * sl); }
  return { rate, cpl, seg: [best.fa, best.fb], k, P, name: best.nm, Hs, He, Oend: pj.Op, Ofit: pj.fit.O, out, hw1, g1, fb1, mv, cost: best.c, D: V(), O0: A.O.clone(), depth0: 0, depth1: 0 }; }
// 구간의 장면 f에서 동작의 원점: 골반이 Hs → He를 잇고 동작의 골반 흔들림(앞뒤 끝을 잇는 선에서 벗어난 만큼)을 SHAPE만큼
function segO(A, P, fa, fb, f, Hs, He) { const u = sm((f - fa) / Math.max(1e-6, fb - fa)), h = g => rotY(lerpF(P, 'hips', g), A.yaw), hf = h(f), chord = h(fa).lerp(h(fb), u);
  return Hs.clone().lerp(He, u).addScaledVector(hf.clone().sub(chord), PK.SHAPE).sub(hf); }
// 옮기는 걸음: 고른 손발만 떠 있는 구간에 옮기고 나머지는 고정
function segStep(S, dt, api, A) { const K = S.climb, b = S.body, pl = A.plan, P = A.P, [fa, fb] = pl.seg, fps = P.c.fps, W = S.worldAll || S.world;
  const f = Math.min(fa + A.t * fps * (pl.rate || 1), fb); A.f = f; const oi = Math.min(pl.out.length - 1, f - fa), out = globalThis.OLDCCOUTENV ? pl.out[Math.round(oi)] || 0 : (pl.out[Math.floor(oi)] || 0) + ((pl.out[Math.ceil(oi)] || 0) - (pl.out[Math.floor(oi)] || 0)) * (oi - Math.floor(oi));
  A.O = segO(A, P, fa, fb, f, pl.Hs, pl.He).addScaledVector(A.n, out);
  const k = pl.k, e = k % 2, fr = f > fa && f < fb;
  for (const i of [0, 1]) { A.ht[i] = k === i ? limbAt(P, 'wrist', i, [fa, fb], f, A.hw[i], pl.hw1[i], A.yaw) : A.hw[i].clone(); A.ft[i] = k === 2 + i ? (A.fb[i] ? limbAt(P, 'ball', i, [fa, fb], f, A.fb[i], pl.fb1[i], A.yaw) : (f >= fb ? pl.fb1[i].clone() : null)) : (A.fb[i] ? A.fb[i].clone() : null); }
  if (fr && pl.cpl) { A.clr = A.clr || [0, 0, 0, 0]; const ci = Math.min(pl.cpl.length - 1, f - fa), i0 = Math.floor(ci), c = pl.cpl[i0] + ((pl.cpl[Math.ceil(ci)] || 0) - pl.cpl[i0]) * (ci - i0); A.clr[k] = Math.max(A.clr[k], c); }
  if (k < 2) { if (fr) clearOut(W, A, k, A.ht[k], A.n, CC.CLEAR_RH, dt); else if (A.clr) A.clr[k] = 0; } else if (A.ft[e]) { if (fr) clearOut(W, A, k, A.ft[e], A.n, CC.CLEAR_RF, dt); else if (A.clr) A.clr[k] = 0; }
  // 끝 장면까지 빼던 양을 0으로 거둔다(남은 시간 × CLEAR_V까지만) — 끝 걸음에 고정 자리로 튀지 않게. OLDCCFOOTGAP = 전처럼
  if (fr && A.clr && !globalThis.OLDCCFOOTGAP) { const cap = (fb - f) / fps * CC.CLEAR_V, x = A.clr[k]; if (x > cap) { (k < 2 ? A.ht[k] : A.ft[e]).addScaledVector(A.n, cap - x); A.clr[k] = cap; } }
  if (k < 2) { const H = K.hands[k]; if (fr) { H.st = 'reach'; H.edge = pl.g1[k].edge; H.goal.copy(pl.hw1[k]); H.w.copy(A.ht[k]); } else if (f >= fb) { H.st = 'hold'; H.edge = pl.g1[k].edge; H.grip.copy(pl.g1[k].p); H.n.copy(pl.g1[k].n); H.goal.copy(pl.hw1[k]); H.w.copy(pl.hw1[k]); } }
  const hips = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O); b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  if (f < fb - 1e-6) return;
  A.hw = pl.hw1.map(p => p.clone()); A.g = pl.g1.slice(); A.fb = pl.fb1.map(p => p && p.clone()); A.Ob = pl.Oend.clone(); if (A.clr) A.clr.fill(0);
  api.note(S, 'cc', null, 0, `${LIMB[k]} 옮김 끝`); toIdle(S, api, A, CC.TB); }
// 쉬는 동안: 누른 손발 → 옮기기 · WASD → 몸의 자리. 꼭대기·내려서기로 넘기면 true
function pickTick(S, inp, dt, api, A) { const K = S.climb;
  if (A.cmd && K.tick - A.cmd.t > PK.CMD_T * 120) A.cmd = null;
  if (A.mode !== 'idle') return false;
  if (A.cmd && !inp.auto) { const c = A.cmd; A.cmd = null; const pl = pickPlan(S, api, A, c.k, c.p);
    if (pl.why) { K.ccWhy = pl.why; api.note(S, 'cc', null, 0, `${LIMB[c.k]} 못 옮김: ${pl.why}`, pl.hint ? { hint: pl.hint.toArray().map(v => +v.toFixed(3)) } : undefined); }
    else { begin(S, A, 'move', pl.P, pl, CC.TB); A.t = 0; api.note(S, 'cc', null, 0, `${LIMB[c.k]} 옮김`, { clip: `${pl.name} [${pl.seg}]`, d: +pl.cost.toFixed(3), D: pl.mv.toArray().map(v => +v.toFixed(3)) }); K.ccWhy = null; return false; } }
  // WASD: 몸만 옮긴다(손발 그대로) — 닿는 범위·위아래 한계 안에서. 축마다 따로 보아 막힌 쪽만 멈춘다
  const cx = (inp.cx || 0) * (inp.cxSign || 1), cy = inp.cy || 0; if (inp.auto || (!cx && !cy)) { A.blockT = 0; return false; }
  const r = A.n.clone().negate().cross(UP), step = PK.V_BODY * dt; let moved = false, upBlocked = false, dnBlocked = false;
  for (const [ax, s] of [[r, cx], [UP, cy]]) { if (!s) continue; const prev = A.fit || bodyFit(S, A, A.Ob, A.hw, A.fb), P0 = A.Ob.clone().addScaledVector(ax, Math.sign(s) * step);
    const bad = f2 => f2.ex.some((e2, i) => e2 > 1e-3 && e2 > prev.ex[i] - 1e-6) || f2.jx.some((e2, i) => e2 > PK.JX_TOL && e2 > prev.jx[i] + 1e-4) || (Math.abs(f2.lim) > 1e-3 && Math.abs(f2.lim) >= Math.abs(prev.lim) - 1e-6) || (f2.why && !prev.why);
    let pj = project(S, A, P0, A.hw, A.fb, true); if (bad(pj.fit) && !globalThis.OLDCCSLIDE) { const p2 = project(S, A, P0, A.hw, A.fb, true, ax); if (planeOf(p2.Op.clone().sub(P0), A.n).length() <= step * 1.5) pj = p2; }
    const Op = pj.Op, l0 = clamp(A.Ob.dot(A.n), -PK.LEAN_IN, 0), dl = Op.dot(A.n) - l0, lv = PK.LEAN_V * dt; if (Math.abs(dl) > lv) Op.addScaledVector(A.n, Math.sign(dl) * lv - dl);
    const fit = Math.abs(dl) > lv ? bodyFit(S, A, Op, A.hw, A.fb) : pj.fit, worse = bad(fit);
    if (worse) { if (globalThis.CCDBG) console.log(`  [몸 막힘] ${ax === UP ? (s > 0 ? "위" : "아래") : "옆"} ex ${fit.ex.map(v => v.toFixed(3))} lim ${fit.lim.toFixed(3)} ${fit.why} lean ${Op.dot(A.n).toFixed(3)} J ${fit.J.map(p => p.toArray().map(v => v.toFixed(2)).join(",")).join(" ")} T ${fit.T.map(p => p ? p.toArray().map(v => v.toFixed(2)).join(",") : "-").join(" ")}`); if (ax === UP) { if (s > 0) upBlocked = true; else dnBlocked = true; } continue; }
    A.Ob = Op; A.fit = fit; moved = true; }
  if (moved) { const pl = A.plan; pl.O0 = A.fit.O.clone(); }
  A.blockT = (upBlocked || dnBlocked) && !moved ? (A.blockT || 0) + dt : 0;
  if (A.blockT >= PK.TOP_T) { A.blockT = 0; if (upBlocked) { A.topWhy = null; if (tryTop(S, api, A)) return true; const why = `위로 더 못 감${A.topWhy ? ' · 올라서기: ' + A.topWhy : ''}`; if (K.ccWhy !== why) { K.ccWhy = why; api.note(S, 'cc', null, 0, why); } }
    else if (dnBlocked && tryExit(S, api, A)) return true; }
  return false; }
// 명령(climb.js command): 손·발을 누른 자리 — 쉬는 동안 바로, 옮기는 중이면 CMD_T 기다려 준다(새로 누른 것이 앞 것을 바꾼다)
export function ccCommand(S, c) { const K = S.climb, A = K.act; if (!A || A.kind !== 'cc' || !A.pick || !c.p || (c.type !== 'hand' && c.type !== 'foot')) return false; if (c.p[1] < -50) return true;
  A.cmd = { k: (c.type === 'foot' ? 2 : 0) + c.i, p: V(...c.p), t: K.tick }; return true; }

// ── 그리기 ──
// 손발 고르기의 관절 범위(2단계 · 2026-12-06 사용자 "관절 동작이 가동 범위를 넘어서지 않게"): 붙은·옮기는 팔다리의 팔꿈치·무릎이 굽는 쪽을 anat.js 범위 안으로 돌린다(물리 등반의 clampElbow·clampKnee와 같은 잣대).
//   지형 겹침(단단한 조건)이 관절 범위(부드러운 조건)보다 먼저 — 지형에 든 자리는 큰 값을 매긴다. 축을 따라 가까운 쪽부터 찾으므로(fitPole) 이어진 자리를 고른다.
//   몸·손발 자리는 그대로(굽는 쪽만) — 끝 자리 자체가 범위 밖이면 가장 덜 넘는 쪽에 머문다. 관절 검사 test/joint_mon.mjs: 팔꿈치 방향 넘침 쉬기 82%·옮기기 93%였다. OLDCCANAT = 전처럼
const arr = v => [v.x, v.y, v.z], qa = q => [q.x, q.y, q.z, q.w];
//   이어짐: 앞 걸음에 고른 굽는 쪽(st)이 범위 안이면 그 쪽과 이어진 범위 안에서만 동작의 굽는 쪽으로 천천히(ANAT_SLOW) 돌고, 범위 밖·지형 속이면 가장 가까운 범위 안으로 빨리(ANAT_FAST) 나온다.
//   가까운 쪽부터 찾기만 하면 범위가 좁아질 때 반대쪽 답으로 건너뛰어 팔꿈치가 한 걸음 37cm 튀었고, 한 빠르기로만 돌면 무릎이 창턱에 5cm 들었다(값은 실험값)
const ANAT_N = 72, ANAT_SLOW = 4 * Math.PI / 180, ANAT_FAST = 10 * Math.PI / 180;
// 팔꿈치가 바라는 쪽(ccPose): 손 높이 − 어깨 높이가 ELB_LO 아래면 아래쪽으로 다, ELB_HI 위면 받은 동작 그대로 · 아래쪽 = 아래 + ELB_BACK(벽에서 멀어지는 쪽) + ELB_OUT(바깥)
const ELB_LO = 0.20, ELB_HI = 0.45, ELB_BACK = 0.35, ELB_OUT = 0.35;
function anatPole(st, key, root, goal, l1, l2, pole, q, sx, arm, inT) { const r = arr(root), g = arr(goal), qq = qa(q), ax = goal.clone().sub(root); if (ax.lengthSq() < 1e-8) return null; ax.normalize();
  const flat = v => { const p = v.clone().addScaledVector(ax, -v.dot(ax)); return p.lengthSq() < 1e-8 ? null : p.normalize(); }, pc = flat(pole); if (!pc) return null;
  const prev = st && st[key] ? flat(st[key]) : null, p0 = prev || pc, w = ax.clone().cross(p0), at = th => p0.clone().multiplyScalar(Math.cos(th)).addScaledVector(w, Math.sin(th)), wrap = th => Math.atan2(Math.sin(th), Math.cos(th));
  const cost = th => { const m = midAt(r, g, l1, l2, arr(at(th))).mid; return inT && inT(V(m[0], m[1], m[2])) ? 1 : arm ? armExcess(qq, r, m, g, sx) : kneeExcess(qq, r, m, g, sx); };
  const tc = wrap(Math.atan2(pc.dot(w), pc.dot(p0))), dA = 2 * Math.PI / ANAT_N; let th, fast = false;
  if (cost(0) <= 0) { // 범위 안: 0과 이어진 범위 안 호 [lo, hi]에서 동작 쪽(tc)에 가장 가까운 곳
    let lo = 0, hi = 0; while (hi < Math.PI && cost(hi + dA) <= 0) hi += dA; while (lo > -Math.PI && cost(lo - dA) <= 0) lo -= dA;
    th = hi - lo >= 2 * Math.PI - 2 * dA ? tc : clamp(tc, lo, hi); }
  else { fast = true; let best = null, bc = null; for (let i = 1; i <= ANAT_N / 2; i++) for (const sg of [1, -1]) { const t2 = sg * i * dA, c = cost(t2); if (c <= 0) { if (best === null) best = t2; } else if (!bc || c < bc.c) bc = { t: t2, c }; } th = best !== null ? best : bc ? bc.t : 0; }
  if (prev) th = clamp(th, -(fast ? ANAT_FAST : ANAT_SLOW), fast ? ANAT_FAST : ANAT_SLOW);
  const out = at(th); if (st) st[key] = out.clone(); return out; }
export function ccPose(S, rig = S.rig) { const K = S.climb, A = K.act, P = A.P, B = rig.bones, t = A.mode === 'idle' ? (A.f / P.c.fps) : A.f / P.c.fps;
  poseRaw(rig, S.acts.bones, P.c, t, A.O, A.yaw);
  if (A.w < 1) { const w = sm(A.w), tq = Q(), hw = A.hipW0.clone().lerp(worldPos(B.hips), w); rig.list.forEach((x, i) => x.quaternion.copy(tq.copy(A.q0[i]).slerp(x.quaternion, w))); B.hips.position.set(hw.x - rig.root.position.x, hw.y, hw.z - rig.root.position.z); }
  rig.root.updateMatrixWorld(true);
  const reach = (DIM.upperArm + DIM.foreArm) * 0.998, legR = (DIM.thigh + DIM.shin) * 0.998;
  // 손발 고르기(p3d-0.18.1): 붙은 손발은 섞는 동안에도 제자리(앞 자세 → 새 동작으로 섞을 때 동작 속 손목 자리로 끌려갔다가 돌아와 손이 한 걸음 28m/s로 튀었다)
  const wPin = A.pick && A.mode !== 'enter' ? 1 : sm(A.w);
  // 손발 고르기: 무릎·팔꿈치가 지형(바닥 밖)에 들면 뿌리–끝 축을 따라 돌려 뺀다(clipact.js clearPole — 꼭대기 올라서기와 같은 길). 높이 디딘 발의 무릎이 창턱에 9.5cm · 1,242걸음 들었다. 상태(A.pS)는 게임의 몸을 그릴 때만 고친다. OLDCCPOLE = 전처럼
  const W = S.worldAll || S.world, pin = A.pick && rig === S.rig && !globalThis.OLDCCPOLE, inT = p => !!solid(W, p, 0.04); if (pin) A.pS = A.pS || {};
  // 붙은 손발의 방향은 놓인 때 그대로(OLDCCORI = 동작 방향): 동작이 바뀌어 섞일 때 발 방향이 돌면 발끝은 제자리인데 발목이 발끝을 돌아 벽 속(14.6cm)으로 지나가며 한 걸음 10.9m/s로 움직였다. 옮기는 손발·붙는 동안은 동작 방향
  const ori = A.pick && rig === S.rig && !globalThis.OLDCCORI, mv = k => A.mode === 'enter' || (A.mode === 'move' && A.plan && A.plan.seg && A.plan.k === k); if (ori) A.ori = A.ori || [];
  const anat = A.pick && !globalThis.OLDCCANAT, aSt = anat && rig === S.rig ? (A.aP = A.aP || {}) : null;
  const keepQ = (k, q) => { if (!ori) return null; if (mv(k) || !A.ori[k]) { A.ori[k] = q.clone(); return null; } const r = A.ori[k].clone().multiply(q.clone().invert()); q.copy(A.ori[k]); return r; };
  for (const e of [0, 1]) { const tg = A.ht[e]; if (!tg) continue; const s = e ? 'R' : 'L', Hb = B[`hand.${s}`], sh = worldPos(B[`upperArm.${s}`]), el = worldPos(B[`foreArm.${s}`]), wr = worldPos(Hb), hq = Hb.getWorldQuaternion(Q()); keepQ(e, hq);
    const goal = wr.clone().lerp(tg, wPin), dv = goal.clone().sub(sh); if (dv.length() > reach) goal.copy(sh).addScaledVector(dv, reach / dv.length());
    let pole = el.sub(sh).normalize(); if (pin) { const cp = clearPole(A.pS, 'a' + s, K.tick, sh, goal, DIM.upperArm, DIM.foreArm, pole, inT); if (cp) pole = cp; }
    // 팔꿈치가 바라는 쪽(p3d-0.18.3): 손이 어깨 위 ELB_HI보다 낮으면 받은 동작의 팔꿈치 쪽(손을 머리 위로 건 매달림 — 옆·위) 대신 아래 + 조금 뒤 + 조금 바깥으로(락오프 · 누르기).
    //   손이 어깨 높이인데 팔꿈치가 어깨보다 20 ~ 26cm 위였다(사용자 기록 p3d-0.18.2 — "손이 머리 뒤" · 닭 날개). 범위·지형 검사는 그대로 거친다. 값은 실험값. OLDCCELB = 전처럼
    if (anat && !globalThis.OLDCCELB) { const dh = goal.y - sh.y, w = 1 - sm(clamp((dh - ELB_LO) / (ELB_HI - ELB_LO), 0, 1)); if (w > 0) { const out = A.n.clone().negate().cross(UP).multiplyScalar(e ? 1 : -1), pref = V(0, -1, 0).addScaledVector(A.n, ELB_BACK).addScaledVector(out, ELB_OUT).normalize(); pole = pole.clone().multiplyScalar(1 - w).addScaledVector(pref, w); if (pole.lengthSq() < 1e-6) pole.copy(pref); pole.normalize(); } }
    if (anat) { const ap = anatPole(aSt, 'a' + s, sh, goal, DIM.upperArm, DIM.foreArm, pole, B.chest.getWorldQuaternion(Q()), e ? -1 : 1, true, pin ? inT : null); if (ap) pole = ap; }
    limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, pole); setWorldQuat(Hb, hq); }
  rig.root.updateMatrixWorld(true);
  for (const e of [0, 1]) { const tg = A.ft[e]; if (!tg) continue; const s = e ? 'R' : 'L', Fb = B[`foot.${s}`], hj = worldPos(B[`upLeg.${s}`]), kn = worldPos(B[`leg.${s}`]), an = worldPos(Fb), off = worldPos(B[`toe.${s}`]).sub(an), fq = Fb.getWorldQuaternion(Q()); { const r = keepQ(2 + e, fq); if (r) off.applyQuaternion(r); }
    const goal = an.clone().lerp(tg.clone().sub(off), wPin), dv = goal.clone().sub(hj); if (dv.length() > legR) goal.copy(hj).addScaledVector(dv, legR / dv.length());
    let pole = kn.sub(hj).normalize(); if (pin) { const cp = clearPole(A.pS, 'k' + s, K.tick, hj, goal, DIM.thigh, DIM.shin, pole, inT); if (cp) pole = cp; }
    if (anat) { const ap = anatPole(aSt, 'k' + s, hj, goal, DIM.thigh, DIM.shin, pole, B.hips.getWorldQuaternion(Q()), e ? -1 : 1, false, pin ? inT : null); if (ap) pole = ap; }
    limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, pole); setWorldQuat(Fb, fq); }
  rig.root.updateMatrixWorld(true); }
export const ccInfo = K => (K.act && K.act.kind === 'cc' ? { mode: K.act.mode, name: K.act.name, f: +K.act.f.toFixed(1), hw: K.act.hw.map(p => p.toArray().map(v => +v.toFixed(3))), fb: K.act.fb.map(p => p && p.toArray().map(v => +v.toFixed(3))) } : null);
