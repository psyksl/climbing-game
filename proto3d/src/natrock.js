// p3d-0.23.1 자연 바위 시험장(개발용 — 맵 그림은 GPT 몫): 사용자 2026-12-11 "벽이 저러면 너무 인위적이지 않아? 자연지형을 타고 올라가는 것"
//   바위 면을 절리로 나눈 조각(가로로 긴 보로노이 칸)으로 짓는다. 칸마다 큰 굴곡 위에 조금씩 다른 평면(내밀기·기울기) → 이웃 칸과 어긋난 만큼 계단 면.
//   아래 칸이 더 나온 계단 = 윗면이 위를 보는 턱(바깥 모서리가 손 턱 — 크기·방향·간격 제각각) · 위 칸이 더 나온 계단 = 처마(언더클링 자리 · 아직 안 씀).
//   손 턱은 다른 자연 지형과 같은 함수(terrain.js findLips)로 모양에서 찾는다 — 따로 새긴 홈이 없다. 같은 씨앗이면 같은 바위.
import * as THREE from 'three';
import { findLips } from './terrain.js';

// 치수(실험값): W 폭 · VMIN·VMAX 면을 따라 잰 길이(땅 0) · DIP 층리 기울기(칸을 이 방향으로 길게) · K 칸 길이/두께 비
//   S1 큰 덩어리 씨앗 간격 · S2 깨진 구역의 작은 조각 간격 · BROKEN 깨진 덩어리 비율(바탕) · OFF·TILT 내밀기·기울기 ±(1 큰 덩어리 · 2 작은 조각 — 위로 갈수록 나옴 TILT0)
//   BIG 큰 굴곡 · SKIRT 옆면 아래 끝
//   맞춘 까닭(test 없이 줄마다 손 턱 빈틈을 잰 값): 게임에서 손 하나로 오르는 높이 0.6~0.8m(몸이 손보다 못 올라감) → 2m 폭 줄 빈틈 0.8m 안 — K 1.7 → 2.6(층처럼 길게) · S1 2.6 → 2.2 · BROKEN 0.5 → 0.8 · 작은 조각 내밀기·기울기 키움. 씨앗 다섯 75줄 중 68줄이 0.8 넘는 빈틈 없음
export const NR = { W: 18, VMIN: -1, VMAX: 26, DIP: 12, K: 2.6, S1: 2.2, S2: 0.62, BROKEN: 0.8, OFF1: 0.09, TILT1: 0.08, TILT01: 0.04, OFF2: 0.05, TILT2: 0.1, TILT02: 0.1, BIG: 0.5, SKIRT: -1.5 };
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
  const big = (u, v) => NR.BIG * fbm(u * 0.2 + 3, v * 0.2 + 1, seed) + 0.15 * fbm(u * 0.55 + 7, v * 0.55 + 3, seed + 5);

  // 씨앗(층리 방향으로 돌려 늘인 공간 X·Y): 큰 덩어리(S1) · 깨진 덩어리 안에는 작은 조각(S2) — 칸의 평면은 큰 덩어리 평면 위에 작은 조각의 어긋남
  const th = NR.DIP * Math.PI / 180, ct = Math.cos(th), st = Math.sin(th), K = NR.K, fw = (u, v) => [u * ct + v * st, (-u * st + v * ct) * K], bw = (X, Y) => { const y = Y / K; return [X * ct - y * st, X * st + y * ct]; };
  const X0 = -W / 2, X1 = W / 2, rect = [[X0, VMIN, -4], [X1, VMIN, -3], [X1, VMAX, -5], [X0, VMAX, -2]].map(([u, v, t]) => ({ p: fw(u, v), t }));
  const S = NR.S1, S2 = NR.S2, bx = rect.map(q => q.p[0]), by = rect.map(q => q.p[1]), BX0 = Math.min(...bx) - S, BX1 = Math.max(...bx) + S, BY0 = Math.min(...by) - S, BY1 = Math.max(...by) + S;
  const inRect = (u, v) => u > X0 - 1 && u < X1 + 1 && v > VMIN - 1 && v < VMAX + 1, seeds = [], par = [];
  for (let Y = BY0; Y < BY1; Y += S) for (let X = BX0; X < BX1; X += S) { const px = X + (R() - 0.5) * S * 0.8, py = Y + (R() - 0.5) * S * 0.8, [u, v] = bw(px, py); if (!inRect(u, v)) continue;
    const pi = seeds.length; seeds.push([px, py]); par.push(pi); const wall = v > -1.5 && v < 19.2, broken = R() < Math.min(0.95, Math.max(0, NR.BROKEN + 0.6 * fbm(u * 0.15 + 2, v * 0.15 + 9, seed + 4))) * (wall ? 1 : 0.4);
    if (broken) for (let b = -S / 2 + S2 / 2; b < S / 2; b += S2) for (let a = -S / 2 + S2 / 2; a < S / 2; a += S2) { if (Math.abs(a) < S2 * 0.6 && Math.abs(b) < S2 * 0.6) continue;
      const qx = px + a + (R() - 0.5) * S2 * 0.9, qy = py + b + (R() - 0.5) * S2 * 0.9; seeds.push([qx, qy]); par.push(pi); } }
  const ns = seeds.length, HG = 1.0, hg = new Map(), hk = (i, j) => i * 8192 + j; seeds.forEach(([x, y], i) => { const k = hk(Math.floor((x - BX0) / HG), Math.floor((y - BY0) / HG)); if (!hg.has(k)) hg.set(k, []); hg.get(k).push(i); });
  // 평면: d(u, v) = 큰 굴곡(큰 덩어리 가운데에서의 값과 기울기) + 큰 덩어리 내밀기·기울기 + 작은 조각 내밀기·기울기(작은 조각은 제 가운데에서)
  const big1 = seeds.map((sd, i) => { if (par[i] !== i) return null; const [u, v] = bw(...sd), e = 0.05, r = rough(v), b0 = big(u, v), gu = (big(u + e, v) - big(u - e, v)) / (2 * e), gv = (big(u, v + e) - big(u, v - e)) / (2 * e);
    return { u, v, b0: b0 + (R() - 0.5) * 2 * NR.OFF1 * r, gu: gu + (R() - 0.5) * 2 * NR.TILT1 * r, gv: gv + (NR.TILT01 + (R() - 0.5) * 2 * NR.TILT1) * r }; });
  const plane = seeds.map((sd, i) => { const P = big1[par[i]]; if (par[i] === i) return { P, u: P.u, v: P.v, off: 0, tu: 0, tv: 0 }; const [u, v] = bw(...sd), r = rough(v);
    return { P, u, v, off: (R() - 0.5) * 2 * NR.OFF2 * r, tu: (R() - 0.5) * 2 * NR.TILT2 * r, tv: (NR.TILT02 + (R() - 0.5) * 2 * NR.TILT2) * r }; });
  const dAt = (i, u, v) => { const p = plane[i], P = p.P; return P.b0 + P.gu * (u - P.u) + P.gv * (v - P.v) + p.off + p.tu * (u - p.u) + p.tv * (v - p.v); };
  // 칸 다각형(늘인 공간에서 반평면 자르기 · 처음은 돌린 직사각형) · 꼭짓점마다 그 점에서 시작하는 변의 이웃(-2 왼 · -3 오른 · -4 아래 · -5 위 끝)
  const cells = seeds.map(([sx, sy], i) => { let poly = rect.map(q => ({ p: q.p.slice(), t: q.t }));
    const ci = Math.floor((sx - BX0) / HG), cj = Math.floor((sy - BY0) / HG), cand = [];
    for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) for (const j of hg.get(hk(ci + a, cj + b)) || []) if (j !== i) cand.push([j, Math.hypot(seeds[j][0] - sx, seeds[j][1] - sy)]);
    cand.sort((a, b) => a[1] - b[1]);
    for (const [j, dist] of cand) { if (poly.length < 3) break; let rmax = 0; for (const q of poly) rmax = Math.max(rmax, Math.hypot(q.p[0] - sx, q.p[1] - sy)); if (dist > 2 * rmax + 1e-9) break;
      const nx = seeds[j][0] - sx, ny = seeds[j][1] - sy, mx = (seeds[j][0] + sx) / 2, my = (seeds[j][1] + sy) / 2, side = q => (q[0] - mx) * nx + (q[1] - my) * ny, out = [];
      for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], sa = side(A.p), sb = side(B.p), inA = sa <= 0, inB = sb <= 0, cut = () => { const t = sa / (sa - sb); return [A.p[0] + (B.p[0] - A.p[0]) * t, A.p[1] + (B.p[1] - A.p[1]) * t]; };
        if (inA) { out.push(A); if (!inB) out.push({ p: cut(), t: j }); } else if (inB) out.push({ p: cut(), t: A.t }); }
      poly = out.filter((q, k) => { const r = out[(k + 1) % out.length]; return out.length < 3 || Math.hypot(q.p[0] - r.p[0], q.p[1] - r.p[1]) > 1e-9; }); }
    // 늘인 공간 → (u, v)
    return poly.length < 3 ? [] : poly.map(q => { const [u, v] = bw(q.p[0], q.p[1]); return { u, v, t: q.t }; }); });
  // 이웃과의 어긋남(Δ = 내 d − 이웃 d)이 변 위에서 부호를 바꾸면 그 점을 꼭짓점으로 넣음(계단 면이 꼬이지 않게)
  cells.forEach((poly, i) => { const out = []; poly.forEach((q, k) => { out.push(q); const r = poly[(k + 1) % poly.length]; if (q.t < 0) return;
    const da = dAt(i, q.u, q.v) - dAt(q.t, q.u, q.v), db = dAt(i, r.u, r.v) - dAt(q.t, r.u, r.v); if (da * db < 0) { const s = da / (da - db); out.push({ u: q.u + (r.u - q.u) * s, v: q.v + (r.v - q.v) * s, t: q.t }); } }); cells[i] = out; });

  // 삼각형: 칸 면(가운데에서 부채꼴) · 계단 면(i < 이웃) · 옆면(왼·오른·위 끝에서 땅 아래까지 곧게)
  const V = [], key = new Map(), T = [], triCell = [], triKind = [], vid = p => { const k = p.map(x => Math.round(x * 1e4)).join(','); if (!key.has(k)) { key.set(k, V.length); V.push(p.map(x => Math.round(x * 1e4) / 1e4)); } return key.get(k); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const tri = (a, b, c, want, cell, kind) => { const ia = vid(a), ib = vid(b), ic = vid(c); if (ia === ib || ib === ic || ia === ic) return; const n = cross(sub(V[ib], V[ia]), sub(V[ic], V[ia]));
    if (dot(n, n) < 1e-14) return; if (dot(n, want) < 0) T.push([ia, ic, ib]); else T.push([ia, ib, ic]); triCell.push(cell); triKind.push(kind); };
  const nrm = (u, v) => { const f = prof(u, v)[2]; return [0, Math.cos(f), Math.sin(f)]; }, tan = (u, v) => { const f = prof(u, v)[2]; return [0, Math.sin(f), -Math.cos(f)]; };
  cells.forEach((poly, i) => { const d = (u, v) => dAt(i, u, v), cu = poly.reduce((s, q) => s + q.u, 0) / poly.length, cv = poly.reduce((s, q) => s + q.v, 0) / poly.length, C = lift(cu, cv, d(cu, cv)), want = nrm(cu, cv);
    poly.forEach((q, k) => { const r = poly[(k + 1) % poly.length]; tri(C, lift(q.u, q.v, d(q.u, q.v)), lift(r.u, r.v, d(r.u, r.v)), want, i, 0);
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
  const gv = 23.5, goal = lift(0, gv, dAt(nearest(seeds, ...fw(0, gv)), 0, gv));
  return { id: 'natrock', revision: seed, title: '바위 시험장', subtitle: '절리 · 턱 · 슬랩', height: +goal[1].toFixed(2), unit: 'meter', coordinate_system: 'game Y-up', source: `natrock seed ${seed}`,
    parts: ['바위', '계단', '옆면'], verts, tris, triPart: triKind, triCell: triCell.map(c => par[c]), holds, route: [], spawn: [0, 0, 5], goal: goal.map(x => +x.toFixed(3)), zones: [], cells: ns, openBottom: true, floorGround: true }; }
const nearest = (S, x, y) => { let b = 0, bd = Infinity; S.forEach((s, i) => { const d = (s[0] - x) ** 2 + (s[1] - y) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };

// 그림: 같은 삼각형(물리와 같은 면) · 칸마다 색을 조금씩 · 계단 면은 조금 어둡게 · 평평하게 칠함
export function natRockMesh(J) { const n = J.tris.length / 3, pos = new Float32Array(n * 9), col = new Float32Array(n * 9), c = new THREE.Color();
  // 색: 큰 덩어리마다 아주 조금 · 자리 얼룩(낮은 주파수) · 세로 물자국 · 계단 면은 조금 어둡게(그늘) · 옆면은 더 어둡게
  for (let t = 0; t < n; t++) { const k = J.triPart[t], i0 = J.tris[3 * t], x = J.verts[3 * i0], y = J.verts[3 * i0 + 1], z = J.verts[3 * i0 + 2], h = hash(J.triCell[t], 7, 3);
    const blot = fbm(x * 0.35 + 1, y * 0.35 + z * 0.2, 41), streak = Math.max(0, fbm(x * 1.7 + 5, y * 0.08, 43)), lichen = Math.max(0, fbm(x * 0.6 + 9, y * 0.6 - z * 0.3, 47) - 0.25);
    const base = 0.66 + (h - 0.5) * 0.05 + blot * 0.06 - streak * 0.16; c.setRGB(base * (1.0 - lichen * 0.1), base * (0.975 + lichen * 0.05), base * (0.93 - lichen * 0.12));
    if (k === 1) c.multiplyScalar(0.88); if (k === 2) c.multiplyScalar(0.72);
    for (let a = 0; a < 3; a++) { const v = J.tris[3 * t + a]; for (let q = 0; q < 3; q++) pos[9 * t + 3 * a + q] = J.verts[3 * v + q]; col[9 * t + 3 * a] = c.r; col[9 * t + 3 * a + 1] = c.g; col[9 * t + 3 * a + 2] = c.b; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true })); m.castShadow = true; m.receiveShadow = true; m.name = '바위 시험장';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#8a7f6c', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.name = '땅';
  const grp = new THREE.Group(); grp.add(m, ground); return grp; }
