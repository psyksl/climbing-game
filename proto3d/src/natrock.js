// p3d-0.23.1 자연 바위 시험장(개발용 — 맵 그림은 GPT 몫): 사용자 2026-12-11 "벽이 저러면 너무 인위적이지 않아? 자연지형을 타고 올라가는 것"
//   p3d-0.23.2: 퇴적암 층리 + 절리로 짓는다. 층 묶음 둘 — 턱 많은 묶음(단단한 층 사이 얇은 무른 층이 깎여 들어가 단단한 층 윗면이 턱) · 덩어리 묶음(층마다 계단처럼 조금씩 물러남).
//   층마다 세로 절리(대부분 윗층으로 이어짐)로 덩어리를 자르고, 덩어리마다 큰 굴곡 위에 조금씩 다른 평면 → 이웃과 어긋난 만큼 계단 면.
//   손 턱은 다른 자연 지형과 같은 함수(terrain.js findLips)로 모양에서 찾는다 — 따로 새긴 홈이 없다. 같은 씨앗이면 같은 바위. 그림은 natrockmesh.js(같은 면을 잘게 · 그림만).
import * as THREE from 'three';
import { findLips } from './terrain.js';

// 치수(실험값): W 폭 · VMIN·VMAX 면을 따라 잰 길이(땅 0) · DIP 층리 기울기 · TH0~TH1 단단한 층 두께 · TS0~TS1 무른 층 두께 · PLEDGY 턱 많은 묶음 비율
//   OFFH·OFFS 턱 많은 묶음의 단단한 층 내밀기·무른 층 들어감 · OFFB 덩어리 묶음 층마다 물러남 · JCONT 절리가 윗층으로 이어질 확률 · JS0~JS1 새 절리 간격 · JMIN 절리 사이 최소
//   DS 경계 점 간격 · TV0·TVB 층 면이 위로 갈수록 나옴 · OFFJ·TUJ·TVJ 덩어리마다 내밀기·기울기 ± · BIG 큰 굴곡 · END 양 끝 물러남 · SKIRT 옆면 아래 끝
//   맞춘 까닭(줄마다 손 턱 빈틈을 잰 값): 게임에서 손 하나로 오르는 높이 0.6~0.8m → 2m 폭 줄 빈틈 0.8m 안. 씨앗 다섯 75줄 중 64줄이 0.8 넘는 빈틈 없음(옛 보로노이 조각 68)
export const NR = { W: 18, VMIN: -1, VMAX: 26, DIP: 12, TH0: 0.2, TH1: 0.5, TS0: 0.05, TS1: 0.22, PLEDGY: 0.45, OFFH: 0.05, OFFS: 0.06, OFFB: 0.08, JCONT: 0.85, JS0: 1.0, JS1: 3.5, JMIN: 1.4, DS: 0.3, TV0: 0.06, TVB: 0.03, OFFJ: 0.04, TUJ: 0.08, TVJ: 0.03, BIG: 0.5, END: 1.2, SKIRT: -1.5 };
// 면 기울기(땅에서 잰 각 · 면을 따라 v m에서): 슬랩 → 수직 → 조금 넘어옴 → 수직 → 둥근 꼭대기 → 평평한 위
const PHI = [[-1, 88], [0, 66], [3, 68], [5, 84], [9, 90], [12, 97], [15, 92], [18, 84], [19.5, 60], [20.5, 22], [21.5, 0], [26, 0]];

const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s); return (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * 2 - 1; };
const fbm = (x, y, s) => noise(x, y, s) * 0.6 + noise(x * 2.1, y * 2.1, s + 1) * 0.28 + noise(x * 4.3, y * 4.3, s + 2) * 0.12;
const lerpTab = (T, v) => { if (v <= T[0][0]) return T[0][1]; for (let k = 1; k < T.length; k++) if (v <= T[k][0]) { const [v0, a] = T[k - 1], [v1, b] = T[k]; return a + (b - a) * (v - v0) / (v1 - v0); } return T[T.length - 1][1]; };

export function natRock(seed = 1) {
  const { W, VMIN, VMAX } = NR, R = rng(seed);
  // 면 단면: 폭 u마다 v를 따라 기울기 φ(u, v)를 적분 → (y, z). 바깥 법선 = (0, cos φ, sin φ) · 땅 줄(v = 0)은 y = 0, z = 0
  const DU = 0.25, DV = 0.05, U0 = -W / 2 - 1, nu = Math.ceil((W + 2) / DU) + 1, nv = Math.round((VMAX - VMIN) / DV) + 1, i0 = Math.round(-VMIN / DV);
  const phiAt = (u, v) => { const w = v < 0 ? 0 : v < 17 ? 1 : v < 20 ? (20 - v) / 3 : 0; return (lerpTab(PHI, v) + 11 * Math.sin(0.33 * u + 0.4 + seed) * w) * Math.PI / 180; };
  const TY = new Float64Array(nu * nv), TZ = new Float64Array(nu * nv), TP = new Float64Array(nu * nv);
  for (let a = 0; a < nu; a++) { const u = U0 + a * DU, o = a * nv; for (let b = 0; b < nv; b++) TP[o + b] = phiAt(u, VMIN + b * DV);
    for (let b = i0 + 1; b < nv; b++) { const f = (TP[o + b] + TP[o + b - 1]) / 2; TY[o + b] = TY[o + b - 1] + Math.sin(f) * DV; TZ[o + b] = TZ[o + b - 1] - Math.cos(f) * DV; }
    for (let b = i0 - 1; b >= 0; b--) { const f = (TP[o + b] + TP[o + b + 1]) / 2; TY[o + b] = TY[o + b + 1] - Math.sin(f) * DV; TZ[o + b] = TZ[o + b + 1] + Math.cos(f) * DV; } }
  const prof = (u, v) => { const x = Math.max(0, Math.min(nu - 1.0001, (u - U0) / DU)), y = Math.max(0, Math.min(nv - 1.0001, (v - VMIN) / DV)), a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b;
    const g = A => { const o = a * nv + b; return (A[o] * (1 - fx) + A[o + nv] * fx) * (1 - fy) + (A[o + 1] * (1 - fx) + A[o + nv + 1] * fx) * fy; }; return [g(TY), g(TZ), g(TP)]; };
  const lift = (u, v, d) => { const [y, z, f] = prof(u, v); return [u, y + d * Math.cos(f), z + d * Math.sin(f)]; };
  // 거칠기: 벽은 1, 평평한 위는 0.3(걷는 곳)
  const rough = v => { const f = lerpTab(PHI, v); return f < 30 ? 0.3 : 1; };
  // 양 끝은 뒤로 휘어 들어감(END — 상자처럼 잘린 옆면이 덜 보이게)
  const endIn = u => { const t = Math.max(0, (Math.abs(u) - (W / 2 - 3)) / 3); return NR.END * t * t; };
  const big = (u, v) => NR.BIG * fbm(u * 0.2 + 3, v * 0.2 + 1, seed) + 0.15 * fbm(u * 0.55 + 7, v * 0.55 + 3, seed + 5) - endIn(u);

  // 층과 절리(p3d-0.23.2): 바위 면을 층리 경계(이어진 곡선 — 기울기 DIP · 모두 함께 굽이침 + 층마다 조금)로 띠를 나누고, 띠마다 세로 절리(조금 기움 · 반쯤은 윗층으로 이어짐)로 덩어리를 자른다.
  //   층은 한 덩어리로 나오거나 들어가고(층 묶음마다 굴곡 세기) 층 면은 위로 갈수록 조금 나옴(TV) → 층 경계 대부분이 위를 보는 턱(손 턱) · 절리 = 세로 계단(옆으로 당기는 자리 · 아직 안 씀).
  const X0 = -W / 2, X1 = W / 2, TD = Math.tan(NR.DIP * Math.PI / 180), fade = v => Math.max(0, Math.min(1, (v - 0.5) / 2, (20.5 - v) / 2));
  const common = u => 0.28 * fbm(u * 0.12 + 5, 3.3, seed + 20) + 0.06 * fbm(u * 0.5 + 1, 7.7, seed + 21);
  // 층 묶음: 턱 많은 묶음(단단한 층 사이마다 얇은 무른 층 — 무른 층이 깎여 들어가 단단한 층 윗면이 턱) · 덩어리 묶음(단단한 층만 — 층마다 조금씩 어긋남)
  const bedC = []; { let c = VMIN - TD * (W / 2 + 1) - 0.6; while (c < VMAX + TD * (W / 2 + 1) + 0.6) { const n = 2 + Math.floor(R() * 5), ledgy = R() < NR.PLEDGY, rel = 0.6 + R() * 0.7, tint = R();
    for (let k = 0; k < n; k++) { bedC.push({ c, rel, tint: tint + (R() - 0.5) * 0.2, hard: true, ledgy, step: (n - 1) / 2 - k }); c += NR.TH0 + R() * (NR.TH1 - NR.TH0);
      if (ledgy) { bedC.push({ c, rel, tint: tint + 0.15 + (R() - 0.5) * 0.1, hard: false, ledgy }); c += NR.TS0 + R() * (NR.TS1 - NR.TS0); } } } bedC.push({ c, rel: 1, tint: 0.5, hard: true }); }
  const NB = bedC.length - 1, own = (k, u) => 0.035 * fbm(u * 0.6 + k * 3.7, k * 1.3, seed + 22);
  const B = (k, u) => { const v0 = bedC[k].c + TD * u; return v0 + fade(v0) * (common(u) + own(k, u)); };
  // 절리: 층 k의 덩어리 경계 [아래 발 u, 위 머리 u] (첫·끝 = 면 끝) — 반쯤은 아래층 절리의 머리에서 이어 올라감
  const joints = []; for (let k = 0; k < NB; k++) { const t = bedC[k + 1].c - bedC[k].c, js = [];
    if (k > 0) for (const [, ut, sl] of joints[k - 1].slice(1, -1)) if (R() < NR.JCONT) js.push([ut, ut + sl * t, sl]);
    let u = X0 + R() * NR.JS1; while (u < X1 - 0.3) { if (!js.some(j => Math.abs(j[0] - u) < NR.JMIN)) { const sl = (R() - 0.5) * 0.4; js.push([u, u + sl * t, sl]); } u += NR.JS0 + R() * (NR.JS1 - NR.JS0); }
    js.sort((a, b2) => a[0] - b2[0]); const ok = []; for (const j of js) { const l = ok[ok.length - 1]; if (j[0] < X0 + 0.25 || j[0] > X1 - 0.25 || j[1] < X0 + 0.25 || j[1] > X1 - 0.25) continue; if (l && (j[0] - l[0] < 0.2 || j[1] - l[1] < 0.2)) continue; ok.push(j); }
    joints.push([[X0, X0, 0], ...ok, [X1, X1, 0]]); }
  // 칸(층 k · 덩어리 m) 번호 · 경계 위의 점들(0.3m 간격 + 위아래 절리 끝)
  const cid = [], cellBed = []; let nc = 0; for (let k = 0; k < NB; k++) { cid.push(joints[k].slice(0, -1).map(() => (cellBed.push(k), nc++))); }
  const blockAt = (k, u, top) => { const J = joints[k]; for (let m = 0; m < J.length - 1; m++) if (u < J[m + 1][top ? 1 : 0]) return cid[k][m]; return cid[k][J.length - 2]; };
  const bpts = []; for (let k = 0; k <= NB; k++) { const us = new Set(); for (let u = X0; u < X1 - 1e-6; u += NR.DS) us.add(u); us.add(X1);
    if (k > 0) for (const j of joints[k - 1]) us.add(j[1]); if (k < NB) for (const j of joints[k]) us.add(j[0]); bpts.push([...us].sort((a, b2) => a - b2)); }
  // 경계 k(층 k-1 위 · 층 k 아래)에서 u0 → u1 구간의 점들(끝 포함) · 변마다 맞은편 칸(없으면 -4 아래 끝 · -5 위 끝)
  const run = (k, u0, u1, other) => { const P = bpts[k], out = [], up = u1 > u0, lo = Math.min(u0, u1), hi = Math.max(u0, u1); const in_ = P.filter(u => u > lo + 1e-5 && u < hi - 1e-5); const seq = [lo, ...in_, hi]; if (!up) seq.reverse();
    for (let a2 = 0; a2 < seq.length - 1; a2++) { const um = (seq[a2] + seq[a2 + 1]) / 2; out.push({ u: seq[a2], v: B(k, seq[a2]), t: other(um) }); } return out; };
  let cells = []; for (let k = 0; k < NB; k++) { const J = joints[k]; for (let m = 0; m < J.length - 1; m++) { const L = J[m], Rj = J[m + 1];
    const poly = [...run(k, L[0], Rj[0], um => k > 0 ? blockAt(k - 1, um, true) : -4).map(q => ({ ...q, s: 'b' })), { u: Rj[0], v: B(k, Rj[0]), t: m + 1 < J.length - 1 ? cid[k][m + 1] : -3, s: 'b' },
      ...run(k + 1, Rj[1], L[1], um => k + 1 < NB ? blockAt(k + 1, um, false) : -5).map(q => ({ ...q, s: 't' })), { u: L[1], v: B(k + 1, L[1]), t: m > 0 ? cid[k][m - 1] : -2, s: 't' }];
    // 꼭짓점 두 번(절리 끝 = 경계 구간 끝)을 하나로 · 오른쪽 절리 변은 바닥 경계 마지막 점에서 시작
    const clean = []; for (const q of poly) { const l = clean[clean.length - 1]; if (l && Math.abs(l.u - q.u) < 1e-7 && Math.abs(l.v - q.v) < 1e-7) { l.t = q.t; continue; } clean.push(q); }
    if (clean.length > 1 && Math.abs(clean[0].u - clean[clean.length - 1].u) < 1e-7 && Math.abs(clean[0].v - clean[clean.length - 1].v) < 1e-7) clean.pop();
    cells.push(clean); } }
  // 면 위아래 끝(v = VMIN · VMAX)에서 자름(끝 줄 근처는 경계가 곧아 한 번만 지남)
  const clip = (poly, keep, tag) => { const out = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], Bq = poly[(k + 1) % poly.length], sa = keep(A), sb = keep(Bq), cut = () => { const t = sa / (sa - sb); return { u: A.u + (Bq.u - A.u) * t, v: A.v + (Bq.v - A.v) * t }; };
    if (sa <= 0) { out.push(A); if (sb > 0) out.push({ ...cut(), t: tag }); } else if (sb <= 0) out.push({ ...cut(), t: A.t }); } return out.length >= 3 ? out : []; };
  // 면 끝을 지나는 칸만 자름(그 칸은 띠 짜임 대신 귀 자르기 — 땅 밑·꼭대기 평지 뒤)
  cells = cells.map(p => { if (p.every(q => q.v >= VMIN && q.v <= VMAX)) return p; const c2 = clip(clip(p, q => VMIN - q.v, -4), q => q.v - VMAX, -5); c2.clipped = true; return c2; });
  // 평면: 큰 굴곡(덩어리 가운데 값·기울기) + 층(묶음 굴곡 세기 · 내밀기 · 위로 나옴) + 덩어리(내밀기·기울기)
  const bedP = bedC.map(b => ({ off: (b.ledgy ? b.hard ? NR.OFFH * (0.5 + R()) : -NR.OFFS * (0.5 + R()) : (b.step || 0) * NR.OFFB * (0.6 + 0.8 * R())) * b.rel, tv: NR.TV0 * b.rel + (R() - 0.5) * 2 * NR.TVB }));
  const plane = cells.map((poly, i) => { if (!poly.length) return null; const k = cellBed[i], u = poly.reduce((s2, q) => s2 + q.u, 0) / poly.length, v = poly.reduce((s2, q) => s2 + q.v, 0) / poly.length, e = 0.05, r = rough(v), rel = bedC[k].rel;
    return { u, v, b0: big(u, v) + (bedP[k].off + (R() - 0.5) * 2 * NR.OFFJ * rel) * r, gu: (big(u + e, v) - big(u - e, v)) / (2 * e) + (R() - 0.5) * 2 * NR.TUJ * r, gv: (big(u, v + e) - big(u, v - e)) / (2 * e) + (bedP[k].tv + (R() - 0.5) * 2 * NR.TVJ) * r }; });
  const dAt = (i, u, v) => { const p = plane[i]; return p.b0 + p.gu * (u - p.u) + p.gv * (v - p.v); };
  const par = cellBed, seeds = cells.map(p => p.length ? [p[0].u, p[0].v] : [0, -99]), ns = cells.length;
  // 이웃과의 어긋남(Δ = 내 d − 이웃 d)이 변 위에서 부호를 바꾸면 그 점을 꼭짓점으로 넣음(계단 면이 꼬이지 않게)
  cells.forEach((poly, i) => { const out = []; poly.forEach((q, k) => { out.push(q); const r = poly[(k + 1) % poly.length]; if (q.t < 0) return;
    const da = dAt(i, q.u, q.v) - dAt(q.t, q.u, q.v), db = dAt(i, r.u, r.v) - dAt(q.t, r.u, r.v); if (da * db < 0) { const s2 = da / (da - db); out.push({ u: q.u + (r.u - q.u) * s2, v: q.v + (r.v - q.v) * s2, t: q.t, s: q.s === r.s ? q.s : q.s === 'b' ? 'jr' : 'jl' }); } }); out.clipped = poly.clipped; cells[i] = out; });

  // 삼각형: 칸 면(가운데에서 부채꼴) · 계단 면(i < 이웃) · 옆면(왼·오른·위 끝에서 땅 아래까지 곧게)
  const V = [], key = new Map(), T = [], triCell = [], triKind = [], vid = p => { const k = p.map(x => Math.round(x * 1e4)).join(','); if (!key.has(k)) { key.set(k, V.length); V.push(p.map(x => Math.round(x * 1e4) / 1e4)); } return key.get(k); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const tri = (a, b, c, want, cell, kind) => { const ia = vid(a), ib = vid(b), ic = vid(c); if (ia === ib || ib === ic || ia === ic) return; const n = cross(sub(V[ib], V[ia]), sub(V[ic], V[ia]));
    if (dot(n, n) < 1e-14) return; if (dot(n, want) < 0) T.push([ia, ic, ib]); else T.push([ia, ib, ic]); triCell.push(cell); triKind.push(kind); };
  const nrm = (u, v) => { const f = prof(u, v)[2]; return [0, Math.cos(f), Math.sin(f)]; }, tan = (u, v) => { const f = prof(u, v)[2]; return [0, Math.sin(f), -Math.cos(f)]; };
  cells.forEach((poly, i) => { if (poly.length < 3) return; const d = (u, v) => dAt(i, u, v), cu = poly.reduce((s, q) => s + q.u, 0) / poly.length, cv = poly.reduce((s, q) => s + q.v, 0) / poly.length, want = nrm(cu, cv);
    // 칸 면: (u, v) 다각형을 귀 자르기로(층 띠는 길고 굽어 부채꼴이 접힘)
    const P3 = q => lift(q.u, q.v, d(q.u, q.v));
    if (poly.clipped) for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(poly.map(q => new THREE.Vector2(q.u, q.v)), [])) tri(P3(poly[a]), P3(poly[b]), P3(poly[c]), want, i, 0);
    else { // 띠 짜임: 아랫줄·윗줄(왼 → 오른)을 짧은 대각선으로 이음 · 절리 변 위에 끼운 점은 그 변을 품은 삼각형을 부채꼴로 나눔
      const bot = poly.filter(q => q.s === 'b'), top = poly.filter(q => q.s === 't').reverse(), jr = poly.filter(q => q.s === 'jr'), jl = poly.filter(q => q.s === 'jl').reverse(), D = (a, b) => Math.hypot(a.u - b.u, a.v - b.v), F = [];
      let a = 0, b = 0; while (a < bot.length - 1 || b < top.length - 1) { if (a < bot.length - 1 && (b === top.length - 1 || D(bot[a + 1], top[b]) < D(bot[a], top[b + 1]))) { F.push([bot[a], bot[a + 1], top[b]]); a++; } else { F.push([bot[a], top[b + 1], top[b]]); b++; } }
      const fan = (T0, e0, e1, mids) => { const w = T0.find(q => q !== e0 && q !== e1), ch = [e0, ...mids, e1]; return ch.slice(1).map((q, k) => [w, ch[k], q]); };
      if (jl.length && F.length) { const T0 = F.shift(); F.unshift(...fan(T0, bot[0], top[0], jl)); }
      if (jr.length && F.length) { const T0 = F.pop(); F.push(...fan(T0, bot[bot.length - 1], top[top.length - 1], jr)); }
      for (const [x, y, z] of F) tri(P3(x), P3(y), P3(z), want, i, 0); }
    poly.forEach((q, k) => { const r = poly[(k + 1) % poly.length];
      if (q.t >= 0 && q.t > i) { const j = q.t, mu = (q.u + r.u) / 2, mv = (q.v + r.v) / 2, delta = d(mu, mv) - dAt(j, mu, mv), du = r.u - q.u, dv = r.v - q.v;
        // 칸 i 바깥(변 오른쪽) 방향을 3D로 · 더 들어간 칸 쪽이 계단 면의 바깥
        const t3 = tan(mu, mv), o = [dv * 1, 0, 0].map((x, a) => x + (-du) * t3[a]), want2 = o.map(x => x * Math.sign(delta || 1));
        const Pi = [lift(q.u, q.v, d(q.u, q.v)), lift(r.u, r.v, d(r.u, r.v))], Pj = [lift(q.u, q.v, dAt(j, q.u, q.v)), lift(r.u, r.v, dAt(j, r.u, r.v))];
        tri(Pi[0], Pi[1], Pj[1], want2, i, 1); tri(Pi[0], Pj[1], Pj[0], want2, i, 1);
        for (const [e, P] of [[q, 0], [r, 1]]) if (Math.abs(Math.abs(e.u) - W / 2) < 1e-6) { const A = Pi[P], B = Pj[P], A2 = [A[0], NR.SKIRT, A[2]], B2 = [B[0], NR.SKIRT, B[2]], w = [Math.sign(e.u), 0, 0]; tri(A, B, B2, w, i, 2); tri(A, B2, A2, w, i, 2); } }
      if (q.t === -2 || q.t === -3 || q.t === -5) { const A = lift(q.u, q.v, d(q.u, q.v)), B = lift(r.u, r.v, d(r.u, r.v)), A2 = [A[0], NR.SKIRT, A[2]], B2 = [B[0], NR.SKIRT, B[2]], w = q.t === -5 ? tan(q.u, q.v) : [q.t === -2 ? -1 : 1, 0, 0];
        if (A[1] > NR.SKIRT || B[1] > NR.SKIRT) { tri(A, B, B2, w, i, 2); tri(A, B2, A2, w, i, 2); } } }); });

  const verts = V.flat(), tris = T.flat(), { holds: lips } = findLips(verts, tris);
  // 땅 밑·땅 바로 위(15cm 아래) 턱은 뺌
  const holds = lips.filter(h => Math.min(h.a[1], h.b[1]) > 0.15).map(h => ({ a: h.a, b: h.b, n: h.n, depth: h.depth, part: '바위' }));
  // 도착점: 면 위 (0, 23.5)를 품은 칸
  const inPoly = (P, u, v) => { let w = false; for (let k = 0, l = P.length - 1; k < P.length; l = k++) if ((P[k].v > v) !== (P[l].v > v) && u < (P[l].u - P[k].u) * (v - P[k].v) / (P[l].v - P[k].v) + P[k].u) w = !w; return w; };
  const gv = 23.5, gc = Math.max(0, cells.findIndex(P => P.length >= 3 && inPoly(P, 0, gv))), goal = lift(0, gv, dAt(gc, 0, gv));
  // 그림용 면(natrockmesh.js): 면 위 (u, v)의 덩어리와 그 평면 — 물리 면과 같은 경계(점 사이 곧은 선)·같은 평면
  const bpv = bpts.map((P, k) => P.map(u => B(k, u)));
  const bound = (k, u) => { const P = bpts[k], Q = bpv[k]; let lo = 0, hi = P.length - 1; if (u <= P[0]) return Q[0]; if (u >= P[hi]) return Q[hi]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m] <= u) lo = m; else hi = m; } return Q[lo] + (Q[hi] - Q[lo]) * (u - P[lo]) / (P[hi] - P[lo]); };
  const cellOf = (k, u, v) => { const J = joints[k]; for (let m = 1; m < J.length - 1; m++) { const ua = J[m][0], va = bound(k, ua), ub = J[m][1], vb = bound(k + 1, ub), t = Math.max(0, Math.min(1, (v - va) / (vb - va || 1e-9))); if (u < ua + (ub - ua) * t) return cid[k][m - 1]; } return cid[k][J.length - 2]; };
  const dSurf = (i, u, v) => plane[i] ? dAt(i, u, v) : big(u, v);
  const surf = { W, VMIN, VMAX, NB, bound, cellOf, d: dSurf, lift, bedOfCell: cellBed, soft: bedC.map(b => !b.hard) };
  return { id: 'natrock', revision: seed, title: '바위 시험장', subtitle: '절리 · 턱 · 슬랩', height: +goal[1].toFixed(2), unit: 'meter', coordinate_system: 'game Y-up', source: `natrock seed ${seed}`,
    parts: ['바위', '계단', '옆면'], verts, tris, triPart: triKind, triCell: triCell.map(c => par[c]), triBlock: triCell, bedTint: bedC.map(b => b.tint), bedSoft: bedC.map(b => !b.hard), holds, route: [], spawn: [0, 0, 5], goal: goal.map(x => +x.toFixed(3)), zones: [], cells: ns, openBottom: true, floorGround: true, surf }; }

