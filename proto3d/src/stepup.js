// p3d-0.22.1 낮은 단 올라서기(부두 사무동 하역장 0.88m · 실외기 1.0m — "낮은 턱에 손발을 맞출 수 없어요"로 막히던 것).
//   받은 동작 UTA StepUpToPlatform100cm(1m 단에 한 발 올리고 올라서는 동작 — 뒤 절반은 반대쪽으로 내려가는 것이라 장면 SU.END까지만)를 단 모서리에 맞춰 튼다.
//   단 높이가 1m가 아니면 몸이 오른 몫(골반이 1m 오른 만큼의 비율)만큼 틀을 위아래로 옮긴다 — 땅을 디딘 동안은 그대로, 단 위에 선 뒤에는 단 높이에.
//   몸 자리는 동작의 골반이 간 만큼(사다리·배관·덕트와 같은 틀 — clipclimb.js ccPose가 A.O·A.yaw를 읽고 손발은 동작 그대로).
//   조작(기획 — 플레이해 보고 바꾼다): 땅에서 단 쪽으로 걸어가 단 앞 SU.FAR 안에 들면 올라섬. 단 위에 설 자리(깊이 SU.DEPTH · 머리 위 SU.HEAD)가 없으면 하지 않는다(그러면 보통 붙기·난간 넘기).
//   값은 실험값.
import * as THREE from 'three';
import { actPrep } from './clipact.js';
import { begin } from './clipclimb.js';
import { terrSolid, terrGround, terrBox, TERR } from './terrain.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const sm = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const rotY = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return V(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); };
// END = 단 위에 다 선 장면 · EDGE = 동작 첫 장면 골반에서 단 앞면까지(동작 안 — 디딘 왼발 볼 0.70 · 올린 오른발 볼 0.98 · 0.80이면 왼무릎이 0.88m 단에 4.6cm · 0.90부터 0) · H0 = 동작의 단 높이
// MIN·MAX = 올라서는 단 높이(땅에서) · NEAR·FAR = 골반에서 단 앞면까지 이 사이면 시작 · DEPTH = 단 위 설 자리 깊이 · HEAD = 단 위 머리 여유 · HALF = 옆으로 볼 반폭
// SLIDE = 시작 자리 어긋남을 메우는 장면 수(오른발이 단에 닿기 전) · TB = 걷기에서 섞기
export const SU = { CLIP: 'UTA StepUpToPlatform100cm', END: 39, EDGE: 0.95, H0: 1.0, MIN: 0.5, MAX: 1.1, NEAR: 0.3, FAR: 0.95, DEPTH: 0.6, HEAD: 1.85, HALF: 0.22, SLIDE: 12, TB: 0.2 };
export const stepOn = S => !!(S.acts && S.acts.clips && S.acts.clips[SU.CLIP]);

const inBox = (x, p, r = 0) => p.x > x.min.x - r && p.x < x.max.x + r && p.y > x.min.y && p.y < x.max.y && p.z > x.min.z - r && p.z < x.max.z + r;
const solidAt = (W, p) => W.boxes.some(x => x.kind !== 'floor' && inBox(x, p));

// 앞쪽 단 찾기: 골반에서 이동 방향으로 땅 위 0.3m 높이의 수평선이 처음 닿는 상자 앞면 → 그 상자 윗면이 단
function findStep(W, pos, floorY, m) {
  const o = V(pos.x, floorY + 0.3, pos.z); let best = null;
  for (const x of W.boxes) { if (x.kind === 'floor' || x.min.y > o.y || x.max.y <= o.y) continue;
    // 축 정렬 면 넷(x−·x+·z−·z+) 가운데 이동 방향이 들어가는 면
    for (const [ax, sg] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) { const d = ax === 'x' ? m.x : m.z; if (d * -sg < 0.7) continue;
      const face = sg < 0 ? x.min[ax] : x.max[ax], t = (face - o[ax]) / (ax === 'x' ? m.x : m.z); if (!(t > 0) || t > SU.FAR + 0.05) continue;
      const q = o.clone().addScaledVector(m, t), oa = ax === 'x' ? 'z' : 'x'; if (q[oa] < x.min[oa] + 0.05 || q[oa] > x.max[oa] - 0.05) continue;
      // 이동 방향과 면에 수직인 거리(골반 → 면)
      const gap = Math.abs(face - o[ax]); if (!best || gap < best.gap) best = { box: x, gap, n: V(ax === 'x' ? sg : 0, 0, ax === 'z' ? sg : 0), q }; } }
  return best; }

// 단 위에 설 자리: 모서리 안 0.25~DEPTH의 윗면 바로 아래가 차 있고, 그 위 HEAD까지 비어 있음(옆으로 ±HALF)
function standable(W, E, d, top) { const r = V(-d.z, 0, d.x);
  for (const l of [-SU.HALF, 0, SU.HALF]) for (const k of [0.25, SU.DEPTH]) { const p = E.clone().addScaledVector(d, k).addScaledVector(r, l);
    if (!solidAt(W, V(p.x, top - 0.03, p.z))) return '설 자리가 좁음';
    for (const h of [0.1, 0.9, SU.HEAD]) if (solidAt(W, V(p.x, top + h, p.z))) return '단 위가 낮음'; }
  // 올라서는 동안 몸이 지나가는 모서리 위(머리 · 가슴)
  for (const h of [0.9, 1.6]) if (solidAt(W, E.clone().addScaledVector(d, 0.05).setY(top + h))) return '단 위가 낮음';
  return null; }

// p3d-0.23.7 바위 단(협곡 R4 정상 어깨 — 걸을 수 있는 면 사이가 50~60° 띠로 0.4~0.8m씩 오른다. 걷기는 0.32m까지라 못 오르고, 띠는 손 턱(옆면 60° 넘게)도 아니다):
//   면 지형이면 이동 방향으로 땅 위 0.3m 높이에서 처음 바위에 드는 곳 = 단 앞(face), 거기서 TS.SPAN 안에 처음 나오는 걸을 수 있는 윗면 = 단 모서리(edge).
//   동작의 단 앞면은 face와 edge의 가운데로 놓는다(기운 띠 — 디딘 발은 띠 아래, 올린 발은 띠 위). 높이는 TS.MIN부터 — 바위는 걷지 못하는 띠(40° 넘게)를 사이에 두면
//   0.2~0.5m도 걷기로 못 오른다(정상 어깨의 42~45° 띠 0.2~0.4m). 그래서 앞을 보는 높이는 발목(TS.PROBE)이고, face와 edge 사이에 걷지 못하는 면이 있을 때만(고른 비탈은 걷기).
//   동작이 끝나는 골반 아래가 걸을 수 있는 면이 되게 틀을 TS.FWD까지 앞으로 민다(없으면 하지 않음).
//   설 자리 = 모서리 안 0.25~DEPTH의 바위 윗면이 모서리보다 TS.DOWN 넘게 낮지 않고 TS.UP 넘게 높지 않으며 그 위 HEAD까지 빔. 값은 실험값
const TS = { MIN: 0.2, PROBE: 0.15, SPAN: 0.8, DOWN: 0.15, UP: 0.35, FWD: 0.5 };
function findStepTerr(W, pos, floorY, m) { const T = W.terrain, at = t => V(pos.x + m.x * t, 0, pos.z + m.z * t); let face = -1, steep = false;
  for (let t = 0.1; t <= SU.FAR + 0.05; t += 0.05) { const p = at(t); p.y = floorY + TS.PROBE; if (terrSolid(T, p)) { face = t; break; } }
  if (face < 0) return null;
  for (let t = face; t <= face + TS.SPAN; t += 0.05) { const p = at(t), a = terrGround(T, p.x, p.z, floorY + SU.MAX + 0.05, -1); if (a && a.n.y < TERR.WALK_NY) steep = true;
    const g = terrGround(T, p.x, p.z, floorY + SU.MAX + 0.05); if (!g || g.y < floorY + TS.MIN) continue; if (!steep) return null;
    const gap = (face + t) / 2; return { box: terrBox(p.x, g.y, p.z), top: g.y, gap, n: m.clone().negate(), q: at(gap), edge: t - gap }; }
  return null; }
function standableTerr(W, E, d, top) { const T = W.terrain, r = V(-d.z, 0, d.x);
  for (const l of [-SU.HALF, 0, SU.HALF]) for (const k of [0.25, SU.DEPTH]) { const p = E.clone().addScaledVector(d, k).addScaledVector(r, l), g = terrGround(T, p.x, p.z, top + TS.UP);
    if (!g || g.y < top - TS.DOWN) return '설 자리가 좁음'; for (const h of [0.1, 0.9, SU.HEAD]) if (terrSolid(T, V(p.x, g.y + h, p.z)) || solidAt(W, V(p.x, g.y + h, p.z))) return '단 위가 낮음'; }
  return null; }

// 땅에서 들기
export function stepEnter(S, inp, api) { if (!stepOn(S)) return false; const b = S.body, K = S.climb; if (!b.onGround || inp.auto) return false;
  const m = V(inp.mx || 0, 0, inp.mz || 0); if (m.length() < 0.3) return false; m.normalize();
  const W = S.worldAll || S.world, floorY = b.pos.y, stB = findStep(W, b.pos, floorY, m), stT = !stB && W.terrain ? findStepTerr(W, b.pos, floorY, m) : null, st = stB || stT; if (!st) return false;
  const top = stT ? stT.top : st.box.max.y, h = top - floorY; if (h < (stT ? TS.MIN : SU.MIN) || h > SU.MAX || st.gap < SU.NEAR || st.gap > SU.FAR) return false;
  const d = st.n.clone().negate(), E = st.q.clone().setY(top);
  const why = stT ? standableTerr(W, E.clone().addScaledVector(d, stT.edge), d, top) : standable(W, E, d, top); if (why) { K.ccWhy = `올라서기: ${why}`; return false; }
  const P = actPrep(S.acts, SU.CLIP); if (!P) return false;
  // 동작 첫 장면: 골반에서 모서리까지 남은 거리가 지금 거리에 가장 가까운 장면(오른발이 단에 오르기 전까지)
  let f0 = 0, bd = 9; for (let f = 0; f <= SU.SLIDE; f++) { const e = Math.abs(SU.EDGE - (P.F[f].hips.z - P.F[0].hips.z) - st.gap); if (e < bd) { bd = e; f0 = f; } }
  const yaw = Math.atan2(d.x, d.z), hip = V(b.pos.x, floorY, b.pos.z);
  // 틀 자리: O = 동작의 모서리(첫 장면 골반 앞 EDGE)가 실제 모서리에 오게 · x0 = 장면 f0의 골반이 지금 골반에 오게 → SLIDE 장면까지 옮긴다
  const O = E.clone().addScaledVector(d, -SU.EDGE).sub(rotY(V(P.F[0].hips.x, 0, P.F[0].hips.z), yaw)).setY(floorY);
  const x0 = hip.clone().sub(rotY(V(P.F[f0].hips.x, 0, P.F[f0].hips.z), yaw)).setY(floorY);
  K.on = true; K.exited = false; K.mt = null; K.pj = null; K.push = null; K.blend = null; b.onGround = false; b.vel.set(0, 0, 0); b.push = null; b.charging = false; b.charge = 0;
  for (const F of K.feet) { F.st = 'free'; F.load = 0; } for (const H of K.hands) { H.st = 'free'; H.edge = null; }
  // 바위 단: 동작이 끝나는 골반 아래가 걸을 수 있는 윗면이 아니면(띠 모서리 위 — 서자마자 미끄러져 내려감) 그 면이 나올 때까지 TS.FWD 안에서 앞으로 미는 양(fwd)을 재어 둔다(올라가는 몫만큼 나눠 민다)
  let fwd = 0, top2 = top; if (stT) { const e = rotY(V(P.F[SU.END].hips.x, 0, P.F[SU.END].hips.z), yaw).add(O); for (let k = 0; k <= TS.FWD + 1e-6; k += 0.05) { const g = terrGround(W.terrain, e.x + d.x * k, e.z + d.z * k, top + TS.UP);
    if (g && g.y > top - TS.DOWN) { fwd = k; top2 = g.y; break; } if (k + 0.05 > TS.FWD + 1e-6) return false; } }
  const A = K.act = { kind: 'cc', pick: false, step: { box: st.box, top: top2, h: top2 - floorY, floorY, f0, x0, O0: O, fwd, d }, yaw, n: st.n.clone(), hw: [null, null], g: [null, null], fb: [null, null], ht: [null, null], ft: [null, null], O: x0.clone(), w: 0, lead: 0, out: 0, floorY, hw1: null };
  begin(S, A, 'step', P, { kind: 'step' }, SU.TB); A.t = f0 / P.c.fps; A.t0 = A.t;
  api.note(S, 'cc', null, 0, `단 올라서기(${h.toFixed(2)}m)`, { gap: +st.gap.toFixed(2) });
  K.ccWhy = null; return true; }

// 걸음(ccStep이 넘긴다)
export function stepStep(S, inp, dt, api) { const K = S.climb, b = S.body, A = K.act, T = A.step, P = A.P, fps = P.c.fps, F = P.F;
  A.t += dt; A.w = clamp((A.t - A.t0) / A.tb, 0, 1);
  const f = Math.min(SU.END, A.t * fps), fi = Math.round(f);
  // 오른 몫: 동작 골반이 단 높이(H0)만큼 오른 비율 → 틀을 (단 높이 - H0) × 비율만큼 위아래로
  const rise = clamp((F[fi].hips.y - F[0].hips.y) / SU.H0, 0, 1);
  A.O = T.x0.clone().lerp(T.O0, sm((f - T.f0) / Math.max(1, SU.SLIDE - T.f0))); if (T.fwd) A.O.addScaledVector(T.d, T.fwd * rise); A.O.y = T.floorY + (T.h - SU.H0) * rise;
  A.f = f; A.ht[0] = A.ht[1] = null; A.ft[0] = A.ft[1] = null;
  const hips = rotY(F[fi].hips, A.yaw).add(A.O); b.pos.set(hips.x, T.floorY + T.h * rise, hips.z); b.vel.set(0, 0, 0); b.yaw = A.yaw; K.ref.copy(b.pos);
  if (f < SU.END) return;
  b.pos.y = T.top; b.yaw = A.yaw + F[SU.END].yaw; api.note(S, 'cc', null, 0, '단 위에 섬'); api.exit(S, true, { y: T.top, box: T.box }); }
