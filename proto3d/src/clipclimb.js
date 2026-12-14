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
import { pjGauge } from './controller.js';
import { groundWalk } from './world.js';
import { arenaInside, arenaLocal, arenaSphereHit, arenaFront } from './arena.js';
import { ladderEnter, ladderStep } from './ladder.js';
import { GRID_PAD, cellBoxes } from './boxgrid.js';
import { terrSolid, terrSolidBox, terrRay, terrBox, terrGround } from './terrain.js';
import { poleEnter, poleStep } from './pole.js';
import { duckEnter, duckStep } from './duck.js';
import { stepEnter, stepStep } from './stepup.js';
import { barEnter, barStep } from './bar.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, UP = V(0, 1, 0);
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// 값은 모두 실험값(그림을 보며 정함 — 결과 문서에 적는다)
//   SNAP = 동작이 놓는 손목 자리에서 잡을 모서리를 찾는 거리 · SNAP_IN = 바닥에서 붙을 때(높이 차를 더 받는다) · TB = 앞 자세에서 섞는 시간 · HAND_W = 동작의 벽 면을 손 쪽(1)과 발 쪽(0) 사이 어디에 둘지
//   DEPTH_W = 잡을 곳 거리에서 앞뒤(벽에서 튀어나온 정도)의 무게 · DEPTH_MAX = 앞뒤 차의 한계(턱 너머 윗면의 것을 잡지 않게) · FOOT_OFF = 발볼 뼈가 벽면에서 떨어진 거리(동작의 손바닥·발볼이 같은 면 z 0.37에 있고 그 면이 벽에서 4cm쯤) · OUT_MAX = 몸통이 지형에 들 때 벽에서 빼는 한계 · OUT_TERR = 면 지형(바위)에서 빼는 한계(p3d-0.23.9) · SEP = 두 손 사이 최소
// p3d-0.23.7 CC.FACE = 손 턱 면이 몸이 향한 벽과 이루는 각의 한도(cos) — 0.7(45°) → 0.5(60°): 협곡 R4 J2 틈은 바위 모서리를 돌며 면이 58° 꺾여 다음 턱을 못 잡았다(사람은 모서리 너머 턱을 옆으로 당겨 잡는다 · 두 손이 잡히면 몸은 turnToGrips로 두 손 사이로 돎)
export const CC = { FACE: 0.5, FOOT_HAND_GAP: 0.30, CLEAR_MAX: 0.30, CLEAR_RH: 0.03, CLEAR_RF: 0.04, CLEAR_V: 1.5, SNAP: 0.25, DEPTH_W: 0.35, DEPTH_MAX: 0.30, SNAP_IN: 0.45, TB: 0.16, TB_IN: 0.30, HAND_W: 0.65, FOOT_OFF: 0.045, OUT_MAX: 0.25, OUT_TERR: 0.40, SEP: 0.14, RATE: 1.0, R_HIP: 0.13, R_CHEST: 0.14, R_HEAD: 0.11, NEAR_FLOOR: 0.55, WALL_D: 0.75,
  IDLE: 'UTA Wall_Climb_4Limbs_Hold_Idle', HANG_LEGS: 'UTA Ledge_Climb_HangingIdle', ENTER: ['UTA Wall_Climb_Start_fromStanding', 'UTA Movement_Jump_InPlace_to_Wall_Climb_4Limbs_Hold_Idle'], EXIT: 'UTA Wall_Climb_End_toStanding' };
// 방향(동작 틀의 x = 몸의 왼쪽, y = 위) → 동작 이름(온 거리 · 반 거리). 위·아래는 앞서는 손을 번갈아(L/R)
const MV = { up: ['Up_LeftHand', 'Up_RightHand'], down: ['Down_LeftHand', 'Down_RightHand'], left: ['Left'], right: ['Right'], upLeft: ['UpLeft'], upRight: ['UpRight'], downLeft: ['DownLeft'], downRight: ['DownRight'] };
const clipName = (m, half) => `UTA Wall_Climb_${m}${half ? '_HalfDistance' : ''}`;
export const ccOn = S => !!(S.opt && S.opt.clipClimb) && !!S.acts && !!S.acts.clips && !!S.acts.clips[CC.IDLE];

// ── 지형 읽기 ──
const inBox = (p, x, r = 0) => p.x > x.min.x - r && p.x < x.max.x + r && p.y > x.min.y - r && p.y < x.max.y + r && p.z > x.min.z - r && p.z < x.max.z + r;
// 돌린 홀드의 min/max는 후보 범위다. 손이 지나는 공간은 홀드의 방향에 맞춰 잰다.
const inSolid = (p, x, r = 0) => x.arenaRotation && !globalThis.OLDCCROTCONTACT ? arenaInside(x, p, -r) : inBox(p, x, r);
// 점이 든 바닥 아닌 상자(r만큼 키워) — 칸 나누기(boxgrid.js)로 그 점의 칸만 본다(r > GRID_PAD면 모두)
const solid = (W, p, r = 0) => (r > GRID_PAD ? W.boxes.find(x => x.kind !== 'floor' && inSolid(p, x, r)) : cellBoxes(W, p).find(x => inSolid(p, x, r))) || terrHit(W, p, r);
// p3d-0.23.0 자연 지형: 점이 바위 안(또는 면에서 r 안)이면 그 자리의 면 조각(min=max = 가장 가까운 면의 점 — 앞면을 재는 곳은 그 점에서 바깥으로 민다)
const terrHit = (W, p, r) => { if (!W.terrain) return undefined; const h = terrSolid(W.terrain, p, r); return h ? terrSolidBox(h) : undefined; };
// p3d-0.23.9 면 지형의 몸통 공(사용자 "벽을 관통해" — 협곡 R5): 상자만 보던 몸통 공이 바위 면도 본다. 벽 바깥쪽(n)으로 얼마나 빼야 공이 바위에서 벗어나나(2cm씩 · 네 번 반으로 좁힘)
//   바닥(floorY + 0.10 아래의 면 — 서 있는 땅)은 다리가 맡으니 보지 않는다. max 안에서 못 벗어나면 max(새로 "자리 없음"을 만들지 않는다 — 팔이 닿지 않으면 그쪽에서 걸린다)
const terrOut = (W, p, r, n, floorY = -Infinity, max = CC.OUT_TERR) => { const T = W.terrain; if (!T) return 0; const hit = q => { const h = terrSolid(T, q, r); return !!h && h.p[1] > floorY + 0.10; };
  if (!hit(p)) return 0; const q = p.clone(); let lo = 0, hi = -1; for (let s = 0.02; s <= max + 1e-9; s += 0.02) { q.copy(p).addScaledVector(n, s); if (!hit(q)) { hi = s; break; } lo = s; } if (hi < 0) return max;
  for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; q.copy(p).addScaledVector(n, m); if (hit(q)) lo = m; else hi = m; } return hi; };
// 몸통 공(r ≤ GRID_PAD)이 걸칠 수 있는 상자만(원래 순서)
const nearBoxes = (W, p, r) => r > GRID_PAD ? W.boxes.filter(x => x.kind !== 'floor') : cellBoxes(W, p);
// p3d-0.18.0(OLDCCCLEAR = 전처럼): 옮기는 손발의 목표가 지형(바닥 밖)에 들면 벽 바깥쪽(n)으로 뺀다 — 동작이 그리는 손의 길은 평평한 벽을 전제해서, 튀어나온 판(테라스 갓) 아래를 옆으로 옮길 때 손목이 판 속을 58걸음 · 7cm까지 지나갔다. 한 번에 CLEAR_MAX까지
//   빼는 양은 걸음마다 CLEAR_V(m/s)까지만 바뀐다(상자 모서리를 넘는 걸음에 한 번에 17cm 바뀌어 발이 튀었다) — 그동안은 조금 든다. A.clr[k] = 그 손발이 지금 빼고 있는 양
const clearNeed = (W, p0, n, r) => { const p = p0.clone(); for (let it = 0; it < 3; it++) { const x = solid(W, p, r); if (!x) break; const fr = Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z), s = fr + r - p.dot(n); if (s <= 0 || s > CC.CLEAR_MAX) break; p.addScaledVector(n, s + 1e-3); } return p.sub(p0).dot(n); };
const clearOut = (W, A, k, p, n, r, dt) => { if (globalThis.OLDCCCLEAR) return p; A.clr = A.clr || [0, 0, 0, 0]; const want = clearNeed(W, p, n, r), dv = CC.CLEAR_V * dt; A.clr[k] += Math.max(-dv, Math.min(dv, want - A.clr[k])); return p.addScaledVector(n, A.clr[k]); };
// 반직선과 상자들: 가장 가까운 면(t · 면의 바깥 방향)
// p3d-0.23.1 면 지형(world.terrain)이면 바위 면도 본다 — 발은 바위 어디에나(손 턱이 아닌 면에 비비기 · 턱 윗면 디딤). 손 턱 상자(terrHold)는 면에 이미 있는 모양이라 빼고 면으로
function rayBoxes(W, o, d, maxT, skipFloor = true) { let best = null;
  if (W.terrain) { const s = terrRay(W.terrain, o, o.clone().addScaledVector(d, maxT)); if (s < 1) { const N = W.terrain.N, t = W.terrain.hitTri, n = V(N[t * 3], N[t * 3 + 1], N[t * 3 + 2]), p = o.clone().addScaledVector(d, s * maxT); best = { t: s * maxT, n, box: terrBox(p.x, p.y, p.z, n) }; } }
  for (const x of W.boxes) { if (skipFloor && x.kind === 'floor') continue; if (W.terrain && x.terrHold != null) continue; let t0 = 0, t1 = maxT, ax = -1, sg = 0;
    for (const [k, i] of [['x', 0], ['y', 1], ['z', 2]]) { const dk = d[k], ok = o[k]; if (Math.abs(dk) < 1e-9) { if (ok < x.min[k] || ok > x.max[k]) { t0 = 9; break; } continue; }
      let a = (x.min[k] - ok) / dk, b = (x.max[k] - ok) / dk; if (a > b) [a, b] = [b, a]; if (a > t0) { t0 = a; ax = i; sg = dk > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 > t1) break; }
    if (t0 <= t1 && t0 < maxT && ax >= 0 && (!best || t0 < best.t)) { const n = V(); n.setComponent(ax, sg); best = { t: t0, n, box: x }; } }
  return best; }
// 발을 바닥 위로 올리는 기준 = 걷는 바닥(kind 'floor')만. 전에는 손 아래의 가장 높은 윗면이라 창턱·간판 윗면으로 발을 올려 발이 골반보다 위였다(OLDCCFLOOR = 전처럼)
const floorBelow = (W, p) => { let y = -99, box = null; for (const x of W.boxes) if ((globalThis.OLDCCFLOOR || x.kind === 'floor') && p.x >= x.min.x && p.x <= x.max.x && p.z >= x.min.z && p.z <= x.max.z && x.max.y <= p.y + 0.05 && x.max.y > y) { y = x.max.y; box = x; } return { y, box }; };
// 잡을 수 있는 모서리 위의 점(target 가까이 r 안): 지형의 위로 열린 앞 모서리(바깥 방향이 n 쪽), 손이 들어갈 자리(모서리 위·앞)가 비어 있어야 한다. 돌려주는 값 { edge, p, n, d }
// 거리 = 벽 면 안의 거리 + 앞뒤(벽에서 튀어나온 정도)는 DEPTH_W배로 — 동작의 손은 벽 면 하나에 있고 실제 턱은 벽에서 튀어나온 정도가 저마다 다르다(앞뒤는 HAND_W로 메운다)
export function gripNear(S, api, target, n, r, skip = null) { const W = S.worldAll || S.world; let best = null;
  for (const e of api.gripEdges(W)) { if (e.n.dot(n) < CC.FACE || (skip && skip(e))) continue; const ab = e.b.clone().sub(e.a), len = ab.length(); if (len < 0.08) continue;
    const m = Math.min(0.06, len / 2) / len, t = clamp(target.clone().sub(e.a).dot(ab) / (len * len), m, 1 - m), p = e.a.clone().addScaledVector(ab, t), dv = p.clone().sub(target), dn = dv.dot(n), d = Math.hypot(dv.addScaledVector(n, -dn).length(), dn * CC.DEPTH_W); if (Math.abs(dn) > CC.DEPTH_MAX) continue; if (d > r || (best && d >= best.d)) continue;
    // 손가락이 걸칠 윗면 위(3cm)와 손목이 올 앞(아래 4cm · 앞 5cm)이 다른 상자로 막혀 있지 않은가
    const up = !globalThis.OLDCCROTCONTACT && e.up ? e.up : UP;
    const top = p.clone().addScaledVector(up, 0.03).addScaledVector(e.n, -0.02), front = p.clone().addScaledVector(up, -0.04).addScaledVector(e.n, 0.05);
    if (solid(W, top) || solid(W, front)) continue; best = { edge: e, p, n: e.n.clone(), d }; }
  return best; }
// 발이 디딜 자리: 동작이 놓는 발볼 자리에서 벽 쪽(−n)으로 가장 가까운 면. 없으면 null(발이 뜬다)
function footOn(S, p, n, floorY) { const W = S.worldAll || S.world, q = p.clone(); q.y = Math.max(q.y, floorY + 0.05); const h = rayBoxes(W, q.clone().addScaledVector(n, 0.45), n.clone().negate(), 0.45 + CC.WALL_D);
  if (!h || h.n.dot(n) < 0.5) return null; return q.addScaledVector(n, 0.45 - h.t + CC.FOOT_OFF); }

// ── 동작 자료 ──
export const lerpF = (P, key, f, e) => { const F = P.F, i = clamp(Math.floor(f), 0, F.length - 1), j = Math.min(i + 1, F.length - 1), u = clamp(f - i, 0, 1), a = e === undefined ? F[i][key] : F[i][key][e], b = e === undefined ? F[j][key] : F[j][key][e]; return a.clone().lerp(b, u); };
// 손발마다 떠 있는 구간 [fa, fb](eff의 첫 '0'부터 마지막 '0'까지 — 마지막 장면까지 '0'이면 fb = 끝 장면). 떠 있지 않으면 null
export function phases(P) { if (P.ccPh) return P.ccPh; const c = P.c, n = c.n; P.ccPh = [0, 1, 2, 3].map(k => { const s = c.eff && c.eff[k]; if (!s) return null; const a = s.indexOf('0'), b = s.lastIndexOf('0'); if (a < 0) return null; return [a, b >= n - 1 ? n - 1 : b + 1]; }); return P.ccPh; }
// 붙어 있던 자리 S0 → 새 자리 S1을 떠 있는 구간에 옮긴다(동작의 손발이 그리는 길의 모양을 더해서)
export function limbAt(P, key, e, ph, f, S0, S1, yaw) { if (!ph) return S0 ? S0.clone() : null; const [fa, fb] = ph; if (f <= fa) return S0.clone(); if (f >= fb) return S1.clone();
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
      for (const x of nearBoxes(W, p, r)) { if (!inBox(p, x, r) || (x.arenaRotation && !arenaSphereHit(x, p, r))) continue; const fr = x.arenaRotation ? arenaFront(x, n) : Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z), s = fr + r - p.dot(n);
        if (s <= CC.OUT_MAX) out[f] = Math.max(out[f], s); else return { why: `${nm}이 지나갈 자리가 없음(${x.name || '지형'})` }; }
      if (W.terrain) out[f] = Math.max(out[f], terrOut(W, p, r, n, floorY)); } }
  const wide = out.map((_, f) => Math.max(...out.slice(Math.max(0, f - 3), f + 4))), outS = wide.map((_, f) => { const a = wide.slice(Math.max(0, f - 2), f + 3); return a.reduce((s, v) => s + v, 0) / a.length; });
  return { P, name, O0, D, depth0, depth1, out: outS, hw1, g1, fb1, floorY, cost: g1.reduce((s, g) => s + g.d, 0) }; }

// ── 상태 바꾸기 ──
function setHands(S, A, st) { const K = S.climb; for (const e of [0, 1]) { const H = K.hands[e], g = A.g[e]; const pin=H.impactFrame;if(pin&&(!g||!A.hw[e]||g.edge!==pin.edge||g.p.distanceToSquared(pin.grip)>1e-6||(st?.[e]&&st[e]!=='hold')))delete H.impactFrame; if (!g) { H.st = 'free'; H.edge = null; continue; }
    H.edge = g.edge; H.grip.copy(g.p); H.n.copy(g.n); H.goal.copy(A.hw[e]); H.w.copy(A.ht && A.ht[e] ? A.ht[e] : A.hw[e]); H.st = st ? st[e] : 'hold'; } }
export function begin(S, A, mode, P, plan, tb) { const B = S.rig.bones; A.mode = mode; A.P = P; A.name = P.name; A.t = 0; A.t0 = 0; A.f = 0; A.w = 0; A.tb = tb; A.plan = plan; A.cat = null; if (mode !== 'idle') A.floorRest = null;
  A.q0 = S.rig.list.map(x => x.quaternion.clone()); A.hipW0 = worldPos(B.hips); A.started = S.climb.tick;
  if (mode === 'enter') A.entryElbow = ['L', 'R'].map(s => worldPos(B[`foreArm.${s}`]));
  // 디딘 발을 무릎 쪽으로 돌려 그렸으면(ccPose — FOOT_YAW) 섞기 시작 자세에는 돌리기 전의 발 방향을 담는다: 담지 않으면 그 발을 옮기는 첫 걸음들에 발끝이 돌린 채라 발목이 15cm 튀었다(OLDCCFOOTYAWV = 그대로)
  if (A.fya && A.fq0 && !globalThis.OLDCCFOOTYAWV) for (const e of [0, 1]) { const Fb = B[`foot.${e ? 'R' : 'L'}`], i = S.rig.list.indexOf(Fb); if (!A.fya[e] || !A.fq0[e] || i < 0 || !Fb.parent) continue; A.q0[i] = Fb.parent.getWorldQuaternion(Q()).invert().multiply(A.fq0[e]); } }
// 쉬기: 지금 손발 자리에 되풀이 동작을 놓는다
function toIdle(S, api, A, tb = CC.TB) { if (A.pick) return pickIdle(S, api, A, tb); const P = actPrep(S.acts, CC.IDLE), st = { hw: A.hw, fb: A.fb }, F0 = P.F[0];
  const O0 = A.hw[0].clone().add(A.hw[1]).multiplyScalar(0.5).sub(rotY(F0.wrist[0].clone().add(F0.wrist[1]).multiplyScalar(0.5), A.yaw));
  const ff = A.fb.filter(Boolean); let depth = 0; if (ff.length) { const hD = (A.hw[0].dot(A.n) + A.hw[1].dot(A.n)) / 2, fD = ff.reduce((s, p) => s + p.dot(A.n), 0) / ff.length, chD = (rotY(F0.wrist[0], A.yaw).add(O0).dot(A.n) + rotY(F0.wrist[1], A.yaw).add(O0).dot(A.n)) / 2, cfD = [0, 1].map(e => rotY(F0.ball[e], A.yaw).add(O0).dot(A.n)).reduce((s, v) => s + v, 0) / 2; depth = (1 - CC.HAND_W) * ((fD - cfD) - (hD - chD)); }
  begin(S, A, 'idle', P, { O0, D: V(), depth0: depth, depth1: depth, out: [A.out || 0], hw1: A.hw, g1: A.g, fb1: A.fb, st }, tb); setHands(S, A); }

// 바닥에서 붙기: 벽 쪽으로 걷다(W·이동 방향이 벽을 향함) 벽이 앞 WALL_REACH 안이면 붙는 동작을 놓아 본다. 시작하면 true
export function ccEnterTick(S, inp, api) { if (!ccOn(S)) return false; const K = S.climb, b = S.body; if (K.on) { K.ccClick = null; K.ccAirClicks = null; return false; }
  if (K.ccAirClicks && airClicksTick(S, inp, api)) return true;
  // p3d-0.22.5 배관: 손발 고르기에서는 배관을 누르면 붙는다(누름을 홀드보다 먼저 본다 — 배관 누름이면 여기서 쓴다)
  if (poleEnter(S, inp, api)) return true;
  // p3d-0.22.6 사다리도 누르면 붙는다(배관과 같음 — ladder.js)
  if (ladderEnter(S, inp, api)) return true;
  // p3d-0.18.5: 누른 홀드로 붙기 · 공중에서 잡기(clickTick) — 손발 고르기(ccPick)에서만
  if (K.ccClick && clickTick(S, inp, api)) return true;
  // p3d-0.21.2 철봉 · p3d-0.21.4 덕트
  if (barEnter(S, inp, api)) return true;
  if (duckEnter(S, inp, api)) return true;
  if (stepEnter(S, inp, api)) return true;
  // p3d-0.18.5(사용자 결정 2026-12-06 "땅에서 w키만 눌러서 벽에 붙는건 없는게 차라리 나을거같아 … 어디서부터 시작할지 내가 직접"): 손발 고르기에서는 벽 쪽으로 걸어도 붙지 않는다 — 붙기는 홀드를 눌러서. OLDCCWENTER = 전처럼(걸어 붙음)
  if (ccPickOn(S) && !globalThis.OLDCCWENTER) return false;
  if (!b.onGround || inp.auto) return false;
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
  return enterWith(S, api, best, n, yaw, floorY); }
// 붙는 동작을 시작한다(best = { P, name, O0, D, hw1, g1, cost, fb1? }) — 걸어 붙기와 누른 홀드로 붙기가 함께 쓴다
function enterWith(S, api, best, n, yaw, floorY) { const K = S.climb, b = S.body;
  const { P, O0, D, hw1, g1 } = best, Fe = P.F[P.c.n - 1], fb0 = ['L', 'R'].map(s => worldPos(S.rig.bones[`toe.${s}`])), fb1 = best.fb1 || [0, 1].map(e => footOn(S, rotY(Fe.ball[e], yaw).add(O0).add(D), n, floorY));
  const hw0 = ['L', 'R'].map(s => worldPos(S.rig.bones[`hand.${s}`]));
  const braceQ = best.brace ? ['L', 'R'].map(s => S.rig.bones[`foot.${s}`].getWorldQuaternion(Q())) : null;
  // 벽 문맥으로(물리는 돌지 않는다 — K.act). 지상의 웅크림·점프 상태는 지운다
  K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
  for (const F of K.feet) { F.st = 'free'; F.load = 0; }
  const A = K.act = { kind: 'cc', pick: ccPickOn(S), yaw, n, hw: hw0, g: [null, null], fb: fb0, groundFeet: best.brace ? [true, true] : null, braceFootY: best.brace ? fb1.map(p => p.y) : null, groundChest: best.groundChest, groundAnkle: best.groundAnkle, lead: 0, out: 0, floorY, ht: hw0.map(p => p.clone()), ft: fb0.map(p => p.clone()), O: O0.clone(), w: 0, hw1: null };
  begin(S, A, 'enter', P, { O0, D, depth0: 0, depth1: 0, out: [0], hw1, g1, fb1, free: true, brace: best.brace, braceQ, hipY: best.hipY }, CC.TB_IN);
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
  // p3d-0.21.0 사다리(ladder.js)
  if (A.lad) return ladderStep(S, inp, dt, api);
  // p3d-0.21.1 세로 배관(pole.js)
  if (A.pole) return poleStep(S, inp, dt, api);
  // p3d-0.21.2 철봉(bar.js)
  if (A.bars) return barStep(S, inp, dt, api);
  // p3d-0.21.4 덕트 숙여 지나기(duck.js)
  if (A.duck) return duckStep(S, inp, dt, api);
  // p3d-0.22.1 낮은 단 올라서기(stepup.js)
  if (A.step) return stepStep(S, inp, dt, api);
  if (A.resume) { A.resume = false; for (const e of [0, 1]) { const H = K.hands[e], g = A.g[e]; if (g) { H.st = 'hold'; H.edge = g.edge; H.grip.copy(g.p); H.n.copy(g.n); } } toIdle(S, api, A, 0.2); return; }
  const lazy = A.mode === 'fence' ? A.plan.lazy : null;
  A.t += CC.RATE * (lazy ? LV.RATE : A.mode === 'fence' ? FN.RATE : 1) * dt; A.w = clamp((A.t - (A.t0 || 0)) / A.tb, 0, 1);
  swingTick(A, dt);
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
        A.fenceWhy = null; if (up && tryFence(S, api, A)) return; if (A.fenceWhy) why = `${why} · 넘기: ${A.fenceWhy}`;
        if (dn && tryExit(S, api, A)) return;
        if (K.ccWhy !== why) { K.ccWhy = why; api.note(S, 'cc', null, 0, `못 옮김: ${why || '-'}`); } } }
  }
  if (A.mode === 'move' && A.plan.seg) { segStep(S, dt, api, A); return; }
  const endF = lazy ? lazy.end : nF - 1;
  const f = A.mode === 'idle' ? (A.t * fps) % (nF - 1) : Math.min(A.t * fps, endF); A.f = f;
  const pl = A.plan, u = A.mode === 'idle' ? 0 : sm(f / (nF - 1)), ph = phases(P);
  const depth = pl.depth0 + (pl.depth1 - pl.depth0) * u, out = pl.out.length > 1 ? pl.out[Math.min(pl.out.length - 1, Math.round(f))] : pl.out[0];
  A.O = pl.O0.clone().addScaledVector(pl.D, u).addScaledVector(A.n, depth + out);
  if (pl.hipY) A.O.y = THREE.MathUtils.lerp(...pl.hipY, u) - lerpF(P, 'hips', f).y;
  if (pl.brace && !globalThis.OLDCCARMTORSO) {
    const across = rightOf(A.n);
    A.O.addScaledVector(across, pl.D.dot(across) * (sm(f / (nF - 1) * 2.2) - u));
  }
  if (A.pick && A.mode !== 'fence') A.O.add(bodyOff(A)); // p3d-0.18.5: 앉기·엉덩이 빼기
  if (lazy) A.O = lazyOrigin(lazy, f);
  else if (A.mode === 'fence') A.O.y += fenceDy(pl, f);
  // 손발의 목표(그리기가 읽는다)
  const ccw = (k, e) => (A.mode === 'idle' ? null : ph[k]);
  if (A.mode === 'fence') for (const e of [0, 1]) {
    const held = lazy ? e === lazy.hand && f >= lazy.touch - 1 && f < lazy.release : f < pl.fh;
    A.ht[e] = held ? A.hw[e].clone() : null;
    A.ft[e] = globalThis.OLDCCFENCELEG ? null : lazy ? lazyFoot(lazy, A.yaw, A.O, f, e) : rotY(lerpF(P, 'ball', f, e), A.yaw).add(A.O);
    if (lazy && !held) { K.hands[e].st = 'free'; K.hands[e].edge = null; }
  }
  else if (A.mode === 'exit') { // 내려서기: 처음 떠나는 장면까지만 붙인다(그 뒤는 동작 그대로)
    for (const e of [0, 1]) { const p0 = ph[e]; A.ht[e] = p0 && f < p0[0] ? A.hw[e].clone() : null; const q0 = ph[2 + e]; A.ft[e] = A.fb[e] && q0 && f < q0[0] ? A.fb[e].clone() : null; } }
  else for (const e of [0, 1]) { A.ht[e] = A.mode === 'enter' && (!ph[e] || f >= ph[e][1]) ? pl.hw1[e].clone() : A.mode === 'enter' ? (f <= ph[e][0] ? null : limbAt(P, 'wrist', e, ph[e], f, rotY(lerpF(P, 'wrist', ph[e][0], e), A.yaw).add(pl.O0), pl.hw1[e], A.yaw)) : limbAt(P, 'wrist', e, ccw(e), f, A.hw[e], pl.hw1[e], A.yaw);
    const s0 = A.fb[e], s1 = pl.fb1[e], q = ccw(2 + e, e);
    A.ft[e] = !s0 && !s1 ? null : !s0 ? (q && f >= q[1] ? s1.clone() : null) : !s1 ? (q && f >= q[0] ? null : s0.clone()) : limbAt(P, 'ball', e, A.mode === 'enter' ? ph[2 + e] : q, f, s0, s1, A.yaw);
    // 낮은 턱은 올라서는 동안에도 디딘 발을 지면에 둔다.
    if (pl.brace) A.ft[e] = pl.fb1[e].clone();
    // 떠 있는 동안의 손발 목표만(붙은 자리는 잡을 곳·벽면에서 이미 정했다)
    const W = S.worldAll || S.world, hp = A.mode === 'idle' ? null : ph[e], fp = A.mode === 'idle' ? null : ph[2 + e];
    if (A.ht[e] && hp && f > hp[0] && f < hp[1]) clearOut(W, A, e, A.ht[e], A.n, CC.CLEAR_RH, dt); else if (A.clr) A.clr[e] = 0;
    if (!pl.brace && A.ft[e] && fp && f > fp[0] && f < fp[1]) clearOut(W, A, 2 + e, A.ft[e], A.n, CC.CLEAR_RF, dt); else if (A.clr) A.clr[2 + e] = 0; }
  if (A.pick && A.mode !== 'fence') freeLimbs(S, A, P, f, dt); // p3d-0.18.5: 놓은 손발은 늘어진다
  // 손의 상태(그림의 손 모양): 떠 있는 동안 '뻗음', 붙으면 '잡음'
  if (A.mode !== 'idle' && A.mode !== 'exit' && A.mode !== 'fence') for (const e of [0, 1]) { const H = K.hands[e], p0 = ph[e];
    const away = pl.brace && worldPos(S.rig.bones[`hand.${e ? 'R' : 'L'}`]).distanceTo(pl.hw1[e]) > 0.04;
    if (away || (p0 && f > p0[0] && f < p0[1])) { H.st = 'reach'; H.edge = pl.g1[e].edge; H.goal.copy(pl.hw1[e]); if (A.ht[e]) H.w.copy(A.ht[e]); } else if (!p0 || f >= p0[1]) { H.st = 'hold'; H.edge = pl.g1[e].edge; H.grip.copy(pl.g1[e].p); H.n.copy(pl.g1[e].n); H.goal.copy(pl.hw1[e]); H.w.copy(pl.hw1[e]); } }
  // 몸의 자리 = 동작의 골반 아래(카메라·다른 계산이 읽는다)
  const hips = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O); b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  if (A.mode === 'idle' || f < endF - 1e-6) return;
  // 동작이 끝남: 새 자리를 확정하고 쉬기로(또는 내려서기면 바닥으로)
  if (A.mode === 'exit' || A.mode === 'fence') { const end = P.F[endF], feet = lazy ? end.ank : end.ball, mid = rotY(feet[0].clone().add(feet[1]).multiplyScalar(0.5), A.yaw).add(A.O), fy = A.mode === 'fence' ? pl.floorY : A.floorY;
    for (const H of K.hands) { H.st = 'free'; H.edge = null; } b.pos.set(mid.x, fy, mid.z); b.yaw = A.yaw + end.yaw; K.ref.copy(b.pos); api.note(S, 'cc', null, 0, A.mode === 'fence' ? '난간을 넘어 섬(받은 동작)' : '바닥으로 내려섬(받은 동작)');
    api.exit(S, true, { y: fy, box: A.mode === 'fence' ? pl.box : null }); return; }
  A.hw = pl.hw1.map(p => p.clone()); A.g = pl.g1.slice(); A.fb = pl.fb1.map(p => p && p.clone()); A.out = out;
  if (pl.brace) A.Ob = pl.brace;
  toIdle(S, api, A, 0.12); }

// 꼭대기 올라서기: 두 손이 같은 높이의 모서리를 잡고 있고 그 윗면이 안쪽으로 이어지며 위가 비어 있으면 이미 있는 받은 동작 올라서기(clipact.js actStart)로 넘긴다
function tryTop(S, api, A) { const K = S.climb, g = A.g; if (!g[0] || !g[1]) return false; const W = S.worldAll || S.world, n = A.n;
  if (W.terrain && g[0].edge?.box?.terrHold != null && g[1].edge?.box?.terrHold != null) return tryTopRock(S, api, A, W);
  const y = g[0].p.y;
  const no = why => { A.topWhy = why; return false; }; if (Math.abs(g[1].p.y - y) > 0.03) return no('두 손의 높이가 다름');
  for (const e of [0, 1]) { for (let d = 0.08; d <= 0.5; d += 0.07) { const q = g[e].p.clone().addScaledVector(n, -d); q.y = y - 0.01; if (!solid(W, q)) return no('윗면이 안쪽으로 이어지지 않음'); for (const hh of [0.15, 0.6, 1.2, 1.7]) { const x = solid(W, q.clone().setY(y + hh)); if (x) return no(`위가 막힘(${x.name || '지형'})`); } } }
  for (const e of [0, 1]) { const H = K.hands[e]; H.grip.copy(g[e].p); H.edge = g[e].edge; H.n.copy(g[e].n); H.st = 'hold'; }
  const hipY = worldPos(S.rig.bones.hips).y, keep = K.act; K.act = null; const why = actStart(S, { box: g[0].edge.box, n, lipY: y, hipY }, api);
  if (why) { K.act = keep; A.topWhy = why; return false; }
  K.act.ccBack = keep; // W를 일찍 떼어 그만두면 이 동작 중심 상태(쉬기)로 돌아온다(clipact.js)
  api.note(S, 'cc', null, 0, '꼭대기 올라서기로 넘김'); return true; }
// p3d-0.23.7 둥근 바위 꼭대기 올라서기(협곡 R4 — 정상 둘레 손 턱 104개 가운데 위의 평평한 윗면 규칙을 지나는 곳은 1개):
//   바위 꼭대기는 턱에서 안쪽으로 오르는 면(25~35°)이고 턱도 기울어 두 손 높이가 몇 cm 다르다. 그래서 바위 턱이면
//   두 손 높이차 TT.DY까지 · 손마다 안쪽 0.08~0.5m의 바위 윗면이 걸을 수 있는 기울기(terrGround — TERR.WALK_NY)이고 높은 손보다 TT.DROP 넘게 낮지 않고 TT.RISE 넘게 높지 않으며
//   그 윗면 위 1.7m까지 비어 있으면 같은 받은 동작 올라서기로 넘긴다. 올라선 자리(동작 끝 두 발 가운데)의 바위 높이만큼 동작을 뒷부분에 걸쳐 들어 올린다(clipact.js A.rise). 값은 실험값
const TT = { DY: 0.12, DROP: 0.08, RISE: 0.5 };
function tryTopRock(S, api, A, W) { const K = S.climb, g = A.g, n = A.n, T = W.terrain, y = Math.max(g[0].p.y, g[1].p.y);
  const no = why => { A.topWhy = why; return false; }; if (Math.abs(g[1].p.y - g[0].p.y) > TT.DY) return no('두 손의 높이가 다름');
  for (const e of [0, 1]) for (let d = 0.08; d <= 0.5; d += 0.07) { const q = g[e].p.clone().addScaledVector(n, -d), gr = terrGround(T, q.x, q.z, y + TT.RISE + 0.3);
    if (!gr || gr.y < y - TT.DROP) return no('윗면이 안쪽으로 이어지지 않음'); if (gr.y > y + TT.RISE) return no('윗면이 너무 가파름');
    for (const hh of [0.15, 0.6, 1.2, 1.7]) { const x = solid(W, V(q.x, gr.y + hh, q.z)); if (x) return no(`위가 막힘(${x.name || '지형'})`); } }
  for (const e of [0, 1]) { const H = K.hands[e]; H.grip.copy(g[e].p); H.edge = g[e].edge; H.n.copy(g[e].n); H.st = 'hold'; }
  const hipY = worldPos(S.rig.bones.hips).y, keep = K.act; K.act = null; const why = actStart(S, { box: g[0].edge.box, n, lipY: y, hipY }, api);
  if (why) { K.act = keep; A.topWhy = why; return false; }
  // p3d-0.23.9 올라선 자리(동작 끝 두 발 가운데)의 바위 높이는 높게(y + 3m)부터 찾는다 — 전에는 y + 0.8m 아래만 찾아 윗면이 그보다 높으면 맨 아래 땅(0m)을 집고 올림을 0으로 둬서 몸이 바위 안 1m 아래에 섰다(협곡 R5 정상 · 사용자 "벽을 관통해")
  //   그 높이가 손보다 TT.RISE 넘게 높으면 올라서지 않는다(받은 동작을 그만큼 들어 올리면 말이 안 된다)
  const B = K.act, end = rotY(B.P.endMid, B.yaw).add(B.mid), gr = terrGround(T, end.x, end.z, y + 3);
  if (!gr || gr.y > y + TT.RISE || gr.y < y - TT.DROP) { K.act = keep; return no(!gr || gr.y < y - TT.DROP ? '윗면이 안쪽으로 이어지지 않음' : '윗면이 너무 가파름'); }
  B.lip0 = y; B.rise = clamp(gr.y - y, 0, TT.RISE);
  B.ccBack = keep; api.note(S, 'cc', null, 0, '바위 꼭대기 올라서기로 넘김', { rise: +B.rise.toFixed(2) }); return true; }
// 난간 넘기(p3d-0.18.7 — 사용자 "마지막에 철창은 못 넘어가나보네?" → "이번 판에 만들기"): 두 손이 같은 높이의 얇은 턱(윗면이 안쪽으로 이어지지 않음 — 난간)을 잡고
//   W로 더 못 오를 때, 턱 너머 FN.DROP_MIN ~ FN.DROP_MAX 아래에 고른 바닥이 있고 그 위·턱 위가 비어 있으면 받은 동작 FN.CLIP(UTA 3.45m 담 넘기)의 윗부분을 튼다:
//   동작의 담 꼭대기(FN.TOP)를 난간 윗면에, 동작의 손목(FN.F0 장면)을 지금 손목에 맞추고 FN.F0 장면부터 시작 · 손은 FN.FH 장면까지 잡은 자리 ·
//   넘어간 뒤(FN.FC 장면부터)는 동작의 발목이 난간 너머 바닥 위(FN.ANK)로 내려가지 않게 동작 틀을 올린다(3.45m를 내려가는 동작을 바닥까지 0.4 ~ 1.3m로 줄임 · 앞 장면보다 내려가지 않게) → 끝에서 바닥에 섬.
//   값은 실험값. OLDCCFENCE = 넘기 없음(전처럼 "올라서기: 윗면이 안쪽으로 이어지지 않음") · 옵션 ccFence: false도 끔
export const FN = { CLIP: 'UTA Fence_345cm_ClimbOver', TOP: 3.45, F0: 15, FH: 19, FC: 23, ANK: 0.14, DROP_MIN: 0.3, DROP_MAX: 1.3, IN0: 0.3, IN1: 1.05, TB: 0.35, RATE: 0.8 };
// p3d-0.18.8 낮은 난간. 장면과 맞춤 수치는 실험값이다.
const LV = { CLIP: ['UTA Movement_LazyVault_Left', 'UTA Movement_LazyVault_Right'], START: 7, END: 15, RATE: 0.75, TB: 0.24, RISE: 3, TOE: 0.045, CLEARANCE: 0.08 };
function railCase(S, A, hw, fb) {
  if (!A.pick || S.opt.ccFence === false || globalThis.OLDCCFENCE || !hw[0] || !hw[1]) return false;
  const footY = Math.max(fb[0]?.y ?? -Infinity, fb[1]?.y ?? -Infinity), handY = Math.max(hw[0].y, hw[1].y);
  if (footY < handY - PK.RAIL_H || footY > handY + 0.05) return false;
  const W = S.worldAll || S.world;
  return hw.every(p => !solid(W, p.clone().addScaledVector(A.n, -0.30).addScaledVector(UP, 0.25)));
}
function fenceForward(A) {
  const inward = A.n.clone().negate().setY(0).normalize();
  if (globalThis.OLDCCFENCEDIR) return inward;
  const across = A.g[1].p.clone().sub(A.g[0].p).setY(0);
  if (across.lengthSq() < 0.01) return inward;
  const d = across.cross(UP).normalize();
  return d.dot(inward) < 0 ? d.negate() : d;
}
function lazyOrigin(pl, f) {
  const shift = sm((f - pl.start) / pl.rise), land = sm((f - pl.release) / (pl.end - pl.release));
  const o = pl.anchor.clone().lerp(pl.initial, 1 - shift);
  o.y += (pl.landingY - pl.anchor.y) * land;
  return o;
}
function lazyFoot(pl, yaw, origin, f, e) {
  const target = rotY(lerpF(pl.P, 'ball', f, e), yaw).add(origin);
  return target.lerp(pl.feet0[e], 1 - sm((f - pl.start) / pl.rise));
}
function vaultFloor(W, p, lip) {
  let best = null;
  for (const b of W.boxes) {
    if (p.x < b.min.x || p.x > b.max.x || p.z < b.min.z || p.z > b.max.z) continue;
    if (b.max.y <= lip - FN.DROP_MIN + 0.02 && b.max.y >= lip - FN.DROP_MAX && (!best || b.max.y > best.max.y)) best = b;
  }
  return best;
}
const namedBlocker = (x, fallback) => globalThis.OLDCCFENCEWHY || !x?.name ? fallback : `너머에 ${x.name} 있음`;
function lazyPlan(S, A, W, yaw, lip, hand, cfg = LV) {
  const P = actPrep(S.acts, Array.isArray(cfg.CLIP) ? cfg.CLIP[hand] : cfg.CLIP);
  if (!P || P.c.n <= cfg.END) return { why: '낮은 난간 동작 자료 없음' };
  const from = cfg.START ?? 0, contact = P.c.eff?.[hand]?.slice(from, cfg.END).match(/1+/);
  if (!contact) return { why: '낮은 난간 동작의 짚는 구간 없음' };
  const touch = from + contact.index, release = touch + contact[0].length, end = cfg.END;
  if (release >= end) return { why: '낮은 난간 동작의 착지 구간 없음' };
  const plant = touch + Math.floor((contact[0].length - 1) / 2);
  const anchor = A.hw[hand].clone().sub(rotY(P.F[plant].wrist[hand], yaw)), hip = worldPos(S.rig.bones.hips);
  // 시작 장면: 정해 두거나(LV) · 땅에서 바로 넘을 때(GV)는 선 자리에서 난간까지의 앞뒤 거리가 동작과 가장 맞는 장면(짚기 전까지 — 멀면 다가가는 걸음부터, 가까우면 뛰어오르는 장면부터).
  //   옆으로는 짚는 손을 난간을 따라 옮겨 몸과 맞춘다(동작의 골반은 짚는 왼손보다 30cm쯤 오른쪽) — 난간 끝을 넘으면 남는 만큼 몸이 미끄러져 든다
  let start = from;
  if (cfg.START === undefined) { const fw = rotY(V(0, 0, 1), yaw), side = rotY(V(1, 0, 0), yaw); let bd = Infinity;
    for (let f = 0; f < touch; f++) { const d = hip.clone().sub(rotY(P.F[f].hips, yaw).add(anchor)).dot(fw); if (Math.abs(d) < bd) { bd = Math.abs(d); start = f; } }
    const g = A.g[hand], E = g.edge, ab = E.b.clone().sub(E.a), len = ab.length(), m = Math.min(0.06, len / 2), want = hip.clone().sub(rotY(P.F[start].hips, yaw).add(anchor)).dot(side) * side.dot(ab) / len;
    const t = clamp(g.p.clone().sub(E.a).dot(ab) / len + want, m, len - m), shift = E.a.clone().addScaledVector(ab, t / len).sub(g.p);
    A.g[hand] = { ...g, p: g.p.clone().add(shift) }; A.hw[hand] = A.hw[hand].clone().add(shift); anchor.add(shift);
    const left = hip.clone().sub(rotY(P.F[start].hips, yaw).add(anchor)).setY(0).length();
    if (left > GV.SLIDE) return { why: hip.clone().sub(A.hw[hand]).dot(fw) < -1.0 ? '난간에서 너무 멀어요' : '난간에 너무 붙었어요 — 한 걸음 물러서 누르세요' }; }
  const initial = hip.clone().sub(rotY(P.F[start].hips, yaw));
  // 미끄러져 드는 장면 수: 정해 둔 RISE · 땅 넘기는 어긋남 0.12m마다 한 장면(난간에 붙어 서면 짚기 전에 뒤로 한 발쯤 물러나며 뛴다)
  const rise = Math.min(Math.max(cfg.RISE, cfg.START === undefined ? Math.ceil(initial.clone().sub(anchor).setY(0).length() / 0.12) : 0), Math.max(1, release - start));
  const feet = P.F[end].ball.map(p => rotY(p, yaw).add(anchor));
  const landing = P.F[end].ank.map(p => rotY(p, yaw).add(anchor));
  const mid = landing[0].clone().lerp(landing[1], 0.5);
  const railMid = A.g[0].p.clone().lerp(A.g[1].p, 0.5), forward = rotY(V(0, 0, 1), yaw);
  if ([...feet, mid].some(p => p.clone().sub(railMid).dot(forward) < 0.15)) return { why: '너머에 디딜 바닥이 없음' };
  const supports = [...feet, mid].map(p => vaultFloor(W, p, lip));
  if (supports.some(b => !b)) return { why: '너머에 디딜 바닥이 없음' };
  const box = supports.reduce((a, b) => a.max.y < b.max.y ? a : b), floorY = box.max.y;
  const high = supports.find(b => b.max.y > floorY + 0.08);
  if (high) return { why: namedBlocker(high, '너머 바닥이 고르지 않음') };
  const feet0 = [worldPos(S.rig.bones['toe.L']), worldPos(S.rig.bones['toe.R'])];
  const plan = { P, hand, start, touch, release, end, rise, anchor, initial, floorY, box, feet0,
    landingY: floorY + LV.TOE - Math.min(...P.F[end].ball.map(p => p.y)) };
  // 짚는 난간 자체는 윗면 위로 지나가면 막힘이 아니다(다리가 난간 위로 넘어간다 — 제4양수장 짐 난간에서 첫 장면의 무릎이 윗면 4cm 위·앞 1cm라 막혔다)
  const rails = A.g.map(g => g?.edge?.box).filter(Boolean), over = [...supports, ...rails];
  for (let f = start; f <= end; f += 0.25) {
    const o = lazyOrigin(plan, f), at = (k, e) => rotY(lerpF(P, k, f, e), yaw).add(o);
    const points = [at('hips'), at('chest'), at('head')];
    for (const e of [0, 1]) {
      const knee = at('knee', e), ankle = at('ank', e), toe = lazyFoot(plan, yaw, o, f, e);
      points.push(knee, knee.clone().lerp(ankle, 0.5), ankle, toe);
    }
    for (const p of points) {
      const hit = W.boxes.find(b => {
        if (over.includes(b) && p.y >= b.max.y - 0.012) return false;
        const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z);
        return dx * dx + dy * dy + dz * dz < (cfg.CLEARANCE ?? LV.CLEARANCE) ** 2;
      });
      if (hit) return { why: namedBlocker(hit, '너머가 막힘') };
    }
  }
  return plan;
}
function startLazy(S, api, A, W, y) {
  const d = fenceForward(A), ya = Math.atan2(d.x, d.z), yaw = A.yaw + Math.atan2(Math.sin(ya - A.yaw), Math.cos(ya - A.yaw));
  const mid = A.hw[0].clone().lerp(A.hw[1], 0.5), left = rotY(V(1, 0, 0), yaw);
  const preferred = worldPos(S.rig.bones.hips).sub(mid).dot(left) >= 0 ? 0 : 1;
  const candidates = A.groundVault ? [lazyPlan(S, A, W, yaw, y, GV.HAND, GV)] : [preferred, 1 - preferred].map(hand => lazyPlan(S, A, W, yaw, y, hand));
  const pl = candidates.find(p => !p.why);
  if (!pl) { A.fenceWhy = candidates.find(p => p.why.startsWith('너머에 ') && p.why.endsWith(' 있음'))?.why || candidates[0].why; return false; }
  const oldYaw = A.yaw;
  begin(S, A, 'fence', pl.P, { lazy: pl, O0: pl.anchor, D: V(), depth0: 0, depth1: 0, out: [0], floorY: pl.floorY, box: pl.box }, LV.TB);
  A.yaw = yaw; A.f = pl.start; A.t = A.t0 = A.f / pl.P.c.fps;
  A.hop = null; A.resv = null; A.relQ = null; A.fb = [null, null];
  A.hw[1 - pl.hand] = null; A.g[1 - pl.hand] = null;
  A.ht[1 - pl.hand] = null; A.ori = null;
  setHands(S, A);
  api.note(S, 'cc', null, 0, `낮은 난간 넘기 시작 · ${pl.hand ? '오른손' : '왼손'}으로 짚음`, { yaw, oldYaw });
  return true;
}
function fenceDy(pl, f) { const a = pl.dy, i = clamp(Math.floor(f), 0, a.length - 1), j = Math.min(i + 1, a.length - 1), u = clamp(f - i, 0, 1); return a[i] + (a[j] - a[i]) * u; }
function tryFence(S, api, A) { if (globalThis.OLDCCFENCE || S.opt.ccFence === false) return false; const g = A.g; if (!g[0] || !g[1] || !A.hw[0] || !A.hw[1]) return false;
  const no = why => { A.fenceWhy = why; return false; }, W = S.worldAll || S.world, n = A.n, y = Math.max(g[0].p.y, g[1].p.y);
  if (Math.abs(g[1].p.y - g[0].p.y) > 0.05) return no('두 손의 높이가 다름');
  // p3d-0.22.3: 한 손 짚고 넘기(서서 넘는 낮은 난간)가 안 되면 매달려 넘기(FN)도 본다 — 벽에 디딘 채 지붕 갓돌 아래에 있으면 서서 넘는 동작의 무릎이 갓돌에 든다(부두 R6 지붕)
  if (!globalThis.OLDCCLAZY && railCase(S, A, A.hw, A.fb) && startLazy(S, api, A, W, y)) return true;
  const P = actPrep(S.acts, FN.CLIP); if (!P || P.c.n <= FN.FC) return no('동작 자료 없음');
  const mid = g[0].p.clone().add(g[1].p).multiplyScalar(0.5); let floorY = null, box = null;
  // p3d-0.22.3 (부두 R6 지붕 난간 — 두께 36cm 갓돌): 잡은 턱의 두께(벽 쪽으로)만큼은 턱 몸이다 → 너머 바닥은 그 뒤부터 찾는다(얇은 난간은 전과 같이 IN0부터)
  const rb = g[0].edge.box, rd = rb ? mid.dot(n) - (Math.min(rb.min.x * n.x, rb.max.x * n.x) + Math.min(rb.min.z * n.z, rb.max.z * n.z)) : 0, in0 = Math.max(FN.IN0, rd + 0.15), in1 = Math.max(FN.IN1, in0 + 0.3);
  for (let d = in0; d <= in1 + 1e-6; d += 0.15) { const q = mid.clone().addScaledVector(n, -d); let hit = null;
    for (let h = FN.DROP_MIN; h <= FN.DROP_MAX + 1e-6; h += 0.02) { const x = solid(W, q.clone().setY(y - h)); if (x) { hit = x; break; } }
    if (!hit) return no('너머에 디딜 바닥이 없음'); if (hit.max.y > y - FN.DROP_MIN + 0.02) return no('턱이 두꺼움(난간이 아님)'); if (floorY === null) { floorY = hit.max.y; box = hit; } else if (Math.abs(hit.max.y - floorY) > 0.08) return no(namedBlocker(hit.max.y > floorY ? hit : box, '너머 바닥이 고르지 않음'));
    for (const hh of [0.3, 0.9, 1.5]) { const x = solid(W, q.clone().setY(floorY + hh)); if (x) return no(`너머가 막힘(${x.name || '지형'})`); } }
  for (let d = 0; d <= Math.max(0.15, rd) + 1e-6; d += 0.15) for (const hh of [0.25, 0.6]) { const x = solid(W, mid.clone().addScaledVector(n, -d).setY(y + hh)); if (x) return no(`턱 위가 막힘(${x.name || '지형'})`); }
  const F0 = P.F[FN.F0], wm = F0.wrist[0].clone().add(F0.wrist[1]).multiplyScalar(0.5), hm = A.hw[0].clone().add(A.hw[1]).multiplyScalar(0.5);
  const O0 = hm.sub(rotY(wm, A.yaw)); O0.y = y - FN.TOP;
  // 넘어간 뒤 동작 틀을 올리는 양(장면마다 · 앞 장면보다 작아지지 않게 · 끝은 동작의 바닥 = 실제 바닥)
  const dy = []; let m = 0; for (let f = 0; f < P.c.n; f++) { if (f >= FN.FC) { const lo = Math.min(P.F[f].ank[0].y, P.F[f].ank[1].y); m = Math.max(m, floorY + FN.ANK - lo - O0.y); } dy.push(m); }
  m = Math.max(m, floorY - O0.y); dy[P.c.n - 1] = m;
  begin(S, A, 'fence', P, { O0, D: V(), depth0: 0, depth1: 0, out: [0], hw1: A.hw, g1: A.g, fb1: A.fb, dy, fh: FN.FH, floorY, box }, FN.TB);
  A.t = A.t0 = FN.F0 / P.c.fps; A.f = FN.F0; A.hop = null; A.resv = null; A.relQ = null; A.fb = [null, null]; // 발은 난간 넘기 동안 동작이 옮긴다
  api.note(S, 'cc', null, 0, `난간 넘기 시작(받은 동작) · 너머 바닥 ${(y - floorY).toFixed(2)}m 아래`); return true; }
// 바닥으로 내려서기: 발이 바닥 가까이(NEAR_FLOOR)일 때 아래 입력
function tryExit(S, api, A) { const ff = A.fb.filter(Boolean); if (!ff.length || !A.hw[0] || !A.hw[1]) return false; const low = Math.min(...ff.map(p => p.y)); if (low - A.floorY > CC.NEAR_FLOOR) return false;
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
//   p3d-0.22.7(사용자 "닿을 수 있는 거리가 막히는 건 지루하다"): MOVE_MAX 0.40 → 0.80 · 몸이 많이 따라가면 그만큼 구간을 늘림(V_REACH m/s)
//   값은 모두 실험값: V_BODY = WASD로 몸을 옮기는 빠르기(m/s) · MOVE_MAX = 손발을 고를 때 몸이 저절로 따라가는 한계 · SHAPE = 동작의 골반 흔들림을 얼마나 · R_HAND/R_FOOT = 누른 자리에서 잡을 곳·디딜 곳을 찾는 거리
//   LEAN_IN = 손발이 닿게 하려고 몸을 쉬는 자리보다 벽 쪽으로 붙이는 한계(낮게 잡은 손 위로 몸을 올릴 때 — 쉬는 동작의 어깨는 손목보다 벽에서 20~30cm 뒤라 몸을 올리면 낮은 손이 먼저 닿지 않았다)
//   LEAN_V = WASD로 옮기는 동안 벽 쪽으로 붙이는 양이 바뀌는 빠르기(m/s — 한 걸음에 15cm 바뀌어 골반이 6m/s로 튀었다)
//   CHEST_UP = 가슴이 가장 높은 손보다 이만큼 위로는 안 감 · FOOT_HIP = 발이 골반보다 높아지지 않게(골반 − 발볼 최소) · TOP_T = 위로 더 못 가는데 W를 누르고 있으면 꼭대기 올라서기를 보는 시간 · CMD_T = 옮기는 중에 누른 것을 기다려 주는 시간 · SEG_T/SEG_V = 옮기는 구간의 최소 시간(초) · 손발 평균 빠르기 한계 · SEG_VPEAK = 가장 빠른 토막의 한계(m/s)
//   p3d-0.22.8 DIRECT = 닿는 범위 단계에서 '그냥 닿음'으로 보는 몸 따라감 한계(m — 이보다 많이 따라가거나 발을 떼면 '몸 쓰면 닿음')
export const PK = { CHEST_PRESS: 0.55, PRESS_GAP: 0.60, V_BODY: 0.45, MOVE_MAX: 0.80, V_REACH: 0.9, DIRECT: 0.15, SHAPE: 0.5, R_HAND: 0.15, R_FOOT: 0.20, CHEST_UP: 0.12, RAIL_CHEST: 0.55, RAIL_H: 1.0, FOOT_HIP: 0.05, TOP_T: 0.25, SEG_T: 0.3, SEG_V: 1.5, SEG_VPEAK: 2.5, CMD_T: 0.8, SEP_PICK: 0.10, MATCH_D: 0.09, MATCH_SEP: 0.06, REACH: 0.995, LEAN_IN: 0.15, LEAN_V: 0.4, JX_TOL: 3 * Math.PI / 180, JX_N: 16, JX_STEP: 0.03, JX_IT: 8 };
export const ccPickOn = S => ccOn(S) && !!S.opt.ccPick;
const LIMB = ['왼손', '오른손', '왼발', '오른발'];
const MOVES = [...new Set(Object.values(MV).flat())].flatMap(m => [clipName(m, false), clipName(m, true)]);
const FIRST_STEP = { minRise: 0.12, maxReach: 0.65, lip: 0.06, inset: 0.025, sole: 0.025, lift: 0.08, clearance: 0.10, time: 0.62 };
// p3d-0.18.37: UTA 서서 벽 붙기에서 빌려 쓰는 구간 — 30fps 자료(0.18.12·0.18.15를 만든 자료)의 장면 번호를 시간으로 읽어 자료의 fps에 맞춘다.
// 15fps 자료(16장면)에서는 [10,20]이 n > 20을 못 넘어 첫 디딤이 "동작 없음"이었다. 30fps 자료에서는 전과 같은 장면. OLDCCSEGFRAME = 전처럼(장면 번호 그대로)
const ENTER_SEG = { fps: 30, foot: [[10, 20], [0, 10]], hand: [[2, 9], [8, 18]] };
const enterSeg = (P, seg) => globalThis.OLDCCSEGFRAME || !P ? seg : seg.map(f => Math.round(f * P.c.fps / ENTER_SEG.fps));
// 손발 k가 떠 있는 구간들([fa, fb] — 첫 '0'부터 마지막 '0' 다음 장면까지, 이어진 것마다)
function runs(P, k) { P.ccRuns = P.ccRuns || []; if (P.ccRuns[k]) return P.ccRuns[k]; const s = P.c.eff && P.c.eff[k], n = P.c.n, R = [];
  if (s) { let a = -1; for (let f = 0; f <= n; f++) { const fr = f < n && s[f] === '0'; if (fr && a < 0) a = f; if (!fr && a >= 0) { if (f - a >= 3) R.push([a, Math.min(f, n - 1)]); a = -1; } } }
  return (P.ccRuns[k] = R); }
// 쉬는 동작의 첫 장면: 어깨·고관절(동작 틀)
function idleRef(S) { const P = actPrep(S.acts, CC.IDLE), F = P.F[0]; if (!P.ccHj) P.ccHj = [0, 1].map(e => F.hips.clone().add(rotY(V(e ? -DIM.hipW : DIM.hipW, -DIM.hipDrop, DIM.hipZ || 0), F.yaw))); return { P, F, hj: P.ccHj }; }
const planeOf = (v, n) => v.clone().addScaledVector(n, -v.dot(n));
// 몸 자리 맞추기: 벽 면 안의 자리 Op → 쉬는 동작의 원점 O(앞뒤는 toIdle과 같은 식 — 손 면과 발 면 사이) + 몸통이 지형에 든 만큼 뺌. 네 손발이 닿는 거리에서 넘친 양(ex)과 몸의 위아래 한계 넘침(lim)
// 손발 고르기의 몸통 공: 벽 쪽(n)으로 얼마나 빼야 상자에서 벗어나나 — 공으로 잰다(상자를 r만큼 키운 네모로 재면 상자 끝을 지나는 걸음에 뺀 양이 5cm에서 0으로 끊겨 골반이 튀었다). 벗어나 있으면 0 · OLDCCSPH = 네모로
//   p3d-0.24.2 돌린 상자(arenaRotation — 비스듬한 바위 면의 긴 손 턱)는 돌린 그대로 잰다(둘레 상자로 재면 법선 x 0.41 면의 1.26m 크랙이 벽 앞 26cm까지 막아 가슴이 못 올라갔다 — 하켄 암벽 R2)
const sphOutRot = (p, x, r, n) => { const R = x.arenaRotation, q = arenaLocal(x, p), h = R.half, cx = clamp(q.x, -h.x, h.x), cy = clamp(q.y, -h.y, h.y), cz = clamp(q.z, -h.z, h.z);
  const d = R.u.clone().multiplyScalar(q.x - cx).addScaledVector(R.v, q.y - cy).addScaledVector(R.normal, q.z - cz); if (d.lengthSq() >= r * r) return 0; const dl2 = d.lengthSq() - d.dot(n) ** 2; if (dl2 >= r * r) return 0;
  return Math.max(0, R.origin.dot(n) + Math.abs(R.u.dot(n)) * h.x + Math.abs(R.v.dot(n)) * h.y + Math.abs(R.normal.dot(n)) * h.z + Math.sqrt(r * r - dl2) - p.dot(n)); };
const sphOut = (p, x, r, n) => { if (globalThis.OLDCCSPH) return inBox(p, x, r) ? Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z) + r - p.dot(n) : 0; if (!inBox(p, x, r)) return 0; if (x.arenaRotation) return sphOutRot(p, x, r, n);
  const d = V(p.x - clamp(p.x, x.min.x, x.max.x), p.y - clamp(p.y, x.min.y, x.max.y), p.z - clamp(p.z, x.min.z, x.max.z)), dl2 = d.lengthSq() - d.dot(n) ** 2; if (dl2 >= r * r) return 0;
  return Math.max(0, Math.max(x.min.x * n.x, x.max.x * n.x) + Math.max(x.min.z * n.z, x.max.z * n.z) + Math.sqrt(r * r - dl2) - p.dot(n)); };
function bodyFit(S, A, Op, hw, fb, railRise = false) { const { F, hj } = idleRef(S), n = A.n, y = A.yaw, W = S.worldAll || S.world;
  const hk = [0, 1].filter(k => hw[k]), hk2 = hk.length ? hk : [0, 1], cw = hk2.reduce((s, k) => s + rotY(F.wrist[k], y).dot(n), 0) / hk2.length, cb = (rotY(F.ball[0], y).dot(n) + rotY(F.ball[1], y).dot(n)) / 2, hD = hk.length ? hk.reduce((s, k) => s + hw[k].dot(n), 0) / hk.length : cw, ff = fb.filter(Boolean); // p3d-0.18.5: 놓은 손(null)은 빼고
  const depth = ff.length ? (1 - CC.HAND_W) * (ff.reduce((s, p) => s + p.dot(n), 0) / ff.length - cb - hD + cw) : 0;
  const lean = clamp(Op.dot(n), -PK.LEAN_IN, 0), O = planeOf(Op, n).addScaledVector(n, hD - cw + depth + lean); let out = 0, why = '', tout = 0;
  for (const [p0, r, nm] of [[F.hips, CC.R_HIP, '골반'], [F.chest, CC.R_CHEST, '가슴'], [F.head, CC.R_HEAD, '머리']]) { const p = rotY(p0, y).add(O);
    for (const x of nearBoxes(W, p, r)) { const s2 = sphOut(p, x, r, n); if (s2 <= 0) continue; if (s2 <= CC.OUT_MAX) out = Math.max(out, s2); else why = `${nm}이 들어갈 자리가 없음(${x.name || '지형'})`; }
    if (W.terrain) tout = Math.max(tout, terrOut(W, p, r, n, A.floorY)); }
  if (!globalThis.OLDCCBRACEAPPROACH && A.groundChest !== undefined && A.groundFeet?.some(Boolean) && hk.length) {
    // 아래에서 밀어 올린 발이 가슴을 홀드 가까이 밀면 손목을 지날 공간을 남긴다.
    const chestDepth = rotY(F.chest, y).add(O).dot(n);
    const handDepth = Math.max(...hk.map(k => hw[k].dot(n)));
    out = Math.max(out, handDepth + BRACED_ENTER.chestGap - chestDepth);
  }
  O.addScaledVector(n, out);
  const ar = (DIM.upperArm + DIM.foreArm) * PK.REACH, lr = (DIM.thigh + DIM.shin) * PK.REACH, Jat = () => [rotY(F.sh[0], y).add(O), rotY(F.sh[1], y).add(O), rotY(hj[0], y).add(O), rotY(hj[1], y).add(O)];
  let J = Jat();
  // 접촉은 발볼에 있지만 다리 길이는 발목까지다. 받침을 밟는 발에 기존 발 각도의 차이를 더한다.
  const ankles = fb.map((p, e) => p && A.groundAnkle?.[e] && A.groundFeet?.[e] && A.fb[e]?.distanceToSquared(p) < 0.0004 ? p.clone().add(A.groundAnkle[e]) : p);
  const T = [hw[0], hw[1], ...ankles];
  // p3d-0.23.9 바위에서 몸통을 빼는 양(tout)은 잡은 손·디딘 발이 닿는 데까지만(처음에는 다 뺐다 — 팔이 안 닿게 되어 그 자리에서 다음 손발이 모두 막혔다:
  //   협곡 왼쪽 절리 입구 4.19m에서 탐색이 끝남 · 이 줄로 정상 도착). |t − (J + n·s)| ≤ 닿는 거리 를 만족하는 가장 큰 s
  if (tout > 0) { let sMax = tout; T.forEach((t, k) => { if (!t) return; const R = k < 2 ? ar : lr, d = t.clone().sub(J[k]), dn = d.dot(n), disc = dn * dn - d.lengthSq() + R * R; sMax = Math.min(sMax, disc < 0 ? 0 : Math.max(0, dn + Math.sqrt(disc))); });
    if (sMax > 0) { O.addScaledVector(n, sMax); out += sMax; J = Jat(); } }
  const ex = T.map((t, k) => (t ? t.distanceTo(J[k]) - (k < 2 ? ar : lr) : -1));
  const chestUp = !globalThis.OLDCCRAIL && (railRise || A.railRaised) && railCase(S, A, hw, fb) ? PK.RAIL_CHEST : PK.CHEST_UP;
  // 디딘 발이 잡은 손 가까이(PRESS_GAP 안) 올라와 있으면 손으로 눌러 일어설 수 있다 — 가슴 한계를 CHEST_PRESS로(M1: 골목 벽 돌 1.41에 서서 받침쇠 1.91을 누르고 띠 2.71을 잡기)
  const hTop = hk.length ? Math.max(...hk.map(k => hw[k].y)) : 99, fTop = ff.length ? Math.max(...ff.map(p => p.y)) : -99;
  const handChest = hTop + (hTop - fTop < PK.PRESS_GAP ? Math.max(chestUp, PK.CHEST_PRESS) : chestUp);
  const onGround = A.groundFeet?.some((fixed, e) => fixed && fb[e] && fb[e].y <= A.floorY + 0.14), groundChest = onGround ? A.groundChest ?? -Infinity : -Infinity;
  // 낮은 턱의 팔꿈치를 손 아래에 둘 수 있도록 위팔 길이에 맞춰 어깨 높이 여유를 둔다.
  // 땅을 딛고 있을 때만(M1: 땅에서 잡아 시작한 뒤 벽 위에서도 남아 몸을 눌렀다)
  const lowArmCap = !globalThis.OLDCCLOWELBOW && A.groundChest !== undefined && onGround && hk.length
    ? Math.min(...hk.map(k => hw[k].y + DIM.upperArm * 0.85 - (F.sh[k].y - F.chest.y))) : Infinity;
  const hipY = rotY(F.hips, y).add(O).y, chY = rotY(F.chest, y).add(O).y, lim = Math.max(0, chY - Math.min(Math.max(handChest, groundChest), lowArmCap)) - Math.max(0, (ff.length ? Math.max(...ff.map(p => p.y)) + PK.FOOT_HIP : -99) - hipY);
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
function project(S, A, Op0, hw, fb, leanOnly = false, ax = null, jt = null, railRise = false) { const n = A.n; let Op = planeOf(Op0, n).addScaledVector(n, clamp(Op0.dot(n), -PK.LEAN_IN, 0)), fit = bodyFit(S, A, Op, hw, fb, railRise);
  for (let it = 0; it < 24; it++) { const mv = V(); let bad = false;
    fit.ex.forEach((e, k) => { if (e > 1e-4) { bad = true; mv.add(fit.T[k].clone().sub(fit.J[k]).normalize().multiplyScalar(e)); } });
    if (Math.abs(fit.lim) > 1e-4) { bad = true; mv.y -= fit.lim; }
    if (!bad) break; if (ax) mv.addScaledVector(ax, -mv.dot(ax)); else if (leanOnly) { const dn = mv.dot(n); mv.copy(n).multiplyScalar(dn); } Op.add(mv.multiplyScalar(0.8)); Op.addScaledVector(n, clamp(Op.dot(n), -PK.LEAN_IN, 0) - Op.dot(n)); fit = bodyFit(S, A, Op, hw, fb, railRise); }
  const ok = !fit.why && fit.ex.every(e => e <= 2e-3) && Math.abs(fit.lim) <= 2e-3; let res = { Op, fit, ok };
  // 관절(jt — 쉬기·옮기기의 끝 자리): 닿는 자리를 찾은 뒤, 잡은 팔이 범위를 넘으면 넘침이 줄어드는 쪽으로 몸을 옮기며 다시 닿게 맞춘다 — 닿음이 깨지거나 넘침이 줄지 않으면 그만둔다.
  //   base·cap = 옮김의 기준 자리와 한계(닿는 자리가 cap 안이었으면 관절 때문에 cap을 넘지 않는다 — 관절이 새 "못 옮김"을 만들지 않게)
  if (jt && ok && jointOn(A)) for (let it = 0; it < PK.JX_IT; it++) { const m0 = Math.max(...res.fit.jx); if (!(m0 > PK.JX_TOL)) break; const d = jointStep(S, res.fit, A, ax); if (d.lengthSq() < 1e-8) break;
    const c = project(S, A, res.Op.clone().add(d), hw, fb, false, ax, null, railRise); if (!c.ok || Math.max(...c.fit.jx) >= m0 - 1e-4) break;
    if (jt.base && planeOf(c.Op.clone().sub(jt.base), n).length() > jt.cap && planeOf(res.Op.clone().sub(jt.base), n).length() <= jt.cap) break; res = c; }
  if (globalThis.CCJXDBG && jt) console.log(`  [관절 자리] jx ${fit.jx.map(v => (v * 180 / Math.PI).toFixed(1))} → ${res.fit.jx.map(v => (v * 180 / Math.PI).toFixed(1))} 옮김 ${planeOf(res.Op.clone().sub(Op), n).length().toFixed(3)}`);
  return res; }
const dirWord = (A, v) => { const r = A.n.clone().negate().cross(UP), x = v.dot(r), y = v.y; return Math.abs(y) >= Math.abs(x) ? (y > 0 ? '위로' : '아래로') : (x > 0 ? '오른쪽으로' : '왼쪽으로'); };
function pickIdle(S, api, A, tb) { const R = idleRef(S); turnToGrips(A); let Op = A.Ob; if (!Op) { const hk = [0, 1].filter(k => A.hw[k]); Op = hk.reduce((s, k) => s.add(A.hw[k]), V()).multiplyScalar(1 / hk.length).sub(rotY(hk.reduce((s, k) => s.add(R.F.wrist[k]), V()).multiplyScalar(1 / hk.length), A.yaw)); }
  const pj = project(S, A, Op, A.hw, A.fb, false, null, {}); A.Ob = pj.Op; A.fit = pj.fit; begin(S, A, 'idle', R.P, { O0: pj.fit.O, D: V(), depth0: 0, depth1: 0, out: [0], hw1: A.hw, g1: A.g, fb1: A.fb }, tb); setHands(S, A); }
// p3d-0.23.7 휜 바위면에서 몸이 면을 따라 돈다: 두 손이 다 잡았으면 몸이 보는 방향(A.n·A.yaw)을 두 손 턱 방향의 평균으로.
//   전에는 붙을 때 방향 그대로라 그 방향에서 45° 넘게 돈 턱(gripNear 0.7)은 바로 옆이어도 못 잡았다 — 협곡 R4 J2 절리 5.5m에서 세 길이 다 멈춤.
//   평평한 벽(두 턱 방향이 같음)은 그대로. 5° 안의 차이는 돌지 않음(몸이 떨지 않게) · 두 턱이 60° 넘게 벌어지면(모서리 양쪽) 돌지 않음
function turnToGrips(A) { const g = A.g; if (!g || !g[0] || !g[1] || !g[0].n || !g[1].n) return;
  const m = V(g[0].n.x + g[1].n.x, 0, g[0].n.z + g[1].n.z); if (m.lengthSq() < 1e-6 || g[0].n.dot(g[1].n) < 0.5) return; m.normalize();
  if (m.dot(A.n) > Math.cos(5 * Math.PI / 180)) return;
  A.n = m; A.yaw = Math.atan2(-m.x, -m.z); A.Ob = null; }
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
function pickPlan(S, api, A, k, T) {
  // p3d-0.22.10(맵 검사기가 찾음): 발도 다른 손도 바닥도 없이 한 손으로만 매달렸으면 그 손은 뗄 수 없다(사람은 못 함 — 전에는 하나뿐인 손이 1.2m 옆으로 옮겨졌다).
  //   그 자리를 누르면 빈손이 잡으러 간다(같은 판정 — 미리보기도 이것을 씀). 빈손으로도 안 되면 그 까닭
  if (k < 2 && A.hw[k] && !A.hw[1 - k] && !A.fb.some(Boolean) && !floorContacts(S, A).length) { const r = pickPlan(S, api, A, 1 - k, T); return r.why ? { ...r, why: `${LIMB[1 - k]}으로 잡아야 함(${LIMB[k]}은 하나뿐인 손) — ${r.why}` } : r; }
  const n = A.n, hw1 = A.hw.map(p => p && p.clone()), g1 = A.g.slice(), fb1 = A.fb.map(p => p && p.clone()), e = k % 2; let to, footBox;
  if (k < 2) { const g = gripNear(S, api, T, n, PK.R_HAND); if (!g) return { why: '잡을 곳 없음' }; to = api.anchorAt(S, e, g);
    const m = matchOn(A, g, e) && to.distanceTo(A.hw[1 - e]) < PK.SEP_PICK ? matchGrip(S, api, A, g, e, T) : null; if (m && m.why) return m; let sep = PK.SEP_PICK; if (m) { to = m.to; g1[e] = m.g; sep = PK.MATCH_SEP; } else g1[e] = g;
    if (A.hw[e] && to.distanceTo(A.hw[e]) < 0.03) return { why: '이미 잡고 있음' }; if (A.hw[1 - e] && to.distanceTo(A.hw[1 - e]) < sep) return { why: '다른 손과 너무 붙음' }; hw1[e] = to; }
  else { const f = footAt(S, T, n, A.floorY); if (!f) return { why: '디딜 곳 없음' }; to = f.p;
    // 발볼 공이 지형에 들면(튀어나온 판 바로 밑 · 턱 윗면에 걸침) 6cm 안에서 가까운 쪽부터 위·아래로 틈을 찾는다 — 그 자리에 두면 끝 걸음에 빼던 발이 10cm 튀었다. OLDCCFOOTGAP = 전처럼
    if (!globalThis.OLDCCFOOTGAP && solid(S.worldAll || S.world, to, CC.CLEAR_RF)) { let ok = false; for (let i = 1; i <= 12 && !ok; i++) { const dy = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.01, f2 = footAt(S, T.clone().setY(to.y + dy), n, A.floorY); if (f2 && !solid(S.worldAll || S.world, f2.p, CC.CLEAR_RF)) { to = f2.p; ok = true; } } if (!ok) return { why: '발 넣을 틈이 없음' }; }
    // 손이 잡고 있는 자리의 발 면은 막는다(사용자 결정 ⑤ — 손을 놓은 뒤엔 쓸 수 있다). 긴 턱(창턱 1.8m)은 손에서 CC.FOOT_HAND_GAP 넘게 떨어진 곳이면 디딜 수 있다(M1)
    if (A.g.some(g => g && g.edge && (g.edge.box === f.box || (f.box.terrain && Math.abs(g.p.y - to.y) < 0.12)) && Math.hypot(g.p.x - to.x, g.p.z - to.z) < CC.FOOT_HAND_GAP)) return { why: '손이 잡고 있는 홀드' };
    const o = A.fb[1 - e]; if (o && to.distanceTo(o) < 0.08) return { why: '다른 발과 너무 붙음' }; if (A.fb[e] && to.distanceTo(A.fb[e]) < 0.03) return { why: '이미 디디고 있음' }; fb1[e] = to; footBox = f.box; }
  const W = S.worldAll || S.world, key = k < 2 ? 'wrist' : 'ball', from = limbFrom(A, k);
  const d = from ? to.clone().sub(from) : V();
  let best = null, stepQ;
  for (const nm of MOVES) { const P = actPrep(S.acts, nm); if (!P) continue; for (const [fa, fb] of runs(P, k)) { const dC = rotY(P.F[fb][key][e].clone().sub(P.F[fa][key][e]), A.yaw), c = dC.distanceTo(d); if (!best || c < best.c) best = { P, nm, fa, fb, c }; } }
  // 전용 벽 이동 클립이 없을 때, 바닥을 딛고 있는 짧은 한 손 이동에는 UTA 서서 붙기의 손 뻗는 구간을 쓴다.
  if (!best && !globalThis.OLDCCBRACEDHAND && k < 2 && A.hw.every(Boolean) && A.fb.every(Boolean) &&
      A.groundFeet?.some((fixed, i) => fixed && A.fb[i].y <= A.floorY + 0.14) && d.length() <= 0.45 && Math.abs(d.y) <= 0.20) {
    const P = actPrep(S.acts, CC.ENTER[0]), [fa, fb] = enterSeg(P, ENTER_SEG.hand[e]);
    if (P && P.c.n > fb) {
      const travel = rotY(P.F[fb].wrist[e].clone().sub(P.F[fa].wrist[e]), A.yaw);
      best = { P, nm: P.name, fa, fb, c: travel.distanceTo(d), bracedHand: true };
    }
  }
  // 지면에서 처음 발을 올릴 땐 이미 벽에 붙은 자세의 이동보다 UTA 서서 벽 붙기의 발 구간을 우선한다.
  if ((!best || !globalThis.OLDCCKNEELEAD) && !globalThis.OLDCCFIRSTSTEP && footBox && A.groundFeet?.[e] && from.y <= (globalThis.OLDCCBRACEAPPROACH ? A.floorY : A.braceFootY?.[e] ?? A.floorY) + 0.14 && A.hw.every(Boolean) && A.fb[1 - e] && Math.abs(T.y - footBox.max.y) <= FIRST_STEP.lip) {
    const P = actPrep(S.acts, CC.ENTER[0]), [fa, fb] = enterSeg(P, ENTER_SEG.foot[e]);
    const landing = to.clone().addScaledVector(n, -CC.FOOT_OFF - FIRST_STEP.inset).setY(footBox.max.y + FIRST_STEP.sole);
    const rise = landing.clone().sub(from);
    const room = !solid(W, landing, FIRST_STEP.sole - 0.001) && inBox(landing.clone().setY(footBox.max.y - 0.001), footBox);
    if (P && P.c.n > fb && room && rise.y >= FIRST_STEP.minRise && rise.length() <= FIRST_STEP.maxReach && landing.distanceTo(A.fb[1 - e]) >= 0.08) {
      best = { P, nm: P.name, fa, fb, c: rotY(P.F[fb].ball[e].clone().sub(P.F[fa].ball[e]), A.yaw).distanceTo(rise) };
      to = fb1[e] = landing;
      d.copy(rise);
      stepQ = Q().setFromAxisAngle(UP, A.yaw);
    }
  }
  let pj = project(S, A, A.Ob, hw1, fb1, false, null, { base: A.Ob, cap: PK.MOVE_MAX }), cut = null;
  // p3d-0.19.1 발 떼고 당겨 뻗기(사용자 "닿을 수 있는데 살짝 아쉬운 부분은 보정으로"): 손이 디딘 발 때문에(다리가 다 펴져) 닿지 않으면 그 발을 떼고 다른 손으로 당겨 뻗는다 — 한 발 먼저, 안 되면 두 발. 다른 손이 잡고 있을 때만
  if (!pj.ok && k < 2 && A.hw[1 - e] && !pj.fit.why) { const tf = [2, 3].filter(i => fb1[i - 2] && pj.fit.ex[i] > -0.02).sort((a, b) => pj.fit.ex[b] - pj.fit.ex[a]), tries = tf.map(i => [i - 2]); if (tf.length) tries.push([0, 1].filter(j => fb1[j]));
    for (const c of tries) { const fb2 = fb1.map((p, j) => (c.includes(j) ? null : p)), p2 = project(S, A, A.Ob, hw1, fb2, false, null, { base: A.Ob, cap: PK.MOVE_MAX }); if (p2.ok) { pj = p2; cut = c; c.forEach(j => { fb1[j] = null; }); break; } } }
  if (globalThis.CCDBG && !pj.ok) console.log(`  [못 닿음] ${LIMB[k]} ex ${pj.fit.ex.map(v => v.toFixed(3))} lim ${pj.fit.lim.toFixed(3)} ${pj.fit.why} out ${pj.fit.out.toFixed(3)} J ${pj.fit.J.map(p => p.toArray().map(v => v.toFixed(2)).join(",")).join(" ")} T ${pj.fit.T.map(p => p ? p.toArray().map(v => v.toFixed(2)).join(",") : "-").join(" ")}`); if (!pj.ok) { if (pj.fit.why) return { why: pj.fit.why };
    // 무엇이 막는지: 다 펴진(넘침 −2cm 안) 다른 손발 · 몸 높이 한계(임시 문구)
    const taut = [0, 1, 2, 3].filter(i => i !== k && pj.fit.T[i] && pj.fit.ex[i] > -0.02), ft = taut.filter(i => i >= 2).length, hd = taut.filter(i => i < 2).length;
    const by = ft ? (ft === 2 ? '두 발이 낮아요' : `${LIMB[taut.find(i => i >= 2)]}이 다 펴졌어요`) : hd ? `${LIMB[taut[0]]}이 다 펴졌어요` : Math.abs(pj.fit.lim) > 2e-3 ? '몸을 더 올릴 수 없어요' : '';
    return { why: `${LIMB[k]}이 닿지 않음${by ? ' — ' + by : '(몸을 옮겨도)'}`, taut }; }
  const mv = planeOf(pj.Op.clone().sub(A.Ob), n); if (mv.length() > PK.MOVE_MAX) return { why: `몸을 ${dirWord(A, mv)} 옮기면 닿아요(${(mv.length() * 100).toFixed(0)}cm)`, hint: mv };
  if (!best) return { why: '동작 없음' };
  // 몸(골반)의 길: 지금 골반 → 끝 자리의 쉬는 골반, 동작의 골반 흔들림을 더해서 · 지나갈 몸통이 지형에 들면 그만큼 뺀다
  // 시작 골반 = 지난 걸음의 몸 자리(b.pos는 늘 그 걸음의 골반 − hipY). 옮김이 끝난 바로 다음 걸음에 기다리던 클릭이 나가면 쉬기 걸음이 한 번도 돌지 않아 A.O가 앞 동작의 원점이었다 —
  //   "쉬기 동작의 골반 + 앞 동작의 원점"에서 출발해 몸이 한 걸음 16 ~ 61cm 튀고 0.3초 동안 돌아왔다(사용자 기록 p3d-0.18.2 90초에 8번). OLDCCHS = 전처럼
  const b0 = S.body.pos, R = idleRef(S), Hs = globalThis.OLDCCHS ? rotY(lerpF(A.P, 'hips', A.f), A.yaw).add(A.O) : V(b0.x, b0.y + DIM.hipY, b0.z).sub(bodyOff(A)), He = rotY(R.F.hips, A.yaw).add(pj.fit.O), P = best.P, out = [];
  const apex = stepQ && !globalThis.OLDCCKNEELEAD ? from.clone().lerp(to, 0.20) : null;
  if (apex) {
    // 원본에서 무릎이 가장 올라간 구간까지 발을 몸 가까이서 든 뒤 돌 위로 이동한다.
    apex.y = Math.max(to.y + 0.08, Hs.y - 0.17);
    const depth = Math.max(Hs.dot(n) - 0.28, to.dot(n) + 0.08);
    apex.addScaledVector(n, depth - apex.dot(n));
  }
  for (let f = best.fa; f <= best.fb; f++) { const O = segO(A, P, best.fa, best.fb, f, Hs, He), Fr = P.F[f]; let o = 0;
    for (const [p0, r, nm] of [[Fr.hips, CC.R_HIP, '골반'], [Fr.chest, CC.R_CHEST, '가슴'], [Fr.head, CC.R_HEAD, '머리']]) { const p = rotY(p0, A.yaw).add(O);
      for (const x of nearBoxes(W, p, r)) { const s2 = sphOut(p, x, r, n); if (s2 <= 0) continue; if (s2 <= CC.OUT_MAX) o = Math.max(o, s2); else return { why: `${nm}이 지나갈 자리가 없음(${x.name || '지형'})` }; } }
    out.push(o); }
  // 틀 빠르기: 동작 구간이 짧고 옮김이 크면(0.2초에 37cm — 발 4.8m/s) 늦춘다. 구간 ≥ SEG_T · 손발 평균 ≤ SEG_V(실험값). OLDCCRATE = 동작 빠르기 그대로
  const segT = (best.fb - best.fa) / P.c.fps, needT = Math.max(stepQ ? FIRST_STEP.time : PK.SEG_T, d.length() / PK.SEG_V, He.distanceTo(Hs) / PK.V_REACH), rate0 = Math.min(1, segT / needT);
  // 동작 속 손발이 앞쪽에 몰려 움직이면(0.1초에 32cm) 평균만으로는 부족 — 길을 12토막으로 재어 가장 빠른 토막도 SEG_VPEAK 아래로
  const path = (f, start, end) => {
    if (apex) return kneeLeadFoot(start, apex, end, (f - best.fa) / (best.fb - best.fa), e);
    const p = limbAt(P, key, e, [best.fa, best.fb], f, start, end, A.yaw);
    if (best.bracedHand) return bracedHandArc(p, n, f, best.fa, best.fb);
    return stepQ ? firstStepArc(p, n, f, best.fa, best.fb) : p;
  };
  let pk = 0; { const S1 = k < 2 ? hw1[e] : fb1[e]; if (from) { let q0 = path(best.fa, from, S1); for (let i = 1; i <= 12; i++) { const ff = best.fa + (best.fb - best.fa) * i / 12, q = path(ff, from, S1); pk = Math.max(pk, q.distanceTo(q0) / ((best.fb - best.fa) / 12 / P.c.fps)); q0 = q; } } }
  const rate = globalThis.OLDCCRATE ? 1 : Math.min(rate0, pk > PK.SEG_VPEAK ? PK.SEG_VPEAK / pk : 1);
  // 몸통 빼기는 장면마다 따로 재서 한 장면에 17cm가 0이 되기도 했다(골반 한 걸음 20m/s) — 앞뒤로 CLEAR_V 기울기를 넘지 않게 넓힌다. 끝에 남은 양은 쉬는 자세로 섞이며 거둔다. OLDCCOUTENV = 전처럼
  // 옮기는 손발의 길이 튀어나온 판을 지날 때 걸음마다 빼면 늦다(발끝이 띠에 6.8cm) — 길을 장면마다 재어 앞뒤로 CLEAR_V 기울기로 넓힌 양을 미리 뺀다. OLDCCCLRPLAN = 전처럼
  let cpl = null; if (!globalThis.OLDCCCLRPLAN && from) { const S1 = k < 2 ? hw1[e] : fb1[e], r = k < 2 ? CC.CLEAR_RH : CC.CLEAR_RF, sl = CC.CLEAR_V / (P.c.fps * rate), c0 = [];
    for (let f = best.fa; f <= best.fb; f++) c0.push(Math.min(CC.CLEAR_MAX, clearNeed(W, path(f, from, S1), n, r)));
    cpl = c0.map((_, i) => Math.min(i * sl, (c0.length - 1 - i) * sl, Math.max(...c0.map((c, j) => c - Math.abs(i - j) * sl)))); }
  if (!globalThis.OLDCCOUTENV) { const sl = CC.CLEAR_V / (P.c.fps * rate), o0 = out.slice(); for (let i = 0; i < out.length; i++) for (let j = 0; j < o0.length; j++) out[i] = Math.max(out[i], o0[j] - Math.abs(i - j) * sl); }
  const fromQ = stepQ && S.rig.bones[e ? 'foot.R' : 'foot.L'].getWorldQuaternion(Q());
  return { cut, rate, cpl, seg: [best.fa, best.fb], k, P, name: best.nm, Hs, He, Oend: pj.Op, Ofit: pj.fit.O, out, hw1, g1, fb1, mv, cost: best.c, stepQ, fromQ, apex, bracedHand: best.bracedHand, D: V(), O0: A.O.clone(), depth0: 0, depth1: 0 }; }
function bracedHandArc(p, n, f, fa, fb) {
  const lift = Math.sin(Math.PI * clamp((f - fa) / (fb - fa), 0, 1)) ** 2;
  return p.addScaledVector(n, 0.075 * lift).addScaledVector(UP, 0.055 * lift);
}
function kneeLeadFoot(from, apex, to, u, side) {
  const liftEnd = side ? 0.68 : 0.60;
  return u < liftEnd
    ? from.clone().lerp(apex, sm(u / liftEnd))
    : apex.clone().lerp(to, sm((u - liftEnd) / (1 - liftEnd)));
}
function firstStepArc(p, n, f, fa, fb) {
  const lift = Math.sin(Math.PI * (f - fa) / (fb - fa)) ** 2;
  p.y += FIRST_STEP.lift * lift;
  return p.addScaledVector(n, FIRST_STEP.clearance * lift);
}
// 구간의 장면 f에서 동작의 원점: 골반이 Hs → He를 잇고 동작의 골반 흔들림(앞뒤 끝을 잇는 선에서 벗어난 만큼)을 SHAPE만큼
function segO(A, P, fa, fb, f, Hs, He) { const u = sm((f - fa) / Math.max(1e-6, fb - fa)), h = g => rotY(lerpF(P, 'hips', g), A.yaw), hf = h(f), chord = h(fa).lerp(h(fb), u);
  return Hs.clone().lerp(He, u).addScaledVector(hf.clone().sub(chord), PK.SHAPE).sub(hf); }
// 옮기는 걸음: 고른 손발만 떠 있는 구간에 옮기고 나머지는 고정
function segStep(S, dt, api, A) { const K = S.climb, b = S.body, pl = A.plan, P = A.P, [fa, fb] = pl.seg, fps = P.c.fps, W = S.worldAll || S.world;
  const f = Math.min(fa + A.t * fps * (pl.rate || 1), fb); A.f = f; const oi = Math.min(pl.out.length - 1, f - fa), out = globalThis.OLDCCOUTENV ? pl.out[Math.round(oi)] || 0 : (pl.out[Math.floor(oi)] || 0) + ((pl.out[Math.ceil(oi)] || 0) - (pl.out[Math.floor(oi)] || 0)) * (oi - Math.floor(oi));
  A.O = segO(A, P, fa, fb, f, pl.Hs, pl.He).addScaledVector(A.n, out);
  const k = pl.k, e = k % 2, fr = f > fa && f < fb;
  for (const i of [0, 1]) { const h0 = limbFrom(A, i), f0 = limbFrom(A, 2 + i); A.ht[i] = k === i ? limbAt(P, 'wrist', i, [fa, fb], f, h0, pl.hw1[i], A.yaw) : A.hw[i] ? A.hw[i].clone() : null; A.ft[i] = k === 2 + i ? (f0 ? limbAt(P, 'ball', i, [fa, fb], f, f0, pl.fb1[i], A.yaw) : (f >= fb ? pl.fb1[i].clone() : null)) : (A.fb[i] ? A.fb[i].clone() : null); }
  if (pl.bracedHand) bracedHandArc(A.ht[e], A.n, f, fa, fb);
  if (pl.apex) A.ft[e] = kneeLeadFoot(A.fb[e], pl.apex, pl.fb1[e], (f - fa) / (fb - fa), e);
  else if (pl.stepQ) firstStepArc(A.ft[e], A.n, f, fa, fb);
  A.O.add(bodyOff(A)); freeLimbs(S, A, P, f, dt, k); // p3d-0.18.5: 앉기·엉덩이 빼기 · 놓은 손발
  if (fr && pl.cpl) { A.clr = A.clr || [0, 0, 0, 0]; const ci = Math.min(pl.cpl.length - 1, f - fa), i0 = Math.floor(ci), c = pl.cpl[i0] + ((pl.cpl[Math.ceil(ci)] || 0) - pl.cpl[i0]) * (ci - i0); A.clr[k] = Math.max(A.clr[k], c); }
  if (k < 2) { if (fr) clearOut(W, A, k, A.ht[k], A.n, CC.CLEAR_RH, dt); else if (A.clr) A.clr[k] = 0; } else if (A.ft[e]) { if (fr) clearOut(W, A, k, A.ft[e], A.n, CC.CLEAR_RF, dt); else if (A.clr) A.clr[k] = 0; }
  // 끝 장면까지 빼던 양을 0으로 거둔다(남은 시간 × CLEAR_V까지만) — 끝 걸음에 고정 자리로 튀지 않게. OLDCCFOOTGAP = 전처럼
  if (fr && A.clr && !globalThis.OLDCCFOOTGAP) { const cap = (fb - f) / fps * CC.CLEAR_V, x = A.clr[k]; if (x > cap) { (k < 2 ? A.ht[k] : A.ft[e]).addScaledVector(A.n, cap - x); A.clr[k] = cap; } }
  if (k < 2) { const H = K.hands[k]; if (fr) { H.st = 'reach'; H.edge = pl.g1[k].edge; H.goal.copy(pl.hw1[k]); H.w.copy(A.ht[k]); } else if (f >= fb) { H.st = 'hold'; H.edge = pl.g1[k].edge; H.grip.copy(pl.g1[k].p); H.n.copy(pl.g1[k].n); H.goal.copy(pl.hw1[k]); H.w.copy(pl.hw1[k]); } }
  const hips = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O); b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  if (f < fb - 1e-6) return;
  A.hw = pl.hw1.map(p => p && p.clone()); A.g = pl.g1.slice(); A.fb = pl.fb1.map(p => p && p.clone()); A.Ob = pl.Oend.clone(); if (A.clr) A.clr.fill(0); if (k < 2 && A.hf) A.hf[k] = null; if (k >= 2 && A.ff) A.ff[k - 2] = null;
  if (k >= 2 && A.groundFeet) A.groundFeet[e] = !!pl.stepQ;
  if (pl.stepQ && A.groundAnkle) A.groundAnkle[e] = V(0, DIM.ankleY, -DIM.ballZ).applyQuaternion(pl.stepQ);
  if (pl.stepQ && A.ori) A.ori[k] = pl.stepQ.clone();
  api.note(S, 'cc', null, 0, `${LIMB[k]} 옮김 끝`); toIdle(S, api, A, CC.TB); }
// 쉬는 동안: 누른 손발 → 옮기기 · WASD → 몸의 자리. 꼭대기·내려서기로 넘기면 true
function pickTick(S, inp, dt, api, A) { const K = S.climb; if (A.mode === 'fence') return false; // 난간 넘기 동안은 입력을 받지 않는다(1.2초)
  A.carryReach = null;
  if (A.catchJoin && !inp.auto) { const click = A.catchJoin; A.catchJoin = null; joinAirCatch(S, api, A, click); }
  if (A.railRaised && !railCase(S, A, A.hw, A.fb)) A.railRaised = false;
  if (A.cmd && K.tick - A.cmd.t > PK.CMD_T * 120) { if (A.cmd.impactCarry) api.note(S, 'cc', 'hand', A.cmd.k, `${LIMB[A.cmd.k]} 잡지 못함: 재잡기 시간 지남`); A.cmd = null; }
  // p3d-0.18.5: 뛰기 · 앉기 · 몸 쓰기 키 · 놓기 · 발 없는 매달림
  buTick(S, inp, A, dt); if (A.hop) return hopTick(S, inp, dt, api, A); if (jumpTick(S, inp, dt, api, A)) return true; if (A.hop) return false; sitTick(S, api, A, dt); if (A.rjWait) return true;
  if (A.resv && K.tick - A.resv.t > K5.RESV_T * 120) A.resv = null;
  if (A.relQ) { A.relQ = A.relQ.filter(q => K.tick - q.t <= PK.CMD_T * 120); if (!A.relQ.length) A.relQ = null; }
  if (A.mode !== 'idle') return false;
  // 같은 걸음에 들어온 놓기(Q·E 함께)는 차례로 모두 — 앞 것이 한 손만 놓으면 쉬는 자세로, 뒤 것이 남은 손을 놓으면 뛰기 기다림·땅
  if (A.relQ) { const qs = A.relQ; A.relQ = null; for (const q of qs) { if (releaseLimb(S, api, A, q)) return true; if (A.rjWait) return true; } }
  // p3d-0.19.1 뛰려고 앉은 동안: 누른 손은 뛴 뒤 공중에서 그 턱을 잡으러 간다(예약) · 방향 키는 뛸 방향이라 몸을 옮기지 않는다
  if (A.pj || A.wjPush) { const c = A.cmd; if (c && c.k < 2 && !c.impactCarry) { A.cmd = null; A.resv = { i: c.k, p: c.p.clone(), t: K.tick }; api.note(S, 'cc', null, 0, `${LIMB[c.k]} 예약: 뛰면 잡으러 감`); } return false; }
  floorRestTick(S, A, inp, dt); hangTick(S, A, inp, dt);
  if (A.cmd?.impactCarry && !inp.auto) {
    const c = A.cmd, result = joinAirCatch(S, api, A, { type: 'hand', i: c.k, p: c.p, t: c.t }, true);
    if (result === true) A.cmd = null;
    else if (result !== '닿지 않음' && result !== '손을 뻗는 중') { A.cmd = null; K.ccWhy = result; api.note(S, 'cc', 'hand', c.k, `${LIMB[c.k]} 잡지 못함: ${result}`); }
  }
  if (A.cmd && !A.cmd.impactCarry && !inp.auto) { const c = A.cmd; A.cmd = null; const pl = pickPlan(S, api, A, c.k, c.p);
    if (pl.why) { K.ccWhy = pl.why; api.note(S, 'cc', null, 0, `${LIMB[c.k]} 못 옮김: ${pl.why}`, pl.hint ? { hint: pl.hint.toArray().map(v => +v.toFixed(3)) } : undefined);
      // p3d-0.18.7: 닿지 않는 위쪽 홀드를 누른 손은 RESV_T 동안 예약 — 그 안에 Space로 뛰면 뛰는 동안 그 손이 그 홀드로 간다(옛 쉬운 조작의 예약과 같은 뜻). OLDCCHOP = 없음
      if (!c.impactCarry && !globalThis.OLDCCHOP && c.k < 2 && /닿/.test(pl.why) && c.p.y > Math.max(-99, ...A.hw.filter(Boolean).map(p => p.y)) - 0.05) { A.resv = { i: c.k, p: c.p.clone(), t: K.tick }; api.note(S, 'cc', null, 0, `${LIMB[c.k]} 예약: ${K5.RESV_T}초 안에 Space로 뛰면 잡으러 감`); } }
    else { begin(S, A, 'move', pl.P, pl, CC.TB); A.t = 0; if (pl.cut) { A.ff = A.ff || [null, null]; for (const j of pl.cut) { if (A.fb[j]) A.ff[j] = A.fb[j].clone(); A.fb[j] = null; if (A.groundFeet) A.groundFeet[j] = false; } api.note(S, 'cc', null, 0, `${pl.cut.map(j => LIMB[2 + j]).join('·')} 떼고 당겨 뻗음`); } api.note(S, 'cc', null, 0, `${LIMB[pl.k]} 옮김`, { clip: `${pl.name} [${pl.seg}]`, d: +pl.cost.toFixed(3), D: pl.mv.toArray().map(v => +v.toFixed(3)) }); K.ccWhy = null; return false; } }
  // WASD: 몸만 옮긴다(손발 그대로) — 닿는 범위·위아래 한계 안에서. 축마다 따로 보아 막힌 쪽만 멈춘다
  const cx = (inp.cx || 0) * (inp.cxSign || 1), cy = inp.cy || 0; if (inp.auto || (!cx && !cy)) { A.blockT = 0; return false; }
  const r = A.n.clone().negate().cross(UP), step = PK.V_BODY * dt; let moved = false, upBlocked = false, dnBlocked = false;
  for (const [ax, s] of [[r, cx], [UP, cy]]) { if (!s) continue; const prev = A.fit || bodyFit(S, A, A.Ob, A.hw, A.fb), P0 = A.Ob.clone().addScaledVector(ax, Math.sign(s) * step);
    const raise = ax === UP && s > 0 && !globalThis.OLDCCRAIL && railCase(S, A, A.hw, A.fb);
    const bad = f2 => f2.ex.some((e2, i) => e2 > 1e-3 && e2 > prev.ex[i] - 1e-6) || f2.jx.some((e2, i) => e2 > PK.JX_TOL && e2 > prev.jx[i] + 1e-4) || (Math.abs(f2.lim) > 1e-3 && Math.abs(f2.lim) >= Math.abs(prev.lim) - 1e-6) || (f2.why && !prev.why);
    let pj = project(S, A, P0, A.hw, A.fb, true, null, null, raise); if (bad(pj.fit) && !globalThis.OLDCCSLIDE) { const p2 = project(S, A, P0, A.hw, A.fb, true, ax, null, raise); if (planeOf(p2.Op.clone().sub(P0), A.n).length() <= step * 1.5) pj = p2; }
    const Op = pj.Op, l0 = clamp(A.Ob.dot(A.n), -PK.LEAN_IN, 0), dl = Op.dot(A.n) - l0, lv = PK.LEAN_V * dt; if (Math.abs(dl) > lv) Op.addScaledVector(A.n, Math.sign(dl) * lv - dl);
    const fit = Math.abs(dl) > lv ? bodyFit(S, A, Op, A.hw, A.fb, raise) : pj.fit, worse = bad(fit);
    if (worse) { if (globalThis.CCDBG) console.log(`  [몸 막힘] ${ax === UP ? (s > 0 ? "위" : "아래") : "옆"} ex ${fit.ex.map(v => v.toFixed(3))} lim ${fit.lim.toFixed(3)} ${fit.why} lean ${Op.dot(A.n).toFixed(3)} J ${fit.J.map(p => p.toArray().map(v => v.toFixed(2)).join(",")).join(" ")} T ${fit.T.map(p => p ? p.toArray().map(v => v.toFixed(2)).join(",") : "-").join(" ")}`); if (ax === UP) { if (s > 0) upBlocked = true; else dnBlocked = true; } continue; }
    if (raise) A.railRaised = true;
    A.Ob = Op; A.fit = fit; moved = true; }
  if (moved) { const pl = A.plan; pl.O0 = A.fit.O.clone(); }
  A.blockT = (upBlocked || dnBlocked) && !moved ? (A.blockT || 0) + dt : 0;
  if (A.blockT >= PK.TOP_T) { A.blockT = 0; if (upBlocked) { A.topWhy = null; if (tryTop(S, api, A)) return true; A.fenceWhy = null; if (tryFence(S, api, A)) return true; const why = `위로 더 못 감${A.topWhy ? ' · 올라서기: ' + A.topWhy : ''}${A.fenceWhy ? ' · 넘기: ' + A.fenceWhy : ''}`; if (K.ccWhy !== why) { K.ccWhy = why; api.note(S, 'cc', null, 0, why); } }
    else if (dnBlocked && tryExit(S, api, A)) return true; }
  return false; }
// 명령(climb.js command): 손·발을 누른 자리 — 쉬는 동안 바로, 옮기는 중이면 CMD_T 기다려 준다(새로 누른 것이 앞 것을 바꾼다)
export function ccCommand(S, c) { const K = S.climb, A = K.act;
  // 사다리 위에서는 손발 클릭을 받지 않는다(W·S·Space로만)
  if (A?.lad || A?.pole || A?.bars || A?.duck || A?.step) return false;
  if (A?.cmd?.impactCarry && (c.type === 'hand' || ((c.type === 'handCancel' || (c.type === 'release' && c.limb === 'hand')) && A.cmd.k === c.i))) A.cmd = null;
  if (!globalThis.OLDCCTWOCATCH && (c.type === 'handCancel' || (c.type === 'release' && c.limb === 'hand')) && A?.catchJoin?.i === c.i) A.catchJoin = null;
  if (!globalThis.OLDCCTWOCATCH && (c.type === 'handCancel' || (c.type === 'release' && c.limb === 'hand' && !K.on))) {
    if (K.ccAirClicks) K.ccAirClicks[c.i] = null;
    if (K.ccClick?.type === 'hand' && K.ccClick.i === c.i) K.ccClick = null;
    if (c.type === 'handCancel') return false;
  }
  // p3d-0.18.5: 벽에 붙기 전(바닥·공중)에 누른 손·발 = 그 홀드로 붙기 · 뛰어 잡기(이 걸음의 ccEnterTick → clickTick이 본다). OLDCCCLICK = 전처럼(아무것도 안 함)
  if (!K.on && ccPickOn(S) && !globalThis.OLDCCCLICK && c.p && c.p[1] > -50 && (c.type === 'hand' || c.type === 'foot')) {
    const click = { type: c.type, i: c.i, p: V(...c.p), t: K.tick, w: c.w ? V(...c.w) : null };
    if (!globalThis.OLDCCTWOCATCH && !S.body.onGround && c.type === 'hand') { K.ccAirClicks ||= [null, null]; K.ccAirClicks[c.i] = click; }
    else K.ccClick = click;
    K.ccWhy = null; return true;
  }
  if (!A || A.kind !== 'cc' || !A.pick) return false;
  // p3d-0.18.5: 놓기(Q·E = 손 · Shift + Q·E = 발) — 쉬는 동안 바로, 옮기는 중이면 끝난 뒤(CMD_T 안). OLDCCREL = 전처럼(무시)
  // p3d-0.18.6: 한 걸음에 Q·E가 함께 오면(main.js가 둘을 같은 명령 목록에 넣는다) 둘 다 줄에 둔다 — 전에는 한 칸이라 뒤 것(E)만 남아 왼손이 안 놓였다(사용자 기록 2026-12-06). OLDCCRELQ = 전처럼(한 칸)
  if (c.type === 'release') { if (!globalThis.OLDCCREL) { const q = { limb: c.limb, i: c.i, t: K.tick }; A.relQ = globalThis.OLDCCRELQ ? [q] : (A.relQ || []).filter(r => r.limb !== q.limb || r.i !== q.i).concat([q]); } return true; }
  if (!c.p || (c.type !== 'hand' && c.type !== 'foot')) return false; if (c.p[1] < -50) return true;
  if (!globalThis.OLDCCTWOCATCH && c.type === 'hand' && A.mode === 'idle' && A.cat && !A.hw[c.i] && K.tick - A.cat.started <= K5.CATCH_T * 120) {
    A.catchJoin = { type: 'hand', i: c.i, p: V(...c.p), t: K.tick }; return true;
  }
  A.cmd = { k: (c.type === 'foot' ? 2 : 0) + c.i, p: V(...c.p), t: K.tick }; return true; }

// ── p3d-0.18.5 옛 키를 동작 중심 등반으로(사용자 2026-12-06: "기존에 있던 키 넣는건 한번에 해도 되는거 아냐?" · 땅에서 W로 붙기는 빼고 "어디서부터 시작할지 내가 직접 컨트롤") ──
//   ① 바닥에서 홀드를 누르면 그 손이 그 홀드를 잡으며 붙는다(다른 손은 동작이 놓는 자리 가까이의 잡을 곳 · X + 누름 = 그 발을 그 자리에 두고 붙음). 닿지 않으면 까닭을 기록에 남긴다(붙지 않는다).
//   ② Q·E = 그 손 놓기(남은 손으로 매달림 — 발이 없으면 팔이 거의 펴질 때까지 가라앉음) · 마지막 손을 놓으면 벽을 떠남(바닥 가까이면 섬, 아니면 떨어짐) · Shift + Q·E = 그 발 떼기.
//   ③ Space = 뛰기(파워 점프 켬: 누르는 동안 앉기 + 게이지 · 떼면 뜀 / 끔: 누르면 뜀). 뜨면 벽 문맥을 떠나 물리 공중 — 떠 있는 동안 누른 홀드가 팔 닿는 데 오면 그 손으로 잡고 돌아온다(0.8초 기다림).
//      두 손을 놓은 뒤 RJ_WIN 안의 Space = 발로 뛰기(옵션 relJump — 물리 방식과 같은 값 · climb.js CL.RJ_*).
//   ④ X·C·1·2(옵션 bodyKeys) = 지금 동작 위에 엉덩이 빼기 · 상체 빼기 · 몸 틀기를 더한다(잡은 손이 닿는 데까지만).
//   값은 모두 실험값(개발 쪽 임시): CLICK_T = 떠 있을 때 누른 홀드를 기다리는 시간 · FOOT_IN = 누른 발 자리와 동작이 놓는 발 자리의 한계 · CATCH_R = 잡는 손의 어깨–손목 거리 한계(팔 길이 배) · CATCH_V = 그보다 빠르면 못 잡음(m/s)
//   FOOT_CATCH = 잡을 때 발끝에서 이만큼 안의 벽면이면 디딤 · CATCH_FAR = 높이로는 닿을 때 앞뒤·옆으로 더 봐주는 거리(p3d-0.19.2) · CATCH_FAR_DN = 잡을 곳이 어깨보다 이만큼 아래까지만 그것을 봐줌 · CATCH_T = 공중에서 잡은 손이 잡을 곳으로 섞이는 시간 · HANG_V = 발 없이 매달린 몸이 가라앉는 빠르기 · FREE_* = 놓은 손발이 늘어지는 자리·빠르기 · NOFOOT_V = 발 없이 뛰는 빠르기의 한계(물리 방식의 매달림 0.13m)
//   BU_HIP = X의 엉덩이 빼기(m) · BU_BACK = 그때 가슴을 벽 쪽으로 되돌리는 몫 · BU_LEAN = C의 상체 젖힘 · BU_TW = 1·2의 틀기 · BU_RATE = 따라가는 빠르기(1/s) · JUMP_V = 파워 점프 끔의 뛰는 빠르기
export const K5 = { CLICK_T: 0.8, FOOT_IN: 0.40, CATCH_R: 1.02, CATCH_V: 5.0, FOOT_CATCH: 0.25, CATCH_T: 0.12, CATCH_FAR: 0.20, CATCH_FAR_DN: 0.30, FREE_ROT_T: 0.25, FREE_PF: 0.5, FOOT_YAW_OK: 0.61, FOOT_YAW_MAX: 1.05, FOOT_YAW_V: 4.0, FOOT_YAW_HI: 2.3, FOOT_TERR_R: 0.02, FOOT_TERR_STEP: 0.2, HEAD_CLR: 0.30, HANG_V: 0.35, HANG_SLACK: 0.02, FREE_V: 2.5, FREE_DOWN: 0.55, FREE_OUT: 0.10, FREE_LEG: 0.85,
  NOFOOT_V: 1.6, BU_HIP: 0.12, BU_BACK: 0.7, BU_LEAN: 20 * Math.PI / 180, BU_TW: 25 * Math.PI / 180, BU_RATE: 4, JUMP_V: 2.45, RESV_T: 2.0, HOP_G: 9.81, HOP_HAND_V: 4.0 };
const pjOn = S => (!!S.opt.powerJump || !!globalThis.POWERJUMP) && !globalThis.NOPOWERJUMP, rjOn = S => (!!S.opt.relJump || !!globalThis.RELJUMP) && !globalThis.NORELJUMP;
const rightOf = n => n.clone().negate().cross(UP);
// 바닥·공중의 누름 하나를 본다. 붙거나 잡으면 true
function clickTick(S, inp, api) { const K = S.climb, b = S.body, c = K.ccClick; if (inp.auto) return false; const air = !b.onGround;
  // p3d-0.22.2 누르고 나서 땅에서 Space를 누르고 있는 동안(앉아 게이지를 모으는 동안)은 기다리는 시간을 세지 않는다 — 게이지를 끝까지 모으면 0.9초라 뛰기도 전에 누름이 사라졌다(부두 캐노피)
  if (!air && inp.jump) c.t = K.tick;
  if (K.tick - c.t > K5.CLICK_T * 120) { if (c.air && !c.done) api.note(S, 'cc', null, 0, `잡지 못함: ${c.air}`, { limb: c.type, i: c.i }); K.ccClick = null; return false; }
  if (!air && c.gTried) return false; // 바닥에서는 한 번만 본다(그 뒤 0.8초 안에 뛰면 공중에서 다시 본다)
  const r = air ? airCatch(S, api, c) : groundEnter(S, api, c);
  if (r === true) { K.ccClick = null; return true; }
  if (!air) { c.gTried = true; if (r) api.note(S, 'cc', null, 0, `붙지 못함: ${r}`, { limb: c.type, i: c.i }); K.ccWhy = r; }
  else if (r) { if (c.air !== r) c.air = r; if (/반대쪽|아님|없음|빨라서|손으로/.test(r)) { api.note(S, 'cc', null, 0, `잡지 못함: ${r}`, { limb: c.type, i: c.i }); K.ccClick = null; } }
  return false; }
// 누른 자리의 벽 바깥 방향 n(수평) · 손이면 잡을 곳
function wallOf(S, api, c) { const W = S.worldAll || S.world, b = S.body;
  if (c.type === 'hand') { const r = api.resolveGrip(W, c.p); if (!r) return { why: '잡을 곳이 아님' }; const n = r.n.clone().setY(0); if (n.lengthSq() < 0.5) return { why: '잡을 곳이 아님' }; n.normalize();
    const g = gripNear(S, api, r.p, n, PK.R_HAND); return g ? { n, g } : { why: '손이 들어갈 자리가 없음' }; }
  const o = V(b.pos.x, b.pos.y + 1.0, b.pos.z), d = c.p.clone().sub(o), L = d.length(); if (L < 1e-3) return { why: '디딜 곳 없음' };
  const h = rayBoxes(W, o, d.divideScalar(L), L + 0.05); if (!h || Math.abs(h.n.y) > 0.3) return { why: '디딜 벽면이 아님' }; return { n: h.n.clone().setY(0).normalize() }; }
// p3d-0.20.0 땅에서 허리 높이 난간(제4양수장 짐 난간 — 발판 위 0.92m)을 누르면 매달려 붙지 않고 선 채 왼손 짚고 뛰어넘는다(받은 동작 GV.CLIP = UTA 91cm 담 넘기 —
//   LazyVault는 다리가 60~80cm 높이로 지나가 아래가 막힌 0.92m 난간을 뚫었다). 장면 0~GV.END(넘어 선 데까지) · 시작 장면은 선 거리로 고른다(lazyPlan) · 남은 어긋남은 GV.RISE 장면 동안 몸이 미끄러져 든다(GV.SLIDE까지).
//   지형과의 틈 GV.CLEARANCE: 91cm 담에 맞춘 동작이라 무릎이 난간 앞면 6cm 앞을 스쳐 올라간다(LV의 8cm로는 막혔다).
//   난간인가는 railCase와 같은 조건(손 너머 30cm · 위 25cm가 빔)으로 본다. 높이 GV.MIN ~ PK.RAIL_H 밖이거나 넘을 수 없으면 null(보통 붙기로) · 넘을 수 없는 까닭은 c.vaultWhy
const GV = { CLIP: 'UTA Fence_91cm_JumpOver', HAND: 0, END: 23, RISE: 3, MIN: 0.55, SLIDE: 0.30, CLEARANCE: 0.04, WRIST: [0.07, -0.03] };
function groundVault(S, api, c, gi, i, n, yaw, floorY) {
  if (!ccPickOn(S) || S.opt.ccFence === false || globalThis.OLDCCFENCE) return null;
  const h = gi.p.y - floorY; if (h < GV.MIN || h > PK.RAIL_H) return null;
  const W = S.worldAll || S.world, outward = rightOf(n).multiplyScalar(i ? -1 : 1);
  if (solid(W, gi.p.clone().addScaledVector(n, -0.30).addScaledVector(UP, 0.25))) return null;
  // p3d-0.22.0 깊은 단(부두 하역장 0.88m · 깊이 3m)은 난간이 아님: 모서리 안 0.6m 윗면 바로 아래가 차 있으면 넘지 않고 보통 붙기(올라서기)로
  if (solid(W, gi.p.clone().addScaledVector(n, -0.6).addScaledVector(UP, -0.05))) return null;
  const other = gripNear(S, api, gi.p.clone().addScaledVector(outward, CC.SEP + 0.06), n, PK.R_HAND, e => !sameEdge(e, gi.edge));
  if (!other) return null;
  // 짚는 손(GV.HAND)의 손목 = 앞 모서리에서 GV.WRIST(앞 · 위 m). 동작에서 오른 무릎은 손목 면을 손목보다 4cm 낮게 지나 5cm 뒤에야 담 높이에 닿는다 — 손목은 모서리보다 앞 · 담 윗면보다 조금 아래.
  //   매달려 잡는 손목 자리(앞 5cm·아래 6cm)는 동작 전체가 3cm 낮아 무릎이 모서리를 뚫었고, 윗면 안쪽(뒤 5cm)은 더 뚫었다
  const K = S.climb, b = S.body, g1 = i ? [other, gi] : [gi, other], hw = g1.map((g, e) => e === GV.HAND ? g.p.clone().addScaledVector(n, GV.WRIST[0]).addScaledVector(UP, GV.WRIST[1]) : api.anchorAt(S, e, g));
  const fb0 = ['L', 'R'].map(s => worldPos(S.rig.bones[`toe.${s}`]));
  const keep = { act: K.act, on: K.on };
  K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null;
  const A = K.act = { kind: 'cc', pick: true, yaw, n, hw, g: g1, fb: fb0, groundFeet: null, lead: 0, out: 0, floorY, ht: hw.map(p => p.clone()), ft: fb0.map(p => p.clone()), O: V(), w: 0, hw1: null, groundVault: true };
  if (!startLazy(S, api, A, W, gi.p.y)) { c.vaultWhy = A.fenceWhy; K.act = keep.act; K.on = keep.on; return null; }
  b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
  for (const F of K.feet) { F.st = 'free'; F.load = 0; }
  K.ccWhy = null; return true;
}
const BRACED_ENTER = { heightGap: 0.33, minHip: 0.59, maxShift: 0.38, footTolerance: 0.12, approach: 0.16, chestGap: 0.22, handArc: 0.075 };
// 낮은 턱은 동작의 끝 손 높이 대신 현재 어깨에서 닿는지, 발을 디딘 채 자세를 만들 수 있는지 검사한다.
function bracedGroundPlan(S, api, P, O0, gi, i, n, yaw, floorY) {
  const W = S.worldAll || S.world, B = S.rig.bones, opposite = 1 - i;
  const endFrame = P.F[P.c.n - 1], { F } = idleRef(S), hips = worldPos(B.hips);
  const reach = (DIM.upperArm + DIM.foreArm) * PK.REACH;
  const shoulders = ['L', 'R'].map(s => worldPos(B[`upperArm.${s}`]));
  const anchor = api.anchorAt(S, i, gi);
  // 발을 유지한 채 몸을 옮기는 후보도 본다. 실제 닿음과 골반 이동 한계는 project와 아래 조건으로 검사한다.
  const approachReach = reach + (globalThis.OLDCCBRACEAPPROACH ? 0 : BRACED_ENTER.approach);
  if (anchor.distanceTo(shoulders[i]) > approachReach) return null;
  const prediction = rotY(endFrame.palm[opposite], yaw).add(O0).setY(gi.p.y);
  const outward = rightOf(n).multiplyScalar(i ? -1 : 1);
  const same = edge => !sameEdge(edge, gi.edge);
  let other = gripNear(S, api, prediction, n, CC.SNAP_IN, same);
  const separated = g => g && api.anchorAt(S, opposite, g).clone().sub(anchor).dot(outward) >= CC.SEP;
  if (!separated(other)) other = gripNear(S, api, gi.p.clone().addScaledVector(outward, CC.SEP + 0.06), n, PK.R_HAND, same);
  // p3d-0.22.7 클라이밍장: 시작 홀드가 둘로 나뉘어 있으면(같은 턱이 아님) 다른 손은 옆 홀드로
  //   p3d-0.23.0 자연 지형: 동작이 놓는 자리에서 가장 가까운 턱이 누른 턱 자신이면(짧은 바위 턱 18~26cm) 옆 턱을 못 찾았다 — 누른 턱은 빼고 찾는다(rock 낮은 턱 0/6)
  if (!separated(other)) { const far = [gripNear(S, api, prediction, n, CC.SNAP_IN, e => sameEdge(e, gi.edge)), gripNear(S, api, gi.p.clone().addScaledVector(outward, CC.SEP + 0.06), n, PK.R_HAND)]; other = far.find(separated) || other; }
  if (!separated(other)) return null;
  const g1 = i ? [other, gi] : [gi, other];
  const hw1 = g1.map((g, e) => api.anchorAt(S, e, g));
  if (hw1[opposite].distanceTo(shoulders[opposite]) > approachReach) return null;

  const fb1 = ['L', 'R'].map(s => worldPos(B[`toe.${s}`]));
  // p3d-0.22.12 모서리 끝에 서면 발끝이 면 밖으로 나간다(부두 R8 21.6m 섬 → 22.8m 착지 — 사람은 발끝을 내밀고 선다) — 발끝 아니면 발목 아래가 디디면 된다
  const onGround = p => { const stand = groundWalk(W, p.x, p.z, p.y, 0.02, 0.06); return stand.box && Math.abs(stand.y - p.y) <= BRACED_ENTER.footTolerance; };
  if (fb1.some((p, e) => !onGround(p) && !onGround(worldPos(B[`foot.${'LR'[e]}`]).setY(p.y)))) return null;
  // 지면에 체중을 싣고 낮은 창턱을 잡을 때는, 매달림의 손 높이 제한 대신 서 있던 자세의 가슴 높이까지 허용한다.
  const groundChest = globalThis.OLDCCBRACEHEIGHT ? undefined : hips.y + F.chest.y - F.hips.y;
  const groundAnkle = groundChest === undefined ? null : ['L', 'R'].map((s, e) => worldPos(B[`foot.${s}`]).sub(fb1[e]));
  const A = { pick: true, n, yaw, g: g1, fb: fb1, groundFeet: [true, true], groundChest, groundAnkle, floorY };
  const hipLocal = rotY(F.hips, yaw), brace = planeOf(hips.clone().sub(hipLocal), n);
  // When both grips are to one side, shift weight toward them while keeping the ground contacts.
  if (!globalThis.OLDCCARMTORSO) {
    const across = rightOf(n), handCenter = hw1[0].clone().lerp(hw1[1], 0.5);
    brace.addScaledVector(across, clamp(handCenter.sub(hips).dot(across), -0.16, 0.16));
  }
  const depth = bodyFit(S, A, brace, hw1, fb1).O.dot(n);
  brace.addScaledVector(n, clamp(hips.dot(n) - hipLocal.dot(n) - depth, -PK.LEAN_IN, 0));
  const upright = groundChest === undefined ? null : project(S, A, brace, hw1, fb1, false, UP, {});
  const hold = upright?.ok ? upright : project(S, A, brace, hw1, fb1, false, null, {});
  const end = hipLocal.add(hold.fit.O);
  const move = end.clone().sub(hips);
  if (!hold.ok || end.y < floorY + BRACED_ENTER.minHip || move.length() > BRACED_ENTER.maxShift || Math.hypot(move.x, move.z) > PK.MOVE_MAX) return null;
  const hipY = groundChest === undefined ? null : [hips.y, end.y];
  const D = end.sub(rotY(endFrame.hips, yaw).add(O0));
  return { P, name: P.name, O0, D, hw1, g1, cost: anchor.distanceTo(shoulders[i]), fb1, brace: hold.Op, groundChest, groundAnkle, hipY };
}

// ① 바닥에서 누른 홀드로 붙기: 일반 턱은 기존 손 목표를 쓰고, 낮은 턱은 두 발을 디딘 자세에서 맞춘다.
function groundEnter(S, api, c) { const b = S.body, w = wallOf(S, api, c); if (w.why) return w.why; const { n, g: gi } = w, i = c.i, foot = c.type === 'foot', r = rightOf(n);
  const ref = gi ? gi.p : c.p; if (V(b.pos.x - ref.x, 0, b.pos.z - ref.z).dot(n) < 0.05) return '벽의 반대쪽';
  const yaw = Math.atan2(-n.x, -n.z), floorY = b.pos.y, fi = foot ? footAt(S, c.p, n, floorY) : null; if (foot && !fi) return '디딜 곳 없음';
  if (!foot && gi && groundVault(S, api, c, gi, i, n, yaw, floorY)) return true;
  let best = null, why = '';
  // p3d-0.18.7(사용자 결정 2026-12-06 "직접 뛰게"): 누른 홀드로 붙기는 선 채 닿는 동작(앞 것)만 — 뛰어 매달리는 동작(뒤 것)이 높은 턱을 알아서 뛰어 잡던 것. 높으면 Space로 뛰며 누르면 공중에서 잡는다(airCatch). OLDCCGJUMP = 전처럼
  for (const name of globalThis.OLDCCGJUMP ? CC.ENTER : CC.ENTER.slice(0, 1)) { if (best) break; const P = actPrep(S.acts, name); if (!P) continue; const F0 = P.F[0], Fe = P.F[P.c.n - 1], hip0 = rotY(F0.hips, yaw), O0 = V(b.pos.x - hip0.x, floorY, b.pos.z - hip0.z);
    const pp = [0, 1].map(e => rotY(Fe.palm[e], yaw).add(O0)), g1 = [null, null]; let bad = '', cost = 0;
    if (gi) { const dv = gi.p.clone().sub(pp[i]), dn = dv.dot(n), inPl = dv.clone().addScaledVector(n, -dn), d = Math.hypot(inPl.length(), dn * CC.DEPTH_W);
      if (name === CC.ENTER[0] && dv.y < -BRACED_ENTER.heightGap && !globalThis.OLDCCBRACEDENTER) {
        best = bracedGroundPlan(S, api, P, O0, gi, i, n, yaw, floorY);
        if (best) break;
        why = c.vaultWhy ? `난간 넘기: ${c.vaultWhy}` : '낮은 턱에 손발을 맞출 수 없어요';
        continue;
      }
      if (dn < -CC.DEPTH_MAX) { why = why || '벽에 더 다가가야 닿아요'; continue; } if (dn > CC.DEPTH_MAX) { why = why || '벽에 너무 붙었어요'; continue; }
      if (d > CC.SNAP_IN) { const up = inPl.y, sd = inPl.dot(r); why = why || (Math.abs(up) >= Math.abs(sd) ? (up > 0 ? (globalThis.OLDCCGJUMP ? '너무 높아요' : '너무 높아요 — Space로 뛰면서 누르세요') : '너무 낮아요') : `몸을 ${sd > 0 ? '오른쪽' : '왼쪽'}으로 옮기면 닿아요`); continue; }
      g1[i] = gi; cost += 2 * d; }
    for (const e of gi ? [1 - i] : [0, 1]) { const far = q => !g1[1 - e] || api.anchorAt(S, e, q).distanceTo(api.anchorAt(S, 1 - e, g1[1 - e])) >= CC.SEP;
      let g = gripNear(S, api, pp[e], n, CC.SNAP_IN); if (g && !far(g)) { const g0 = g; g = gripNear(S, api, pp[e], n, CC.SNAP_IN, x => sameEdge(x, g0.edge)); } if (g && !far(g)) g = null;
      if (!g) { bad = `${e ? '오른' : '왼'}손이 잡을 곳 없음`; break; } g1[e] = g; cost += g.d; }
    if (bad) { why = why || bad; continue; }
    const hw1 = [0, 1].map(e => api.anchorAt(S, e, g1[e])), D = hw1[0].clone().sub(rotY(Fe.wrist[0], yaw).add(O0)).add(hw1[1].clone().sub(rotY(Fe.wrist[1], yaw).add(O0))).multiplyScalar(0.5);
    let fb1 = null; if (foot) { fb1 = [0, 1].map(e => footOn(S, rotY(Fe.ball[e], yaw).add(O0).add(D), n, floorY)); const dF = fi.p.distanceTo(rotY(Fe.ball[i], yaw).add(O0).add(D));
      if (dF > K5.FOOT_IN) { why = why || '발이 닿지 않음'; continue; } if (g1.some(g => g.edge.box === fi.box)) { why = why || '손이 잡을 홀드'; continue; }
      fb1[i] = fi.p.clone(); if (fb1[1 - i] && fb1[1 - i].distanceTo(fi.p) < 0.08) fb1[1 - i] = null; cost += 2 * dF; }
    best = { P, name, O0, D, hw1, g1, cost, fb1 }; }
  if (!best) return why || '붙을 동작 없음';
  enterWith(S, api, best, n, yaw, floorY); api.note(S, 'cc', null, 0, `${LIMB[(foot ? 2 : 0) + i]}부터 붙음`); return true; }
// ③ 떠 있는 동안 누른 홀드: 그 손의 어깨에서 닿으면(CATCH_R) 그 손으로 잡고 동작 중심 등반으로 돌아온다. 다른 손은 빈손 · 발은 발끝 가까이(FOOT_CATCH)에 벽면이 있으면 디딤. 아직 닿지 않으면 null(기다림)
function airGrip(S, api, c, matched = null, maxSpeed = K5.CATCH_V) { const b = S.body, B = S.rig.bones; if (c.type !== 'hand') return '공중에서는 손으로 잡아요'; const w = matched || wallOf(S, api, c); if (w.why) return w.why; const { n, g: gi } = w, i = c.i;
  if (matched) {
    const W = S.worldAll || S.world, up = gi.edge.up || UP;
    if (solid(W, gi.p.clone().addScaledVector(up, .03).addScaledVector(n, -.02)) || solid(W, gi.p.clone().addScaledVector(up, -.04).addScaledVector(n, .05))) return '손이 들어갈 자리가 없음';
  }
  const ar = DIM.upperArm + DIM.foreArm, sh = worldPos(B[`upperArm.${i ? 'R' : 'L'}`]), to = api.anchorAt(S, i, gi);
  // 벽의 반대쪽인가는 그 손의 어깨로 본다(몸의 기준점 b.pos는 뛰는 동안 벽면 가까이 있어 턱의 앞 모서리보다 안쪽 — 벽에서 뛰어 위 턱을 누르면 '벽의 반대쪽'이었다). OLDCCCATCHSIDE = 전처럼
  if (globalThis.OLDCCCATCHSIDE ? V(b.pos.x - gi.p.x, 0, b.pos.z - gi.p.z).dot(n) < 0.02 : V(sh.x - gi.p.x, 0, sh.z - gi.p.z).dot(n) < -0.10) return '벽의 반대쪽';
  // p3d-0.19.2(사용자 "벽에 딱 붙지 않아도 높이가 비슷하면 조금 떨어져서도 잡게"): 높이로는 닿는데(어깨에서 잡을 곳까지 위로 팔 길이 안) 앞뒤·옆으로만 모자라면 CATCH_FAR까지는 잡는다 — 몸은 잡은 뒤 매달린 자리로 섞여 들어간다(뛰며 몸을 앞으로 내미는 것). c.miss = 가장 덜 모자랐던 거리(진단)
  { const lim = ar * K5.CATCH_R, dy = to.y - sh.y, hz = Math.hypot(to.x - sh.x, to.z - sh.z), hzLim = dy <= lim && dy > -K5.CATCH_FAR_DN ? Math.sqrt(lim * lim - Math.max(0, dy) ** 2) + K5.CATCH_FAR : -1;
    if (to.distanceTo(sh) > lim && hz > hzLim) { c.miss = Math.min(c.miss ?? 9, hzLim < 0 ? to.distanceTo(sh) - lim : hz - hzLim); return '닿지 않음'; } }
  if (b.vel.length() > maxSpeed) return '너무 빨라서 못 잡음';
  return { i, n, g: gi, to, click: c };
}
function airCatch(S, api, c) { const grip = airGrip(S, api, c); return typeof grip === 'string' ? grip : startAirCatch(S, api, [grip]); }
function joinAirCatch(S, api, A, click, carried = false) {
  if (carried ? S.climb.tick - click.t > K5.CLICK_T * 120 : S.climb.tick - A.cat.started > K5.CATCH_T * 120) { if (carried) return '재잡기 시간 지남'; api.note(S, 'cc', 'hand', click.i, `${LIMB[click.i]} 공중 이어 잡기 종료: 시간 지남`); return false; }
  let grip = airGrip(S, api, click); let why = typeof grip === 'string' ? grip : '';
  const other = 1 - click.i;
  if (!why && A.n.dot(grip.n) < .7) why = '양손 벽 방향이 다름';
  if (!why && A.hw[other] && grip.to.distanceTo(A.hw[other]) < PK.SEP_PICK) {
    if (!sameEdge(grip.g.edge, A.g[other]?.edge)) why = '다른 손과 너무 붙음';
    else { const match = matchGrip(S, api, A, grip.g, click.i, click.p); if (match.why) why = match.why; else { grip = airGrip(S, api, click, { n: A.n, g: match.g }); if (typeof grip === 'string') why = grip; } }
  }
  // p3d-0.22.10: 잡은 직후(CATCH_T) 누른 둘째 손이 공중 잡기로는 닿지 않으면 보통 손 옮기기(몸 따라감 — 미리보기와 같은 판정)로 한 번 더 본다
  if (why === '닿지 않음' && !carried) { A.cmd = { k: click.i, p: click.p.clone(), t: S.climb.tick }; return false; }
  if (why) { if (carried) return why; api.note(S, 'cc', 'hand', click.i, `${LIMB[click.i]} 잡지 못함: ${why}`); return false; }
  if (carried && worldPos(S.rig.bones[`hand.${click.i ? 'R' : 'L'}`]).distanceTo(grip.to) >= 0.02) { A.carryReach = { i: click.i, to: grip.to }; return '손을 뻗는 중'; }
  const cat = A.cat;
  A.hw[click.i] = grip.to; A.g[click.i] = grip.g; if (A.hf) A.hf[click.i] = null;
  pickIdle(S, api, A, CC.TB_IN); A.cat = { ...cat, hands: A.hw.flatMap((p, i) => p ? [i] : []) };
  if (carried && S.opt.impactHandPin !== false && !globalThis.OLDIMPACTHANDPIN) {
    const H = S.climb.hands[click.i], hand = S.rig.bones[`hand.${click.i ? 'R' : 'L'}`];
    H.impactFrame = { owner: { active: true }, edge: grip.g.edge, grip: grip.g.p.clone(), wrist: grip.to.clone(), q: hand.getWorldQuaternion(Q()) };
  }
  api.note(S, 'cc', 'hand', click.i, `${LIMB[click.i]}으로 이어 잡음(공중)`); return true;
}
// 한 손의 빗나간 클릭이 반대 손의 유효 클릭을 덮지 않는다. 공중에서 보낸 명령은 착지하면 끝낸다.
function airClicksTick(S, inp, api) {
  const K = S.climb, clicks = K.ccAirClicks;
  if (S.body.onGround) { for (const c of clicks) if (c) api.note(S, 'cc', 'hand', c.i, `${LIMB[c.i]} 공중 잡기 종료: 착지${c.air ? `(${c.air}${c.miss ? ` ${Math.round(c.miss * 100)}cm` : ''})` : ''}`); K.ccAirClicks = null; return false; }
  if (inp.auto) return false;
  const ready = [];
  for (const c of clicks.filter(Boolean).sort((a, b) => a.t - b.t || a.i - b.i)) {
    if (K.tick - c.t > K5.CLICK_T * 120) { api.note(S, 'cc', 'hand', c.i, `${LIMB[c.i]} 잡지 못함: ${c.air || '시간 지남'}`); clicks[c.i] = null; continue; }
    const grip = airGrip(S, api, c);
    if (typeof grip !== 'string') ready.push(grip);
    else { c.air = grip; if (/반대쪽|아님|없음|빨라서|손으로/.test(grip)) { api.note(S, 'cc', 'hand', c.i, `${LIMB[c.i]} 잡지 못함: ${grip}`); clicks[c.i] = null; } }
  }
  if (!ready.length) { if (!clicks.some(Boolean)) K.ccAirClicks = null; return false; }
  if (ready.length === 2) {
    const first = ready[0], second = ready[1]; let why = '';
    if (first.n.dot(second.n) < .7) why = '양손 벽 방향이 다름';
    else if (first.to.distanceTo(second.to) < PK.SEP_PICK) {
      if (!sameEdge(first.g.edge, second.g.edge)) why = '다른 손과 너무 붙음';
      else {
        const g = [null, null]; g[first.i] = first.g;
        const match = matchGrip(S, api, { n: first.n, g }, second.g, second.i, second.click.p);
        if (match.why) why = match.why;
        else { const checked = airGrip(S, api, second.click, { n: second.n, g: match.g }); if (typeof checked === 'string') why = checked; else ready[1] = checked; }
      }
    }
    if (why) { api.note(S, 'cc', 'hand', second.i, `${LIMB[second.i]} 잡지 못함: ${why}`); ready.pop(); }
  }
  K.ccAirClicks = null; K.ccClick = null;
  return startAirCatch(S, api, ready);
}
// p3d-0.21.1 tb = 매달림으로 섞여 드는 시간(배관 꼭대기에서 건너 잡기는 길게 — pole.js catchHang)
function startAirCatch(S, api, grips, tb = CC.TB_IN) { const K = S.climb, b = S.body, B = S.rig.bones, n = grips[0].n;
  const W = S.worldAll || S.world, yaw = Math.atan2(-n.x, -n.z), fl = floorBelow(W, V(b.pos.x, b.pos.y + 0.3, b.pos.z)), floorY = fl.y > -50 ? fl.y : b.pos.y - 5;
  const wr = ['L', 'R'].map(s => worldPos(B[`hand.${s}`])), toe = ['L', 'R'].map(s => worldPos(B[`toe.${s}`])), hw = [null, null], g = [null, null];
  for (const grip of grips) { hw[grip.i] = grip.to; g[grip.i] = grip.g; }
  const fb = toe.map(p => { const q = footAt(S, p, n, floorY); return q && !grips.some(grip => q.box === grip.g.edge.box) && q.p.distanceTo(p) < K5.FOOT_CATCH ? q.p : null; });
  const vLat = b.vel.dot(rightOf(n)); b.reach = false;
  K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0; for (const F of K.feet) { F.st = 'free'; F.load = 0; }
  const R = idleRef(S), center = V(), reference = V();
  for (const grip of grips) { center.add(grip.to); reference.add(rotY(R.F.wrist[grip.i], yaw)); }
  const Ob = planeOf(center.sub(reference).divideScalar(grips.length), n);
  const A = K.act = { kind: 'cc', pick: true, yaw, n, hw, g, fb, hf: [null, null], ff: [null, null], lead: 0, out: 0, floorY, ht: [null, null], ft: [null, null], O: V(), w: 0, hw1: null, Ob };
  for (const e of [0, 1]) { if (!hw[e]) A.hf[e] = wr[e].clone(); if (!fb[e]) A.ff[e] = toe[e].clone(); }
  pickIdle(S, api, A, tb); A.cat = { k: grips[0].i, hands: grips.map(grip => grip.i), started: K.tick }; A.jHeld = true; swingStart(A, vLat);
  api.note(S, 'cc', null, 0, `${grips.map(grip => LIMB[grip.i]).join('·')}으로 잡음(공중)`, { feet: fb.filter(Boolean).length }); return true; }
// 손발의 시작 자리(놓은 손발은 늘어진 자리)
const limbFrom = (A, k) => (k < 2 ? A.hw[k] || (A.hf && A.hf[k]) : A.fb[k - 2] || (A.ff && A.ff[k - 2])) || null;
const stepTo = (p, tg, d) => { const v = tg.clone().sub(p), l = v.length(); if (l <= d) p.copy(tg); else p.addScaledVector(v, d / l); return p; };
// 발 없이 매달린 다리(받은 동작 CC.HANG_LEGS 첫 장면): 골반에서 발볼까지 — 동작의 몸 방향 앞이 +z(벽 쪽)인 틀로. 없으면 null
function hangLegRef(S) { const P = actPrep(S.acts, CC.HANG_LEGS); if (!P) return null; if (!P.ccLeg) { const F = P.F[0]; P.ccLeg = [0, 1].map(e => rotY(F.ball[e].clone().sub(F.hips), -F.yaw)); } return P.ccLeg; }
// 놓은 손은 어깨 아래로 · 뗀 발은 고관절 아래로 늘어진다(목표 쪽으로 FREE_V까지). skip = 지금 옮기는 손발
function freeLimbs(S, A, P, f, dt, skip = -1) { const r = rightOf(A.n);
  for (const e of [0, 1]) { if (A.hw[e] || skip === e || !A.hf || !A.hf[e]) continue; if (A.carryReach?.i === e && A.cmd?.impactCarry) { A.ht[e] = stepTo(A.hf[e], A.carryReach.to, K5.HOP_HAND_V * dt).clone(); continue; } if (A.hop && A.hop.c && A.hop.c.i === e) { A.ht[e] = stepTo(A.hf[e], A.hop.c.to, K5.HOP_HAND_V * dt).clone(); continue; }
    // p3d-0.24.0 망치 손(piton.js가 걸음마다 정하는 자리)
    if (A.hamAt && A.hamAt.e === e) { A.ht[e] = stepTo(A.hf[e], A.hamAt.p, A.hamAt.v * dt).clone(); continue; } const tg = rotY(lerpF(P, 'sh', f, e), A.yaw).add(A.O).add(V(0, -K5.FREE_DOWN, 0)).addScaledVector(A.n, K5.FREE_OUT).addScaledVector(r, (e ? 1 : -1) * 0.08);
    A.ht[e] = stepTo(A.hf[e], tg, K5.FREE_V * dt).clone(); }
  const swR = swingRot(A);
  // p3d-0.19.2(사용자 "매달려 있을 때 다리가 어딘가에 디디고 있지 않으면 자세가 이상해"): 뗀 발의 자리를 받은 동작 UTA Ledge_Climb_HangingIdle(발 없이 매달림)의 발볼 자리(골반에서 — 0.94m 아래 · 벽 쪽 4cm · 무릎은 벽 쪽으로 조금 굽음)로.
  //   전에는 골반 아래 FREE_LEG(0.85m — 다리 길이보다 길어 다리가 곧게 펴짐) · 벽 반대쪽 12cm. 동작 자료가 없으면 전처럼.
  const HG = hangLegRef(S);
  for (const e of [0, 1]) { if (A.fb[e] || skip === 2 + e || !A.ff || !A.ff[e]) continue; const hp = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O), tg = HG ? hp.add(rotY(HG[e], A.yaw)) : hp.add(V(0, -K5.FREE_LEG, 0)).addScaledVector(A.n, 0.12).addScaledVector(r, (e ? 1 : -1) * DIM.hipW); if (swR) tg.copy(swingAt(swR, tg));
    if (!globalThis.OLDPOSEPIPELINE) {
      const hipY = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O).y;
      const floor = groundWalk(S.worldAll || S.world, tg.x, tg.z, hipY, 0, .025);
      if (floor.box) tg.y = Math.max(tg.y, floor.y + .06);
    }
    if (A.floorRest?.[e]) tg.copy(A.floorRest[e].p);
    A.ft[e] = stepTo(A.ff[e], tg, K5.FREE_V * dt).clone(); } }
// 바닥에 실제로 닿은 빈발만 추진·착지 지지로 센다. 공중 목표만 있는 발은 포함하지 않는다.
const floorContacts = (S, A) => (A.floorRest || []).filter((f, e) => f && worldPos(S.rig.bones['toe.' + (e ? 'R' : 'L')]).distanceTo(f.p) < .04);
// ② 놓기(쉬는 동안). 벽을 떠나면 true
function releaseLimb(S, api, A, q) { const K = S.climb, e = q.i;
  if (q.limb === 'foot') { if (!A.fb[e] || (!A.hw[0] && !A.hw[1])) return false; A.ff = A.ff || [null, null]; A.ff[e] = A.fb[e].clone(); A.fb[e] = null; if (A.groundFeet) A.groundFeet[e] = false; api.note(S, 'cc', null, 0, `${LIMB[2 + e]} 뗌`); toIdle(S, api, A, CC.TB); return false; }
  if (!A.hw[e]) return false; A.hf = A.hf || [null, null]; A.hf[e] = A.hw[e].clone(); A.hw[e] = null; A.g[e] = null; setHands(S, A); api.note(S, 'cc', null, 0, `${LIMB[e]} 놓음`);
  if (A.hw[1 - e]) { toIdle(S, api, A, CC.TB); return false; }
  // 두 손을 다 놓음: 디딘 발이 있고 발로 뛰기(relJump)가 켜져 있으면 RJ_WIN 동안 Space를 기다린다
  if ((A.fb.some(Boolean) || floorContacts(S, A).length) && rjOn(S) && !globalThis.OLDCCJUMP) { A.rjWait = { t: K.tick }; return false; }
  return leaveWall(S, api, A, null); }
// 벽 문맥을 떠난다: v = 뛰는 속도(없으면 놓기 — 바닥 가까이면 섬)
function leaveWall(S, api, A, v, why = '') { const K = S.climb, b = S.body, contacts = floorContacts(S, A), floorY = contacts.length ? Math.max(...contacts.map(f => f.p.y - .02)) : A.floorY;
  if (contacts.length) b.pos.y = Math.max(b.pos.y, floorY); for (const H of K.hands) { H.st = 'free'; H.edge = null; }
  if (!v && (contacts.length || b.pos.y - floorY < 0.25)) { b.pos.y = Math.max(b.pos.y, floorY); api.exit(S, true, { y: floorY, box: null }); return true; }
  api.exit(S, false, null); if (v) { b.vel.copy(v); b.onGround = false; b.jumpHeld = true; b.events.push({ type: 'takeoff', t: b.t, vy: v.y }); api.note(S, 'cc', null, 0, why || '뜀', { vel: v.toArray().map(x => +x.toFixed(2)) }); }
  return true; }
// p3d-0.18.7 벽에서 뛰기 = 옛 물리 방식(사용자 결정 2026-12-06 "옛 방식으로" — climb.js K.pj·PJ_LETGO): 떼면 잡은 손은 쥔 채 몸이 뛰는 빠르기로 오르고(발은 떨어짐),
//   어깨가 잡은 손보다 10cm 넘게 위로 가며 그 팔이 길이의 PJ_LETGO까지 펴지면 그 손을 놓는다 — 두 손이 다 놓이면 벽을 떠나 공중(누른 홀드는 공중에서 잡는다).
//   약하게 뛰어 다시 내려오면 앉기 전 높이에서 발을 다시 디디고 쉰다. 뛰는 동안(또는 예약한) 누른 손은 그 홀드로 가고, 어깨에서 닿으면 잡는다(매달려 뛰어 잡기) — 닿지 못한 채 내려오면 잡던 자리로 돌아간다.
//   벽을 차고 뒤로(S)는 전처럼 곧바로 떠난다. OLDCCHOP = 전처럼(떼면 곧바로 벽을 떠남)
//   손을 쥔 채 오르는 동안은 벽 바깥쪽 속도를 뺀다(OLDCCHOPN = 그대로 — 약하게 뛰면 10cm 밖에 남았다) · 뻗은 손은 그 홀드에 닿은 뒤에 잡는다(OLDCCHOPARR = 어깨가 닿으면 바로 — 손이 한 걸음에 6.5m/s로 튐)
function hopStart(S, api, A, v, why) { A.floorRest = null; const K = S.climb, b = S.body, s0 = A.sit || 0; A.sit = 0;
  const vw = v.clone(); if (!globalThis.OLDCCHOPN) vw.addScaledVector(A.n, -Math.max(0, vw.dot(A.n)));
  const H = A.hop = { v: vw, off: V(0, -s0, 0), fb0: A.fb.map(p => p && p.clone()), hw0: A.hw.map(p => p && p.clone()), g0: A.g.slice(), c: null, t: 0 };
  A.ff = A.ff || [null, null]; A.hf = A.hf || [null, null]; for (const e of [0, 1]) if (A.fb[e]) { A.ff[e] = A.fb[e].clone(); A.fb[e] = null; }
  b.events.push({ type: 'takeoff', t: b.t, vy: v.y }); api.note(S, 'cc', null, 0, why, { vel: v.toArray().map(x => +x.toFixed(2)), hold: true });
  if (A.resv && K.tick - A.resv.t <= K5.RESV_T * 120) hopAim(S, api, A, A.resv.i, A.resv.p); A.resv = null; setHands(S, A); return false; }
// 뛰는 동안 누른 손: 그 손을 놓고 그 홀드로 보낸다
function hopAim(S, api, A, i, p) { const H = A.hop, g = gripNear(S, api, p, A.n, PK.R_HAND); if (!g) { api.note(S, 'cc', null, 0, `${LIMB[i]} 못 잡음: 잡을 곳 없음`); return; }
  const to = api.anchorAt(S, i, g); if (A.hw[i] && to.distanceTo(A.hw[i]) < 0.03) return; if (A.hw[1 - i] && to.distanceTo(A.hw[1 - i]) < PK.SEP_PICK) { api.note(S, 'cc', null, 0, `${LIMB[i]} 못 잡음: 다른 손과 너무 붙음`); return; }
  if (H.c) hopBack(S, api, A, '다른 홀드로'); A.hf[i] = (A.hw[i] || A.hf[i] || to).clone(); const wasHeld = !!A.hw[i]; A.hw[i] = null; A.g[i] = null;
  H.c = { i, g, to, p: p.clone(), best: Infinity, wasHeld }; setHands(S, A); api.note(S, 'cc', null, 0, `${LIMB[i]} 뛰며 뻗음`); }
// 잡으러 간 손을 잡던 자리로(닿으면) — 아니면 빈손
function hopBack(S, api, A, why) { const H = A.hop, c = H.c; if (!c) return; H.c = null; const i = c.i; if (!c.wasHeld || !H.hw0[i]) return;
  const fit = bodyFit(S, A, A.Ob.clone().add(H.off), A.hw, H.fb0); if (fit.J[i].distanceTo(H.hw0[i]) <= (DIM.upperArm + DIM.foreArm) * PK.REACH) { A.hw[i] = H.hw0[i].clone(); A.g[i] = H.g0[i]; A.hf[i] = null; api.note(S, 'cc', null, 0, `${LIMB[i]} 못 닿아 다시 잡음(${why})`); }
  else api.note(S, 'cc', null, 0, `${LIMB[i]} 못 닿음(${why})`); setHands(S, A); }
// 뛰기를 끝내고 쉰다: 지금 자리(약하게 뛰어 돌아오면 앉기 전 높이) · 발은 닿는 것만 다시 디딤
function hopEnd(S, api, A, back) { const H = A.hop; if (back) H.off.y = 0; A.Ob = A.Ob.clone().add(H.off); const fit = bodyFit(S, A, A.Ob, A.hw, H.fb0), lr = (DIM.thigh + DIM.shin) * PK.REACH;
  A.fb = H.fb0.map((p, e) => (p && (back || fit.J[2 + e].distanceTo(p) <= lr) ? p.clone() : null)); for (const e of [0, 1]) if (A.fb[e]) A.ff[e] = null;
  A.hop = null; pickIdle(S, api, A, 0.15); }
function hopTick(S, inp, dt, api, A) { const K = S.climb, b = S.body, H = A.hop, C = api.C, ar = DIM.upperArm + DIM.foreArm;
  if (A.cmd) { const c = A.cmd; A.cmd = null; if (c.k < 2) hopAim(S, api, A, c.k, c.p); }
  H.t += dt; H.v.y -= K5.HOP_G * dt; const d = H.v.clone().multiplyScalar(dt); H.off.add(d);
  let fit = bodyFit(S, A, A.Ob.clone().add(H.off), A.hw, H.fb0);
  const over = f => [0, 1].some(k => A.hw[k] && f.ex[k] > 0.005 && !(H.v.y > 0.3 && f.J[k].y > A.hw[k].y + 0.10));
  if (fit.why || over(fit)) { H.off.sub(d); H.v.set(0, Math.min(0, H.v.y), 0); fit = bodyFit(S, A, A.Ob.clone().add(H.off), A.hw, H.fb0); }
  // 잡은 손: 어깨가 손보다 위 + 팔이 거의 펴짐 + 오르는 중이면 놓는다(climb.js와 같은 문턱)
  for (const k of [0, 1]) { if (!A.hw[k]) continue; const sh = fit.J[k]; if (H.v.y > 0.3 && sh.y > A.hw[k].y + 0.10 && sh.distanceTo(A.hw[k]) > C.PJ_LETGO * ar) { A.hf[k] = A.hw[k].clone(); A.hw[k] = null; A.g[k] = null; api.note(S, 'cc', null, 0, `${LIMB[k]} 뛰어오르며 놓음`); } }
  // 잡으러 간 손: 어깨에서 닿으면 잡는다 · 내려오며 멀어지면 돌아간다
  if (H.c) { const c = H.c, dd = fit.J[c.i].distanceTo(c.to);
    if (dd <= ar * PK.REACH && (globalThis.OLDCCHOPARR || !A.hf[c.i] || A.hf[c.i].distanceTo(c.to) < 0.02)) { H.c = null; A.hw[c.i] = c.to.clone(); A.g[c.i] = c.g; A.hf[c.i] = null; setHands(S, A); api.note(S, 'cc', null, 0, `${LIMB[c.i]}으로 잡음(뛰어)`); hopEnd(S, api, A, false); return false; }
    if (H.v.y < 0 && dd > c.best + 0.01) hopBack(S, api, A, '내려옴'); else c.best = Math.min(c.best, dd); }
  setHands(S, A); if (H.c) { const Hh = K.hands[H.c.i]; Hh.st = 'reach'; Hh.edge = H.c.g.edge; Hh.goal.copy(H.c.to); }
  // 두 손이 다 놓이면 벽을 떠난다(잡으러 가던 홀드는 공중에서 계속 본다)
  if (!A.hw[0] && !A.hw[1]) { const c = H.c, v = H.v.clone(); A.hop = null; leaveWall(S, api, A, v, '두 손을 놓고 날아감'); if (c) K.ccClick = { type: 'hand', i: c.i, p: c.p.clone(), t: K.tick }; return true; }
  if (H.v.y < 0 && H.off.y <= 0) { hopBack(S, api, A, '내려옴'); api.note(S, 'cc', null, 0, '약하게 뛰어 벽에 남음'); hopEnd(S, api, A, true); }
  return false; }
// ③ 뛰기(쉬는 동안 · 두 손 놓고 기다리는 동안). 떠나면 true
function jumpTick(S, inp, dt, api, A) { const K = S.climb, C = api.C, pjm = pjOn(S), press = !!inp.jump && !A.jHeld, rel = !inp.jump && !!A.jHeld; A.jHeld = !!inp.jump;
  const sx = (inp.cx || 0) * (inp.cxSign || 1), back = (inp.cy || 0) < 0, r = rightOf(A.n), nF = A.fb.filter(Boolean).length + floorContacts(S, A).length, noHand = !A.hw[0] && !A.hw[1];
  if (A.wjPush) { const W = A.wjPush; W.t += dt; const u = Math.min(1, W.t / W.dur), s1 = W.s0 * (1 - u) * (1 - u); if (A.rjWait) S.body.pos.y += (W.ps ?? W.s0) - s1; W.ps = s1; A.sit = s1; if (W.x0) A.sitX = W.x0 * (1 - u); if (u >= 1) { A.wjPush = null; A.rjWait = null; return wallJump(S, api, A, W.v, W.why); } return false; }
  if (A.rjWait) { const old = (K.tick - A.rjWait.t) / 120 > C.RJ_WIN; if ((pjm ? rel || (A.pj && !inp.jump) : press) && nF) {
      const kq = pjm && A.pj ? A.pj.g ?? 0 : null, v = back ? A.n.clone().multiplyScalar(C.RJ_BACK[0]).add(V(0, C.RJ_BACK[1], 0)) : V(0, C.RJ_V, 0).addScaledVector(A.n, C.RJ_OUT).addScaledVector(r, sx * C.RJ_SIDE);
      if (kq !== null) v.multiplyScalar(C.PJ_RJ0 + (1 - C.PJ_RJ0) * kq); v.multiplyScalar(nF >= 2 ? 1 : C.RJ_ONE); A.pj = null; K.pj = null; return wjStart(S, api, A, v, `두 손 놓고 발로 뛰기(발 ${nF}개)`); }
    if (old && !(pjm && A.pj && inp.jump && (K.tick - A.rjWait.t) / 120 <= C.RJ_WIN + 0.15)) { A.rjWait = null; return leaveWall(S, api, A, null); }
    if (pjm && press && !A.pj) A.pj = { t: 0, g: null }; if (A.pj && inp.jump) { A.pj.t += dt; A.pj.g = pjGauge(A.pj.t); } return false; }
  if (noHand) return false;
  if (A.mode !== 'idle') { if (!inp.jump) { A.pj = null; K.pj = null; } return false; }
  const dNow = { x: Math.sign(sx), y: Math.sign(inp.cy || 0) };
  if (!pjm) { if (!press) return false; return wjStart(S, api, A, wjVel(A, dNow, 0.5, nF), `${wjWord(dNow)} 뛰기(파워 점프 끔${nF ? '' : ' · 발 없음'})`); }
  if (press && !A.pj) { A.pj = { t: 0, g: null, d: dNow, dirW: wjWord(dNow) }; api.note(S, 'cc', null, 0, `뛰려고 앉기 시작(${A.pj.dirW})`); }
  if (A.pj && inp.jump) { const P = A.pj; P.t += dt; P.g = pjGauge(P.t); if (dNow.x || dNow.y) { P.d = dNow; P.dirW = wjWord(dNow); } K.pj = P; return false; }
  if (A.pj && !inp.jump) { const P = A.pj, k = P.g ?? 0; A.pj = null; K.pj = null;
    return wjStart(S, api, A, wjVel(A, P.d, k, nF), `${P.dirW} 뛰기(${P.g === null ? '짧게' : '게이지 ' + Math.round(k * 100) + '%'} · 앉은 깊이 ${Math.round((A.sit || 0) * 100)}cm${nF ? '' : ' · 발 없음'})`); }
  return false; }
// p3d-0.19.1 매달려 뛰기(사용자 규칙 2026-12-09 — 옛 "손을 쥔 채 몸이 오름"·"벽을 차고 뒤로"를 바꿈):
//   Space를 누르면 그때(누르는 동안 바꾸면 마지막) 방향 키가 방향 — 없음·W = 위 · A·D = 옆 · W+A·W+D = 위 대각 · S = 아래 · S+A·S+D = 아래 대각.
//   누르는 동안 앉고 반대쪽으로 조금 몸을 뺀다(준비 자세) · 0.1초부터 게이지(controller.js pjGauge) · 떼면 손발을 모두 놓고 그 방향으로 뛴다 — 두 손은 하늘로(body.reach · 그림 clipmotion.js).
//   공중에서 누른 턱이 팔에 닿으면 잡는다(airClicksTick — 0.8초 기다림) · 못 잡으면 떨어지고, 떨어지는 동안 누른 턱도 잡는다. 잡으면 놓치지 않는다.
//   값은 실험값: V0·V1 = 게이지 0·1의 빠르기(m/s, 발을 디뎠을 때) · NOFOOT = 발 없이 매달려 뛰면 그 몫 · SIDE·DIAG·DDIAG = 옆·위 대각·아래 대각의 (옆, 위) 몫 · DOWN = 아래로 놓을 때의 (아래 빠르기 범위, 벽에서 미는 빠르기) · SWAY = 준비 자세의 반대쪽 빼기(m) · PUSH = 떼고 다리를 펴는 시간 범위(초)
export const WJ = { V0: 2.2, V1: 3.8, NOFOOT: 0.85, SIDE: [0.8, 0.6], DIAG: [0.6, 0.8], DDIAG: [0.85, -0.45], DOWN: [0.4, 1.4, 0.3], SWAY: 0.06, PUSH: [0.08, 0.18] };
const wjWord = d => ({ '0,0': '위로', '0,1': '위로', '-1,0': '왼쪽으로', '1,0': '오른쪽으로', '-1,1': '왼쪽 위로', '1,1': '오른쪽 위로', '0,-1': '아래로', '-1,-1': '왼쪽 아래로', '1,-1': '오른쪽 아래로' })[`${d.x},${d.y}`];
function wjVel(A, d, k, nF) { const r = rightOf(A.n);
  if (d.y < 0 && !d.x) return A.n.clone().multiplyScalar(WJ.DOWN[2]).add(V(0, -(WJ.DOWN[0] + (WJ.DOWN[1] - WJ.DOWN[0]) * k), 0));
  const vT = (WJ.V0 + (WJ.V1 - WJ.V0) * k) * (nF ? 1 : WJ.NOFOOT), [a, b] = !d.x ? [0, 1] : d.y > 0 ? WJ.DIAG : d.y < 0 ? WJ.DDIAG : WJ.SIDE;
  return r.multiplyScalar(d.x * a * vT).add(V(0, b * vT, 0)); }
// p3d-0.19.1 잡은 뒤의 흔들림(사용자 규칙 15 — 옆·대각으로 뛰어 잡으면 잡은 팔 아래로 몸과 다리가 뛰던 쪽으로 흔들린다 · 멀리 뛸수록 크게 · 위로 뛰면 그냥 매달림):
//   발 없이 공중에서 잡을 때의 벽을 따라가는 옆 빠르기로 시작하는 진자(잡은 손의 가운데가 축 · 길이 SW.L). 걸음(swingTick)이 각을 정하고 그리기·놓은 다리의 목표가 그 각만큼 돈다(swingAt)
//   값은 실험값: L = 축에서 몸 무게중심까지(m) · DAMP = 줄어드는 빠르기(1/s) · MAX = 가장 큰 각(rad) · MIN_V = 이보다 느리면 흔들지 않음(m/s)
const SW = { L: 0.95, DAMP: 1.6, MAX: 0.55, MIN_V: 0.4 };
function swingStart(A, vLat) { if (A.fb.some(Boolean) || Math.abs(vLat) < SW.MIN_V) return; const w0 = Math.sqrt(9.81 / SW.L); A.swing = { th: 0, om: clamp(vLat / SW.L, -SW.MAX * w0, SW.MAX * w0) }; }
function swingTick(A, dt) { const W = A.swing; if (!W) return; if (A.fb.some(Boolean) || !A.hw.some(Boolean)) { A.swing = null; return; }
  W.om += (-(9.81 / SW.L) * Math.sin(W.th) - SW.DAMP * W.om) * dt; W.th = clamp(W.th + W.om * dt, -SW.MAX, SW.MAX); if (Math.abs(W.th) < 0.003 && Math.abs(W.om) < 0.02) A.swing = null; }
// 흔들림의 돌림(잡은 손의 가운데를 축으로 벽 바깥 방향 둘레 — 각이 +면 몸이 오른쪽으로): null이면 흔들림 없음
function swingRot(A) { const W = A.swing; if (!W || Math.abs(W.th) < 1e-4) return null; const hk = [0, 1].filter(k => A.hw[k]); if (!hk.length) return null;
  const piv = V(); for (const k of hk) piv.add(A.hw[k]); piv.divideScalar(hk.length); let q = Q().setFromAxisAngle(A.n, W.th); if (V(0, -1, 0).applyQuaternion(q).dot(rightOf(A.n)) * W.th < 0) q = Q().setFromAxisAngle(A.n, -W.th); return { piv, q }; }
const swingAt = (R, p) => p.clone().sub(R.piv).applyQuaternion(R.q).add(R.piv);
function swingPose(rig, A) { const R = swingRot(A); if (!R) return; const B = rig.bones, hp = swingAt(R, worldPos(B.hips));
  B.hips.position.set(hp.x - rig.root.position.x, hp.y - rig.root.position.y, hp.z - rig.root.position.z); setWorldQuat(B.hips, R.q.clone().multiply(B.hips.getWorldQuaternion(Q()))); rig.root.updateMatrixWorld(true); }
// 떼면 먼저 앉았던 다리(와 당긴 팔)를 편다 — 손은 잡은 채 · 펴는 시간 = 앉은 깊이 × 2 / 뛰는 빠르기(WJ.PUSH 안) · 다 펴면 그 자리에서 뛰는 빠르기로 떠난다(앉은 깊이를 잃지 않는다)
function wjStart(S, api, A, v, why) { const s0 = A.sit || 0, x0 = A.sitX || 0, vy = Math.max(0.5, Math.abs(v.y)); if (s0 < 0.02 && Math.abs(x0) < 0.01) return wallJump(S, api, A, v, why);
  A.wjPush = { v, why, t: 0, s0, x0, dur: clamp(2 * s0 / vy, WJ.PUSH[0], WJ.PUSH[1]) }; return false; }
// 뛰어 벽을 떠난다. 준비하는 동안 누른 손(예약)은 공중의 누름으로 넘긴다
function wallJump(S, api, A, v, why) { const K = S.climb, b = S.body, resv = A.resv && K.tick - A.resv.t <= K5.RESV_T * 120 ? A.resv : null; A.resv = null; A.sit = 0; A.sitX = 0;
  leaveWall(S, api, A, v, why); b.reach = true; b.noTuck = true;
  if (resv) { K.ccAirClicks ||= [null, null]; K.ccAirClicks[resv.i] = { type: 'hand', i: resv.i, p: resv.p.clone(), t: K.tick }; }
  return true; }
// 앉기(파워 점프로 누르는 동안): 몸을 내린다 — 잡은 손이 팔 길이의 PJ_ARM배 · 고관절이 디딘 발보다 FOOT_HIP 위까지만. 떼거나 그만두면 되돌린다
function sitTick(S, api, A, dt) { const C = api.C, want = A.pj ? C.PJ_SIT : 0; A.sit = A.sit || 0; if (!A.pj && !A.sit && !A.sitX) return;
  let room = 0; if (A.pj && A.fit) { const ar = DIM.upperArm + DIM.foreArm, ok = s => { const f = bodyFit(S, A, A.Ob.clone().addScaledVector(UP, -s), A.hw, A.fb); return !f.why && [0, 1].every(k => !A.hw[k] || f.ex[k] <= Math.max(ar * (C.PJ_ARM - 1), A.fit.ex[k])) && f.lim > -2e-3; };
    for (let s = 0.02; s <= want + 1e-6; s += 0.02) { if (!ok(s)) break; room = s; } }
  const tg = A.pj ? room : 0, dv = C.PJ_SIT_V * dt; A.sit += clamp(tg - A.sit, -dv, dv); if (Math.abs(A.sit) < 1e-5) A.sit = 0;
  // p3d-0.19.1 준비 자세: 옆으로 뛰려면 반대쪽으로 조금 뺀다(앉은 자리에서 손이 닿는 데까지만)
  let sx = 0; if (A.pj && A.pj.d && A.pj.d.x && A.fit) { const r = rightOf(A.n), want = -A.pj.d.x * WJ.SWAY, ar = DIM.upperArm + DIM.foreArm; for (const f of [1, 0.5]) { const t = bodyFit(S, A, A.Ob.clone().addScaledVector(UP, -A.sit).addScaledVector(r, want * f), A.hw, A.fb); if (!t.why && [0, 1].every(k => !A.hw[k] || t.ex[k] <= Math.max(ar * (C.PJ_ARM - 1), A.fit.ex[k]))) { sx = want * f; break; } } }
  A.sitX = (A.sitX || 0) + clamp(sx - (A.sitX || 0), -0.3 * dt, 0.3 * dt); if (Math.abs(A.sitX) < 1e-5) A.sitX = 0; }
// ④ 몸 쓰기 키(X·C·1·2): 누르는 동안 BU_RATE로 따라가고, 잡은 손이 닿는 데까지만(어깨가 옮겨 가는 양을 어림해 줄인다). 지금 동작의 원점 옮김(엉덩이)은 걸음이, 척추 돌림은 그리기가 쓴다
function buTick(S, inp, A, dt) { if (globalThis.OLDCCBU) { A.bu = null; return; } const u = inp.bu || { hip: 0, lean: 0, tw: 0 }, B = A.bu = A.bu || { h: 0, l: 0, t: 0, s: 1 }, k = Math.min(1, K5.BU_RATE * dt);
  B.h += (u.hip - B.h) * k; B.l += (u.lean - B.l) * k; B.t += (u.tw - B.t) * k; for (const x of ['h', 'l', 't']) if (Math.abs(B[x]) < 1e-3) B[x] = 0;
  if (!A.fit || (!B.h && !B.l && !B.t)) { B.s = 1; return; }
  const ar = (DIM.upperArm + DIM.foreArm) * 0.995, hip = rotY(idleRef(S).F.hips, A.yaw).add(A.fit.O);
  const fits = s => [0, 1].every(e => { if (!A.hw[e]) return true; const J = A.fit.J[e], d0 = J.distanceTo(A.hw[e]); const q = Q().setFromAxisAngle(UP, K5.BU_TW * B.t * s), Jt = J.clone().sub(hip).applyQuaternion(q).add(hip);
    Jt.addScaledVector(A.n, (1 - K5.BU_BACK) * K5.BU_HIP * B.h * s + 0.45 * Math.sin(K5.BU_LEAN * B.l * s)); return Jt.distanceTo(A.hw[e]) <= Math.max(ar, d0 + 1e-4); });
  let s = 1; while (s > 0 && !fits(s)) s = Math.max(0, s - 0.125); B.s += clamp(s - B.s, -2 * dt, 2 * dt); }
// 걸음이 쓰는 몸의 옮김(앉기 · 엉덩이 빼기)
const bodyOff = A => { const o = V(); if (A.sit) o.y -= A.sit; if (A.sitX) o.addScaledVector(rightOf(A.n), A.sitX); if (A.hop) o.add(A.hop.off); if (A.bu && A.bu.h) o.addScaledVector(A.n, K5.BU_HIP * A.bu.h * A.bu.s); return o; };
// 발을 놓아도 수평 바닥은 사라지지 않는다. 바닥이 자연스러운 다리 길이 안에 있으면 골반을 함께 받친다.
function floorRestTick(S, A, inp, dt) {
  A.floorRest = null;
  if (globalThis.OLDFLOORREST || A.mode !== 'idle' || A.hop || A.fb.some(Boolean) || !A.hw.some(Boolean)) return;
  const { F } = idleRef(S), W = S.worldAll || S.world, fit0 = bodyFit(S, A, A.Ob, A.hw, A.fb), hip = rotY(F.hips, A.yaw).add(fit0.O), r = rightOf(A.n);
  const rests = [0, 1].map(e => {
    const p = hip.clone().addScaledVector(r, (e ? 1 : -1) * DIM.hipW).addScaledVector(A.n, .12);
    const floor = groundWalk(W, p.x, p.z, hip.y, 0, .025);
    if (!floor.box) return null;
    p.y = floor.y + .02;
    const hj = worldPos(S.rig.bones['upLeg.' + (e ? 'R' : 'L')]).sub(worldPos(S.rig.bones.hips));
    const ankle = p.clone().sub(rotY(V(...DIM.oToe), A.yaw)), horizontal = Math.hypot(ankle.x - hip.x - hj.x, ankle.z - hip.z - hj.z);
    const extension = (DIM.thigh + DIM.shin) * .95;
    if (horizontal >= extension) return null;
    const minimum = ankle.y + Math.sqrt(extension * extension - horizontal * horizontal) - hj.y;
    return { p, minimum };
  });
  if (!rests.every(Boolean)) return;
  const minimum = Math.max(...rests.map(f => f.minimum));
  if (hip.y > minimum + .08) return;
  const dy = clamp(minimum - hip.y, -K5.HANG_V * dt, K5.HANG_V * dt), Op = A.Ob.clone().addScaledVector(UP, dy), fit = bodyFit(S, A, Op, A.hw, A.fb);
  if (fit.why || [0, 1].some(i => A.hw[i] && fit.ex[i] > .002)) return;
  A.floorRest = rests; A.Ob = Op; A.fit = fit; A.plan.O0 = fit.O.clone();
}
// 발 없이 매달리면 팔이 거의 펴질 때까지(HANG_SLACK 남김) 몸이 가라앉는다(물리 방식의 hangSink와 같은 뜻) · W를 누르는 동안은 아님. OLDCCHANG = 끔
function hangTick(S, A, inp, dt) { if (globalThis.OLDCCHANG || A.floorRest || A.fb[0] || A.fb[1] || (inp.cy || 0) > 0 || !A.fit) return; const ks = [0, 1].filter(k => A.hw[k]); if (!ks.length) return;
  const slack = Math.min(...ks.map(k => -A.fit.ex[k])); if (slack <= K5.HANG_SLACK + 1e-4) return; const d = Math.min(K5.HANG_V * dt, slack - K5.HANG_SLACK), Op = A.Ob.clone().addScaledVector(UP, -d), fit = bodyFit(S, A, Op, A.hw, A.fb);
  if (fit.why) return; A.Ob = Op; A.fit = fit; if (A.plan) A.plan.O0 = fit.O.clone(); }
// 그리기: 몸 쓰기 키의 척추 돌림(엉덩이를 뺀 만큼 가슴을 벽 쪽으로 되돌림 · 상체 젖힘 · 틀기) — 그리기만, 상태를 바꾸지 않는다
function buPose(rig, A) { const B = A.bu; if (!B || (!B.h && !B.l && !B.t)) return; const sp = rig.bones.spine, n = A.n, r = rightOf(n), p0 = worldPos(sp), c = worldPos(rig.bones.neck).sub(p0), L = Math.max(0.2, c.length());
  const back = Math.asin(clamp(K5.BU_BACK * K5.BU_HIP * B.h * B.s / L, 0, 0.9)), lean = K5.BU_LEAN * B.l * B.s, rot = a => { const q = Q().setFromAxisAngle(r, a); return c.clone().applyQuaternion(q).sub(c).dot(n) > 0 ? q : Q().setFromAxisAngle(r, -a); };
  const qb = rot(back).invert(), ql = rot(lean), qt = Q().setFromAxisAngle(UP, K5.BU_TW * B.t * B.s), q = qt.multiply(ql).multiply(qb);
  setWorldQuat(sp, q.multiply(sp.getWorldQuaternion(Q()))); rig.root.updateMatrixWorld(true); }

// ── 그리기 ──
// 손발 고르기의 관절 범위(2단계 · 2026-12-06 사용자 "관절 동작이 가동 범위를 넘어서지 않게"): 붙은·옮기는 팔다리의 팔꿈치·무릎이 굽는 쪽을 anat.js 범위 안으로 돌린다(물리 등반의 clampElbow·clampKnee와 같은 잣대).
//   지형 겹침(단단한 조건)이 관절 범위(부드러운 조건)보다 먼저 — 지형에 든 자리는 큰 값을 매긴다. 축을 따라 가까운 쪽부터 찾으므로(fitPole) 이어진 자리를 고른다.
//   몸·손발 자리는 그대로(굽는 쪽만) — 끝 자리 자체가 범위 밖이면 가장 덜 넘는 쪽에 머문다. 관절 검사 test/joint_mon.mjs: 팔꿈치 방향 넘침 쉬기 82%·옮기기 93%였다. OLDCCANAT = 전처럼
const arr = v => [v.x, v.y, v.z], qa = q => [q.x, q.y, q.z, q.w];
//   이어짐: 앞 걸음에 고른 굽는 쪽(st)이 범위 안이면 그 쪽과 이어진 범위 안에서만 동작의 굽는 쪽으로 천천히(ANAT_SLOW) 돌고, 범위 밖·지형 속이면 가장 가까운 범위 안으로 빨리(ANAT_FAST) 나온다.
//   가까운 쪽부터 찾기만 하면 범위가 좁아질 때 반대쪽 답으로 건너뛰어 팔꿈치가 한 걸음 37cm 튀었고, 한 빠르기로만 돌면 무릎이 창턱에 5cm 들었다(값은 실험값)
const KNEE_LOW_K = 2.0, ANAT_N = 72, ANAT_SLOW = 4 * Math.PI / 180, ANAT_FAST = 10 * Math.PI / 180;
// 팔꿈치가 바라는 쪽(ccPose): 손 높이 − 어깨 높이가 ELB_LO 아래면 아래쪽으로 다, ELB_HI 위면 받은 동작 그대로 · 아래쪽 = 아래 + ELB_BACK(벽에서 멀어지는 쪽) + ELB_OUT(바깥)
const ELB_LO = 0.20, ELB_HI = 0.45, ELB_BACK = 0.35, ELB_OUT = 0.35;
// Only the shoulder attachment may naturally overlap the torso. Sample both arm segments beyond it.
function chestArmDepth(chest, q, shoulder, wrist) {
  const box = DIM.boxChest, inverse = q.clone().invert(), center = worldPos(chest).add(V(...box.c).applyQuaternion(q));
  const local = p => p.clone().sub(center).applyQuaternion(inverse);
  const a = local(shoulder), b = local(wrist);
  const radius = 0.035, depth = (p, t, from, to) => {
    p.copy(from).lerp(to, t);
    const x = Math.abs(p.x) - box.h[0], y = Math.abs(p.y) - box.h[1], z = Math.abs(p.z) - box.h[2];
    return radius - Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) - Math.min(0, Math.max(x, y, z));
  };
  return elbow => {
    const m = local(V(...elbow)), p = V();
    return Math.max(0, ...[0.35, 0.55, 0.75, 1].map(t => depth(p, t, a, m)), ...[0.25, 0.50, 0.75, 1].map(t => depth(p, t, m, b)));
  };
}
function anatPole(st, key, root, goal, l1, l2, pole, q, sx, arm, inT, bodyDepth = null, lowElbow = false, tick = null, entry = null) { const r = arr(root), g = arr(goal), qq = qa(q), ax = goal.clone().sub(root); if (ax.lengthSq() < 1e-8) return null; ax.normalize();
  const flat = v => { const p = v.clone().addScaledVector(ax, -v.dot(ax)); return p.lengthSq() < 1e-8 ? null : p.normalize(); }, pc = flat(pole); if (!pc) return null;
  let previous = st && st[key];
  if (st && Number.isFinite(tick) && !globalThis.OLDPOSEPIPELINE) {
    const frames = st._frames || (st._frames = {});
    if (!frames[key] || frames[key].tick !== tick) frames[key] = { tick, before: previous?.clone() };
    previous = frames[key].before;
  }
  const prev = previous ? flat(previous) : entry && !globalThis.OLDCCENTRYARM ? flat(entry.clone().sub(root)) : null, p0 = prev || pc, w = ax.clone().cross(p0), at = th => p0.clone().multiplyScalar(Math.cos(th)).addScaledVector(w, Math.sin(th)), wrap = th => Math.atan2(Math.sin(th), Math.cos(th));
  // p3d-0.18.7: 높이 디딘 발(발목이 무릎보다 위)에서 무릎을 아래로 접는 쪽이 "범위 안"으로 골라져 개구리처럼 발끝은 벽, 무릎은 아래였다(사용자 그림 · 110초 무릎이 발목보다 31cm 아래).
  // 다리에만: 무릎이 발목보다 5cm 넘게 낮으면 그만큼(m당 KNEE_LOW_K rad) 값을 매긴다 → 무릎을 위·바깥으로 여는 쪽과 견줌. OLDCCKNEELOW = 전처럼
  const low = m => arm || globalThis.OLDCCKNEELOW ? 0 : Math.max(0, g[1] - m[1] - 0.05) * KNEE_LOW_K;
  const cost = th => {
    const m = midAt(r, g, l1, l2, arr(at(th))).mid;
    if (inT && inT(V(...m))) return lowElbow ? 20 : bodyDepth ? 6 : 1;
    if (arm) {
      const hit = bodyDepth ? bodyDepth(m) : 0;
      const anatomy = armExcess(qq, r, m, g, sx);
      // 지면을 딛고 낮게 잡는 자세에서는 손 위의 팔꿈치와 가슴 안쪽으로 접힌 위팔을 피한다.
      const excess = lowElbow ? Math.max(0, m[1] - g[1] + 0.02) : 0;
      const across = V(m[0] - r[0], m[1] - r[1], m[2] - r[2]).applyQuaternion(q.clone().invert()).x * sx;
      const inside = lowElbow ? Math.max(0, -across - 0.01) : 0;
      const posture = hit > 0 ? 3 + hit * 10 : anatomy;
      return posture + (excess > 0 ? 8 + excess * 10 : 0) + (inside > 0 ? 8 + inside * 10 : 0);
    }
    return Math.max(kneeExcess(qq, r, m, g, sx), 0) + low(m) || kneeExcess(qq, r, m, g, sx);
  };
  const tc = wrap(Math.atan2(pc.dot(w), pc.dot(p0))), dA = 2 * Math.PI / ANAT_N; let th, fast = false;
  if (cost(0) <= 0) { // 범위 안: 0과 이어진 범위 안 호 [lo, hi]에서 동작 쪽(tc)에 가장 가까운 곳
    let lo = 0, hi = 0; while (hi < Math.PI && cost(hi + dA) <= 0) hi += dA; while (lo > -Math.PI && cost(lo - dA) <= 0) lo -= dA;
    th = hi - lo >= 2 * Math.PI - 2 * dA ? tc : clamp(tc, lo, hi); }
  else { fast = true; let best = null, bc = null; for (let i = 1; i <= ANAT_N / 2; i++) for (const sg of [1, -1]) { const t2 = sg * i * dA, c = cost(t2); if (c <= 0) { if (best === null) best = t2; } else if (!bc || c < bc.c) bc = { t: t2, c }; } th = best !== null ? best : bc ? bc.t : 0; }
  const rate = lowElbow ? 2.5 * Math.PI / 180 : fast ? ANAT_FAST : ANAT_SLOW;
  if (prev) th = clamp(th, -rate, rate);
  const out = at(th); if (st) st[key] = out.clone(); return out; }
export function ccPose(S, rig = S.rig) { const K = S.climb, A = K.act, P = A.P, B = rig.bones, t = A.mode === 'idle' ? (A.f / P.c.fps) : A.f / P.c.fps;
  poseRaw(rig, S.acts.bones, P.c, t, A.O, A.yaw);
  if (A.w < 1) { const w = sm(A.w), tq = Q(), hw = A.hipW0.clone().lerp(worldPos(B.hips), w); rig.list.forEach((x, i) => x.quaternion.copy(tq.copy(A.q0[i]).slerp(x.quaternion, w))); B.hips.position.set(hw.x - rig.root.position.x, hw.y, hw.z - rig.root.position.z); }
  // 첫 디딤의 UTA 구간은 다리에만 사용한다. 지지한 팔과 몸통은 디딤을 시작한 자세로 둔다.
  if (A.plan.stepQ && !globalThis.OLDCCFOOTUPPER) {
    rig.list.forEach((bone, i) => {
      if (!/^(upLeg|leg|foot|toe)\./.test(bone.name)) bone.quaternion.copy(A.q0[i]);
    });
  }
  rig.root.updateMatrixWorld(true);
  // 낮은 턱을 두 발로 받쳐 잡을 때 매달림 클립의 옆 기울기만 거둔다.
  if (A.mode === 'enter' && A.plan.brace && !globalThis.OLDCCBRACETORSO) {
    const chestQ = B.chest.getWorldQuaternion(Q());
    const forward = V(0, 0, 1).applyQuaternion(chestQ), right = V(1, 0, 0).applyQuaternion(chestQ);
    const angle = Math.atan2(right.y, forward.clone().cross(right).y);
    const deficit = Math.max(...['L', 'R'].map((side, i) => worldPos(B['upperArm.' + side]).y - A.plan.hw1[i].y - DIM.upperArm * 0.85));
    const weight = sm(A.w) * sm(deficit / (DIM.upperArm * 0.15));
    if (weight > 0) {
      setWorldQuat(B.chest, Q().setFromAxisAngle(forward, -angle * weight).multiply(chestQ));
      rig.root.updateMatrixWorld(true);
    }
  }
  swingPose(rig, A);
  if (A.pick && !A.plan.lazy) buPose(rig, A); // p3d-0.18.5: 몸 쓰기 키의 척추 돌림(손발 IK 전에)
  const reach = (DIM.upperArm + DIM.foreArm) * 0.998, legR = (DIM.thigh + DIM.shin) * 0.998;
  // 손발 고르기(p3d-0.18.1): 붙은 손발은 섞는 동안에도 제자리(앞 자세 → 새 동작으로 섞을 때 동작 속 손목 자리로 끌려갔다가 돌아와 손이 한 걸음 28m/s로 튀었다)
  const wPin = A.pick && A.mode !== 'enter' ? 1 : sm(A.w);
  // 손발 고르기: 무릎·팔꿈치가 지형(바닥 밖)에 들면 뿌리–끝 축을 따라 돌려 뺀다(clipact.js clearPole — 꼭대기 올라서기와 같은 길). 높이 디딘 발의 무릎이 창턱에 9.5cm · 1,242걸음 들었다. 상태(A.pS)는 게임의 몸을 그릴 때만 고친다. OLDCCPOLE = 전처럼
  const W = S.worldAll || S.world, pin = A.pick && rig === S.rig && !globalThis.OLDCCPOLE, inT = p => !!solid(W, p, 0.04); if (pin) A.pS = A.pS || {};
  // 붙은 손발의 방향은 놓인 때 그대로(OLDCCORI = 동작 방향): 동작이 바뀌어 섞일 때 발 방향이 돌면 발끝은 제자리인데 발목이 발끝을 돌아 벽 속(14.6cm)으로 지나가며 한 걸음 10.9m/s로 움직였다. 옮기는 손발·붙는 동안은 동작 방향
  const ori = A.pick && rig === S.rig && !globalThis.OLDCCORI, mv = k => !!A.plan.lazy || A.mode === 'enter' || (A.mode === 'move' && A.plan && A.plan.seg && A.plan.k === k) || (k < 2 ? !A.hw[k] : !A.fb[k - 2]); if (ori) A.ori = A.ori || [];
  const anat = A.pick && !globalThis.OLDCCANAT, aSt = anat && rig === S.rig ? (A.aP = A.aP || {}) : null;
  const keepQ = (k, q) => { if (!ori) return null; if (mv(k) || !A.ori[k]) { A.ori[k] = q.clone(); return null; } const r = A.ori[k].clone().multiply(q.clone().invert()); q.copy(A.ori[k]); return r; };
  for (const e of [0, 1]) {
    const tg = A.ht[e]; if (!tg) continue;
    const s = e ? 'R' : 'L', Hb = B[`hand.${s}`];
    const hq = Hb.getWorldQuaternion(Q()); keepQ(e, hq);
    const clavicle = B[`shoulder.${s}`], upper = B[`upperArm.${s}`];
    if (!globalThis.OLDCCARMTORSO && A.groundChest !== undefined && A.groundFeet?.some((fixed, i) => fixed && A.fb[i]?.y <= A.floorY + 0.14)) {
      // The overhead capture draws the shoulder inward. Blend toward a standing shoulder for a low grip.
      const weight = sm((worldPos(upper).y - tg.y - 0.05) / 0.20);
      clavicle.quaternion.slerp(Q(), weight * (A.mode === 'enter' ? sm(A.w) : 1));
      clavicle.updateMatrixWorld(true);
    }
    const sh = worldPos(upper), el = worldPos(B[`foreArm.${s}`]), wr = worldPos(Hb);
    // 공중에서 잡은 손(A.cat)은 CATCH_T 동안 지금 손 자리에서 잡을 곳으로 섞는다(한 걸음에 붙이면 손이 14cm · 17m/s 튀었다). OLDCCCATCHPIN = 전처럼
    const wHand = A.cat && (A.cat.hands ? A.cat.hands.includes(e) : A.cat.k === e) && A.mode === 'idle' && !globalThis.OLDCCCATCHPIN ? sm(clamp(A.t / K5.CATCH_T, 0, 1)) : wPin;
    const goal = wr.clone().lerp(tg, wHand);
    // p3d-0.23.9 뻗는 손(사용자 영상 "팔 관절이 이상해졌다" — 땅에서 붙을 때 손이 얼굴 옆·앞을 지나며 팔꿈치가 옆·뒤로 접힌 "전화 받는" 모양):
    //   손 목표의 길(limbAt — 동작의 손목 길 + 잡은 자리 → 잡을 자리)이 머리 곁을 지나면(몸 반대쪽 턱으로 뻗을 때는 얼굴 앞을 가로지름) 떠 있는 동안만 머리 가운데에서 수평 HEAD_CLR 밖이 되게 앞(벽 쪽)으로 민다(옆으로 밀면 어깨가 더 벌어졌다 · 떠나는·닿는 순간은 그대로 — sin 무게)
    { const ph = A.mode !== 'idle' ? phases(P)[e] : null; if (ph && A.f > ph[0] && A.f < ph[1]) { const hc = worldPos(B.head).addScaledVector(UP, 0.08), dy = goal.y - hc.y;
      if (dy > -0.25 && dy < 0.25) { const r = goal.clone().sub(hc).setY(0), d = r.length(), wv = Math.sin(Math.PI * (A.f - ph[0]) / (ph[1] - ph[0])) * (1 - sm(Math.abs(dy) / 0.25)); if (d < K5.HEAD_CLR && wv > 0) { const fw = A.n.clone().negate().setY(0).normalize(), rf = r.dot(fw), t = -rf + Math.sqrt(Math.max(0, rf * rf - d * d + K5.HEAD_CLR * K5.HEAD_CLR)); goal.addScaledVector(fw, t * wv); } } } }
    if (A.plan.brace && !globalThis.OLDCCBRACEAPPROACH) {
      // 시작 자세에서 손을 가슴 옆으로 지나게 하고, 잡을 때는 원래 접점으로 돌아온다.
      const outward = rightOf(A.n).multiplyScalar(e ? 1 : -1);
      const phase = phases(P)[e];
      // 발보다 안쪽의 턱으로 뻗을 때는 동작 전체의 손 구간에 맞춰 옆 여유를 거둔다.
      const feetDepth = (A.plan.fb1[0].dot(A.n) + A.plan.fb1[1].dot(A.n)) * 0.5;
      const deepReach = feetDepth - A.plan.hw1[e].dot(A.n) > 0.20;
      const progress = globalThis.OLDCCREACHSTART || !deepReach ? A.w : phase
        ? clamp((A.f - phase[0]) / (phase[1] - phase[0]), 0, 1)
        : clamp(A.f / (P.c.n - 1), 0, 1);
      goal.addScaledVector(outward, BRACED_ENTER.handArc * Math.sin(Math.PI * progress) ** 2);
    }
    const dv = goal.clone().sub(sh); if (dv.length() > reach) goal.copy(sh).addScaledVector(dv, reach / dv.length());
    let pole = el.sub(sh).normalize(); if (pin) { const cp = clearPole(A.pS, 'a' + s, K.tick, sh, goal, DIM.upperArm, DIM.foreArm, pole, inT); if (cp) pole = cp; }
    // 팔꿈치가 바라는 쪽(p3d-0.18.3): 손이 어깨 위 ELB_HI보다 낮으면 받은 동작의 팔꿈치 쪽(손을 머리 위로 건 매달림 — 옆·위) 대신 아래 + 조금 뒤 + 조금 바깥으로(락오프 · 누르기).
    //   손이 어깨 높이인데 팔꿈치가 어깨보다 20 ~ 26cm 위였다(사용자 기록 p3d-0.18.2 — "손이 머리 뒤" · 닭 날개). 범위·지형 검사는 그대로 거친다. 값은 실험값. OLDCCELB = 전처럼
    if (anat && !globalThis.OLDCCELB) { const dh = goal.y - sh.y, w = 1 - sm(clamp((dh - ELB_LO) / (ELB_HI - ELB_LO), 0, 1)); if (w > 0) { const out = A.n.clone().negate().cross(UP).multiplyScalar(e ? 1 : -1), pref = V(0, -1, 0).addScaledVector(A.n, ELB_BACK).addScaledVector(out, ELB_OUT).normalize(); pole = pole.clone().multiplyScalar(1 - w).addScaledVector(pref, w); if (pole.lengthSq() < 1e-6) pole.copy(pref); pole.normalize(); } }
    if (anat) {
      const q = B.chest.getWorldQuaternion(Q());
      const bodyDepth = !globalThis.OLDCCARMTORSO && pin ? chestArmDepth(B.chest, q, sh, goal) : null;
      // 잡기 전환도 팔꿈치를 내릴 여유가 생기면 같은 낮은 턱 규칙을 쓴다.
      // 몸 높이 맞춤의 0.85 위팔 길이와 같은 여유를 두어, 아직 늘어뜨린 팔은 억지로 접지 않는다.
      const loweringRoom = !globalThis.OLDCCREACHELBOW && goal.y >= sh.y - DIM.upperArm * 0.85;
      const lowElbow = !globalThis.OLDCCLOWELBOW && (A.mode !== 'enter' || A.f >= (phases(P)[e]?.[1] ?? Infinity) || loweringRoom)
        && A.groundChest !== undefined && goal.y <= Math.max(sh.y + 0.20, A.groundChest + 0.15);
      const ap = anatPole(aSt, 'a' + s, sh, goal, DIM.upperArm, DIM.foreArm, pole, q, e ? -1 : 1, true, pin ? inT : null, bodyDepth, lowElbow, K.tick, A.mode === 'enter' ? A.entryElbow?.[e] : null);
      if (ap) pole = ap;
    }
    limbTo(B, `upperArm.${s}`, `foreArm.${s}`, `hand.${s}`, sh, goal, DIM.upperArm, DIM.foreArm, pole);
    // 놓은 손(p3d-0.18.7 — 사용자 "q를 누르거나 e를 눌렀을 때 저런 모양 나오는 것도 문제"): 빈손이 받은 동작의 쥔 손 방향(손가락이 위 · 손바닥이 바깥)을 그대로 들고 있었다.
    //   잡지도 옮기지도(뻗기 · 뛰며 뻗기 · 예약) 않는 빈손은 FREE_ROT_T 동안 아래팔을 따라 늘어뜨린 방향(제어 뼈의 쉬는 회전 = 단위 → 아래팔의 세계 회전)으로 섞는다. 값은 실험값. OLDCCFREEROT = 전처럼
    if (A.pick && rig === S.rig && !globalThis.OLDCCFREEROT) { A.frw = A.frw || [0, 0]; const busy = A.hw[e] || (A.mode === 'move' && A.plan && A.plan.k === e) || (A.hop && A.hop.c && A.hop.c.i === e) || (A.resv && A.resv.i === e) || A.mode === 'enter';
      A.frw[e] = clamp(A.frw[e] + (busy ? -1 : 1) / (K5.FREE_ROT_T * 120), 0, 1); if (A.frw[e] > 0) hq.slerp(B[`foreArm.${s}`].getWorldQuaternion(Q()), sm(A.frw[e])); }
    setWorldQuat(Hb, hq); }
  rig.root.updateMatrixWorld(true);
  for (const e of [0, 1]) { const tg = A.ft[e]; if (!tg) continue; const s = e ? 'R' : 'L', Fb = B[`foot.${s}`], hj = worldPos(B[`upLeg.${s}`]), kn = worldPos(B[`leg.${s}`]), an = worldPos(Fb), off = worldPos(B[`toe.${s}`]).sub(an), fq = Fb.getWorldQuaternion(Q());
    const braced = A.plan.braceQ?.[e];
    const step = A.plan.stepQ && A.plan.k === 2 + e;
    const flatFoot = !globalThis.OLDCCGROUNDPOS && A.groundFeet?.[e] && A.fb[e] && !A.hop && (braced || !mv(2 + e));
    if (braced || step) {
      const [fa, fb] = A.plan.seg || [0, 1];
      const poseQ = braced || A.plan.fromQ.clone().slerp(A.plan.stepQ, sm((A.f - fa) / (fb - fa)));
      off.applyQuaternion(poseQ.clone().multiply(fq.clone().invert()));
      fq.copy(poseQ);
      if (ori) A.ori[2 + e] = poseQ.clone();
    } else { const r = keepQ(2 + e, fq); if (r) off.applyQuaternion(r); }
    const floorRest = !A.fb[e] && A.floorRest?.[e];
    if (floorRest) { const flatQ = Q().setFromAxisAngle(UP, A.yaw); off.applyQuaternion(flatQ.clone().multiply(fq.clone().invert())); fq.copy(flatQ); }
    const goal = an.clone().lerp(tg.clone().sub(off), braced ? 1 : wPin), dv = goal.clone().sub(hj); if (dv.length() > legR) goal.copy(hj).addScaledVector(dv, legR / dv.length());
    // 다리가 지형에 드는지(p3d-0.18.7 — 사용자 그림: 테라스 모서리에서 다리가 벽돌 벽을 뚫음): 무릎 한 점만 보던 것을 넓적다리·정강이 선분의 점까지(무릎이 벽 밖이어도 정강이가 난간·모서리를 지나갔다 — 기록 다시 틀기 2cm 넘음 3,993걸음). OLDCCLEGSEG = 무릎만
    const inLeg = globalThis.OLDCCLEGSEG ? inT : m => inT(m) || [0.35, 0.7].some(t => inT(hj.clone().lerp(m, t))) || [0.35, 0.7].some(t => inT(m.clone().lerp(goal, t)));
    // 발바닥으로 지면을 디딘 무릎은 벽에 붙는 모션의 좌우 벌림보다 신발이 향하는 쪽으로 굽힌다.
    const pole0 = kn.sub(hj).normalize();
    if (flatFoot) pole0.lerp(off.clone().setY(0).normalize(), braced ? sm(A.w) : 1).normalize();
    if (floorRest) pole0.copy(A.n).negate();
    if (step && A.plan.apex) pole0.lerp(A.n.clone().negate(), sm(A.w)).normalize();
    const legPole = g => { let pole = pole0.clone(); if (pin) { const cp = clearPole(A.pS, 'k' + s, K.tick, hj, g, DIM.thigh, DIM.shin, pole, inLeg); if (cp) pole = cp; }
      if (anat) { const ap = anatPole(aSt, 'k' + s, hj, g, DIM.thigh, DIM.shin, pole, B.hips.getWorldQuaternion(Q()), e ? -1 : 1, false, pin ? inLeg : null, null, false, K.tick); if (ap) pole = ap; } return pole; };
    const pole = legPole(goal); limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, pole);
    // 디딘 발의 방향(p3d-0.18.7 — 사용자 그림의 꼬인 발): 놓인 때의 발 방향을 붙잡아 두는 동안 무릎이 옆으로 가면 발끝은 벽을 보고 무릎은 옆을 봐 발목이 비틀렸다(무릎 쪽과 발끝 쪽이 60° 넘게 어긋남 5,403걸음).
    //   디딘 발은 발끝을 디딘 자리에 둔 채 위쪽 축으로 돌려, 무릎 쪽과 FOOT_YAW_OK보다 더 어긋난 만큼(FOOT_YAW_MAX까지) 무릎 쪽으로 돌리고 다리를 다시 맞춘다(발이 바깥으로 돌아 엣지를 쓰는 모양). 무릎이 거의 펴졌으면 그대로. 값은 실험값. OLDCCFOOTYAW = 전처럼
    if (A.pick && A.fb[e] && wPin >= 1 && !flatFoot && !globalThis.OLDCCFOOTYAW && (globalThis.OLDCCFOOTYAWV || !mv(2 + e))) { const kn2 = worldPos(B[`leg.${s}`]), ha = goal.clone().sub(hj), lt = clamp(kn2.clone().sub(hj).dot(ha) / Math.max(1e-6, ha.lengthSq()), 0, 1), kf = kn2.clone().sub(hj.clone().addScaledVector(ha, lt)); kf.y = 0;
      const ff = off.clone(); ff.y = 0;
      if (globalThis.OLDCCFOOTYAWV) { if (kf.length() > 0.03 && ff.length() > 0.02) { const a = Math.atan2(ff.clone().cross(kf).y, ff.dot(kf)), ex = Math.sign(a) * Math.min(Math.max(0, Math.abs(a) - K5.FOOT_YAW_OK), K5.FOOT_YAW_MAX);
        if (Math.abs(ex) > 1e-3) { const rq = Q().setFromAxisAngle(UP, ex), toe = goal.clone().add(off), off2 = off.clone().applyQuaternion(rq), g2 = toe.sub(off2), d2 = g2.clone().sub(hj); if (d2.length() > legR) g2.copy(hj).addScaledVector(d2, legR / d2.length());
          // 돌린 다리가 지형에 더 들면(발뒤꿈치가 벽 쪽으로 붙어 정강이가 벽에 듦) 돌리지 않는다
          const legIn = () => { const k2 = worldPos(B[`leg.${s}`]), a2 = worldPos(B[`foot.${s}`]); return [0.35, 0.7, 1].filter(t => inT(hj.clone().lerp(k2, t))).length + [0.35, 0.7, 0.9, 1].filter(t => inT(k2.clone().lerp(a2, t))).length; }, n0 = pin ? legIn() : 0, p2 = legPole(g2);
          limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, g2, DIM.thigh, DIM.shin, p2);
          if (pin && legIn() > n0) limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, goal, DIM.thigh, DIM.shin, pole); else { off.copy(off2); fq.premultiply(rq); if (rig === S.rig) A.fyaw = (A.fyaw || 0) + 1; } } } } else {
      // p3d-0.18.7 고침: 발끝을 축으로 돌리고 다리를 다시 풀던 것은 발목이 한 걸음에 17cm 튀고(cc_pick foot.L 20 m/s — 무릎 쪽이 반 바퀴 근처에서 ±로 뒤집힘 · 다리가 지형에 드는 되돌림이 켜졌다 꺼짐)
      //   다시 푼 무릎이 무릎 고르기의 이어지는 값을 흔들었다 → 발목을 축으로 발만 돌린다(다리·무릎은 그대로 · 발끝은 디딘 자리에서 옆으로 몇 cm 움직임).
      //   무릎이 발뒤꿈치 쪽(FOOT_YAW_HI보다 더)이면 돌리지 않고, 돌리는 각은 FOOT_YAW_V(rad/s)로만 커지며, 돌린 발끝이 지형에 들면 덜 돌린다. 옮기는 발은 돌리지 않는다(떼는 걸음에 발목을 축으로 되돌아감). OLDCCFOOTYAWV = 발끝 축(앞 것)
      const st = rig === S.rig, ya = (A.fya = A.fya || [0, 0]), step = K5.FOOT_YAW_V / 120;
      let tgt = 0; if (kf.length() > 0.03 && ff.length() > 0.02) { const a = Math.atan2(ff.clone().cross(kf).y, ff.dot(kf)); tgt = Math.abs(a) > K5.FOOT_YAW_HI ? 0 : Math.sign(a) * Math.min(Math.max(0, Math.abs(a) - K5.FOOT_YAW_OK), K5.FOOT_YAW_MAX); }
      let ex = ya[e] + clamp(tgt - ya[e], -step, step); const an2 = worldPos(Fb); if (st) (A.fq0 = A.fq0 || [])[e] = fq.clone();
      for (let k = 0; k < 4 && pin && Math.abs(ex) > 1e-3 && inT(an2.clone().add(off.clone().applyAxisAngle(UP, ex))); k++) ex *= 0.5;
      if (Math.abs(ex) > 1e-3) { off.applyAxisAngle(UP, ex); fq.premultiply(Q().setFromAxisAngle(UP, ex)); if (st) A.fyaw = (A.fyaw || 0) + 1; } else ex = 0;
      if (st) ya[e] = ex; } } else if (A.fya && rig === S.rig) A.fya[e] = 0;
    // 뗀 발(p3d-0.18.7 — 사용자 그림의 꼬인 발): 빈발이 받은 동작의 디딘 발 방향을 그대로 들어 정강이와 어긋나게 돌아 있었다. 디디지도 옮기지도 않는 빈발은 FREE_ROT_T 동안
    //   정강이를 따라(쉬는 회전 = 단위) 발끝을 FREE_PF만큼 내린 방향으로 섞는다. 값은 실험값. OLDCCFREEROT = 전처럼
    if (A.pick && rig === S.rig && !globalThis.OLDCCFREEROT) { A.frf = A.frf || [0, 0]; const busy = floorRest || A.fb[e] || (A.mode === 'move' && A.plan && A.plan.k === 2 + e) || A.mode === 'enter';
      A.frf[e] = clamp(A.frf[e] + (busy ? -1 : 1) / (K5.FREE_ROT_T * 120), 0, 1); if (A.frf[e] > 0) fq.slerp(B[`leg.${s}`].getWorldQuaternion(Q()).multiply(Q().setFromAxisAngle(V(1, 0, 0), K5.FREE_PF)), sm(A.frf[e])); }
    // p3d-0.23.9 바위 면에 디딘 발(사용자 "벽을 관통해" — 협곡 R5 경사 암반 검사에서 발목이 바위에 든 걸음이 쉬기의 반쯤): 발목이나 발목–발끝 가운데가 바위(FOOT_TERR_R 안)에 들면
    //   발끝(디딘 자리)을 축으로 발을 면 법선 쪽으로 세운다(발끝으로 딛는 모양 · FOOT_TERR_STEP씩 발이 법선과 반대로 설 때까지) — 처음 빠지는 각을 쓰고 다리를 다시 맞춘다. 못 빠지면 그대로. 값은 실험값
    if (pin && A.fb[e] && W.terrain && !floorRest) { const T = W.terrain, toe = worldPos(Fb).add(off), ins = q => !!terrSolid(T, q, K5.FOOT_TERR_R), bad = o => ins(toe.clone().sub(o)) || ins(toe.clone().addScaledVector(o, -0.5));
      if (bad(off)) { const q = toe.clone().addScaledVector(A.n, 0.12), h = terrSolid(T, q, 0.3), ns = h && !h.inside ? q.clone().sub(V(...h.p)).normalize() : A.n.clone(), ax = off.clone().cross(ns.clone().negate()), amax = off.angleTo(ns.clone().negate());
        if (ax.lengthSq() > 1e-8) { ax.normalize(); for (let a = K5.FOOT_TERR_STEP; a <= amax + 1e-6; a += K5.FOOT_TERR_STEP) { const o2 = off.clone().applyAxisAngle(ax, a); if (bad(o2)) continue;
          const g3 = toe.clone().sub(o2), d3 = g3.clone().sub(hj); if (d3.length() > legR) g3.copy(hj).addScaledVector(d3, legR / d3.length());
          limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, g3, DIM.thigh, DIM.shin, legPole(g3)); off.copy(o2); fq.premultiply(Q().setFromAxisAngle(ax, a)); if (rig === S.rig) A.ftilt = (A.ftilt || 0) + 1; break; } } } }
    setWorldQuat(Fb, fq);
    // 빈발의 방향까지 정한 최종 발끝을 기준으로 바닥 여유를 맞춘다.
    if (!globalThis.OLDPOSEPIPELINE && !A.fb[e] && A.mode !== 'fence') {
      const toe = worldPos(B[`toe.${s}`]);
      const floor = groundWalk(W, toe.x, toe.z, hj.y, 0, .025);
      if (floor.box && toe.y < floor.y + .02) {
        const lifted = worldPos(Fb).addScaledVector(UP, floor.y + .02 - toe.y);
        limbTo(B, `upLeg.${s}`, `leg.${s}`, `foot.${s}`, hj, lifted, DIM.thigh, DIM.shin, legPole(lifted));
        setWorldQuat(Fb, fq);
      }
    }
  }
  rig.root.updateMatrixWorld(true); }
export const ccInfo = K => (K.act && K.act.kind === 'cc' ? { mode: K.act.mode, name: K.act.name, f: +K.act.f.toFixed(1), hw: K.act.hw.map(p => p && p.toArray().map(v => +v.toFixed(3))), fb: K.act.fb.map(p => p && p.toArray().map(v => +v.toFixed(3))) } : null);

// p3d-0.22.8 닿는 범위 단계(단계표 도구 test/reach_tiers.mjs · 뒤에 미리보기): 클릭이 쓰는 pickPlan · 공중 잡기가 쓰는 airGrip을 그대로 부른다(상태는 바꾸지 않음 — 읽기만)
//   direct = 몸이 PK.DIRECT 안으로만 따라가고 발을 떼지 않음 · body = 몸이 MOVE_MAX까지 따라가거나 디딘 발을 떼고 당겨 뻗음 · wasd = 몸을 먼저 옮기면(WASD) 닿음 · held = 이미 잡고 있음 · none = 지금 손발로는 안 됨
//   점프로 닿는지는 한 자세만 보아서는 모른다(뛰어 보아야 앎) — ccAirReach를 나는 동안 걸음마다 부른다
export function ccReach(S, api, k, T) { const A = S.climb.act; if (!A || A.kind !== 'cc' || !A.pick || A.pole || A.lad || A.mode !== 'idle') return { tier: 'none', why: '벽에 붙어 쉬는 중이 아님' };
  const r = pickPlan(S, api, A, k, T); if (r.why) return { tier: /이미 (잡고|디디고)/.test(r.why) ? 'held' : r.hint ? 'wasd' : 'none', why: r.why, mv: r.hint ? r.hint.length() : null };
  const mv = r.mv.length(); return { tier: !r.cut && mv <= PK.DIRECT ? 'direct' : 'body', mv, cut: r.cut }; }
// 공중에서 그 손으로 p를 잡을 수 있나(airGrip 그대로) — cache = 같은 p의 벽 찾기(wallOf는 지형과 p만 봄)를 한 번만
export function ccAirReach(S, api, i, p, cache = {}) { const c = { type: 'hand', i, p: p.clone(), w: p.clone() }; if (cache.w === undefined) cache.w = wallOf(S, api, c); if (cache.w.why) return cache.w.why; return airGrip(S, api, c, cache.w); }
// 충돌 물리의 뻗기 목표만 검사한다. 붙이기/자세 풀이는 기존 공중 잡기가 한다.
export function ccImpactPlans(S, api, clicks, held = []) {
 if(!ccOn(S)||!ccPickOn(S))return clicks.map(c=>c?'동작 중심 손 조작이 꺼져 있음':null);
 // 이미 붙은 손은 다시 고르거나 맞잡기 때문에 옮기지 않는다.
 const out=[null,null],ready=[...held];for(const h of held)out[h.i]=h;
 for(const c of clicks.filter(Boolean).sort((a,b)=>a.t-b.t||a.i-b.i)){
  let g=airGrip(S,api,c,null,Infinity);
  if(typeof g!=='string'&&ready.length){const first=ready[0];
   if(first.n.dot(g.n)<.7)g='양손 벽 방향이 다름';
   else if(first.to.distanceTo(g.to)<PK.SEP_PICK){
    if(!sameEdge(first.g.edge,g.g.edge))g='다른 손과 너무 붙음';
    else{const refs=[null,null];refs[first.i]=first.g;const m=matchGrip(S,api,{n:first.n,g:refs},g.g,c.i,c.p);g=m.why?m.why:airGrip(S,api,c,{n:first.n,g:m.g},Infinity);}
   }
  }
  out[c.i]=g;if(typeof g!=='string')ready.push(g);
 }
 return out;
}

// 물리로 버티던 손은 현재 손목 자리를 이어 받는다. 일반 첫 잡기는 그대로다.
export function ccResumeImpact(S,api,grips){
 if(!ccPickOn(S)||S.climb.on||S.body.onGround||!grips.length||S.body.vel.length()>K5.CATCH_V)return false;
 const plans=[];
 for(const g of grips){const sh=worldPos(S.rig.bones[`upperArm.${g.i?'R':'L'}`]),to=worldPos(S.rig.bones[`hand.${g.i?'R':'L'}`]),wall=wallOf(S,api,g.click);
  if(wall.why||wall.n.dot(g.n)<.7||to.distanceTo(sh)>(DIM.upperArm+DIM.foreArm)*1.04)return false;plans.push({...g,to});
 }
 const feet=['L','R'].map(s=>worldPos(S.rig.bones[`toe.${s}`]));startAirCatch(S,api,plans);
 // 복귀만으로 발을 자동 부착하지 않는다. 다음 발 지지는 발 입력으로 고른다.
 const A=S.climb.act;A.fb=[null,null];A.ff=feet;A.ft=[null,null];A.floorRest=null;return true;
}
export const catchHang = (S, api, grips, tb) => startAirCatch(S, api, grips, tb);
