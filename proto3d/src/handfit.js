// 손 자세를 마네킹 손가락에 옮기고 홀드에 맞춘다(p3d-0.17.7, 그림만 — 물리·접촉은 그대로).
//   자세 자료 = handpose.js(IWER의 손 뼈대·자세 각, MIT — 고지는 handpose.js 머리에).
//   옮기는 법: 두 손의 틀(손목 → 가운뎃손가락 뿌리 = 손가락 쪽, 새끼 → 검지 뿌리 = 엄지 쪽, 손바닥 쪽)을 맞대고, 마디마다 IWER 마디의 방향(다음 관절 쪽)과 손등 쪽을
//   마네킹 마디의 방향·손등 쪽에 맞춘다. 오른손은 같은 틀로 거울에 비친 꼴이 된다(IWER 자료는 왼손).
//   마네킹 손가락 01·02·03 = IWER 첫마디·가운데마디·끝마디(엄지 01·02·03 = 손바닥뼈·첫마디·끝마디).
// 잡는 자세(GPT 요청 2026-12-01): 저그 감싸 쥐기(jug — grip), 얇은 턱에 손가락 걸기(edge — hook), 핀치 양옆 집기(pinch — 집은 자세를 홀드 폭만큼 벌림), 정상에서 손바닥 짚기(palm — flat).
//   홀드 크기에 맞추기: 손가락마다 편 자세(flat) → 그 자세로 가는 첫 마디 몫(a)·가운데·끝 마디 몫(b)을 격자에서 골라(마디가 홀드·벽에 들지 않고 끝마디 패드가 홀드 겉에 닿게),
//   가장 좋은 칸 둘레의 무게 평균을 쓴다(격자 칸이 번갈아 바뀌어 손가락이 떨지 않게 — p3d-0.11.7과 같은 방법). 격자의 손 틀 자리는 처음에 한 번 만들어 둔다.
import * as THREE from 'three';
import { buildHand, POSES, fullAngles, mixAngles, LONG, THUMB } from './handpose.js';
import { arenaPosePenetration, arenaPoseDistance } from './arena.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FING = ['index', 'middle', 'ring', 'pinky'];
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function basis(a, s, m) { const x = a.clone().normalize(), y = s.clone().addScaledVector(x, -s.dot(x)).normalize(), z = x.clone().cross(y); return m.makeBasis(x, y, z); }
function alignQ(aL, sL, aW, sW) { basis(aW, sW, _m1); basis(aL, sL, _m2); return new THREE.Quaternion().setFromRotationMatrix(_m1.multiply(_m2.transpose())); }
// 점이 상자(r만큼 부풀림) 안에 든 깊이 · 점과 상자 겉의 거리(p3d-0.17.26: 돌린 홀드는 돌린 틀 안에서 — arena.js)
const inBox = (p, b, r) => b.arenaRotation ? arenaPosePenetration(b, p, r) : Math.max(0, Math.min(p.x - (b.min.x - r), b.max.x + r - p.x, p.y - (b.min.y - r), b.max.y + r - p.y, p.z - (b.min.z - r), b.max.z + r - p.z));
const boxGap = (p, b) => b.arenaRotation ? arenaPoseDistance(b, p) : Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.y - p.y, 0, p.y - b.max.y), Math.max(b.min.z - p.z, 0, p.z - b.max.z));
const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// IWER 손 틀(relaxed 뼈대 — 손바닥뼈는 자세마다 같다)
const R0 = buildHand({});
const IB = (() => { const F = R0[LONG.middle[1]].p.clone().normalize(), A = R0[LONG.index[1]].p.clone().sub(R0[LONG.pinky[1]].p); A.addScaledVector(F, -A.dot(F)).normalize();
  const N = V(0, -1, 0); N.addScaledVector(F, -N.dot(F)).addScaledVector(A, -N.dot(A)).normalize(); return { F, A, N }; })();
export const ANG = Object.fromEntries(['flat', 'open', 'grip', 'hook', 'claw', 'cup', 'pinch-captured', 'key-pinch'].map(k => [k, fullAngles(POSES[k])]));
ANG.relaxed = fullAngles({});
// 하프 크림프(얕은 턱): IWER 걸기(hook)의 가운데·끝 마디 + 감싸 쥐기(grip)의 첫 마디 — 걸기는 첫 마디를 편 자세라, 손가락 뿌리가 윗면보다 5~6cm 위에 오는 지금 손목 자리에서는 손끝이 윗면에 닿지 않았다(3~4cm 모자람)
ANG.crimp = Object.fromEntries(Object.entries(ANG.hook).map(([f, v]) => [f, f === 'thumb' ? v : { ...v, mcp: ANG.grip[f].mcp }]));
const PROX = ['mcp', 'yaw', 'roll'], DIST = ['pip', 'pipYaw', 'pipRoll', 'dip'];
// 손가락 f의 각: base → tgt로 첫 마디 몫 a, 가운데·끝 마디 몫 b
// 마디 굽힘의 끝(사람 손가락의 대략 — 첫 마디 100°, 가운데 마디 110°, 끝마디 80°): 몫이 1을 넘어도 이 너머로는 굽히지 않는다
const FMAX = { mcp: 100, pip: 110, dip: 80 };
const fingAng = (base, tgt, f, a, b) => { const o = { ...base[f] }; for (const k of PROX) o[k] = base[f][k] + (tgt[f][k] - base[f][k]) * a; for (const k of DIST) o[k] = base[f][k] + (tgt[f][k] - base[f][k]) * b; for (const k in FMAX) o[k] = Math.min(o[k], FMAX[k]); return o; };
const thumbAng = (A, B, t) => mixAngles({ thumb: A.thumb }, { thumb: B.thumb }, t).thumb;
const GA = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4], TT = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5], TU = [0, 0.25, 0.5, 0.75], PM = [-20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30];
export const KIND_TGT = { jug: 'grip', edge: 'crimp' };
export const EDGE_D = 0.065; // 윗면 깊이가 이보다 얕으면 얇은 턱(걸기), 아니면 저그(감싸 쥐기) — 실험값. 물리는 3.5cm보다 얕은 턱을 잡지 않는다(손가락 자리 handFits — 홀드 1단계에서)
export const RELAX_CURL = 0.30; // 놓은 손: 쉬는 손에서 쥔 손 쪽으로 — 실험값
export const PALM_SPREAD = 0.35; // 짚는 손: 편 손(flat)에서 벌린 손(open) 쪽으로 — 실험값
// 손가락으로 누르는 손(p3d-0.17.12, GPT 0.17.9 검토 ③): 모은 손가락의 가운데 마디를 PRESS_PIP·끝마디를 PRESS_DIP만큼 살짝 굽히고, 첫 마디만 고쳐(PMP — 뒤로는 5°까지만: 관절을 뒤로 꺾어 닿게 하지 않는다) 끝마디 가운데(패드)를 윗면에 댄다 — 실험값
export const PRESS_PIP = 22, PRESS_DIP = 12; const PMP = [-5, 0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];

export function makeHandFit(H, fingerAxis) {
  const S = {};
  for (const h of ['l', 'r']) {
    const hn = `hand_${h}`, qh = H.bindQ[hn].clone().invert(), pH = H.bindP[hn], P = n => H.bindP[n].clone().sub(pH).applyQuaternion(qh);
    const F = P(`middle_01_${h}`).normalize(), A = P(`index_01_${h}`).sub(P(`pinky_01_${h}`)); A.addScaledVector(F, -A.dot(F)).normalize();
    const N = V(0, -1, 0).applyQuaternion(qh); N.addScaledVector(F, -N.dot(F)).addScaledVector(A, -N.dot(A)).normalize();
    const map = v => F.clone().multiplyScalar(v.dot(IB.F)).addScaledVector(A, v.dot(IB.A)).addScaledVector(N, v.dot(IB.N));
    const chains = {};
    for (const f of [...FING, 'thumb']) { const J = f === 'thumb' ? THUMB : LONG[f].slice(1), bs = [];
      for (let j = 1; j <= 3; j++) { const n = `${f}_0${j}_${h}`, c = `${f}_0${j + 1}${j === 3 ? '_leaf' : ''}_${h}`, Qb = qh.clone().multiply(H.bindQ[n]), dirB = P(c).sub(P(n)).normalize(), fa = fingerAxis[n].clone().applyQuaternion(Qb);
        bs.push({ n, cur: J[j - 1], next: J[j], Qb, dirB, dorsB: dirB.clone().cross(fa).normalize(), off: H.bones[n].position.clone(), offC: H.bones[c].position.clone() }); }
      chains[f] = bs; }
    // 손바닥 겉(그림 메시에서 잰 깊이: 뼈 축에서 손바닥 쪽 약 3cm — 손목 3cm 위부터 손가락 뿌리까지, 가로 셋)
    const palmPts = []; for (const y of [0.03, 0.06, 0.09, 0.115]) for (const z of [-0.03, 0, 0.025]) palmPts.push(N.clone().multiplyScalar(0.03).addScaledVector(F, y).addScaledVector(A, z));
    S[h] = { map, chains, palmN: N.clone(), fingF: F.clone(), side: A.clone(), palmPts };
  }
  // 손가락 f를 각 a(그 손가락 몫)로: 마디의 손 틀 회전 QT · 부모에 대한 지역 회전 loc · 손 틀 자리 pts(01·02·03·끝)
  function fingerQ(h, f, a) {
    const J = buildHand(f === 'thumb' ? { thumb: a } : { [f]: a }, [f]), C = S[h].chains[f], QT = [], loc = [], pts = [C[0].off.clone()];
    C.forEach((b, i) => { const dT = S[h].map(J[b.next].p.clone().sub(J[b.cur].p)).normalize(), yT = S[h].map(V(0, 1, 0).applyQuaternion(J[b.cur].q)), q = alignQ(b.dirB, b.dorsB, dT, yT).multiply(b.Qb);
      QT.push(q); loc.push(i ? QT[i - 1].clone().invert().multiply(q) : q.clone()); pts.push(pts[i].clone().add(b.offC.clone().applyQuaternion(q))); });
    return { QT, loc, pts };
  }
  // 잡은 손의 엄지: 검지 옆에 붙은 편 엄지(flat)를 제자리에서 굽힌 몫 t(첫 마디 +35°·끝마디 +55° — 60°·85°까지), 굽힌 검지 옆면에 패드를 대는 엄지(key-pinch) 쪽 몫 u
  const gripThumb = (t, u) => { const f = { ...ANG.flat.thumb, mcp: Math.min(60, ANG.flat.thumb.mcp + 35 * t), ip: Math.min(85, ANG.flat.thumb.ip + 55 * t) }; return thumbAng({ thumb: f }, ANG['key-pinch'], u); };
  // 격자(손 틀 자리)를 미리 만든다
  const T = { grip: {}, thumb: {}, palm: {}, press: {} };
  const pressAng = (f, m) => ({ ...ANG.flat[f], mcp: ANG.flat[f].mcp + m, pip: ANG.flat[f].pip + PRESS_PIP, dip: ANG.flat[f].dip + PRESS_DIP });
  for (const h of ['l', 'r']) { T.grip[h] = {}; T.thumb[h] = {}; T.palm[h] = {}; T.press[h] = {};
    for (const f of FING) T.press[h][f] = PMP.map(m => ({ m, pts: fingerQ(h, f, pressAng(f, m)).pts }));
    T.press[h].thumb = [0, 0.25, 0.5, 0.75, 1].map(t => ({ t, pts: fingerQ(h, 'thumb', thumbAng(ANG.flat, ANG.relaxed, t)).pts }));
    for (const kind of Object.keys(KIND_TGT)) { const tgt = ANG[KIND_TGT[kind]]; T.grip[h][kind] = {};
      for (const f of FING) { const L = []; for (const a of GA) for (const b of GA) L.push({ a, b, pts: fingerQ(h, f, fingAng(ANG.flat, tgt, f, a, b)).pts }); T.grip[h][kind][f] = L; }
      const L = []; for (const t of TT) for (const u of TU) L.push({ t, u, pts: fingerQ(h, 'thumb', gripThumb(t, u)).pts }); T.thumb[h][kind] = L; }
    const pb = mixAngles(ANG.flat, ANG.open, PALM_SPREAD);
    for (const f of FING) T.palm[h][f] = PM.map(m => ({ m, pts: fingerQ(h, f, { ...pb[f], mcp: pb[f].mcp + m, pip: pb[f].pip + Math.max(0, m) * 0.3 }).pts }));
    T.palm[h].thumb = [0, 0.2, 0.4, 0.6, 0.8, 1].map(t => ({ t, pts: fingerQ(h, 'thumb', thumbAng(ANG.open, ANG.flat, t)).pts })); }
  // 격자 한 칸을 세계에서 잰다: 들어감(마디 + 마디 사이 가운데), 패드(끝마디 가운데)와 상자의 틈
  const toW = (pts, pw, qw) => pts.map(p => p.clone().applyQuaternion(qw).add(pw));
  function score(W, near, box, r, thumb) {
    const pts = thumb === 'tip' ? [W[2], W[3], W[1].clone().lerp(W[2], 0.5), W[2].clone().lerp(W[3], 0.5)] : thumb ? [W[1], W[2], W[3], W[0].clone().lerp(W[1], 0.5)] : [W[1], W[2], W[3], W[0].clone().lerp(W[1], 0.5), W[1].clone().lerp(W[2], 0.5), W[2].clone().lerp(W[3], 0.5)];
    let pen = 0, pb = null; for (const p of pts) for (const bx of near) { const d = inBox(p, bx, r); if (d > pen) { pen = d; pb = bx.name || bx.kind || '?'; } } // pb = 가장 깊이 든 상자(기록용 — p3d-0.17.9 GPT "어느 손가락이 어느 충돌체에")
    return { pen, pb, gap: box ? boxGap(W[2].clone().lerp(W[3], 0.5), box) - r : 0 };
  }
  // 격자의 가장 좋은 칸 둘레의 무게 평균(값 차이 tau 안)
  function soft(L, scf, keys, tau = 1.5) { let best = null; for (const e of L) { e.sc = scf(e); if (!best || e.sc < best.sc) best = e; }
    const o = {}; let wS = 0; for (const k of keys) o[k] = 0; for (const e of L) { const w = Math.exp(-(e.sc - best.sc) / tau); wS += w; for (const k of keys) o[k] += w * e[k]; }
    for (const k of keys) o[k] /= wS; o.sc = best.sc; o.pen = best.pen; o.gap = best.gap; o.pb = best.pb; return o; }
  // 잡은 손: kind = jug | edge. 돌려주는 값 = 손가락마다 지역 회전(01·02·03)과 고른 값
  // ext(p3d-0.17.8, 좁은 턱) = { t: 모서리 방향, lo, hi: 모서리 양 끝의 t 자리 } — 기본 쥔 모양에서 패드(끝마디 가운데)가 모서리 끝 4mm 안에 들지 않는 손가락은 턱에 얹지 않고 손바닥 쪽으로 느슨히 접는다(들지만 않게)
  function grip(h, kind, box, near, pw, qw, r = 0.012, ext = null, low = false) {
    const tgt = ANG[KIND_TGT[kind]], out = { kind, f: {}, on: 0 };
    for (const f of FING) { let off = false; if (ext) { const L = T.grip[h][kind][f], e1 = L.find(e => e.a === 1 && e.b === 1) || L[L.length - 1], W = toW(e1.pts, pw, qw), sp = W[2].clone().lerp(W[3], 0.5).dot(ext.t); off = sp < ext.lo + 0.004 || sp > ext.hi - 0.004; }
      const c = soft(T.grip[h][kind][f], e => { const s = score(toW(e.pts, pw, qw), near, off ? null : box, r); e.pen = s.pen; e.gap = s.gap; e.pb = s.pb; return off ? s.pen * 4000 + (Math.abs(e.a - 1.2) + Math.abs(e.b - 1.2)) * 2 : s.pen * 4000 + Math.abs(s.gap - 0.003) * 1000 + (Math.abs(e.a - 1) + Math.abs(e.b - 1)) * 2; }, ['a', 'b']);
      out.f[f] = { ...c, off, loc: fingerQ(h, f, fingAng(ANG.flat, tgt, f, c.a, c.b)).loc }; if (!off) out.on++; }
    // 엄지 패드(끝마디 가운데)를 굽힌 검지의 가운데 마디 옆(엄지 쪽 1.2cm)에 댄다 — p3d-0.17.7 엄지 겨눔과 같은 과녁(사용자 "엄지가 위로·아래로 솟는다")
    //   패드가 굽힌 검지(마디 사이 선분)의 옆이나 홀드 겉 가운데 가까운 쪽에 닿게(손가락 반지름 둘 = 2cm, 홀드는 0.9cm) — 한 점에 겨누면 엄지가 턱에 들어 반쯤 편 채(위로 솟음) 남았다
    //   과녁 = 굽힌 검지의 첫 마디 60% 자리 옆(엄지 쪽 1.8cm — 두 손가락 반지름. 실험값: PIP 옆에 패드를 대면 엄지 끝이 접힌 손가락 위로 1.5cm 솟아 보였다). 엄지 뿌리 쪽은 손바닥 살 속이라 끝 두 마디만 들어감을 보고 3mm까지는 살 눌림으로 본다
    const ix = out.f.index, ip = toW(fingerQ(h, 'index', fingAng(ANG.flat, tgt, 'index', ix.a, ix.b)).pts, pw, qw), tg = ip[0].clone().lerp(ip[1], 0.6).addScaledVector(S[h].side.clone().applyQuaternion(qw), 0.018);
    // 기본: 엄지를 굽힌 검지의 가운데 마디 위(손등 쪽 1.5cm · 엄지 쪽 0.6cm)로 감는다 — 풀 크림프의 엄지. 검지 옆에 세우면(위 과녁, THUMBSIDE) 뒤·바깥 위에서 접힌 손가락 위로 솟아 보였다(사용자가 지적한 모양) — 실험값, GPT 그래픽 판단 대기
    // p3d-0.17.13(GPT 0.17.9 검토 — 기획·UI 답 "8mm 턱의 엄지는 검지 옆에 낮게 · 엄지가 검지를 덮는 형태는 풀 크림프에 따로"): 얕은 턱(low — 깊이 3.5cm 아래, human.js가 정함)은 엄지 패드를 굽힌 검지의 첫 마디 옆(엄지 쪽 1.8cm)에서
    //   손바닥 쪽으로 1cm 낮춘 자리에 댄다 — 검지 위로 감지도(풀 크림프) 접힌 손가락 위로 솟지도(검지 옆에 세움 — 0.17.7 사용자 지적) 않게. 엄지가 벽·턱에 드는 것은 아래 고르기가 막는다(3mm까지 살 눌림). OLDTHUMBLOW = 전처럼(감음)
    if (low && !globalThis.OLDTHUMBLOW) tg.copy(ip[0]).lerp(ip[1], 0.5).addScaledVector(S[h].side.clone().applyQuaternion(qw), 0.018).addScaledVector(S[h].palmN.clone().applyQuaternion(qw), 0.010);
    else if (!globalThis.THUMBSIDE) { const mid = ip[1].clone().lerp(ip[2], 0.5), seg = ip[2].clone().sub(ip[1]).normalize(), pc = pw.clone().addScaledVector(S[h].fingF.clone().applyQuaternion(qw), 0.06).addScaledVector(S[h].palmN.clone().applyQuaternion(qw), 0.02), dv = mid.clone().sub(pc); dv.addScaledVector(seg, -dv.dot(seg)).normalize(); tg.copy(mid).addScaledVector(dv, 0.015).addScaledVector(S[h].side.clone().applyQuaternion(qw), 0.006); }
    const c = soft(T.thumb[h][kind], e => { const W = toW(e.pts, pw, qw), s = score(W, near, null, 0.008, 'tip'); e.pen = s.pen; e.gap = W[2].clone().lerp(W[3], 0.5).distanceTo(tg); return Math.max(0, s.pen - 0.003) * 4000 + e.gap * 400 + e.t * 1 + e.u * 1; }, ['t', 'u']);
    out.f.thumb = { ...c, loc: fingerQ(h, 'thumb', gripThumb(c.t, c.u)).loc };
    if (globalThis.THUMBDBG2) globalThis.THUMBDBG2.push({ h, L: T.thumb[h][kind].map(e => [e.t, e.u, +(e.pen * 1000).toFixed(1), +(e.gap * 100).toFixed(1), +e.sc.toFixed(1)]) });
    return out;
  }
  // 기본 쥔 모양(턱에 맞추지 않음 — 첫 마디·가운데 마디 몫 1, 엄지 0.35·0.25): 잡으러 뻗는 동안 미리 만드는 손 모양. 손·종류마다 한 번 만들어 둔다
  const canon = {}; function gripCanon(h, kind) { const key = h + kind; if (!canon[key]) { const tgt = ANG[KIND_TGT[kind]], o = { kind, canon: true, f: {} }; for (const f of FING) o.f[f] = { loc: fingerQ(h, f, fingAng(ANG.flat, tgt, f, 1, 1)).loc }; o.f.thumb = { loc: fingerQ(h, 'thumb', gripThumb(0.35, 0.25)).loc }; canon[key] = o; } return canon[key]; }
  // p3d-0.18.7 놓은 손(사용자 2026-12-06 "저 손 자체가 정상이 아니야 — Q·E를 눌렀을 때 저런 모양"): 힘을 뺀 손 — IWER 쉬는 손(relaxed)에서 쥔 손(grip) 쪽으로 RELAX_CURL만큼, 엄지는 쉬는 손 그대로.
  //   전에는 놓은 손이 마네킹의 바인드(손가락을 부채처럼 벌린 손)에 첫 마디만 15° 굽힌 모양이었다. 값은 실험값(개발 쪽 임시)
  const relaxC = {}; function relaxCanon(h) { if (!relaxC[h]) { const o = { kind: 'relax', canon: true, f: {} }; for (const f of FING) o.f[f] = { loc: fingerQ(h, f, fingAng(ANG.relaxed, ANG.grip, f, RELAX_CURL, RELAX_CURL)).loc }; o.f.thumb = { loc: fingerQ(h, 'thumb', thumbAng(ANG.relaxed, ANG.relaxed, 0)).loc }; relaxC[h] = o; } return relaxC[h]; }
  // 손바닥으로 짚는 손: 편 손가락을 조금 벌리고, 마디가 윗면에 들지 않고 패드가 윗면에 닿게 첫 마디만 고친다
  function palm(h, top, near, pw, qw, r = 0.012) {
    const pb = mixAngles(ANG.flat, ANG.open, PALM_SPREAD), out = { kind: 'palm', f: {} };
    for (const f of FING) { const c = soft(T.palm[h][f], e => { const s = score(toW(e.pts, pw, qw), near, top, r); e.pen = s.pen; e.gap = s.gap; return s.pen * 4000 + Math.abs(s.gap - 0.002) * 300 + Math.abs(e.m) * 0.05; }, ['m']);
      out.f[f] = { ...c, loc: fingerQ(h, f, { ...pb[f], mcp: pb[f].mcp + c.m, pip: pb[f].pip + Math.max(0, c.m) * 0.3 }).loc }; }
    const c = soft(T.palm[h].thumb, e => { const s = score(toW(e.pts, pw, qw), near, null, 0.009, true); e.pen = s.pen; e.gap = 0; return s.pen * 4000 + Math.abs(e.t - 0.5) * 2; }, ['t']);
    out.f.thumb = { ...c, loc: fingerQ(h, 'thumb', thumbAng(ANG.open, ANG.flat, c.t)).loc };
    return out;
  }
  // 손가락으로 누르는 손: 패드가 윗면에 닿는 첫 마디 굽힘을 손가락마다 고른다(들지 않게 · 틈 1mm). 엄지는 검지 옆의 편 엄지에서 힘을 뺀 쪽으로(들지 않는 가운데 0.5에 가까운 것). pads = 패드의 세계 자리(진단)
  function press(h, top, near, pw, qw, r = 0.012) { const out = { kind: 'press', f: {}, pads: [] };
    for (const f of FING) { const c = soft(T.press[h][f], e => { const s = score(toW(e.pts, pw, qw), near, top, r); e.pen = s.pen; e.gap = s.gap; return s.pen * 4000 + Math.abs(s.gap - 0.001) * 400 + Math.abs(e.m - 15) * 0.02; }, ['m']), q = fingerQ(h, f, pressAng(f, c.m)), W = toW(q.pts, pw, qw);
      out.f[f] = { ...c, loc: q.loc }; out.pads.push(W[2].clone().lerp(W[3], 0.5)); }
    const c = soft(T.press[h].thumb, e => { const s = score(toW(e.pts, pw, qw), near, null, 0.009, true); e.pen = s.pen; e.gap = 0; return s.pen * 4000 + Math.abs(e.t - 0.5) * 2; }, ['t']);
    out.f.thumb = { ...c, loc: fingerQ(h, 'thumb', thumbAng(ANG.flat, ANG.relaxed, c.t)).loc };
    return out; }
  // 핀치(집은 자세를 벌림): o = 0 집은 자세(pinch) → 1 공 쥐기(claw) → 2 편 손(open). 엄지 패드와 검지 패드 사이가 w가 되는 o를 찾는다(손 틀에서)
  //   손가락끼리의 벌림·비틀림(yaw·roll)은 벌릴수록 편 손(flat — 모은 손가락) 쪽으로: 벌림을 open에서 가져오면 넓은 핀치에서 손가락이 부채처럼 퍼졌다
  const pinchAt = o => { const A = o <= 1 ? mixAngles(ANG['pinch-captured'], ANG.claw, o) : mixAngles(ANG.claw, ANG.open, o - 1), t = Math.min(1, o);
    for (const f of FING) for (const k of ['yaw', 'roll', 'pipYaw', 'pipRoll']) A[f][k] = ANG['pinch-captured'][f][k] + (ANG.flat[f][k] - ANG['pinch-captured'][f][k]) * t; return A; };
  function pinchOpen(h, w) {
    const pad = (f, A) => { const p = fingerQ(h, f, f === 'thumb' ? A.thumb : A[f]).pts; return p[2].clone().lerp(p[3], 0.5); };
    let best = null; for (let o = 0; o <= 2.0001; o += 0.02) { const A = pinchAt(o), d = pad('thumb', A).distanceTo(pad('index', A)); if (!best || Math.abs(d - w) < best.e) best = { o, d, e: Math.abs(d - w) }; }
    return best;
  }
  // 핀치 자세의 손가락마다 지역 회전(벌림 o, 손가락마다 더 굽힘 k — 다른 손가락도 상자 면에 닿게)
  function pinchQ(h, o, k = {}) { const A = pinchAt(o), out = { kind: 'pinch', o, f: {} };
    for (const f of [...FING, 'thumb']) { const a = f === 'thumb' ? A.thumb : { ...A[f], mcp: A[f].mcp + (k[f] || 0), pip: A[f].pip + (k[f] || 0) * 0.6 }; const q = fingerQ(h, f, a); out.f[f] = { loc: q.loc, pts: q.pts }; }
    return out; }
  // 마네킹 뼈에 놓는다: from(지금 지역 회전)에서 pose 쪽으로 무게 w
  function put(H2, h, pose, w) { if (!pose || w <= 0) return; for (const f of [...FING, 'thumb']) { const P = pose.f[f]; if (!P) continue; P.loc.forEach((q, i) => { const b = H2.bones[`${f}_0${i + 1}_${h}`]; b.quaternion.slerp(q, w); }); }
    for (const f of [...FING, 'thumb']) H2.bones[`${f}_01_${h}`].updateMatrixWorld(true); }
  // 손바닥 겉이 상자에 든 가장 큰 깊이
  function palmPen(h, near, pw, qw) { let pen = 0; for (const p of S[h].palmPts) { const w = p.clone().applyQuaternion(qw).add(pw); for (const bx of near) pen = Math.max(pen, inBox(w, bx, 0)); } return pen; }
  return { S, fingerQ, grip, gripCanon, relaxCanon, palm, press, pinchOpen, pinchQ, put, palmPen, soft, T, sm };
}
