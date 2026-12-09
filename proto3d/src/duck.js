// p3d-0.21.4 덕트 숙여 지나기(M2-4 · 제4양수장 GPT README 구현 순서 4 "덕트의 가장 낮은 부분은 바닥에서 1.252m — 넓은 자세를 그대로 재생하면 팔이나 골반이 걸릴 수 있으므로 실패 시 안전한 자세로 돌아온다").
//   받은 동작 UTA DuckUnderPass 다섯(숙이기 · 앞으로 · 뒤로 · 쉬기 · 일어서기)을 통로 줄(traversal.json의 action 'duck_under' — entry → target)에 놓는다.
//   몸 자리는 동작의 골반이 간 만큼(동작이 몸을 옮긴다) — 사다리·배관·철봉과 같은 틀(clipclimb.js ccPose가 A.O·A.yaw를 읽고 손발은 동작 그대로: A.ht·A.ft = null).
//   조작(기획 — 플레이해 보고 바꾼다): 땅에서 통로 쪽으로 걸어 덕트 앞 ENTER_D 안에 들면 숙임 · 통로 쪽 이동 키나 W = 앞으로(누르고 있는 동안) · 반대쪽이나 S = 뒤로(덕트 밖까지 물러나면 일어서 땅으로) · 손 떼면 쉬기.
//   덕트를 지나 골반이 먼 면에서 END_AT만큼 나가면 일어서기 동작으로 땅에 선다. 양쪽에서 들어갈 수 있다.
//   값은 실험값.
import * as THREE from 'three';
import { DIM } from './rig.js';
import { actPrep } from './clipact.js';
import { blenderToGame } from './alley.js';
import { begin } from './clipclimb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// ENTER_D = 덕트 앞면에서 골반까지 이 거리 안이면 숙이기 시작(숙이기 동작이 0.72m 나아간다) · SIDE = 통로 줄에서 옆 여유
// END_AT = 골반이 덕트 먼 면을 이만큼 지나면 일어서기(음수 = 먼 면 앞 — 일어서는 동안 머리가 앞으로 나가 덕트를 벗어난다) · BODY = 일어서기 앞이 막혔는지 보는 [높이(바닥에서), 몸 반지름] — 숙인 동안은 골반 높이만(통로 폭 0.68m), 다 일어서면 머리 높이와 땅 반지름(controller.js)도 · TB = 동작 사이 섞기 · TB_LOOP = 되풀이 동작을 이을 때
export const DK = { START: 'UTA DuckUnderPassStart', FWD: 'UTA DuckUnderPassForwardLoop', BACK: 'UTA DuckUnderPassBackwardLoop', IDLE: 'UTA DuckUnderPassIdleLoop', END: 'UTA DuckUnderPassEnd',
  ENTER_D: 1.0, SIDE: 0.3, END_AT: -0.35, BODY: [[1.0, 0.2], [1.7, 0.26]], TB: 0.3, TB_LOOP: 0.05, RATE: 1.0 };
export const duckOn = S => !!(S.acts && S.acts.clips && [DK.START, DK.FWD, DK.BACK, DK.IDLE, DK.END].every(k => S.acts.clips[k]));

// 맵 자료에서 통로를 읽는다(맵마다 한 번): a·b = 통로 줄 양 끝(땅 높이) · s = a에서 b 쪽 거리 · lo·hi = 덕트가 덮는 s 범위
export function ducts(world) { const M = world && world.alley; if (!M || !M.trav) return []; if (M.ducts) return M.ducts;
  const W = world; M.ducts = (M.trav.interactions || []).filter(t => t.action === 'duck_under' && t.entry && t.target).map(t => { const g = t.geometry || {};
    const a = blenderToGame(t.entry), b = blenderToGame(t.target), u = b.clone().sub(a).setY(0), len = u.length(); u.normalize();
    const box = (W.boxes || []).find(x => x.name === g.solid); let lo = 0, hi = len;
    if (box) { const cs = [box.min.x, box.max.x].flatMap(x => [box.min.z, box.max.z].map(z => (x - a.x) * u.x + (z - a.z) * u.z)); lo = Math.min(...cs); hi = Math.max(...cs); }
    return { id: t.id, a, b, u, len, lo, hi, floorY: a.y, box }; });
  return M.ducts; }

// 가는 쪽(dir = 1: a → b · -1: b → a)에서 본 거리 · 줄 위의 자리
const sAlong = (D, p) => (p.x - D.a.x) * D.u.x + (p.z - D.a.z) * D.u.z;
const latOf = (D, p) => -(p.x - D.a.x) * D.u.z + (p.z - D.a.z) * D.u.x;
const onLine = (D, s) => D.a.clone().addScaledVector(D.u, s).setY(D.floorY);
// 덕트 앞면·먼 면(가는 쪽 기준 s)
const nearFace = (D, dir) => (dir > 0 ? D.lo : D.hi), farFace = (D, dir) => (dir > 0 ? D.hi : D.lo);

// 숙이기 동작이 나아가는 거리(숙인 자리 = 앞면에서 ENTER_D - 이것)
const startFwd = S => { const F = actPrep(S.acts, DK.START).F; return F[F.length - 1].hips.z - F[0].hips.z; };
const hipsW = (A, P, f) => rotY(P.F[Math.round(clamp(f, 0, P.c.n - 1))].hips, A.yaw).add(A.O);
// 틀 자리: 이어지는 자리(x0 — 지금 골반에 맞춤)에서 옆을 통로 줄에 맞춘 자리(O)로 동작 내내 옮긴다
function segO(A, f) { const g = A.plan, n = A.P.c.n; if (!g.x0) return g.O.clone(); const p = g.kind === 'out' ? (n - 1 - f) / (n - 1) : f / (n - 1); return g.O.clone().lerp(g.x0, 1 - sm(p)); }

// 동작 시작: 동작 장면 f0의 골반이 지금 골반(줄 위로 맞춘 자리)에 오게 틀을 놓는다
function segStart(S, api, A, kind, tb = DK.TB) { const D = A.duck, name = { start: DK.START, fwd: DK.FWD, back: DK.BACK, idle: DK.IDLE, end: DK.END, out: DK.START }[kind], P = actPrep(S.acts, name); if (!P) return false;
  const n = P.c.n, f0 = kind === 'out' ? n - 1 : 0, b = S.body, hip = V(b.pos.x, 0, b.pos.z), s = sAlong(D, hip);
  const Fh = rotY(P.F[f0].hips, A.yaw).setY(0), f1 = kind === 'out' ? 0 : n - 1, x0 = hip.clone().sub(Fh).setY(D.floorY), g = { kind, x0, O: x0.clone() };
  // 끝 장면의 골반이 통로 줄 위에 오게 옆만 고친다(되풀이 쉬기는 그대로)
  if (kind !== 'idle') { const e = rotY(P.F[f1].hips, A.yaw).add(x0); g.O.addScaledVector(V(-D.u.z, 0, D.u.x), -latOf(D, e));
    // 숙이기: 끝 골반이 언제나 덕트 앞면에서 ENTER_D - (동작이 나아가는 거리)에 오게(덕트에 더 가까이서 숙이기 시작해도 팔·머리가 덕트에 들지 않게 — 동작 내내 조금 물러난다)
    if (kind === 'start') g.O.addScaledVector(D.u, (nearFace(D, A.dir) - A.dir * (DK.ENTER_D - startFwd(S))) - sAlong(D, e)); }
  // 일어서기: 앞이 막히면 막히기 전 장면에서 땅으로 넘긴다(DK.BODY)
  //   다 일어선 장면(up) 앞에서 막히면 숙인 채 둔다
  if (kind === 'end') { const W = S.worldAll || S.world, hy = P.F[n - 1].hips.y - 0.05; let up = n - 1; for (let f = 0; f < n; f++) if (P.F[f].hips.y >= hy) { up = f; break; }
    const hit = (p, r) => W.boxes.find(x => x.kind !== 'floor' && p.x > x.min.x - r && p.x < x.max.x + r && p.y > x.min.y && p.y < x.max.y && p.z > x.min.z - r && p.z < x.max.z + r);
    g.stop = n - 1; for (let f = 0; f < n; f++) { const q = rotY(P.F[f].hips, A.yaw).add(g.x0.clone().lerp(g.O, sm(f / (n - 1))));
      if (DK.BODY.slice(0, f >= up ? 2 : 1).some(([h, r]) => hit(V(q.x, D.floorY + h, q.z), r))) { g.stop = Math.max(0, f - 1); break; } }
    if (g.stop < up) { S.climb.ccWhy = '앞이 막혀 일어설 수 없음'; return false; } }
  begin(S, A, 'duck', P, g, tb); A.seg = kind;
  if (kind !== 'idle' && kind !== 'fwd' && kind !== 'back') api.note(S, 'cc', null, 0, `덕트: ${{ start: '숙임', end: '지나서 일어섬', out: '물러나 일어섬' }[kind]}`, { s: +s.toFixed(2) });
  return true; }

// 땅에서 들기: 통로 쪽으로 걸어 덕트 앞 ENTER_D 안
export function duckEnter(S, inp, api) { if (!duckOn(S)) return false; const b = S.body, K = S.climb; if (!b.onGround || inp.auto) return false;
  const m = V(inp.mx || 0, 0, inp.mz || 0); if (m.length() < 0.3) return false; m.normalize();
  for (const D of ducts(S.worldAll || S.world)) { const c = m.dot(D.u); if (Math.abs(c) < 0.7 || Math.abs(b.pos.y - D.floorY) > 0.1) continue;
    const dir = c > 0 ? 1 : -1, s = sAlong(D, b.pos), lat = latOf(D, b.pos), gap = (nearFace(D, dir) - s) * dir;
    if (Math.abs(lat) > DK.SIDE || gap < 0.15 || gap > DK.ENTER_D) continue;
    K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
    for (const F of K.feet) { F.st = 'free'; F.load = 0; } for (const H of K.hands) { H.st = 'free'; H.edge = null; }
    const yaw = Math.atan2(D.u.x * dir, D.u.z * dir);
    const A = K.act = { kind: 'cc', pick: false, duck: D, dir, yaw, n: D.u.clone().multiplyScalar(-dir), hw: [null, null], g: [null, null], fb: [null, null], ht: [null, null], ft: [null, null], O: V(), w: 0, lead: 0, out: 0, floorY: D.floorY, hw1: null };
    if (!segStart(S, api, A, 'start')) { K.act = null; K.on = false; return false; }
    K.ccWhy = null; return true; }
  return false; }

// 걸음(ccStep이 넘긴다)
export function duckStep(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, D = A.duck, g = A.plan, P = A.P, n = P.c.n, fps = P.c.fps;
  A.t += dt * DK.RATE; A.w = clamp((A.t - A.t0) / A.tb, 0, 1);
  const loop = g.kind === 'idle' || g.kind === 'fwd' || g.kind === 'back';
  let f = g.kind === 'out' ? Math.max(0, n - 1 - A.t * fps) : loop ? Math.min(n - 1, A.t * fps) : Math.min(n - 1, A.t * fps);
  if (g.kind === 'idle') f = (A.t * fps) % (n - 1);
  A.f = f; A.O = segO(A, f); A.ht[0] = A.ht[1] = null; A.ft[0] = A.ft[1] = null;
  const hips = hipsW(A, P, f); b.pos.set(hips.x, D.floorY, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  const s = sAlong(D, b.pos) * A.dir, far = farFace(D, A.dir) * A.dir, near = nearFace(D, A.dir) * A.dir;
  const done = g.kind === 'out' ? f <= 0 : f >= (g.kind === 'end' ? g.stop : n - 1);
  // 다 지났거나 물러났으면 땅으로
  if ((g.kind === 'end' || g.kind === 'out') && done) { b.yaw = A.yaw + P.F[Math.round(f)].yaw; api.note(S, 'cc', null, 0, g.kind === 'end' ? '덕트를 지나 섬' : '덕트에서 물러나 섬'); api.exit(S, true, { y: D.floorY, box: null }); return; }
  if (g.kind === 'start' || g.kind === 'end' || g.kind === 'out') { if (!done) return; }
  // 앞·뒤 = 통로 쪽으로 누른 이동(땅에서 누른 채 들어온 키 — main.js) 또는 W·S
  const along = ((inp.mx || 0) * D.u.x + (inp.mz || 0) * D.u.z) * A.dir, fw = !inp.auto && ((inp.cy || 0) > 0 || along > 0.3), bk = !inp.auto && !fw && ((inp.cy || 0) < 0 || along < -0.3);
  // 덕트 먼 면을 지났으면 일어서기 · 숙인 자리(앞면 앞)보다 물러났으면 거꾸로 일어서기
  if (fw && s >= far + DK.END_AT && !A.endNo && segStart(S, api, A, 'end')) return;
  if (fw && s >= far + DK.END_AT) { A.endNo = true; if (g.kind !== 'idle') segStart(S, api, A, 'idle', DK.TB); return; }
  if (bk && g.kind === 'back' && s <= near - DK.ENTER_D + startFwd(S)) return void segStart(S, api, A, 'out');
  if (fw) { if (g.kind !== 'fwd' || done) segStart(S, api, A, 'fwd', g.kind === 'fwd' ? DK.TB_LOOP : DK.TB); return; }
  if (bk) { if (g.kind !== 'back' || done) segStart(S, api, A, 'back', g.kind === 'back' ? DK.TB_LOOP : DK.TB); return; }
  if (g.kind !== 'idle') segStart(S, api, A, 'idle', DK.TB); }
