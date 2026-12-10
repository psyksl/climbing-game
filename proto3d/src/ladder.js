// p3d-0.21.0 사다리(M2-2 · 제4양수장 GPT README 구현 순서 2 "rungs_z를 디딤과 잡기 높이로 · 반복 동작의 루트 이동을 그대로 더하지 말고 단 간격에 맞춰 손발을 고정 · 맨 위에서는 실제 발판에 발을 디딘다").
//   받은 동작 UTA Ladder 넷(오르기 시작 · 반복 · 내려가기 반복 · 발판으로 올라섬)과 쉬기를 사다리 자리에 놓고 손발을 실제 가로대에 맞춘다(동작 중심 등반과 같은 그리기 — clipclimb.js ccPose가 A.O·A.ht·A.ft를 읽는다).
//   반복 한 번 = 가로대 둘(동작 안 0.60m). 우리 사다리 간격(양수장 0.28m)과의 차이는 동작 틀(A.O)의 높이를 골반이 오른 몫에 비례해 줄이거나 늘여 맞춘다.
//   쉬기 자세 = 오른발 가로대 r · 왼발 r+1 · 두 손 r+HANDS. 꼭대기 올라서기는 동작 안 발판이 발 가로대 위 END_RISE이므로 그 차가 가장 작은 r(re)에서 · 시작은 re와 짝·홀이 같은 맨 아래 가로대(rs).
//   조작(기획 — 플레이해 보고 바꾼다): 땅에서 사다리 앞(NEAR)에서 사다리 쪽으로 걸으면 붙음 · W 오르기(누르고 있으면 이어서) · S 내려가기(맨 아래에서 S = 땅으로) · 맨 위에서 W = 발판으로 올라섬 · Space = 손 놓기(떨어짐).
//   값은 실험값.
import * as THREE from 'three';
import { DIM } from './rig.js';
import { actPrep } from './clipact.js';
import { blenderToGame } from './alley.js';
import { begin, lerpF, phases, limbAt, ccPickOn } from './clipclimb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// PLANE = 동작 틀에서 가로대 면까지(골반 앞 · 발볼이 디딘 자리) · HANDS = 쉬기 자세에서 손 가로대가 오른발 가로대 위 몇 칸 · END_RISE = 올라서는 동작 안 발판 높이(오른발 발볼 기준)
// WR = 잡은 손목의 자리(가로대 가운데에서 사람 쪽 · 위) · FT = 디딘 발볼(가로대 윗면 위) · NEAR = 붙는 거리(사다리 면에서 사람 쪽) · SIDE = 옆 여유 · SLIDE = 시작 동작에서 몸이 사다리 자리로 미끄러져 드는 장면 수
// START_HAND = 시작 동작에서 손이 가로대에 닿는 가장 이른 장면(동작은 장면 6에 닿는데 우리 첫 손 가로대가 동작보다 23cm 높아 몸이 덜 오른 그때는 팔이 닿지 않았다 — 왼손 17cm 모자람)
export const LD = { START: 'UTA Ladder_Climb_Up_Start', UP: 'UTA Ladder_Climb_Up_Loop', DOWN: 'UTA Ladder_Climb_Down_Loop', END: 'UTA Ladder_Climb_End_toPlatform', IDLE: 'UTA Ladder_Climb_Idle',
  PLANE: 0.49, HANDS: 5, END_RISE: 1.49, WR: [0.085, -0.02], FT: 0.02, NEAR: [0.05, 1.0], SIDE: 0.12, CLICK_R: 0.2, SLIDE: 6, START_HAND: 9, TB: 0.25, TB_LOOP: 0.06, RATE: 1.0 };
export const ladderOn = S => !!(S.acts && S.acts.clips && S.acts.clips[LD.UP] && S.acts.clips[LD.START]);

// 맵 자료(traversal.json의 action 'ladder')에서 사다리를 읽는다(맵마다 한 번)
export function ladders(world) { const M = world && world.alley; if (!M || !M.trav) return []; if (M.ladders) return M.ladders;
  M.ladders = (M.trav.interactions || []).filter(t => t.action === 'ladder' && t.geometry && Array.isArray(t.geometry.rungs_z)).map(t => { const g = t.geometry;
    const c = blenderToGame([g.center[0], g.center[1], 0]), n = blenderToGame(g.normal).setY(0).normalize(), rungs = g.rungs_z.slice().sort((a, b) => a - b), rad = g.radius || 0.026;
    const floorY = blenderToGame(t.entry).y, top = blenderToGame(t.target).y, yaw = Math.atan2(-n.x, -n.z);
    let re = -1, bd = Infinity; for (let r = 0; r + LD.HANDS < rungs.length; r++) { const d = Math.abs(rungs[r] + rad + LD.END_RISE - top); if (d < bd) { bd = d; re = r; } }
    return { id: t.id, c, n, side: rotY(V(1, 0, 0), yaw), yaw, floorY, top, rungs, rad, width: g.width || 0.5, re, rs: re % 2, O: c.clone().addScaledVector(n, LD.PLANE).setY(0) }; }).filter(L => L.re >= 0);
  return M.ladders; }
const oy = (L, r) => L.rungs[r] + L.rad;
// 가로대 j에 놓인 손목·발볼(옆 자리는 쉬기 동작의 것)
function handAt(L, I, e, j) { return L.c.clone().addScaledVector(L.side, I.F[0].wrist[e].x).addScaledVector(L.n, LD.WR[0]).setY(L.rungs[j] + LD.WR[1]); }
function footAt(L, I, e, j) { return L.c.clone().addScaledVector(L.side, I.F[0].ball[e].x).setY(oy(L, j) + LD.FT); }
// 쉬기 자세 r의 손발 가로대 [왼손, 오른손, 왼발, 오른발]
const rungsOf = r => [r + LD.HANDS, r + LD.HANDS, r + 1, r];

// 동작 틀의 자리: 높이는 골반이 오른 몫(u)에 비례해 oy0 → oy1 · 시작 동작은 처음 SLIDE 장면 동안 선 자리에서 사다리 자리로
function segO(A, f) { const g = A.plan, F = A.P.F, h0 = F[0].hips.y, h1 = F[F.length - 1].hips.y, u = Math.abs(h1 - h0) < 1e-4 ? 0 : clamp((lerpF(A.P, 'hips', f).y - h0) / (h1 - h0), 0, 1);
  const O = A.lad.O.clone(); if (g.x0) O.lerp(g.x0, 1 - sm(f / LD.SLIDE)); O.y = g.oy0 + (g.oy1 - g.oy0) * u; return O; }

function segStart(S, api, A, kind, tb = LD.TB) { const L = A.lad, r = A.r, I = actPrep(S.acts, LD.IDLE);
  const name = { start: LD.START, off: LD.START, up: LD.UP, down: LD.DOWN, end: LD.END, idle: LD.IDLE }[kind], P = actPrep(S.acts, name); if (!P) return false;
  const F = P.F, n = F.length, rise = F[n - 1].ball[1].y - F[0].ball[1].y; let g;
  if (kind === 'idle') g = { kind, r0: r, r1: r, oy0: oy(L, r), oy1: oy(L, r) };
  else if (kind === 'up') g = { kind, r0: r, r1: r + 2, oy0: oy(L, r), oy1: oy(L, r + 2) - rise };
  else if (kind === 'down') g = { kind, r0: r, r1: r - 2, oy0: oy(L, r) + rise, oy1: oy(L, r - 2) };
  else if (kind === 'start' || kind === 'off') g = { kind, r0: L.rs, r1: L.rs, oy0: L.floorY, oy1: oy(L, L.rs) - rise, rev: kind === 'off' };
  // 올라서기: 끝 장면의 두 발볼이 발판 위(동작의 바닥 여유 = 첫 장면 오른발볼의 높이)에 오게
  else g = { kind, r0: r, r1: r, oy0: oy(L, r), oy1: L.top + F[0].ball[1].y - (F[n - 1].ball[0].y + F[n - 1].ball[1].y) / 2 };
  if (kind === 'start') { const hip = S.body.pos.clone(); hip.y = 0; g.x0 = hip.sub(rotY(F[0].hips, L.yaw).setY(0)); }
  begin(S, A, 'ladder', P, g, tb);
  // 손발의 가로대 자리(옮기기 전 · 뒤) — 시작 동작은 땅·빈손에서(동작 자리 그대로 → 가로대)
  const R0 = rungsOf(g.r0), R1 = rungsOf(g.r1), at = (k, j) => k < 2 ? handAt(L, I, k, j) : footAt(L, I, k - 2, j);
  g.S0 = R0.map((j, k) => at(k, j)); g.S1 = R1.map((j, k) => at(k, j));
  if (kind === 'start' || kind === 'off') { const ph = phases(P); g.S0 = [0, 1, 2, 3].map(k => { const fa = ph[k] ? ph[k][0] : 0; return rotY(lerpF(P, k < 2 ? 'wrist' : 'ball', fa, k % 2), L.yaw).add(segO(A, fa)); }); }
  if (g.rev) A.t = A.t0 = 0;
  A.seg = kind; if (kind !== 'idle') api.note(S, 'cc', null, 0, `사다리: ${{ start: '붙음', up: '오름', down: '내려감', off: '땅으로', end: '발판으로 올라섬' }[kind]}`, { r: g.r0, r1: g.r1 });
  return true; }

// 땅에서 붙기: 사다리 앞에서 사다리 쪽으로 걸음
// p3d-0.22.6 사용자 요청 "사다리도 클릭해서 잡게": 손발 고르기(ccPick)에서는 사다리를 누른 걸음에만 붙는다(걸어 부딪혀서는 안 붙음 — 배관과 같다).
//   누른 곳 = 사다리 폭 ± CLICK_R · 사다리 면 앞뒤 −0.15~0.4m · 땅 ~ 꼭대기 +0.3m. 선 자리가 안 맞으면 까닭 글.
export function ladderEnter(S, inp, api) { if (!ladderOn(S)) return false; const b = S.body, K = S.climb; if (!b.onGround || inp.auto) return false;
  const pick = ccPickOn(S), c = pick ? K.ccClick : null; let m = null;
  if (pick) { if (!c || c.type !== 'hand') return false; }
  else { m = V(inp.mx || 0, 0, inp.mz || 0); if (m.length() < 0.3) return false; m.normalize(); }
  for (const L of ladders(S.worldAll || S.world)) { const d = b.pos.clone().sub(L.c), out = d.dot(L.n), lat = d.dot(L.side);
    if (pick) { const q = (c.w || c.p).clone().sub(L.c), qo = q.dot(L.n), ql = q.dot(L.side), qy = (c.w || c.p).y;
      if (Math.abs(ql) > L.width / 2 + LD.CLICK_R || qo < -0.15 || qo > 0.4 || qy < L.floorY - 0.1 || qy > L.top + 0.3) continue;
      K.ccClick = null;
      const why = Math.abs(b.pos.y - L.floorY) > 0.1 ? '사다리 아래 땅에서 누르세요' : out < LD.NEAR[0] ? '사다리에서 조금 물러서서 누르세요' : out > LD.NEAR[1] || Math.abs(lat) > L.width / 2 + LD.SIDE ? '사다리 앞으로 가서 누르세요' : '';
      if (why) { K.ccWhy = why; api.note(S, 'cc', null, 0, `사다리: ${why}`, { out: +out.toFixed(2), lat: +lat.toFixed(2) }); return false; } }
    else if (m.dot(L.n) > -0.6 || out < LD.NEAR[0] || out > LD.NEAR[1] || Math.abs(lat) > L.width / 2 + LD.SIDE || Math.abs(b.pos.y - L.floorY) > 0.1) continue;
    K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
    for (const F of K.feet) { F.st = 'free'; F.load = 0; } for (const H of K.hands) { H.st = 'free'; H.edge = null; }
    const A = K.act = { kind: 'cc', pick: false, lad: L, r: L.rs, yaw: L.yaw, n: L.n.clone(), hw: [null, null], g: [null, null], fb: [null, null], ht: [null, null], ft: [null, null], O: V(), w: 0, lead: 0, out: 0, floorY: L.floorY, hw1: null };
    if (!segStart(S, api, A, 'start')) { K.act = null; K.on = false; b.onGround = true; return false; }
    K.ccWhy = null; return true; }
  return false; }

// 걸음(ccStep이 넘긴다)
export function ladderStep(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, L = A.lad, g = A.plan, P = A.P, n = P.c.n, fps = P.c.fps;
  A.t += dt * LD.RATE; A.w = clamp((A.t - A.t0) / A.tb, 0, 1);
  const f = g.kind === 'idle' ? (A.t * fps) % (n - 1) : g.rev ? Math.max(0, n - 1 - A.t * fps) : Math.min(n - 1, A.t * fps); A.f = f;
  A.O = segO(A, f);
  // 손발 목표: 쉬기 = 가로대 · 옮기기 = 떠 있는 구간에만 옛 가로대 → 새 가로대 · 올라서기 = 떠나는 장면까지만 가로대(그 뒤는 동작 그대로)
  const ph = phases(P);
  for (let k = 0; k < 4; k++) { const e = k % 2, key = k < 2 ? 'wrist' : 'ball'; let t;
    if (g.kind === 'idle') t = g.S0[k].clone();
    else if (g.kind === 'end') t = ph[k] && f < ph[k][0] ? g.S0[k].clone() : null;
    else t = limbAt(P, key, e, k < 2 && g.S0 && (g.kind === 'start' || g.kind === 'off') && ph[k] ? [ph[k][0], Math.max(ph[k][1], LD.START_HAND)] : ph[k], f, g.S0[k], g.S1[k], A.yaw);
    if (k < 2) A.ht[e] = t; else A.ft[e] = t; }
  const hips = rotY(lerpF(P, 'hips', f), A.yaw).add(A.O); b.pos.set(hips.x, hips.y - DIM.hipY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  // 손 놓기(올라서는 동안은 아님)
  if (inp.jump && !inp.auto && g.kind !== 'end') { for (const H of K.hands) { H.st = 'free'; H.edge = null; } api.note(S, 'cc', null, 0, '사다리에서 손을 놓음'); api.exit(S, false, null); return; }
  const done = g.kind !== 'idle' && (g.rev ? f <= 0 : f >= n - 1);
  if (done && (g.kind === 'end' || g.kind === 'off')) { const Fe = P.F[g.rev ? 0 : n - 1], mid = rotY(Fe.ball[0].clone().add(Fe.ball[1]).multiplyScalar(0.5), A.yaw).add(A.O), y = g.kind === 'end' ? L.top : L.floorY;
    b.pos.set(mid.x, y, mid.z); b.yaw = A.yaw + Fe.yaw; K.ref.copy(b.pos); api.note(S, 'cc', null, 0, g.kind === 'end' ? '사다리 위 발판에 섬' : '사다리에서 땅으로 내려섬'); api.exit(S, true, { y, box: null }); return; }
  if (g.kind !== 'idle' && !done) return;
  if (done) A.r = g.r1;
  const r = A.r, up = (inp.cy || 0) > 0 && !inp.auto, dn = (inp.cy || 0) < 0 && !inp.auto, chain = done;
  if (up && r === L.re) segStart(S, api, A, 'end', chain ? LD.TB_LOOP : LD.TB);
  else if (up && r + 2 <= L.re) segStart(S, api, A, 'up', chain ? LD.TB_LOOP : LD.TB);
  else if (dn && r - 2 >= L.rs) segStart(S, api, A, 'down', chain ? LD.TB_LOOP : LD.TB);
  else if (dn && r === L.rs) segStart(S, api, A, 'off');
  else if (done) segStart(S, api, A, 'idle', LD.TB_LOOP * 2); }
