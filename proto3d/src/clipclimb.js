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
import { actPrep, limbTo, actStart } from './clipact.js';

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
        if (s <= CC.OUT_MAX) out[f] = Math.max(out[f], s); else return { why: `${nm}이(가) 지나갈 자리가 없음(${x.name || '지형'})` }; } } }
  const wide = out.map((_, f) => Math.max(...out.slice(Math.max(0, f - 3), f + 4))), outS = wide.map((_, f) => { const a = wide.slice(Math.max(0, f - 2), f + 3); return a.reduce((s, v) => s + v, 0) / a.length; });
  return { P, name, O0, D, depth0, depth1, out: outS, hw1, g1, fb1, floorY, cost: g1.reduce((s, g) => s + g.d, 0) }; }

// ── 상태 바꾸기 ──
function setHands(S, A, st) { const K = S.climb; for (const e of [0, 1]) { const H = K.hands[e], g = A.g[e]; if (!g) { H.st = 'free'; H.edge = null; continue; }
    H.edge = g.edge; H.grip.copy(g.p); H.n.copy(g.n); H.goal.copy(A.hw[e]); H.w.copy(A.ht && A.ht[e] ? A.ht[e] : A.hw[e]); H.st = st ? st[e] : 'hold'; } }
function begin(S, A, mode, P, plan, tb) { const B = S.rig.bones; A.mode = mode; A.P = P; A.name = P.name; A.t = 0; A.f = 0; A.w = 0; A.tb = tb; A.plan = plan;
  A.q0 = S.rig.list.map(x => x.quaternion.clone()); A.hipW0 = worldPos(B.hips); A.started = S.climb.tick; }
// 쉬기: 지금 손발 자리에 되풀이 동작을 놓는다
function toIdle(S, api, A, tb = CC.TB) { const P = actPrep(S.acts, CC.IDLE), st = { hw: A.hw, fb: A.fb }, F0 = P.F[0];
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
  const A = K.act = { kind: 'cc', yaw, n, hw: hw0, g: [null, null], fb: fb0, lead: 0, out: 0, floorY, ht: hw0.map(p => p.clone()), ft: fb0.map(p => p.clone()), O: O0.clone(), w: 0, hw1: null };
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
  if (A.mode === 'idle') { // 쉬는 동안 방향 입력을 본다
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

// ── 그리기 ──
export function ccPose(S, rig = S.rig) { const K = S.climb, A = K.act, P = A.P, B = rig.bones, t = A.mode === 'idle' ? (A.f / P.c.fps) : A.f / P.c.fps;
  poseRaw(rig, S.acts.bones, P.c, t, A.O, A.yaw);
  if (A.w < 1) { const w = sm(A.w), tq = Q(), hw = A.hipW0.clone().lerp(worldPos(B.hips), w); rig.list.forEach((x, i) => x.quaternion.copy(tq.copy(A.q0[i]).slerp(x.quaternion, w))); B.hips.position.set(hw.x - rig.root.position.x, hw.y, hw.z - rig.root.position.z); }
  rig.root.updateMatrixWorld(true);
  const reach = (DIM.upperArm + DIM.foreArm) * 0.998, legR = (DIM.thigh + DIM.shin) * 0.998, wB = A.mode === 'enter' ? 1 : 1;
  for (const e of [0, 1]) { const tg = A.ht[e]; if (!tg) continue; const s = e ? 'R' : 'L', Hb = B[`hand.${s}`], sh = worldPos(B[`upperArm.${s}`]), el = worldPos(B[`foreArm.${s}`]), wr = worldPos(Hb), hq = Hb.getWorldQuaternion(Q());
    const goal = wr.clone().lerp(tg, sm(A.w) * wB), dv = goal.clone().sub(sh); if (dv.length() > reach) goal.copy(sh).addScaledVector(dv, reach / dv.length());
    limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, el.sub(sh).normalize()); setWorldQuat(Hb, hq); }
  rig.root.updateMatrixWorld(true);
  for (const e of [0, 1]) { const tg = A.ft[e]; if (!tg) continue; const s = e ? 'R' : 'L', Fb = B[`foot.${s}`], hj = worldPos(B[`upLeg.${s}`]), kn = worldPos(B[`leg.${s}`]), an = worldPos(Fb), off = worldPos(B[`toe.${s}`]).sub(an), fq = Fb.getWorldQuaternion(Q());
    const goal = an.clone().lerp(tg.clone().sub(off), sm(A.w)), dv = goal.clone().sub(hj); if (dv.length() > legR) goal.copy(hj).addScaledVector(dv, legR / dv.length());
    limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, kn.sub(hj).normalize()); setWorldQuat(Fb, fq); }
  rig.root.updateMatrixWorld(true); }
export const ccInfo = K => (K.act && K.act.kind === 'cc' ? { mode: K.act.mode, name: K.act.name, f: +K.act.f.toFixed(1), hw: K.act.hw.map(p => p.toArray().map(v => +v.toFixed(3))), fb: K.act.fb.map(p => p && p.toArray().map(v => +v.toFixed(3))) } : null);
