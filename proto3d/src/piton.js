// p3d-0.24.0 하켄 박기 · 로프(사용자 2026-12-13 "하켄 판 따로 만들고 로프가 잡아주는 데까지만 해 줘. 망치질은 타이밍으로 하자.").
//   맵에 실금(world.pitMap.seams)이 있을 때만 켜진다(S.pit). 다른 맵은 S.pit = null — 아무것도 바뀌지 않는다.
//   ① 박기: 벽에서 두 발을 디디고 한 손 이상 잡은 채 F → 겨눈 자리(없으면 닿는 가장 높은 곳)의 실금에 하켄을 대고, 망치 손이 빈다(두 손이 잡고 있으면 하켄 쪽 손을 놓는다).
//      게이지가 돈다(ph 0 → 1). F를 게이지가 SWEET에 왔을 때 누르면 '딱!'(+1) · 조금 벗어나면 '약하게'(+OKV) · 크게 벗어나면 '헛침'. HITS만큼 들어가면 박힘.
//      헛침이 BENT번이면 하켄이 휘어 버린다(그 하켄은 잃음). 잘 칠수록 게이지가 빨라진다(CYC_K). 박다 만 하켄은 남고, 그 자리에서 F로 이어 박는다.
//   ② 박힌 하켄 = 손 턱(잡을 곳 — 상자 하나, 발은 디디지 않음 · terrain.js holdBox와 같은 모양) + 로프를 건다. 박히면 망치 손이 바로 그 하켄을 잡는다.
//   ③ 로프: 가장 높이 걸린 하켄이 확보점. 벽·땅에 있는 동안 로프 길이 = 확보점–안전벨트 거리 + SLACK(확보자가 늘 당겨 둠). 떨어지면 그 길이를 넘는 만큼 늘어나며 잡는다(용수철 + 감쇠 — 당기기만).
//      잡히면 매달림(hang): 이동 입력은 받지 않는다 · S(뒤로)를 누르면 확보자가 내려 준다(LOWER_V) · 매달린 채 손을 누르면 공중 잡기 그대로 잡는다.
//   판정·상태는 모두 고정 걸음(sim.step)에서 — 그림(main.js)은 S.pit을 읽기만 한다.
import * as THREE from 'three';
import { holdBox } from './terrain.js';
import { DIM } from './rig.js';
import { worldPos } from './ik.js';
import { ccCommand } from './clipclimb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = THREE.MathUtils.clamp;
// SNAP = 겨눈 자리에서 실금을 찾는 거리 · GAP = 하켄 사이 최소 · RESUME = 박다 만 하켄을 이어 박는 거리 · EYE = 하켄 귀가 벽에서 나온 길이 · HALF = 귀(잡는 곳) 폭의 반
// REACH·HAM_REACH = 박을 수 있는 거리: 망치 손 어깨–하켄 ≤ 팔 길이 × REACH + HAM_REACH(망치 자루만큼 — 손은 하켄 앞 0.2m에서 친다) · CYC = 게이지 한 바퀴(초) · SWEET = 맞는 자리 · GOOD·OK = 맞음 폭 · STRIKE = 내려치는 동작(초)
// BELAY = 확보자 자리(땅 — 맵에 belay가 있으면 그것 · pitBelay) · SLACK = 늘어진 로프 · K = 로프 굳기(1/s² · 로프 길이 1m 기준 — 길수록 무름) · ZETA = 감쇠 · MAXEXT = 늘어남 상한 · LOWER_V = 내려 주는 빠르기 · LMIN = 가장 짧은 로프
export const PT = { SNAP: 0.35, GAP: 0.25, RESUME: 0.12, EYE: 0.035, HALF: 0.05, HAM_REACH: 0.12, REACH: 0.98, CYC: 0.9, CYC_K: 0.88, CYC_MIN: 0.5, SWEET: 0.8, GOOD: 0.06, OK: 0.15, HITS: 3, OKV: 0.4, BENT: 3, STRIKE: 0.22, WAIT: 0.4,
  BELAY: [0, 0, 1.2], SLACK: 0.3, K: 600, KMIN: 150, KMAX: 900, ZETA: 0.5, MAXEXT: 0.8, CATCH_V: 1.0, LOWER_V: 0.8, LMIN: 0.45, MSG_T: 1.6, SWING_DAMP: 2.0, HANG_OUT: 0.45 };
const W_ = S => S.worldAll || S.world;
export const pitMapOf = S => W_(S)?.pitMap || null;
export const pitBelay = M => V(...(M?.belay || PT.BELAY));
export function pitReset(S) { const M = pitMapOf(S); S.pit = M ? { left: M.count, list: [], ham: null, rope: { L: null, air: false, caught: false, hang: false }, msg: null, msgT: 0, ev: [], seq: 0 } : null; if (M) pitSync(S); }
const say = (P, m) => { P.msg = m; P.msgT = PT.MSG_T; };
export const harness = S => S.body.pos.clone().addScaledVector(UP, DIM.hipY);
// 확보점 = 박힌 하켄 중 가장 높은 것(없으면 null — 로프가 잡지 못함)
export function pitTop(P) { let best = null; for (const p of P.list) if (p.done && (!best || p.p[1] > best.p[1])) best = p; return best; }
export function pitAnchor(P) { const best = pitTop(P); return best ? V(...best.p).addScaledVector(V(...best.n), PT.EYE) : null; }

// 실금 마디 i의 t 자리 바깥 방향: 점마다 법선(ns — 곡면 맵 · p3d-0.24.1)이 있으면 두 끝 사이를 잇고, 없으면 실금 하나의 n
const seamN = (s, i, t) => (s.ns ? V(...s.ns[i]).lerp(V(...s.ns[i + 1]), t).normalize() : V(...s.n));
// 실금 위의 가장 가까운 점
function seamNear(M, q) { let best = null;
  M.seams.forEach((s, si) => { for (let i = 0; i + 1 < s.pts.length; i++) { const a = V(...s.pts[i]), b = V(...s.pts[i + 1]), ab = b.clone().sub(a), t = clamp(q.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1), p = a.addScaledVector(ab, t), d = p.distanceTo(q);
    if (!best || d < best.d) best = { p, n: seamN(s, i, t), d, si }; } });
  return best; }
function seamSamples(M, step = 0.02) { const out = []; M.seams.forEach((s, si) => { for (let i = 0; i + 1 < s.pts.length; i++) { const a = V(...s.pts[i]), b = V(...s.pts[i + 1]), L = a.distanceTo(b), n = Math.max(1, Math.ceil(L / step));
  for (let k = 0; k <= n; k++) out.push({ p: a.clone().lerp(b, k / n), n: seamN(s, i, k / n), si }); } }); return out; }
const armLen = () => DIM.upperArm + DIM.foreArm;
const shoulder = (S, e) => worldPos(S.rig.bones[`upperArm.${e ? 'R' : 'L'}`]);
// strict = 박은 뒤 그 손으로 잡을 수 있는 거리(겨누지 않은 F의 자동 자리 — 박고 바로 잡게) · 아니면 망치 자루만큼 더(겨눈 자리)
const reachOk = (S, e, p, n, strict = false) => shoulder(S, e).distanceTo(p) <= armLen() * PT.REACH + (strict ? 0 : PT.HAM_REACH);
// 하켄의 잡는 곳(귀 윗모서리) — holdBox의 a·b(앞 윗모서리)
function eyeEdge(pt) { const p = V(...pt.p), n = V(...pt.n), u = UP.clone().cross(n).normalize(); const top = p.clone().addScaledVector(n, PT.EYE);
  return { a: top.clone().addScaledVector(u, -PT.HALF).toArray(), b: top.clone().addScaledVector(u, PT.HALF).toArray(), n: pt.n, depth: PT.EYE, mid: top }; }
// 박힌 하켄을 지형 상자로(world.boxes = 맵 상자 + 박힌 하켄). 상태(S.pit)에서 매 걸음 맞추므로 되돌리기(sim.load) 뒤에도 같다
const boxCache = new WeakMap();
export function pitSync(S) { const P = S.pit, W = W_(S); if (!P || !W.pitMap) return; const M = W.pitMap; if (!M.base) M.base = W.boxes.slice();
  const done = P.list.filter(p => p.done), sig = done.map(p => p.id).join(','); if (M.sig === sig) return; M.sig = sig;
  let C = boxCache.get(W); if (!C) boxCache.set(W, C = new Map());
  const add = done.map(p => { let b = C.get(p.id); if (!b) { const e = eyeEdge(p); b = holdBox({ a: e.a, b: e.b, n: e.n, depth: e.depth }, 1000 + p.id); b.name = `하켄 ${p.id + 1}`; b.piton = p.id; C.set(p.id, b); } return b; });
  W.boxes = M.base.concat(add); W.edges = null; W.edgesN = -1;
  if (S.world !== W && S.world) { S.world.boxes = S.world.boxes.filter(b => b.piton == null).concat(add); S.world.edges = null; S.world.edgesN = -1; } }

// 박기를 시작할 수 있는 자세: 동작 중심 등반 · 손발 고르기 · 쉬는 중 · 두 발 디딤 · 한 손 이상
function readyWhy(S) { const K = S.climb, A = K.act; if (!K.on || !A || A.kind !== 'cc' || !A.pick) return '벽에 붙어서 F로 박아요';
  if (A.mode !== 'idle' || A.hop || A.pj || A.rjWait) return '움직이는 중'; if (!A.fb[0] || !A.fb[1]) return '두 발을 디디고 박아요'; if (!A.hw[0] && !A.hw[1]) return '한 손은 잡고 있어야 해요'; return null; }
// F: 박기 시작(또는 이어 박기) · 박는 중이면 내려치기
export function pitCommand(S, c) { const P = S.pit; if (!P) return false; if (c.type !== 'piton') return false;
  if (P.ham) { strike(S, P); return true; }
  const why = readyWhy(S); if (why) { say(P, why); return true; }
  const K = S.climb, A = K.act, M = pitMapOf(S);
  // 손 후보: 빈손이 있으면 그 손, 없으면 — 겨눈 자리면 그쪽 손 · 겨누지 않았으면 낮은 손 먼저(높은 손으로 매달린 채 위에 박는다), 낮은 손이 닿는 실금이 없으면 높은 손
  const hands = A.hw[0] && A.hw[1] ? [0, 1] : [A.hw[0] ? 1 : 0];
  const ok = (p, n, e, strict = false) => reachOk(S, e, p, n, strict) && !P.list.some(q => q.done && V(...q.p).distanceTo(p) < PT.GAP);
  // 이어 박기: 박다 만 하켄이 닿으면 그것부터
  let tgt = null; for (const q of P.list) if (!q.done) for (const e of hands) if (!tgt && reachOk(S, e, V(...q.p), V(...q.n))) tgt = { pt: q, e };
  if (!tgt) { const aim = c.p && c.p[1] > -50 ? V(...c.p) : null, near = aim ? seamNear(M, aim) : null;
    if (near && near.d <= PT.SNAP) { let e = pickHand(A, hands, near.p); if (!ok(near.p, near.n, e) && hands.length > 1 && ok(near.p, near.n, 1 - e)) e = 1 - e; if (!ok(near.p, near.n, e)) { say(P, reachOk(S, e, near.p, near.n) ? '다른 하켄과 너무 가까워요' : '팔이 닿지 않아요'); return true; } tgt = { p: near.p, n: near.n, e }; }
    else { const order = hands.length > 1 ? (A.hw[0].y <= A.hw[1].y ? [0, 1] : [1, 0]) : hands; let best = null;
      for (const e of order) { if (best) break; for (const s of seamSamples(M)) if (ok(s.p, s.n, e, true) && (!best || s.p.y > best.p.y + 1e-6)) best = { p: s.p, n: s.n, e }; }
      if (!best) { say(P, aim ? '실금에 대고 F' : '닿는 실금이 없어요'); return true; } tgt = best; } }
  if (!tgt.pt) { if (P.left <= 0) { say(P, '하켄이 다 떨어졌어요'); return true; } P.left--; tgt.pt = { id: P.seq++, p: tgt.p.toArray(), n: tgt.n.toArray(), prog: 0, miss: 0, done: false }; P.list.push(tgt.pt); }
  const e = tgt.e; if (A.hw[e] && A.hw[1 - e]) { A.relQ = (A.relQ || []).filter(r => r.limb !== 'hand' || r.i !== e).concat([{ limb: 'hand', i: e, t: K.tick }]); }
  P.ham = { pid: tgt.pt.id, e, ph: 0, cyc: PT.CYC, strikeT: 0, wait: PT.WAIT, w: 0, last: null };
  say(P, `하켄 대기 — 게이지가 초록일 때 F (${tgt.pt.prog > 0 ? '이어 박기' : `남은 하켄 ${P.left}`})`); P.ev.push({ type: 'start', id: tgt.pt.id }); return true; }
// 겨눈 자리에 가까운 손 먼저 — 그 손으로 안 되면(닿지 않음 · 남은 손이 낮음) 다른 손(p3d-0.24.2)
function pickHand(A, hands, p) { if (hands.length === 1) return hands[0]; return A.hw[0].distanceToSquared(p) <= A.hw[1].distanceToSquared(p) ? 0 : 1; }
function strike(S, P) { const H = P.ham; if (H.strikeT > 0 || H.wait > 0) return; const pt = P.list.find(q => q.id === H.pid), d = Math.abs(H.ph - PT.SWEET);
  if (d <= PT.GOOD) { pt.prog += 1; H.cyc = Math.max(PT.CYC_MIN, H.cyc * PT.CYC_K); H.last = 'good'; say(P, '딱!'); }
  else if (d <= PT.OK) { pt.prog += PT.OKV; H.last = 'ok'; say(P, '약하게'); }
  else { pt.miss++; H.last = 'miss'; say(P, pt.miss >= PT.BENT ? '하켄이 휘었어요' : `헛침 (${pt.miss}/${PT.BENT})`); }
  P.ev.push({ type: 'hit', id: pt.id, res: H.last, ph: +H.ph.toFixed(3) }); H.strikeT = PT.STRIKE; H.hitPh = H.ph; H.ph = 0; }
function cancel(S, P, why) { const A = S.climb.act; if (A) A.hamAt = null; P.ham = null; if (why) say(P, why); P.ev.push({ type: 'cancel', why }); }
// 망치 손의 자리: 쉼 R → (게이지가 SWEET로 갈수록) 들어 올림 Wp → 내려치기 St(망치 머리가 하켄에 닿는 자리) → R
function hamPath(pt, H) { const p = V(...pt.p), n = V(...pt.n), R = p.clone().addScaledVector(n, 0.18).addScaledVector(UP, -0.16), Wp = p.clone().addScaledVector(n, 0.30).addScaledVector(UP, 0.12), St = p.clone().addScaledVector(n, 0.17).addScaledVector(UP, -0.14);
  if (H.strikeT > 0) { const u = 1 - H.strikeT / PT.STRIKE, w0 = clamp((H.hitPh ?? 0) / PT.SWEET, 0, 1), from = R.clone().lerp(Wp, w0 * w0 * (3 - 2 * w0)); if (u < 0.35) { const k = u / 0.35; H.w = w0 * (1 - k); return from.lerp(St, k * k); } const k = (u - 0.35) / 0.65; H.w = 0; return St.lerp(R, k * k * (3 - 2 * k)); }
  const w = clamp(H.ph / PT.SWEET, 0, 1), s = w * w * (3 - 2 * w); H.w = s; return R.lerp(Wp, s); }
// 고정 걸음 앞머리(명령 다음 · 벽 계산 전): 박기 진행
export function pitStep(S, dt) { const P = S.pit; if (!P) return; pitSync(S); if (P.msgT > 0) P.msgT = Math.max(0, P.msgT - dt); const H = P.ham; if (!H) return;
  const K = S.climb, A = K.act, pt = P.list.find(q => q.id === H.pid);
  if (!pt) return cancel(S, P, null);
  if (!K.on || !A || A.kind !== 'cc' || !A.pick || !A.fb[0] || !A.fb[1] || (!A.hw[1 - H.e] && !(H.wait > 0 && A.hw[H.e]))) return cancel(S, P, '박기 멈춤');
  if (A.mode !== 'idle' && !(H.wait > 0)) return cancel(S, P, '박기 멈춤');
  if (H.wait > 0) { H.wait -= dt; if (A.hw[H.e]) { if (H.wait <= 0) return cancel(S, P, '손을 놓지 못함'); return; } H.wait = 0; }
  if (A.hw[H.e]) return cancel(S, P, '박기 멈춤');
  if (H.strikeT > 0) { H.strikeT = Math.max(0, H.strikeT - dt);
    if (H.strikeT === 0) { if (pt.miss >= PT.BENT) { P.list = P.list.filter(q => q !== pt); P.ev.push({ type: 'bent', id: pt.id }); return cancel(S, P, '하켄이 휘었어요 — 새 하켄으로 F'); }
      if (pt.prog >= PT.HITS - 1e-6) return finish(S, P, pt, H); } }
  else { H.ph += dt / H.cyc; if (H.ph >= 1) { H.ph = 0; H.last = 'late'; say(P, '늦음'); } }
  A.hamAt = { e: H.e, p: hamPath(pt, H), v: 6 }; }
function finish(S, P, pt, H) { pt.done = true; pt.prog = PT.HITS; const A = S.climb.act; if (A) A.hamAt = null; P.ham = null; pitSync(S);
  say(P, `하켄 박음 · 로프 걺 (남은 ${P.left})`); P.ev.push({ type: 'placed', id: pt.id, p: pt.p });
  // 망치 손이 그 하켄을 잡는다(손 명령 그대로 — 닿지 않으면 그 까닭이 기록에 남고 손은 빈 채)
  ccCommand(S, { type: 'hand', i: H.e, p: eyeEdge(pt).mid.toArray() }); }

// 매달린 동안의 입력: 이동·점프는 받지 않는다(S = 내려 주기)
export function pitInput(S, inp) { const P = S.pit; if (!P || !P.rope.hang) return inp; P.lower = (inp.mz || 0) < -0.3 || (inp.cy || 0) < -0.3; return { ...inp, mx: 0, mz: 0, jump: false, run: false }; }
// 고정 걸음 끝(몸 계산 뒤): 로프
export function pitRope(S, dt) { const P = S.pit; if (!P) return; const R = P.rope, b = S.body, K = S.climb, an = pitAnchor(P), h = harness(S);
  if (!an) { R.L = null; R.hang = false; R.air = false; return; }
  const d = h.distanceTo(an);
  if (K.on || b.onGround) { R.L = Math.max(PT.LMIN, d + PT.SLACK); R.air = false; R.caught = false; R.hang = false; return; }
  if (R.L == null) R.L = d + PT.SLACK; if (!R.air) { R.air = true; R.caught = false; }
  if (R.hang && P.lower) R.L += PT.LOWER_V * dt;
  const ext = d - R.L; if (ext <= 0) { R.hang = R.caught && ext > -0.08; return; }
  const dir = h.clone().sub(an).divideScalar(d), vr = b.vel.dot(dir), k = clamp(PT.K / R.L, PT.KMIN, PT.KMAX), c = 2 * PT.ZETA * Math.sqrt(k), f = k * ext + c * vr;
  if (!R.caught) { R.caught = true; if (vr > PT.CATCH_V) { P.ev.push({ type: 'catch', y: +h.y.toFixed(2), L: +R.L.toFixed(2), v: +vr.toFixed(2) }); say(P, '로프가 잡았어요'); } }
  if (f > 0) b.vel.addScaledVector(dir, -f * dt);
  if (ext > PT.MAXEXT) { b.pos.addScaledVector(dir, -(ext - PT.MAXEXT)); const v2 = b.vel.dot(dir); if (v2 > 0) b.vel.addScaledVector(dir, -v2); }
  // 매달려 흔들림이 잦아들게(옆 빠르기만 줄인다)
  if (R.caught) { const n = V(...pitTop(P).n), out = b.pos.clone().sub(an).dot(n); if (out < PT.HANG_OUT) { b.pos.addScaledVector(n, (PT.HANG_OUT - out) * Math.min(1, 8 * dt)); const vn = b.vel.dot(n); if (vn < 0) b.vel.addScaledVector(n, -vn); } }
  if (R.caught) { const vt = b.vel.clone().addScaledVector(dir, -b.vel.dot(dir)); b.vel.addScaledVector(vt, -(1 - Math.exp(-PT.SWING_DAMP * dt))); }
  R.hang = R.caught; }
