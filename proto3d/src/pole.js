// p3d-0.21.1 세로 배관(M2-3 · 제4양수장 GPT README 구현 순서 3 "배관은 수직축으로 접촉을 잡는다 · 배관 꼭대기에서 옆 발판으로 이동하는 전환과 낮은 위치에서 바닥으로 내려서는 전환은 따로").
//   받은 동작 UTA Pole_Climb 다섯(붙기 · 쉬기 · 오르기 · 내려가기 · 뒤로 내려서기)을 배관 자리에 놓고 손발을 배관에 둔다(사다리 ladder.js와 같은 틀 — clipclimb.js ccPose가 A.O·A.ht·A.ft를 읽는다).
//   동작 안 배관 축 = 쉬기 손바닥 사이(ZC 앞 · XC 옆). 오르기·내려가기 동작은 한 번에 1.29m를 네 손발이 함께 떨어지며 뛰어오른다 — 한 번에 STEP까지로 줄여 쓴다(골반이 오른 몫에 비례해 동작 틀 높이를 맞춤).
//   꼭대기: 배관 끝이 발판보다 0.74m 위라 몸이 배관을 지나 발판으로 갈 수 없다(배관이 몸과 발판 사이) → 맨 위에서 W = 배관 옆 발판 턱으로 건너 잡음(동작 중심 등반의 공중 잡기와 같은 매달림) · 그 뒤 W = 보통 올라서기.
//   조작(기획 — 플레이해 보고 바꾼다): 땅에서 배관 앞(NEAR)에서 배관을 누르면 붙음(손발 고르기 끔이면 배관 쪽으로 걸으면) · W 오르기(누르고 있으면 이어서) · S 내려가기(맨 아래에서 S = 땅으로) · Space = 손 놓기.
//   값은 실험값.
import * as THREE from 'three';
import { DIM } from './rig.js';
import { actPrep } from './clipact.js';
import { blenderToGame } from './alley.js';
import { groundWalk } from './world.js';
import { begin, lerpF, phases, limbAt, gripNear, catchHang, PK, ccPickOn } from './clipclimb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// ZC·XC = 동작 틀에서 배관 축(쉬기 손바닥 사이) · STEP = 한 번에 오르내리는 높이 · TOP_GAP = 꼭대기에서 손목 위 배관 여유 · NEAR = 붙는 거리(배관 축에서 사람 쪽 · 붙기 동작은 1.16m에서 뛴다)
// SIDE = 옆 여유 · SLIDE = 붙기 동작에서 몸이 동작 자리로 미끄러져 드는 장면 수 · HANG = 꼭대기에서 건너 잡는 턱의 몸 가운데(배관 축에서 옆으로) · HAND_W = 두 손 사이 반 · TB_HANG = 건너 잡는 시간
// SIDE_REACH = 배관 옆에 붙은 발판의 옆면까지 손이 닿는 거리(배관 축에서) · SIDE_DY = 그 발판 윗면과 배관 꼭대기의 높이 차 한도
export const PL = { ENTER: 'UTA Pole_Climb_Enter', IDLE: 'UTA Pole_Climb_Idle', UP: 'UTA Pole_Climb_Up', DOWN: 'UTA Pole_Climb_Down', OFF: 'UTA Pole_Climb_Exit_StepBack',
  ZC: 0.46, XC: 0.01, STEP: 0.65, TOP_GAP: 0.10, NEAR: [0.55, 1.7], SIDE: 0.35, SLIDE: 6, HANG: 0.48, HAND_W: 0.20, TB: 0.25, TB_LOOP: 0.06, TB_HANG: 0.6, RATE: 1.0, SIDE_REACH: 0.6, SIDE_DY: 0.3, CLICK_R: 0.2 };
export const poleOn = S => !!(S.acts && S.acts.clips && S.acts.clips[PL.UP] && S.acts.clips[PL.ENTER] && S.acts.clips[PL.IDLE]);

// 맵 자료(traversal.json의 action 'pole_climb')에서 배관을 읽는다(맵마다 한 번)
//   p3d-0.22.7(사용자 "배관뿐 아니라 잡을 수 있는 건 어디든 — 긴 밧줄·얇은 기둥도"): 맵 자료에 없어도 충돌 상자 가운데 얇고(가로·세로 THIN 안) 긴(LONG 넘게) 세로 상자는 모두 배관처럼 잡는다.
//   그런 것은 다가간 쪽(n)이 정해져 있지 않다 — 누른 때 몸이 있는 쪽으로 정한다(dyn). 꼭대기에서 건너갈 발판 = 꼭대기 가까이의 상자(platform 이름이 없을 때)
export const THIN = 0.16, LONG = 1.6;
export function poles(world) { if (!world || !world.boxes) return []; if (world._poles && world._polesN === world.boxes.length) return world._poles;
  const M = world.alley, out = [];
  if (M && M.trav) for (const t of (M.trav.interactions || []).filter(t => t.action === 'pole_climb' && t.geometry && t.geometry.a && t.geometry.b)) { const g = t.geometry;
    const a = blenderToGame(g.a), b = blenderToGame(g.b), n = blenderToGame(g.approach_normal || [0, -1, 0]).setY(0).normalize(), yaw = Math.atan2(-n.x, -n.z);
    out.push({ id: t.id, axis: V(a.x, 0, a.z), bottom: Math.min(a.y, b.y), top: Math.max(a.y, b.y), rad: g.radius || 0.05, n, yaw, side: rotY(V(1, 0, 0), yaw), floorY: blenderToGame(t.entry).y, platform: g.upper_platform || null }); }
  for (const x of world.boxes) { if (x.kind === 'floor') continue; const w = x.max.x - x.min.x, d = x.max.z - x.min.z, h = x.max.y - x.min.y; if (w > THIN || d > THIN || h < LONG) continue;
    const axis = V((x.min.x + x.max.x) / 2, 0, (x.min.z + x.max.z) / 2); if (out.some(q => Math.hypot(q.axis.x - axis.x, q.axis.z - axis.z) < 0.3 && q.top > x.min.y && q.bottom < x.max.y)) continue;
    const n = V(0, 0, 1), yaw = Math.atan2(-n.x, -n.z);
    out.push({ id: x.name || 'pole', box: x, dyn: true, axis, bottom: x.min.y, top: x.max.y, rad: Math.max(w, d) / 2, n, yaw, side: rotY(V(1, 0, 0), yaw), floorY: x.min.y, platform: null }); }
  world._poles = out; world._polesN = world.boxes.length; if (M) M.poles = out; return out; }
// 다가간 쪽이 정해지지 않은 배관(dyn): 몸이 있는 쪽으로 n을 정한 사본 · 그쪽에 몸이 들어갈 자리가 없으면 null
function facing(S, Lp, b) { if (!Lp.dyn) return Lp; const d = V(b.pos.x - Lp.axis.x, 0, b.pos.z - Lp.axis.z); if (d.length() < 1e-3) return null; const n = d.normalize(), yaw = Math.atan2(-n.x, -n.z);
  const W = S.worldAll || S.world, gy = groundWalk(W, Lp.axis.x + n.x * 0.5, Lp.axis.z + n.z * 0.5, b.pos.y + 0.3, 0.4).y ?? b.pos.y;
  // 아래 끝이 땅에서 1.2m 안으로 떠 있으면(밧줄) 땅에서 붙는다
  return { ...Lp, n, yaw, side: rotY(V(1, 0, 0), yaw), floorY: Lp.bottom - gy > -0.05 && Lp.bottom - gy < 1.2 ? gy : Lp.bottom }; }
// 동작 틀의 수평 자리(배관 축이 동작 안 배관 자리에 오게)
const baseO = Lp => Lp.axis.clone().addScaledVector(Lp.side, -PL.XC).addScaledVector(Lp.n, PL.ZC);
// 쉬기 자세를 높이 oy에 놓았을 때의 손목·발볼 [왼손, 오른손, 왼발, 오른발]
function idleLimbs(Lp, I, oy) { const O = baseO(Lp).setY(oy), F = I.F[0]; return [0, 1, 2, 3].map(k => rotY(k < 2 ? F.wrist[k] : F.ball[k - 2], Lp.yaw).add(O)); }
// 오르내릴 수 있는 동작 틀 높이 범위: 아래 = 붙기 동작이 끝난 높이 · 위 = 손목 위에 TOP_GAP이 남는 데까지
function range(S, Lp) { const I = actPrep(S.acts, PL.IDLE), E = actPrep(S.acts, PL.ENTER), Fi = I.F[0], Fe = E.F[E.F.length - 1];
  const lo = Lp.floorY + (Fe.ball[1].y - Fi.ball[1].y), hi = Lp.top - PL.TOP_GAP - Math.max(Fi.wrist[0].y, Fi.wrist[1].y); return [lo, Math.max(lo, hi)]; }

function segO(A, f) { const g = A.plan, F = A.P.F, h0 = F[0].hips.y, h1 = F[F.length - 1].hips.y, u = Math.abs(h1 - h0) < 1e-4 ? 0 : clamp((lerpF(A.P, 'hips', f).y - h0) / (h1 - h0), 0, 1);
  const O = g.Oxz.clone(); if (g.x0) O.lerp(g.x0, 1 - sm(f / PL.SLIDE)); O.y = g.oy0 + (g.oy1 - g.oy0) * u; return O; }

function segStart(S, api, A, kind, tb = PL.TB) { const Lp = A.pole, I = actPrep(S.acts, PL.IDLE), [lo, hi] = range(S, Lp), cur = A.oy;
  const name = { start: PL.ENTER, up: PL.UP, down: PL.DOWN, off: PL.OFF, idle: PL.IDLE }[kind], P = actPrep(S.acts, name); if (!P) return false;
  const F = P.F, n = F.length, rise = F[n - 1].ball[1].y - F[0].ball[1].y; let g;
  if (kind === 'idle') g = { kind, to: cur, oy0: cur, oy1: cur };
  else if (kind === 'up') { const to = Math.min(hi, cur + PL.STEP); g = { kind, to, oy0: cur, oy1: to - rise }; }
  else if (kind === 'down') { const to = Math.max(lo, cur - PL.STEP); g = { kind, to, oy0: cur + rise, oy1: to }; }
  // 붙기: 끝 장면 = 쉬기 자세를 동작 안에서 D만큼 옮긴 것 → 동작 틀을 D만큼 사람 쪽 · 아래로 두면 끝 자세가 배관 쉬기 자세(높이 lo)에 이어진다
  else if (kind === 'start') { const D = F[n - 1].hips.clone().sub(I.F[0].hips); g = { kind, to: lo, oy0: Lp.floorY, oy1: lo - D.y, Oxz: baseO(Lp).sub(rotY(D, Lp.yaw).setY(0)) }; }
  // 뒤로 내려서기: 첫 장면 = 쉬기 + 동작 안 높이 → 동작 틀을 그만큼 낮춰 지금 자세에 잇고 · 끝은 땅(첫 장면의 발볼 높이가 땅 위 여유와 같게)
  else g = { kind, to: Lp.floorY, oy0: cur - (F[0].ball[1].y - I.F[0].ball[1].y), oy1: Lp.floorY + (actPrep(S.acts, PL.ENTER).F[0].ball[1].y - F[n - 1].ball[1].y) };
  if (!g.Oxz) g.Oxz = baseO(Lp);
  if (kind === 'start') { const hip = S.body.pos.clone(); hip.y = 0; g.x0 = hip.sub(rotY(F[0].hips, Lp.yaw).setY(0)); }
  begin(S, A, 'pole', P, g, tb);
  g.S0 = idleLimbs(Lp, I, cur); g.S1 = idleLimbs(Lp, I, g.to);
  if (kind === 'start') { const ph = phases(P); g.S0 = [0, 1, 2, 3].map(k => { const fa = ph[k] ? ph[k][0] : 0; return rotY(lerpF(P, k < 2 ? 'wrist' : 'ball', fa, k % 2), Lp.yaw).add(segO(A, fa)); }); }
  A.seg = kind; if (kind !== 'idle') api.note(S, 'cc', null, 0, `배관: ${{ start: '붙음', up: '오름', down: '내려감', off: '땅으로' }[kind]}`, { oy: +cur.toFixed(2), to: +g.to.toFixed(2) });
  return true; }

// 땅에서 붙기. 손발 고르기(ccPick): 배관을 누름(손 — 누른 자리가 배관 축에서 CLICK_R 안) · 서 있는 자리는 전과 같은 NEAR·SIDE 안.
//   p3d-0.22.5 사용자 플레이 "w키만 눌렀는데 갑자기 잡았는데 기둥을 잡는 방법이 필요" — 걸어 붙기는 손발 고르기를 끈 때만(벽 붙기와 같은 규칙).
export function poleEnter(S, inp, api) { if (!poleOn(S)) return false; const b = S.body, K = S.climb; if (!b.onGround || inp.auto) return false;
  const pick = ccPickOn(S), c = pick ? K.ccClick : null; let m = null;
  if (pick) { if (!c || c.type !== 'hand') return false; }
  else { m = V(inp.mx || 0, 0, inp.mz || 0); if (m.length() < 0.3) return false; m.normalize(); }
  for (const L0 of poles(S.worldAll || S.world)) { const Lp = facing(S, L0, b); if (!Lp) continue; const d = b.pos.clone().sub(Lp.axis), out = d.dot(Lp.n), lat = d.dot(Lp.side);
    if (pick) { const q = c.w || c.p, hd = Math.hypot(q.x - Lp.axis.x, q.z - Lp.axis.z); if (hd > Lp.rad + PL.CLICK_R || q.y < Lp.bottom - 0.1 || q.y > Lp.top + 0.1) continue;
      K.ccClick = null;
      const why = Math.abs(b.pos.y - Lp.floorY) > 0.1 ? '배관 아래 땅에서 누르세요' : out < PL.NEAR[0] ? '배관에서 조금 물러서서 누르세요' : out > PL.NEAR[1] || Math.abs(lat) > PL.SIDE ? '배관 앞으로 가서 누르세요' : '';
      if (why) { K.ccWhy = why; api.note(S, 'cc', null, 0, `배관: ${why}`, { out: +out.toFixed(2), lat: +lat.toFixed(2) }); return false; } }
    else if (m.dot(Lp.n) > -0.6 || out < PL.NEAR[0] || out > PL.NEAR[1] || Math.abs(lat) > PL.SIDE || Math.abs(b.pos.y - Lp.floorY) > 0.1) continue;
    K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
    for (const F of K.feet) { F.st = 'free'; F.load = 0; } for (const H of K.hands) { H.st = 'free'; H.edge = null; }
    const A = K.act = { kind: 'cc', pick: false, pole: Lp, oy: Lp.floorY, yaw: Lp.yaw, n: Lp.n.clone(), hw: [null, null], g: [null, null], fb: [null, null], ht: [null, null], ft: [null, null], O: V(), w: 0, lead: 0, out: 0, floorY: Lp.floorY, hw1: null };
    if (!segStart(S, api, A, 'start')) { K.act = null; K.on = false; b.onGround = true; return false; }
    K.ccWhy = null; return true; }
  return false; }

// 꼭대기에서 배관 옆 발판 턱으로 건너 잡기(양손 · 배관 축에서 옆 HANG) — 잡을 곳이 없으면 까닭 글.
//   pref = 고른 쪽(Lp.side 기준 1·−1 · 0 = 고르지 않음). Lp.side는 몸의 왼쪽이다(몸이 −n을 봄).
//   p3d-0.22.5 사용자 플레이 "기둥 끝에서 올라갈때 무조건 왼쪽 … 왼쪽이 낭떠러지인 맵이면 문제": 전에는 왼쪽을 먼저 보았다 → 양쪽 다 되면 A·D로 고를 때까지 기다린다 · 한쪽만 되면 W만으로 그쪽.
function topHang(S, api, A, pref = 0) { const Lp = A.pole, n = Lp.n, W = S.worldAll || S.world;
  // 건너갈 발판: 맵 자료의 이름 · 없으면 꼭대기 가까이(높이 차 SIDE_DY+0.3 안 · 수평 1m 안)의 상자들(p3d-0.22.7)
  const Ps = Lp.platform ? W.boxes.filter(x => x.name === Lp.platform) : W.boxes.filter(x => x.kind !== 'floor' && x !== Lp.box && Math.abs(x.max.y - Lp.top) < PL.SIDE_DY + 0.3 && Math.max(x.min.x - Lp.axis.x, Lp.axis.x - x.max.x, x.min.z - Lp.axis.z, Lp.axis.z - x.max.z, 0) < 1.0 && (x.max.x - x.min.x > THIN || x.max.z - x.min.z > THIN));
  if (!Ps.length) return '배관 위에 건너갈 발판이 없음';
  const cand = [];
  for (const P of Ps) { if (cand.length) break;
  // 발판의 사람 쪽 윗모서리(배관 너머)
  const face = Math.max(P.min.x * n.x, P.max.x * n.x) + Math.max(P.min.z * n.z, P.max.z * n.z), y = P.max.y;
  for (const s of [1, -1]) { const c = Lp.axis.clone().addScaledVector(Lp.side, s * PL.HANG), edge = c.clone().addScaledVector(n, face - c.dot(n)).setY(y), grips = [];
    for (const e of [0, 1]) { const tg = edge.clone().addScaledVector(Lp.side, e ? PL.HAND_W : -PL.HAND_W), g = gripNear(S, api, tg, n, PK.R_HAND); if (!g || g.edge.box !== P) break; grips.push({ i: e, n: n.clone(), g, to: api.anchorAt(S, e, g) }); }
    if (grips.length === 2) cand.push({ s, grips, msg: '배관에서 옆 발판 턱으로 건너 잡음', d: {} }); }
  // p3d-0.22.3 (부두 R6 배수관 2): 발판이 배관 옆에 붙어 있으면(발판 옆면이 배관 쪽을 보고 SIDE_REACH 안) 그 옆 모서리를 두 손으로 잡는다 — 몸은 그 모서리 쪽으로 돈다
  for (const s of [1, -1]) { if (cand.some(k => k.s === s)) continue; const m = Lp.side.clone().multiplyScalar(s), fm = Math.max(P.min.x * m.x, P.max.x * m.x) + Math.max(P.min.z * m.z, P.max.z * m.z), dist = Lp.axis.dot(m) - fm;
    if (dist < 0 || dist > PL.SIDE_REACH || Math.abs(y - Lp.top) > PL.SIDE_DY) continue;
    // 몸의 오른쪽 = 앞(발판 쪽 −m) × 위
    const c = Lp.axis.clone().addScaledVector(m, -dist).setY(y), r = V(m.z, 0, -m.x), grips = [];
    for (const e of [0, 1]) { const tg = c.clone().addScaledVector(r, e ? PL.HAND_W : -PL.HAND_W), g = gripNear(S, api, tg, m, PK.R_HAND); if (!g || g.edge.box !== P) break; grips.push({ i: e, n: m.clone(), g, to: api.anchorAt(S, e, g) }); }
    if (grips.length === 2) cand.push({ s, grips, msg: '배관에서 옆 발판 옆 모서리를 잡음', d: { dist: +dist.toFixed(2) } }); }
  }
  if (!cand.length) return '배관 옆 발판 턱에 손이 들어갈 자리가 없음';
  const k = pref ? cand.find(x => x.s === pref) : cand.length === 1 ? cand[0] : null;
  if (!k) return pref ? `${pref > 0 ? '왼' : '오른'}쪽에는 건너갈 턱이 없음` : '건너갈 쪽을 A·D로 고르세요';
  api.note(S, 'cc', null, 0, k.msg, { side: k.s, ...k.d }); catchHang(S, api, k.grips, PL.TB_HANG); return null; }

// 걸음(ccStep이 넘긴다)
export function poleStep(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, Lp = A.pole, g = A.plan, P = A.P, n = P.c.n, fps = P.c.fps;
  A.t += dt * PL.RATE; A.w = clamp((A.t - A.t0) / A.tb, 0, 1);
  const f = g.kind === 'idle' ? (A.t * fps) % (n - 1) : Math.min(n - 1, A.t * fps); A.f = f;
  A.O = segO(A, f);
  const ph = phases(P);
  for (let k = 0; k < 4; k++) { const e = k % 2, key = k < 2 ? 'wrist' : 'ball'; let t;
    if (g.kind === 'idle') t = g.S0[k].clone();
    else if (g.kind === 'off') t = ph[k] && f < ph[k][0] ? g.S0[k].clone() : null;
    else t = limbAt(P, key, e, ph[k], f, g.S0[k], g.S1[k], A.yaw);
    if (k < 2) A.ht[e] = t; else A.ft[e] = t; }
  const hips = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O); b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  if (inp.jump && !inp.auto && g.kind !== 'off') { for (const H of K.hands) { H.st = 'free'; H.edge = null; } api.note(S, 'cc', null, 0, '배관에서 손을 놓음'); api.exit(S, false, null); return; }
  const done = g.kind !== 'idle' && f >= n - 1;
  if (done && g.kind === 'off') { const Fe = P.F[n - 1], mid = rotY(Fe.ball[0].clone().add(Fe.ball[1]).multiplyScalar(0.5), A.yaw).add(A.O);
    b.pos.set(mid.x, Lp.floorY, mid.z); b.yaw = A.yaw + Fe.yaw; K.ref.copy(b.pos); api.note(S, 'cc', null, 0, '배관에서 땅으로 내려섬'); api.exit(S, true, { y: Lp.floorY, box: null }); return; }
  if (g.kind !== 'idle' && !done) return;
  if (done) A.oy = g.to;
  const [lo, hi] = range(S, Lp), up = (inp.cy || 0) > 0 && !inp.auto, dn = (inp.cy || 0) < 0 && !inp.auto, tb = done ? PL.TB_LOOP : PL.TB;
  // 꼭대기: W·A·D — A·D = 그쪽으로 건너기(화면에 보이는 쪽 · 벽 동작과 같은 cxSign). 고른 쪽이 바뀌면 다시 본다
  const cxs = (inp.auto ? 0 : inp.cx || 0) * (inp.cxSign || 1), pref = cxs > 0 ? -1 : cxs < 0 ? 1 : 0;
  if ((up || pref) && A.oy >= hi - 1e-3) { if (!A.topTried || A.topPref !== pref) { A.topTried = true; A.topPref = pref; const why = topHang(S, api, A, pref); if (!why) return; A.topWhy = why; api.note(S, 'cc', null, 0, `배관 꼭대기: ${why}`); K.ccWhy = why; } if (!up) return; }
  else if (up) { A.topTried = false; segStart(S, api, A, 'up', tb); }
  else if (dn && A.oy > lo + 1e-3) { A.topTried = false; segStart(S, api, A, 'down', tb); }
  else if (dn) segStart(S, api, A, 'off');
  else { A.topTried = false; if (done) segStart(S, api, A, 'idle', PL.TB_LOOP * 2); } }
