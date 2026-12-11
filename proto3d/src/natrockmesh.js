// p3d-0.23.2 바위 시험장 그림(그림만 — 물리는 natrock.js의 같은 면 그대로): 사용자 2026-12-11 "플러그인을 쓰지 않고 수식으로 디테일을 살릴 수 있냐"
//   그림 파일·플러그인 없이 수식만: ① 층을 따라 짠 격자(약 7×9cm · 경계 바로 위아래에 줄 — 턱 모서리 = 물리 면 자리) ② 더 나온 모서리를 2.5cm 안에서 둥글게
//   ③ 잔 굴곡(±1.2cm · 턱 곁 8cm 안은 ±0.4cm) ④ 빛 가림·굽은 정도(4cm 고른 격자에서) ⑤ 층 묶음 색 · 무른 층 잿빛 · 물자국 · 절리 금
//   ⑥ 화면 조각마다 잔 결(알갱이 · 엽리 · 실금 · 지의류 · 흙먼지 · 이끼 — 먼 곳은 줄임) ⑦ 빛·하늘·땅·잔돌·먼 산(natRockLight · natRockMesh)
//   그림 면과 물리 면의 차이: 모서리 둥글림 2.5cm 안 + 잔 굴곡. 옆면은 물리 삼각형 그대로. 알려진 문제에 적음
import * as THREE from 'three';

// ── 잡음(3D 값 잡음 · 같은 자리면 같은 값) ──
const h3 = (i, j, k, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683) + Math.imul(s, 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vn3 = (x, y, z, s) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const a = h3(i, j, k, s), b = h3(i + 1, j, k, s), c = h3(i, j + 1, k, s), d = h3(i + 1, j + 1, k, s), e = h3(i, j, k + 1, s), f = h3(i + 1, j, k + 1, s), g = h3(i, j + 1, k + 1, s), h = h3(i + 1, j + 1, k + 1, s);
  const l0 = a + (b - a) * ux, l1 = c + (d - c) * ux, l2 = e + (f - e) * ux, l3 = g + (h - g) * ux, m0 = l0 + (l1 - l0) * uy, m1 = l2 + (l3 - l2) * uy; return (m0 + (m1 - m0) * uz) * 2 - 1; };
const fbm3 = (x, y, z, s, o = 3) => { let a = 0.5, t = 0, n = 0; for (let k = 0; k < o; k++) { t += a * vn3(x, y, z, s + k); n += a; x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; } return t / n; };

// 낮은 주파수 무늬(꼭짓점마다 — 조각마다 계산을 줄임 · 셰이더 잡음과 같은 눈금: gf = 셰이더 fbmL 크기)
//   [층리 좌표 · 실금 자리 · 물자국 · 지의류 · 주황 점 · 흙먼지 결 · 이끼 자리 · 중간 얼룩]
const gf = (x, y, z, s, o) => 0.46 * fbm3(x, y, z, s, o), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function marks(x, y, z) { const lc = gf(x * 1.6 + 20, y * 1.6 + 20, z * 1.6 + 20, 81, 3);
  return [y - x * 0.2126 + 0.25 * gf(x * 0.3, 0, z * 0.3, 71, 2), ss(0.08, 0.16, gf(x * 0.4 + 31, y * 0.4 + 31, z * 0.4 + 31, 73, 2)),
    ss(0.12, 0.3, gf(x * 1.1, y * 0.07 + 1.4 * vn3(x * 0.7, y * 0.7, z * 0.7, 75) * 0.5, z * 1.1, 77, 3)) * ss(0.05, 0.25, gf(x * 0.25 + 5, y * 0.05 + 5, z * 0.25 + 5, 79, 2)),
    lc, ss(0.2, 0.26, gf(x * 5 + 9, y * 5 + 9, z * 5 + 9, 83, 2)) * ss(0.08, 0.14, lc), 0.5 + gf(x * 6, y * 6, z * 6, 85, 2), ss(0.1, 0.25, gf(x * 2 + 40, y * 2 + 40, z * 2 + 40, 87, 2)), gf(x * 3, y * 3, z * 3, 89, 2)]; }
const putMarks = (A, B, q, x, y, z) => { const m = marks(x, y, z); A[4 * q + 2] = m[0]; A[4 * q + 3] = m[1]; B[4 * q] = m[2]; B[4 * q + 1] = m[3]; B[4 * q + 2] = m[4]; B[4 * q + 3] = m[5]; return m; };

// 층 색(sRGB): 담황색 사암 · 회색 · 옅은 녹 빛 · 밝은 크림 — 층 묶음 tint(0~1)로 섞음 · 무른 층(깎여 들어간 얇은 층)은 어둡고 잿빛
const PAL = [[0.70, 0.66, 0.59], [0.62, 0.61, 0.58], [0.71, 0.63, 0.54], [0.78, 0.74, 0.67], [0.58, 0.55, 0.51]];
const palAt = t => { const x = ((t % 1) + 1) % 1 * PAL.length, i = Math.floor(x), f = x - i, a = PAL[i], b = PAL[(i + 1) % PAL.length], s = f * f * (3 - 2 * f); return [0, 1, 2].map(q => a[q] + (b[q] - a[q]) * s); };

// ── 그림 면: 층을 따라 짠 격자(층마다 같은 줄 수 — 경계 바로 위·아래에 줄을 둬 턱 모서리가 물리 면과 같은 자리) ──
//   열 DU 간격 · 층 안 줄은 DV 간격 · 경계에서 [R0, 1.2cm, RHO] 줄 — 더 나온 쪽 모서리는 RHO 안에서 둥글게 깎음(나온 만큼의 반 · 최대 RHO×0.9)
//   절리(같은 줄 안에서 덩어리가 바뀜)는 옆으로 한 번 고르게 · 잔 굴곡 ±AMP(경계 EDGE 안은 AMPE) · 빛 가림·굽은 정도는 고른 격자(4cm)에서 높이 차로
export const NRM = { DU: 0.07, DV: 0.09, R0: 0.004, RHO: 0.025, AMP: 0.012, AMPE: 0.004, EDGE: 0.08, AOV: 0.04 };
export function natRockGeometry(J) { const S = J.surf, W = S.W, { DU, DV, R0, RHO } = NRM, nu = Math.round(W / DU) + 1, us = Array.from({ length: nu }, (_, i) => -W / 2 + W * i / (nu - 1));
  const EG = [R0, 0.012, RHO], rows = [];
  for (let k = 0; k < S.NB; k++) { let tmax = 0, lo = Infinity, hi = -Infinity; for (const u of us) { const b0 = S.bound(k, u), b1 = S.bound(k + 1, u); tmax = Math.max(tmax, b1 - b0); lo = Math.min(lo, b0); hi = Math.max(hi, b1); }
    if (hi < S.VMIN || lo > S.VMAX) continue; const n = Math.max(0, Math.ceil((tmax - 2 * RHO) / DV) - 1);
    for (const o of EG) rows.push({ k, b: o }); for (let j = 1; j <= n; j++) rows.push({ k, s: j / (n + 1) }); for (const o of [...EG].reverse()) rows.push({ k, t: o }); }
  const nr = rows.length, nv = nu * nr, U = new Float64Array(nv), V = new Float64Array(nv), D = new Float64Array(nv), K = new Int32Array(nv), Q = new Float64Array(nv);
  const vh = (x, y, z, s) => 0.65 * vn3(x * 2.6, y * 2.6, z * 2.6, s) + 0.35 * vn3(x * 7.1, y * 7.1, z * 7.1, s + 1);
  for (let i = 0; i < nu; i++) { const u = us[i], endF = Math.min(1, (W / 2 - Math.abs(u)) / 0.15);
    for (let r = 0; r < nr; r++) { const R = rows[r], k = R.k, bot = S.bound(k, u), top = S.bound(k + 1, u), t = top - bot, e = Math.min(RHO, 0.3 * t), sc = o => Math.min(o, 0.3 * t * o / RHO);
      let v = R.b !== undefined ? bot + sc(R.b) : R.t !== undefined ? top - sc(R.t) : bot + e + R.s * (t - 2 * e); v = Math.max(S.VMIN, Math.min(S.VMAX, v));
      const c = S.cellOf(k, u, v); let d = S.d(c, u, v);
      // 더 나온 쪽 모서리 둥글게: 경계에서 이웃 층의 d와 견줌
      const o = R.b !== undefined ? R.b : R.t !== undefined ? R.t : -1, kn = R.b !== undefined ? k - 1 : k + 1, vb = R.b !== undefined ? bot : top;
      if (o >= 0 && kn >= 0 && kn < S.NB) { const dn = S.d(S.cellOf(kn, u, vb), u, vb), ds = S.d(c, u, vb), dl = ds - dn; if (dl > 0) { const rho = sc(RHO), w = 0.55 + 0.45 * vn3(u * 3.1, vb * 3.1, k, 51);
        d -= Math.min(dl * 0.5, rho * 0.9) * w * endF * Math.pow(1 - Math.min(1, sc(o) / rho), 2); } }
      const q = i * nr + r; U[q] = u; V[q] = v; D[q] = d; K[q] = c; Q[q] = Math.min(v - bot, top - v); } }
  // 절리 고르기: 줄마다 옆 덩어리와 d가 다르면(0.5cm 넘게) 세 점 평균
  { const D2 = Float64Array.from(D); for (let i = 1; i < nu - 1; i++) for (let r = 0; r < nr; r++) { const q = i * nr + r, a = D[q - nr], b = D[q + nr]; if (Math.abs(a - D[q]) > 0.005 || Math.abs(b - D[q]) > 0.005) D2[q] = (a + 2 * D[q] + b) / 4; } D.set(D2); }
  // 잔 굴곡(세계 자리의 잡음 — 경계 곁은 작게 · 양 끝은 0)
  for (let q = 0; q < nv; q++) { const u = U[q], v = V[q], endF = Math.min(1, (W / 2 - Math.abs(u)) / 0.15), p = S.lift(u, v, D[q]), amp = (NRM.AMPE + (NRM.AMP - NRM.AMPE) * Math.min(1, Q[q] / NRM.EDGE)) * endF; D[q] += amp * vh(p[0], p[1], p[2], 11); }
  // 고른 격자(열 같음 · v는 AOV 간격)로 옮겨 빛 가림·굽은 정도
  const AV = NRM.AOV, na = Math.ceil((S.VMAX - S.VMIN) / AV) + 1, G = new Float64Array(nu * na);
  for (let i = 0; i < nu; i++) { let r = 0; for (let j = 0; j < na; j++) { const v = S.VMIN + j * AV; while (r < nr - 2 && V[i * nr + r + 1] < v) r++; const a = i * nr + r, v0 = V[a], v1 = V[a + 1], t = v1 > v0 ? Math.max(0, Math.min(1, (v - v0) / (v1 - v0))) : 0; G[i * na + j] = D[a] + (D[a + 1] - D[a]) * t; } }
  const AO = new Float32Array(nu * na), CU = new Float32Array(nu * na), DIRS = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]), DST = [0.035, 0.08, 0.16, 0.32, 0.64, 1.2];
  for (let i = 0; i < nu; i++) for (let j = 0; j < na; j++) { const d0 = G[i * na + j]; let occ = 0;
    for (const [cu, cv] of DIRS) { let m = 0; for (const L of DST) { const ii = Math.round(i + cu * L / DU), jj = Math.round(j + cv * L / AV); if (ii < 0 || ii >= nu || jj < 0 || jj >= na) break; const dd = G[ii * na + jj] - d0; if (dd > 0) m = Math.max(m, dd / Math.hypot(dd, L) * (1 - L / 1.6)); } occ += m; }
    AO[i * na + j] = Math.max(0, 1 - 0.9 * occ / DIRS.length);
    const g = (a, b) => G[Math.max(0, Math.min(nu - 1, a)) * na + Math.max(0, Math.min(na - 1, b))]; CU[i * na + j] = ((g(i - 1, j) + g(i + 1, j) + g(i, j - 1) + g(i, j + 1)) / 4 - d0) / 0.01; }
  const look = (A, i, v) => { const x = Math.max(0, Math.min(na - 1.0001, (v - S.VMIN) / AV)), j = Math.floor(x), f = x - j; return A[i * na + j] * (1 - f) + A[i * na + j + 1] * f; };
  // 점 · 색 · 법선(격자 이웃의 차)
  const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), aux = new Float32Array(nv * 4), mk = new Float32Array(nv * 4), mk2 = new Float32Array(nv * 2), nor = new Float32Array(nv * 3), c3 = new THREE.Color();
  for (let q = 0; q < nv; q++) { const p = S.lift(U[q], V[q], D[q]); pos[3 * q] = p[0]; pos[3 * q + 1] = p[1]; pos[3 * q + 2] = p[2]; }
  for (let i = 0; i < nu; i++) for (let r = 0; r < nr; r++) { const q = i * nr + r, P = (a, b) => { const z = Math.max(0, Math.min(nu - 1, a)) * nr + Math.max(0, Math.min(nr - 1, b)); return [pos[3 * z], pos[3 * z + 1], pos[3 * z + 2]]; };
    const a = P(i + 1, r), b = P(i - 1, r); let c = P(i, r + 1), d = P(i, r - 1); let rr = 1; while (Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) < 1e-4 && rr < 4) { rr++; c = P(i, r + rr); d = P(i, r - rr); }
    const tu = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], tv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [tu[1] * tv[2] - tu[2] * tv[1], tu[2] * tv[0] - tu[0] * tv[2], tu[0] * tv[1] - tu[1] * tv[0]];
    const f = S.lift(U[q], V[q], 1), o = S.lift(U[q], V[q], 0), out = [f[0] - o[0], f[1] - o[1], f[2] - o[2]]; let l = Math.hypot(...n); if (l < 1e-9) { n = out; l = 1; } if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) l = -l; nor[3 * q] = n[0] / l; nor[3 * q + 1] = n[1] / l; nor[3 * q + 2] = n[2] / l;
    const k = rows[r].k, tint = J.bedTint ? J.bedTint[k] : 0.3, x = pos[3 * q], y = pos[3 * q + 1], z = pos[3 * q + 2], occ = look(AO, i, V[q]), cu = look(CU, i, V[q]);
    let [cr, cg, cb] = palAt(tint * 0.9 + 0.08 * fbm3(x * 0.15, y * 0.15, z * 0.15, 31)); if (S.soft[k]) { const m = (cr + cg + cb) / 3; cr = (cr * 0.5 + m * 0.5) * 0.8; cg = (cg * 0.5 + m * 0.5) * 0.8; cb = (cb * 0.5 + m * 0.5) * 0.82; }
    // 큰 물자국(위에서 흘러내린 어두운 세로 띠 · 폭 0.5~2m) · 절리 금(옆 덩어리가 다르면 어둡게)
    const sw = fbm3(x * 0.55, y * 0.035, z * 0.55, 61, 4), streak = Math.max(0, Math.min(1, (sw - 0.05) / 0.25)) * Math.min(1, Math.max(0, (fbm3(x * 0.1, y * 0.1, z * 0.1, 63) + 0.2) / 0.4));
    const crack = (i > 0 && K[q - nr] !== K[q]) || (i < nu - 1 && K[q + nr] !== K[q]) ? 0.86 + 0.1 * vn3(x * 4, y * 4, z * 4, 65) : 1;
    cr *= (1 - 0.38 * streak) * crack; cg *= (1 - 0.36 * streak) * crack; cb *= (1 - 0.32 * streak) * crack;
    const blot = fbm3(x * 0.7, y * 0.7, z * 0.7, 37, 4), wear = Math.max(0, Math.min(1, -cu)), cav = Math.max(0, Math.min(1, cu)), m = (1 + 0.10 * blot) * (1 + 0.14 * wear) * (1 - 0.18 * cav) * (0.45 + 0.55 * occ);
    c3.setRGB(Math.min(1, cr * m), Math.min(1, cg * m), Math.min(1, cb * m), THREE.SRGBColorSpace); col[3 * q] = c3.r; col[3 * q + 1] = c3.g; col[3 * q + 2] = c3.b; aux[4 * q] = occ; aux[4 * q + 1] = Math.max(-1, Math.min(1, cu)); const M = putMarks(aux, mk, q, x, y, z); mk2[2 * q] = M[6]; mk2[2 * q + 1] = M[7]; }
  const idx = []; for (let i = 0; i < nu - 1; i++) for (let r = 0; r < nr - 1; r++) { const a = i * nr + r, b = a + nr, c = b + 1, d = a + 1; if (V[a] === V[d] && V[b] === V[c]) continue; const L2 = (x, y) => (pos[3 * x] - pos[3 * y]) ** 2 + (pos[3 * x + 1] - pos[3 * y + 1]) ** 2 + (pos[3 * x + 2] - pos[3 * y + 2]) ** 2;
    // 짧은 대각선으로 나눔(턱 모서리 톱니 막기)
    if (L2(a, c) <= L2(b, d)) idx.push(a, c, b, a, d, c); else idx.push(a, d, b, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 4)); g.setAttribute('mk', new THREE.BufferAttribute(mk, 4)); g.setAttribute('mk2', new THREE.BufferAttribute(mk2, 2)); g.setIndex(idx);
  // 앞을 보게: 삼각형 감김과 점 법선이 거꾸로인 것이 더 많으면 모두 뒤집음
  { const I = g.index.array; let vote = 0; for (let t = 0; t < I.length; t += 3) { const A = I[t], B = I[t + 1], C = I[t + 2], e1 = [0, 1, 2].map(z => pos[3 * B + z] - pos[3 * A + z]), e2 = [0, 1, 2].map(z => pos[3 * C + z] - pos[3 * A + z]);
      vote += Math.sign((e1[1] * e2[2] - e1[2] * e2[1]) * nor[3 * A] + (e1[2] * e2[0] - e1[0] * e2[2]) * nor[3 * A + 1] + (e1[0] * e2[1] - e1[1] * e2[0]) * nor[3 * A + 2]); }
    if (vote < 0) for (let t = 0; t < I.length; t += 3) { const x = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = x; } }
  g.computeBoundingSphere(); return g;
}
// 옆면(자른 면 — 물리 삼각형 그대로 · 평평하게)
function sideGeometry(J) { const T = [], P = J.verts; for (let t = 0; t < J.tris.length / 3; t++) if (J.triPart[t] === 2) for (let e = 0; e < 3; e++) { const v = J.tris[3 * t + e]; T.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); }
  const g = new THREE.BufferGeometry(), n = T.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T), 3)); g.computeVertexNormals();
  const c = new THREE.Color().setRGB(0.5, 0.48, 0.44, THREE.SRGBColorSpace), col = new Float32Array(n * 3), aux = new Float32Array(n * 4), mk = new Float32Array(n * 4), mk2 = new Float32Array(n * 2); for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], 3 * i); aux[4 * i] = 0.8; const M = putMarks(aux, mk, i, T[3 * i], T[3 * i + 1], T[3 * i + 2]); mk2[2 * i] = M[6]; mk2[2 * i + 1] = M[7]; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 4)); g.setAttribute('mk', new THREE.BufferAttribute(mk, 4)); g.setAttribute('mk2', new THREE.BufferAttribute(mk2, 2)); return g; }

// ── 화면 조각마다(셰이더): 잔 요철(법선만 — 화면 미분으로 한 번 계산) · 알갱이 · 엽리(층 속 가는 줄) · 물자국 · 지의류 · 턱 위 흙먼지 ──
//   먼 곳은 잔 결을 줄임(fwidth — 반짝임 막기)
const GLSL = /* glsl */`
varying vec3 vWP; varying vec4 vAux, vMk; varying vec2 vMk2;
float h31(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
// 걸음마다 화면 한 칸보다 잘면 그 옥타브를 줄임
float fbmL(vec3 p, int o, float px){ float a=0.5, s=0.0, fr=1.0; for(int k=0;k<6;k++){ if(k>=o) break; float w = clamp(1.6 - px*fr*2.0, 0.0, 1.0); s+=a*w*(vn(p)-0.5); p=p*2.03+vec3(1.7,9.2,3.1); fr*=2.03; a*=0.5; } return s; }
float fadeF(float freq, float px){ return clamp(1.6 - px*freq*2.0, 0.0, 1.0); }
// 높이(미터 · 법선만 바꿈) — b = 층리 좌표 · fm = 실금 자리(둘 다 꼭짓점에서)
float rockH(vec3 p, float px, float b, float fm){
  float h = 0.0035*fbmL(p*7.0, 3, px*7.0);
  h += 0.0008*fadeF(25.0, px)*fbmL(vec3(p.x*2.0, b*25.0, p.z*2.0), 2, px*25.0);
  h += 0.0006*fadeF(60.0, px)*(vn(p*60.0)-0.5);
  if (fm > 0.001) { float fis = abs(fbmL(vec3(p.x*1.1, b*3.0, p.z*1.1), 3, 0.0)); h -= 0.0015*fm*(1.0-smoothstep(0.0, 0.012+px*0.5, fis)); }
  return h; }
vec3 bumpN(vec3 surf_pos, vec3 surf_norm, float h, float faceDirection){
  vec3 vSigmaX = normalize(dFdx(surf_pos)), vSigmaY = normalize(dFdy(surf_pos)); vec3 vN = surf_norm; vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection; float dx = dFdx(h)/max(length(dFdx(surf_pos)),1e-6), dy = dFdy(h)/max(length(dFdy(surf_pos)),1e-6);
  vec3 vGrad = sign(fDet) * (dx * R1 + dy * R2) * 1.0; return normalize(abs(fDet) * surf_norm - vGrad * abs(fDet)); }
`;
export function natRockMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux, mk; attribute vec2 mk2;\nvarying vec3 vWP; varying vec4 vAux, vMk; varying vec2 vMk2;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz; vAux = aux; vMk = mk; vMk2 = mk2;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { float px = length(fwidth(vWP)); float h = rockH(vWP, px, vAux.z, vAux.w); normal = bumpN(-vViewPosition, normal, h * 2.0, faceDirection); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 p = vWP; float px = length(fwidth(vWP)); vec3 nW = normalize(cross(dFdx(vWP), dFdy(vWP))); float b = vAux.z, occ = vAux.x, curv = vAux.y;
    vec3 col = diffuseColor.rgb;
    // 엽리: 층 속 가는 줄(밝기 ±4%)
    col *= 1.0 + 0.10*fbmL(vec3(p.x*0.8, b*14.0, p.z*0.8), 2, px*14.0);
    // 알갱이: 어두운 점 · 밝은 점(석영)
    float g1 = vn(p*180.0), g2 = vn(p*130.0+7.0), gf = fadeF(180.0, px);
    col *= 1.0 - 0.18*gf*smoothstep(0.72,0.9,g1); col += 0.05*gf*smoothstep(0.75,0.92,g2);
    // 중간 얼룩
    col *= 1.0 + 0.09*(vMk2.y + 0.5*fbmL(p*6.0, 1, px*6.0));
    // 물자국: 세로로 늘어진 어두운 줄(옆을 보는 면 · 오목하거나 빛 덜 받는 곳 더)
    float vert = 1.0 - abs(nW.y);
    col = mix(col, col*vec3(0.70,0.68,0.66), 0.3*vert*vMk.x);
    // 지의류: 연회녹색 얼룩(빛 잘 받는 곳) · 주황 점(드묾)
    float lc = vMk.y, lc2 = 0.0;
    col = mix(col, vec3(0.62,0.66,0.56), 0.5*smoothstep(0.12,0.2,lc+0.3*lc2)*occ*smoothstep(0.0,0.4,nW.y+0.3));
    col = mix(col, vec3(0.74,0.48,0.20), 0.6*vMk.z);
    // 턱 위 흙먼지 · 오목한 곳 이끼
    col = mix(col, vec3(0.46,0.40,0.32), 0.5*smoothstep(0.7,0.95,nW.y)*vMk.w);
    col = mix(col, vec3(0.30,0.34,0.22), 0.35*smoothstep(0.1,0.5,curv)*vMk2.x);
    diffuseColor.rgb = col; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + 0.12*(vMk2.y), 0.7, 1.0);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= mix(0.7, 1.0, vAux.x);`);
  };
  mat.customProgramCacheKey = () => 'natRock2';
  return mat;
}

// 땅: 흙 · 풀 얼룩 · 잔돌 점 (셰이더) + 바위 밑 잔돌(그림만 — 8cm 아래 높이라 걸음에 걸리지 않는 크기)
function groundMesh(J) { const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
  mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + GLSL.replace('varying vec3 vWP; varying vec4 vAux, vMk; varying vec2 vMk2;', ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 p = vWP; float px = length(fwidth(vWP)); vec3 soil = vec3(0.42,0.36,0.28), dry = vec3(0.58,0.52,0.42), grass = vec3(0.30,0.36,0.18), grass2 = vec3(0.45,0.46,0.25);
    float a = fbmL(p*0.35, 4, px*0.35), b = fbmL(p*2.5+7.0, 4, px*2.5), gz = smoothstep(0.0, 0.18, a + 0.25*b) * smoothstep(4.0, 9.0, length(vec2(p.x*0.6, p.z + 2.0)));
    vec3 col = mix(soil, dry, smoothstep(-0.2, 0.2, b));
    col = mix(col, mix(grass, grass2, smoothstep(-0.1,0.2,fbmL(p*6.0,3,px*6.0))), gz);
    float peb = vn(p*vec3(14.0,0.0,14.0)), pf = fadeF(14.0, px); col = mix(col, vec3(0.62,0.58,0.52), pf*smoothstep(0.82,0.9,peb)*(1.0-gz));
    col *= 1.0 + 0.12*fbmL(p*25.0, 3, px*25.0);
    diffuseColor.rgb = col; }`); };
  mat.customProgramCacheKey = () => 'natGround1';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.name = '땅';
  // 바위 밑 잔돌: 바위 발치(앞 3m 안 · 폭 안팎)에 낮게 묻힌 작은 돌
  const R = (() => { let s = 77; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
  const base = new THREE.IcosahedronGeometry(1, 1); { const p = base.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.25 * vn3(x * 2.1, y * 2.1, z * 2.1, 5); p.setXYZ(i, x * f, y * f * 0.6, z * f); } base.computeVertexNormals(); }
  const n = 900, inst = new THREE.InstancedMesh(base, new THREE.MeshStandardMaterial({ color: '#9a9184', roughness: 0.95, flatShading: true }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
  for (let i = 0; i < n; i++) { const x = (R() - 0.5) * 24, z = 0.2 + Math.pow(R(), 1.8) * 4.0 - 0.3, s = 0.03 + Math.pow(R(), 3) * 0.09; Q.setFromEuler(E.set(R() * 6, R() * 6, R() * 6));
    M.compose(new THREE.Vector3(x, s * 0.15, z), Q, new THREE.Vector3(s * (0.8 + R() * 0.6), s, s * (0.8 + R() * 0.6))); inst.setMatrixAt(i, M); const k = 0.8 + R() * 0.35; inst.setColorAt(i, C.setRGB(k, k * 0.97, k * 0.92)); }
  inst.receiveShadow = true; inst.castShadow = false; inst.name = '잔돌';
  return [ground, inst]; }
// 먼 산(그림만 — 안개에 묻히는 둘레 산줄기)
function farHills() { const g = new THREE.CylinderGeometry(1, 1, 1, 160, 6, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 0.5, z = p.getZ(i), a = Math.atan2(z, x), r = 260, hgt = 25 + 45 * Math.max(0, 0.5 + 0.5 * fbm3(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0, 91, 5)) + 30 * Math.max(0, fbm3(Math.cos(a) * 6, Math.sin(a) * 6, 1, 93, 3));
    p.setXYZ(i, x * r, y * hgt - 2, z * r); }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#6f7a72', roughness: 1, side: THREE.BackSide })); m.name = '먼 산'; return m; }

// 바위 시험장 그림 묶음(main.js가 씀) — 바위 · 땅 · 잔돌 · 먼 산
export function natRockMesh(J, opt = {}) {
  const mat = natRockMaterial(), m = new THREE.Mesh(natRockGeometry(J, opt), mat), side = new THREE.Mesh(sideGeometry(J), mat); m.castShadow = side.castShadow = true; m.receiveShadow = side.receiveShadow = true; m.name = '바위 시험장'; side.name = '바위 옆면';
  const grp = new THREE.Group(); grp.add(m, side, ...groundMesh(J), farHills()); return grp; }
// p3d-0.23.3 둘레만(땅 · 잔돌 · 먼 산 — 스캔 바위 시험장: 바위 그림은 스캔 GLB)
export function natScenery(J) { const grp = new THREE.Group(); grp.add(...groundMesh(J), farHills()); grp.name = '바위 시험장 둘레'; return grp; }
// 빛·하늘(바위 시험장만): 비스듬한 해(결이 드러나게) · 하늘빛과 땅빛 · 영화식 톤 · 하늘 그러데이션 · 먼 안개
export function natRockLight(scene, renderer, sun, camera) {
  for (const o of scene.children) if (o.isHemisphereLight) { o.color.set('#cbd9ea'); o.groundColor.set('#6e604c'); o.intensity = 1.25; }
  sun.color.set('#ffe7c7'); sun.intensity = 2.8; sun.position.set(-11, 13, 9); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 18, bottom: -6, near: 0.5, far: 80 }); sun.shadow.camera.updateProjectionMatrix();
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {}, vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; void main(){ float t = clamp(vD.y, 0.0, 1.0); vec3 hor = vec3(0.80,0.84,0.86), zen = vec3(0.36,0.52,0.74); vec3 c = mix(hor, zen, pow(t, 0.55)); gl_FragColor = vec4(c, 1.0); }' }));
  sky.name = '하늘'; sky.renderOrder = -1; scene.add(sky);
  scene.background = new THREE.Color('#c9d3d8'); scene.fog = new THREE.Fog('#c3ccd0', 60, 300); if (camera) { camera.far = 800; camera.updateProjectionMatrix(); }
}
