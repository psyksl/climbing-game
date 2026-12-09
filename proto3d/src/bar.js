// p3d-0.21.2 철봉 건너기(M2-3 · 제4양수장 GPT README 구현 순서 3 "철봉은 가로축으로 접촉을 잡는다 · 철봉 간 중심 간격 1.24m · 오른쪽 도착 발판이 먼저 고정된 경우에만 매달림을 끝낸다").
//   받은 동작 UTA BarSwing_ForwardAcross(매달려 쉬기 · 흔들기 되풀이)와 제자리 뛰어 매달리기 · 제자리 착지를 철봉 자리에 놓는다(사다리 ladder.js · 배관 pole.js와 같은 틀 — ccPose가 A.O·A.ht·A.ft를 읽는다).
//   동작 안 철봉 자리(손목이 도는 중심): 흔들기 = (앞 0.745, 높이 2.15) — 손목 길을 원에 맞춘 값(반지름 0.08) · 쉬기 = 손목 위 0.08 · 뛰어 매달리기 끝 = 손목 위 0.08.
//   건너기: 흔들기의 앞 끝(장면 REL)에서 손을 놓고 FLY초 동안 날아 다음 철봉을 흔들기 장면 CATCH 자리로 잡는다(몸은 놓은 자세 → 잡은 자세로 섞임 · 손은 두 철봉 사이 위로 굽은 길).
//   마지막 철봉에서 앞으로 = 같은 앞 끝에서 놓고 도착 발판에 착지 동작으로 내려섬(발이 발판에 디딘 뒤 땅 상태로 — 매달림은 착지 동작이 발을 디딘 다음에 끝남).
//   조작(기획 — 플레이해 보고 바꾼다): 출발 발판에서 철봉 쪽으로 걸으면 뛰어 매달림 · W = 흔들어 다음 철봉(누르고 있으면 이어서) · 마지막 철봉에서 W = 도착 발판으로 · 첫 철봉에서 S = 출발 발판으로 내려섬 · Space = 손 놓기.
//   값은 실험값.
import * as THREE from 'three';
import { DIM } from './rig.js';
import { actPrep } from './clipact.js';
import { blenderToGame } from './alley.js';
import { begin, lerpF } from './clipclimb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// PIV_* = 동작 안 철봉 자리 · REL·CATCH = 놓는·잡는 흔들기 장면 · START = 쉬다가 흔들기를 시작하는 장면(뒤로 흔들어 힘을 얻음) · FLY = 건너는 시간 · LAND_FLY = 착지까지 나는 시간
// FOOT_M·FOOT_UP = 발판 모서리 안으로 발이 걸치는 너비 · 발볼을 발판 윗면 위로 올리는 높이 · NEAR = 붙는 거리(첫 철봉 아래 앞뒤 · 사람이 철봉 뒤에 섬) · SIDE = 옆 여유 · SLIDE = 뛰어 매달리기에서 동작 자리로 미끄러져 드는 장면 수 · LAND_IN = 착지 발 가운데가 발판 모서리 안으로 들어가는 거리
export const BR = { JUMP: 'UTA Movement_Jump_InPlace_to_Ledge_Climb_HangingIdle', IDLE: 'UTA BarSwing_ForwardAcross_HangingIdle', LOOP: 'UTA BarSwing_ForwardAcross_SwingLoop', LAND: 'UTA Movement_Jump_InPlace_Landing',
  PIV_LOOP: V(0, 2.15, 0.745), PIV_IDLE: V(0, 2.37, 0.11), GRIP_UP: 0.08, REL: 7, CATCH: 3, START: 17, STOP: 15, FLY: 0.30, LAND_FLY: 0.40, ARC: 0.18,
  NEAR: [0.15, 1.3], SIDE: 0.4, SLIDE: 6, LAND_IN: 0.45, FOOT_M: 0.12, FOOT_UP: 0.05, TB: 0.3, TB_IDLE: 0.6, RATE: 1.0 };
export const barOn = S => !!(S.acts && S.acts.clips && BR.JUMP in S.acts.clips && BR.IDLE in S.acts.clips && BR.LOOP in S.acts.clips && BR.LAND in S.acts.clips);

// 맵 자료(traversal.json의 action 'bar_swing')에서 철봉 줄을 읽는다(맵마다 한 번)
export function barSets(world) { const M = world && world.alley; if (!M || !M.trav) return []; if (M.barSets) return M.barSets;
  M.barSets = (M.trav.interactions || []).filter(t => t.action === 'bar_swing' && t.geometry && t.geometry.bars && t.geometry.bars.length).map(t => { const g = t.geometry;
    const entry = blenderToGame(t.entry), target = blenderToGame(t.target), d = target.clone().sub(entry).setY(0).normalize(), yaw = Math.atan2(d.x, d.z);
    // 철봉 = 축 위에서 출발점과 같은 옆 자리(사람이 매달리는 곳) · 앞쪽 순서로
    const bars = g.bars.map(b => { const a = blenderToGame(b.a), c = blenderToGame(b.b), ax = c.clone().sub(a), t0 = clamp(entry.clone().sub(a).dot(ax) / ax.lengthSq(), 0.15, 0.85); return a.clone().addScaledVector(ax, t0); }).sort((p, q) => p.dot(d) - q.dot(d));
    // 출발 발판 모서리 · 도착 발판 모서리(앞쪽 축 위 거리)
    const startEdge = g.start_edge_x != null ? blenderToGame([g.start_edge_x, 0, 0]).dot(d) : bars[0].dot(d), landEdge = g.landing_edge_x != null ? blenderToGame([g.landing_edge_x, 0, 0]).dot(d) : bars[bars.length - 1].dot(d) + 0.5;
    return { id: t.id, bars, d, yaw, side: rotY(V(1, 0, 0), yaw), entry, target, startY: entry.y, landY: target.y, startEdge, landEdge }; });
  return M.barSets; }

// 동작 틀 자리: 동작 안 철봉 자리 piv가 철봉 bar에 오게
const pivO = (L, bar, piv) => bar.clone().sub(rotY(piv, L.yaw));
// 서는 동작(착지)의 틀 자리: 발 가운데가 앞쪽 축 위 거리 at · 높이 y에
function standO(L, P, f, at, y) { const F = P.F[f], mid = rotY(F.ball[0].clone().add(F.ball[1]).multiplyScalar(0.5), L.yaw), base = L.entry.clone().addScaledVector(L.d, at - L.entry.dot(L.d));
  return V(base.x - mid.x, y, base.z - mid.z); }

// 발판 위에 걸친 발(첫 철봉에 매달린 발이 출발 발판 모서리 안 · 마지막 철봉 앞 도착 발판)은 발판 윗면 위로 올림 — 아니면 null(동작 그대로)
function footLift(L, p) { const a = p.dot(L.d), m = BR.FOOT_M;
  const top = a < L.startEdge + m ? L.startY : a > L.landEdge - m ? L.landY : null; if (top == null || p.y >= top + BR.FOOT_UP) return null; p.y = top + BR.FOOT_UP; return p; }
function segO(A, f) { const g = A.plan; if (!g.jump) return g.O.clone(); const F = A.P.F, h0 = F[0].hips.y, h1 = F[F.length - 1].hips.y, u = clamp((lerpF(A.P, 'hips', f).y - h0) / (h1 - h0), 0, 1);
  const O = g.O.clone(); if (g.x0) O.lerp(g.x0, 1 - sm(f / BR.SLIDE)); O.y = g.oy0 + (g.oy1 - g.oy0) * u; return O; }

// 구간 시작: kind = jump(뛰어 매달림) · idle(쉬기) · swing(쉬다가 흔들기) · fly(다음 철봉으로) · land(착지 — to = 'fwd' 도착 발판 · 'back' 출발 발판)
function segStart(S, api, A, kind, opt = {}) { const L = A.bars, i = A.i, name = { jump: BR.JUMP, idle: BR.IDLE, swing: BR.LOOP, fly: BR.LOOP, land: BR.LAND }[kind], P = actPrep(S.acts, name); if (!P) return false;
  const n = P.F.length, wr = () => [0, 1].map(e => A.P ? rotY(lerpF(A.P, 'wrist', A.f, e), A.yaw).add(A.O) : null); let g, tb = BR.TB;
  if (kind === 'jump') { const Fe = P.F[n - 1], piv = Fe.wrist[0].clone().add(Fe.wrist[1]).multiplyScalar(0.5).setX(0); piv.y += BR.GRIP_UP;
    const O = pivO(L, L.bars[0], piv), hip = S.body.pos.clone(); g = { kind, jump: true, f0: 0, O, oy0: L.startY, oy1: O.y, x0: hip.sub(rotY(P.F[0].hips, L.yaw)).setY(0) }; tb = 0.2; }
  else if (kind === 'idle') { g = { kind, f0: 0, O: pivO(L, L.bars[i], BR.PIV_IDLE) }; tb = opt.tb || BR.TB_IDLE; }
  else if (kind === 'swing') g = { kind, f0: BR.START, O: pivO(L, L.bars[i], BR.PIV_LOOP) };
  // 날기: 다음 철봉의 흔들기 장면 CATCH를 섞는 동안 멈춰 두고(몸은 놓은 자세 → 잡은 자세) · 손은 두 철봉 사이 위로 굽은 길
  else if (kind === 'fly') { const O = pivO(L, L.bars[i + 1], BR.PIV_LOOP); g = { kind, f0: BR.CATCH, hold: BR.FLY, O, h0: wr(), h1: [0, 1].map(e => rotY(lerpF(P, 'wrist', BR.CATCH, e), L.yaw).add(O)) }; tb = BR.FLY; }
  else { const fwd = opt.to === 'fwd', at = fwd ? L.landEdge + BR.LAND_IN : L.startEdge - BR.LAND_IN; g = { kind, f0: 0, hold: BR.LAND_FLY, to: opt.to, O: standO(L, P, 0, at, fwd ? L.landY : L.startY), floorY: fwd ? L.landY : L.startY }; tb = BR.LAND_FLY; }
  begin(S, A, 'bar', P, g, tb); A.seg = kind; A.raw0 = null;
  if (kind !== 'idle') api.note(S, 'cc', null, 0, `철봉: ${{ jump: '뛰어 매달림', swing: '흔들기', fly: `다음 철봉(${i + 2})으로`, land: opt.to === 'fwd' ? '도착 발판으로' : '출발 발판으로' }[kind]}`, { bar: i + 1 });
  return true; }

// 땅에서 붙기: 출발 발판에서 철봉 쪽으로 걸음
export function barEnter(S, inp, api) { if (!barOn(S)) return false; const b = S.body, K = S.climb; if (!b.onGround || inp.auto) return false;
  const m = V(inp.mx || 0, 0, inp.mz || 0); if (m.length() < 0.3) return false; m.normalize();
  for (const L of barSets(S.worldAll || S.world)) { const d = L.bars[0].clone().sub(b.pos), ahead = d.dot(L.d), lat = d.dot(L.side);
    if (m.dot(L.d) < 0.6 || ahead < BR.NEAR[0] || ahead > BR.NEAR[1] || Math.abs(lat) > BR.SIDE || Math.abs(b.pos.y - L.startY) > 0.1) continue;
    K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
    for (const F of K.feet) { F.st = 'free'; F.load = 0; } for (const H of K.hands) { H.st = 'free'; H.edge = null; }
    const A = K.act = { kind: 'cc', pick: false, bars: L, i: 0, yaw: L.yaw, n: L.d.clone().negate(), hw: [null, null], g: [null, null], fb: [null, null], ht: [null, null], ft: [null, null], O: V(), w: 0, lead: 0, out: 0, floorY: L.startY, hw1: null, want: false };
    if (!segStart(S, api, A, 'jump')) { K.act = null; K.on = false; b.onGround = true; return false; }
    K.ccWhy = null; return true; }
  return false; }

// 걸음(ccStep이 넘긴다) · A.t = 구간 시간
export function barStep(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, L = A.bars, g = A.plan, P = A.P, n = P.c.n, fps = P.c.fps;
  A.t += dt * BR.RATE; A.w = clamp((A.t - A.t0) / A.tb, 0, 1);
  const up = (inp.cy || 0) > 0 && !inp.auto, dn = (inp.cy || 0) < 0 && !inp.auto, hold = g.hold || 0, held = A.t < hold;
  // 날기가 끝나면 잡은 장면부터 흔들기로 이어 감(섞기는 끝났으니 다시 섞지 않음)
  if (g.kind === 'fly' && !held) { A.i += 1; g.kind = 'swing'; g.f0 = BR.CATCH; g.hold = 0; A.t -= hold; A.t0 = -1; A.tb = 1e-6; A.seg = 'swing'; A.raw0 = null; api.note(S, 'cc', null, 0, `철봉 ${A.i + 1} 잡음`); }
  let f, raw = null;
  if (g.kind === 'jump') f = Math.min(n - 1, A.t * fps);
  else if (g.kind === 'land') f = held ? 0 : Math.min(n - 1, (A.t - hold) * fps);
  else if (g.kind === 'fly') f = g.f0;
  else { raw = g.f0 + A.t * fps; f = raw % (n - 1); }
  A.f = f; A.O = segO(A, f);
  // 손: 철봉 위는 동작 그대로(틀이 철봉에 맞춰져 있음) · 날기는 두 철봉 사이 굽은 길 · 발은 늘 동작 그대로
  for (const e of [0, 1]) { if (g.kind === 'fly' && g.h0[e]) { const w = sm(A.w); A.ht[e] = g.h0[e].clone().lerp(g.h1[e], w).add(V(0, BR.ARC * Math.sin(Math.PI * w), 0)); } else A.ht[e] = null;
    A.ft[e] = g.kind === 'land' ? null : footLift(L, rotY(lerpF(P, 'ball', f, e), A.yaw).add(A.O)); }
  const hips = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O); b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  if (inp.jump && !inp.auto && g.kind !== 'land' && g.kind !== 'fly') { for (const H of K.hands) { H.st = 'free'; H.edge = null; } api.note(S, 'cc', null, 0, '철봉에서 손을 놓음', { bar: A.i + 1 }); api.exit(S, false, null); return; }
  if (g.kind === 'land') { if (held || f < n - 1) return; const Fe = P.F[n - 1], mid = rotY(Fe.ball[0].clone().add(Fe.ball[1]).multiplyScalar(0.5), A.yaw).add(A.O);
    b.pos.set(mid.x, g.floorY, mid.z); b.yaw = A.yaw + Fe.yaw; K.ref.copy(b.pos); api.note(S, 'cc', null, 0, g.to === 'fwd' ? '철봉에서 도착 발판에 내려섬' : '철봉에서 출발 발판에 내려섬'); api.exit(S, true, { y: g.floorY, box: null }); return; }
  if (g.kind === 'jump') { if (f >= n - 1) segStart(S, api, A, 'idle', { tb: 0.35 }); return; }
  if (g.kind === 'fly') return;
  if (g.kind === 'idle') { if (up) { A.want = true; segStart(S, api, A, 'swing'); } else if (dn && A.i === 0) segStart(S, api, A, 'land', { to: 'back' }); return; }
  // 흔들기: W를 한 번 누르면 다음 앞 끝(REL)에서 놓고 다음 철봉(마지막이면 착지) · S면 취소 · 바라는 것이 없으면 뒤로 흔들려 철봉 밑을 지날 때(STOP) 쉬기로
  if (up) A.want = true; if (dn) A.want = false;
  const r0 = A.raw0 == null ? raw : A.raw0, pass = k => Math.floor((raw - k) / (n - 1)) > Math.floor((r0 - k) / (n - 1)); A.raw0 = raw;
  if (pass(BR.REL) && A.want) { A.want = false; if (A.i >= L.bars.length - 1) segStart(S, api, A, 'land', { to: 'fwd' }); else segStart(S, api, A, 'fly'); return; }
  if (pass(BR.STOP) && !A.want) segStart(S, api, A, 'idle'); }
