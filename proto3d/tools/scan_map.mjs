// p3d-0.23.3 스캔 바위 시험장(사용자 "우선 무료자료부터"): Poly Haven(CC0) 사진 스캔 절벽 → 게임 면 지형 자료(P3D_TERRAIN — src/terrain.js) + 보이는 모델(GLB)
//   그림 = 스캔 그물 원본 + 스캔 질감 · 물리 면 = 같은 그물을 PHYS(8cm) 칸으로 꼭짓점 모아 줄인 것(삼각형 34.7만 → 12.5만 — 밀어내기 한 번 1.6 → 0.7ms) ·
//   손 턱도 물리 면에서 찾는다(손이 닿는 면 = 판정 면). 그림 꼭짓점 → 물리 면 거리 중앙 0.3~0.5cm · 99% 2.5cm · 최대 5.4cm(알려진 문제).
//   손 턱: 스캔은 삼각형이 3~5cm라 findLips(모서리 하나 15cm 이상)로는 못 찾는다 → 바위 앞에서 본 깊이 지도(1cm 칸)로 같은 규칙(LIP — 윗면 기울기 TOP_NY 이상 ·
//   바로 아래 면 SIDE_NY 이하 · 볼록 · 깊이 DEPTH · 길이 LEN)을 재고, 옆 칸끼리 이어 곧은 토막으로 자른다.
//   스캔은 앞면 한 장(뒤가 열린 껍질)이라 바위 안 판정은 위로 쏜 감김(openBottom — 뒤로 누운 절벽에서 맞음).
// 사용: node tools/fetch_polyhaven.mjs (먼저) → import { scanMap } 또는 node tools/scan_map.mjs [출력 디렉터리] (terrain.json · scan.glb · 손 턱 수)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { LIP } from '../src/terrain.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '../assets_local/polyhaven');
// 놓는 자리(게임 좌표 · 앞 = +z · 돌림 = y축): 산비탈(높이 10.3m · 가운데) · 나마콸란드 절벽 2(높이 7m · 오른쪽)
// routes = 손 턱을 새겨 만든 길의 가로 가운데(바위의 제 좌표 · p3d-0.23.4 — 비우면 스캔 그대로)
export const SCAN_LAYOUT = [{ asset: 'mountainside', pos: [0, 0, 0], rotY: 0, routes: [-3.8, 0.5, 3] }, { asset: 'namaqualand_cliff_02', pos: [16.5, 0, -0.4], rotY: -0.25, routes: [4.2, -6.8] }];
//   길 자리: 땅에서 첫 턱(1.3~1.9m)에 손이 닿는 줄(아래 바위가 그 턱보다 앞으로 튀어나오지 않음 — 산비탈 x −3은 1m 높이 혹이 0.7m 튀어나와 첫 턱이 1.1m 멂)
// 바위마다 새김(물리 면 = 줄인 그물에서 손 턱을 찾아 길을 짜고 새김 · 그림도 같은 새김)
const cutCache = new Map();
export function scanCuts(L) { const k = L.asset + ':' + JSON.stringify(L.routes || []); if (cutCache.has(k)) return cutCache.get(k); let cuts = [];
  if ((L.routes || []).length) { const { P, I } = readGltf(L.asset), { V, T } = weld(P, I), C = cluster(V, T), hs = scanLips(C.V, C.T).holds; cuts = L.routes.flatMap((xc, i) => planCuts(C.V, hs, xc, i + 1));
    const zmid = c => { const zs = []; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i] - c.x) < c.w / 2 && V[i + 1] < c.y && V[i + 1] > c.y - CARVE.FULL) zs.push(V[i + 2]); zs.sort((a, b) => a - b); return zs.length ? +zs[zs.length >> 1].toFixed(4) : null; };
    // 새겨 보고 손 턱이 안 나오면(면이 크게 튀어나온 자리 — 곧은 토막 15cm가 없음) 옆·위아래로 옮겨 다시(새김 둘레 물리 면 = 그림 그물이라 그림 그물로 잰다)
    const tryCut = c => { c.z = zmid(c); return c.z != null && cutHolds(carveVerts(V, [c]), T, [c]).length > 0; };
    for (const c of cuts) { const x0 = c.x, y0 = c.y; let ok = tryCut(c);
      for (const [dx, dy] of [[0.1, 0], [-0.1, 0], [0.2, 0], [-0.2, 0], [0, -0.06], [0.1, -0.06], [-0.1, -0.06], [0, 0.06], [0.3, 0], [-0.3, 0], [0, -0.12], [0, 0.12], [0.2, -0.12], [-0.2, -0.12], [0.2, 0.12], [-0.2, 0.12]]) { if (ok) break; c.x = +(x0 + dx).toFixed(3); c.y = +(y0 + dy).toFixed(3); ok = tryCut(c); }
      if (!ok) { c.x = x0; c.y = y0; c.z = zmid(c); c.miss = true; } } }
  cutCache.set(k, cuts); return cuts; }
const RES = '2k', CELL = 0.01, SM = 2, GAP = 3, TOL = 0.015;
// 스캔 손 턱 문턱: 길이·깊이는 LIP 그대로 · 윗면 ny ≥ 0.5(LIP 0.6 — 스캔 바위 조각의 윗면은 층 따라 기울어 0.5~0.6이 많다) · 아래 면 ny ≤ 0.6(가파르거나 밑이 파임)
export const SCAN_LIP = { ...LIP, TOP_NY: 0.5, SIDE_NY: 0.6 };

export function readGltf(a) { const dir = path.join(SRC, a), g = JSON.parse(fs.readFileSync(path.join(dir, `${a}_${RES}.gltf`), 'utf8')), bins = g.buffers.map(b => fs.readFileSync(path.join(dir, b.uri)));
  const acc = i => { const A = g.accessors[i], v = g.bufferViews[A.bufferView], b = bins[v.buffer], o = b.byteOffset + (v.byteOffset || 0) + (A.byteOffset || 0), n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[A.type];
    if (v.byteStride && v.byteStride !== n * 4) throw new Error('띄어 놓은 자료(byteStride) — 읽지 못함');
    const C = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[A.componentType]; return new C(b.buffer.slice(o, o + A.count * n * C.BYTES_PER_ELEMENT)); };
  const node = g.nodes.find(n => n.mesh != null); if (node.rotation || node.scale || node.matrix || node.translation) throw new Error('노드 변환이 있음: ' + a);
  const pr = g.meshes[node.mesh].primitives[0]; return { g, dir, bins, P: acc(pr.attributes.POSITION), I: acc(pr.indices) }; }

// 꼭짓점 붙이기(1mm — UV 이음 때문에 나뉜 같은 점) → 이어진 면
export function weld(P, I) { const key = new Map(), map = new Int32Array(P.length / 3), V = []; for (let i = 0; i < map.length; i++) { const k = `${Math.round(P[3 * i] * 1000)},${Math.round(P[3 * i + 1] * 1000)},${Math.round(P[3 * i + 2] * 1000)}`;
    if (!key.has(k)) { key.set(k, V.length / 3); V.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); } map[i] = key.get(k); }
  const T = []; for (let t = 0; t < I.length; t += 3) { const a = map[I[t]], b = map[I[t + 1]], c = map[I[t + 2]]; if (a !== b && b !== c && a !== c) T.push(a, b, c); } return { V, T }; }

// 손 턱(앞에서 본 깊이 지도 — 바위의 제 좌표, 앞 = +z): D(x, y) = 가장 앞(큰 z)의 면
export function scanLips(V, T, H = SCAN_LIP) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < V.length; i += 3) { x0 = Math.min(x0, V[i]); x1 = Math.max(x1, V[i]); y0 = Math.min(y0, V[i + 1]); y1 = Math.max(y1, V[i + 1]); }
  const nx = Math.ceil((x1 - x0) / CELL) + 1, ny = Math.ceil((y1 - y0) / CELL) + 1, D = new Float32Array(nx * ny).fill(-1e9);
  for (let t = 0; t < T.length; t += 3) { const A = [V[3 * T[t]], V[3 * T[t] + 1], V[3 * T[t] + 2]], B = [V[3 * T[t + 1]], V[3 * T[t + 1] + 1], V[3 * T[t + 1] + 2]], C = [V[3 * T[t + 2]], V[3 * T[t + 2] + 1], V[3 * T[t + 2] + 2]];
    const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(det) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(A[0], B[0], C[0]) - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((Math.max(A[0], B[0], C[0]) - x0) / CELL));
    const j0 = Math.max(0, Math.ceil((Math.min(A[1], B[1], C[1]) - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((Math.max(A[1], B[1], C[1]) - y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * CELL, y = y0 + j * CELL, u = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / det, v = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / det;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const z = A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]), k = j * nx + i; if (z > D[k]) D[k] = z; } }
  // 5×5 고르기(SM — 스캔 잔 굴곡 2cm)
  const S = new Float32Array(nx * ny).fill(-1e9), K = (2 * SM + 1) ** 2; for (let j = SM; j < ny - SM; j++) for (let i = SM; i < nx - SM; i++) { let s = 0, c = 0; for (let b = -SM; b <= SM; b++) for (let a = -SM; a <= SM; a++) { const z = D[(j + b) * nx + i + a]; if (z > -1e8) { s += z; c++; } } if (c === K) S[j * nx + i] = s / K; }
  const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny) ? -1e9 : S[j * nx + i], ok = z => z > -1e8;
  // 칸의 면 법선 y 성분(앞 +z 쪽으로 본 면) · x 기울기
  const nrm = (i, j) => { const zu = at(i, j + 1), zd = at(i, j - 1), zl = at(i - 1, j), zr = at(i + 1, j); if (!ok(zu) || !ok(zd) || !ok(zl) || !ok(zr)) return null; const sy = (zu - zd) / (2 * CELL), sx = (zr - zl) / (2 * CELL), L = Math.hypot(sx, sy, 1); return { ny: -sy / L, sx }; };
  // 칸 기둥마다 아래에서 위로: 아래 2칸이 가파르거나 밑이 파였고(ny ≤ SIDE — 바위 조각의 밑면도) 그 위가 윗면(ny ≥ TOP) → 모서리 · 깊이 = 윗면이 끝날 때까지 물러난 z
  const pts = []; for (let i = 1; i < nx - 1; i++) for (let j = 3; j < ny - 2; j++) { const n0 = nrm(i, j); if (!n0 || n0.ny < H.TOP_NY) continue; const b1 = nrm(i, j - 1), b2 = nrm(i, j - 2); if (!b1 || !b2 || b1.ny > H.SIDE_NY || b2.ny > H.SIDE_NY) continue;
    let k = j; while (k < ny - 2) { const q = nrm(i, k + 1); if (!q || q.ny < H.TOP_NY) break; k++; } const zE = at(i, j - 1), d = zE - at(i, k + 1); if (!(d >= H.DEPTH)) continue;
    pts.push({ i, j: j - 1, x: x0 + i * CELL, y: y0 + (j - 0.5) * CELL, z: zE, d, sx: (b1.sx + b2.sx) / 2 }); j = k; }
  // 옆 칸끼리 잇기(빈 칸 GAP까지 건너뜀 · 높이 칸당 ±1.2cm · 앞뒤 칸당 ±2cm) → 사슬 → 곧은 토막(가운데 점이 TOL 안) · 길이 LEN 이상
  const byI = new Map(); for (const p of pts) { if (!byI.has(p.i)) byI.set(p.i, []); byI.get(p.i).push(p); }
  const used = new Set(), holds = []; for (const p of pts) { if (used.has(p)) continue; const ch = [p]; used.add(p); let q = p;
    for (;;) { let nb = null; for (let g = 1; g <= GAP && !nb; g++) nb = (byI.get(q.i + g) || []).filter(r => !used.has(r) && Math.abs(r.y - q.y) <= 0.012 * g + 0.006 && Math.abs(r.z - q.z) <= 0.02 * g).sort((a, b) => Math.abs(a.y - q.y) - Math.abs(b.y - q.y))[0]; if (!nb) break; ch.push(nb); used.add(nb); q = nb; }
    let s = 0; while (s < ch.length - 1) { let e = s + 1; const fits = (a, b) => { const A = ch[a], B = ch[b]; for (let m = a + 1; m < b; m++) { const t = (ch[m].x - A.x) / (B.x - A.x || 1e-9); if (Math.abs(A.y + (B.y - A.y) * t - ch[m].y) > TOL || Math.abs(A.z + (B.z - A.z) * t - ch[m].z) > TOL) return false; } return true; };
      while (e + 1 < ch.length && fits(s, e + 1)) e++; const A = ch[s], B = ch[e], L = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
      if (L >= H.LEN) { const seg = ch.slice(s, e + 1), sx = seg.reduce((t, r) => t + r.sx, 0) / seg.length, nl = Math.hypot(sx, 1), d = Math.min(...seg.map(r => r.d));
        holds.push({ a: [A.x, A.y, A.z], b: [B.x, B.y, B.z], n: [-sx / nl, 0, 1 / nl], depth: +d.toFixed(3) }); } s = e; } }
  return { holds, grid: { nx, ny, cell: CELL, x0, y0 }, pts: pts.length, dbg: globalThis.SCANDBG ? { S, P: pts } : null }; }

// ── 손 턱 새기기(p3d-0.23.4 — 사용자 "경로가 없으면 경로를 만들 수는 없어?") ──
//   바위의 제 좌표(앞 = +z)에서 새김 c = { x, y, w, d, tilt, seed }: 가로 |x − c.x| ≤ w/2(양 끝 EDGE m는 줄어듦)에서 턱 선(y = c.y + tilt·(x − c.x) + 잔 물결) 아래 H 띠의 면을 앞(+z)으로 d만큼 내민다.
//   내미는 양: 선 아래 FULL(물리 면 칸 PHYS보다 큼 — 줄인 그물에서도 턱이 뭉개지지 않게)은 d 그대로 · 그 아래 H까지 제곱으로 줆(턱 밑이 서거나 조금 엎어짐) · 선 위는 그대로 → 선을 걸친 삼각형이 윗면(손 턱)이 된다. 그림(원본 그물)과 물리(줄인 그물)에 같은 함수 · 손 턱은 새긴 물리 면에서 찾는 그대로(scanLips).
//   GAP·SIDE: 턱 0.45m마다 좌우 0.44m 엇갈림 · NAT: 스캔 제 손 턱으로 빈칸 메우기(끔 — 제 턱은 옆을 보거나 줄에서 0.6m 벗어나 길이 끊김: 손 2.76·3.26m에서 막힘)
export const CARVE = { H: 0.25, FULL: 0.1, FLAT: 0.75, PULL: 0.1, EDGE: 0.06, D: 0.12, W: 0.42, GAP: 0.5, SIDE: 0.22, START: 1.25, COL: 0.6, NAT: false };
const frac = v => v - Math.floor(v), rnd = (s, k) => frac(Math.sin(s * 127.1 + k * 311.7) * 43758.5453);
//   턱 앞면 고르기: 그 자리 바위 면의 가운데 깊이(c.z)로 FLAT만큼 당김(±PULL까지) — 면이 울퉁불퉁해도 턱 선이 곧게(손 턱 = 곧은 토막)
export function carveDz(x, y, z, cuts) { let dz = 0;
  for (const c of cuts) { const u = Math.abs(x - c.x) - c.w / 2; if (u > CARVE.EDGE) continue;
    const dy = y - (c.y + c.tilt * (x - c.x) + 0.012 * Math.sin((x - c.x) * 9 + c.seed)); if (dy > 0 || dy < -CARVE.H) continue;
    const g = dy >= -CARVE.FULL ? 1 : (dy + CARVE.H) / (CARVE.H - CARVE.FULL), sm = g * g, wl = u <= 0 ? 1 : 1 - u / CARVE.EDGE;
    const pull = c.z == null ? 0 : CARVE.FLAT * Math.max(-CARVE.PULL, Math.min(CARVE.PULL, c.z - z));
    dz = Math.max(dz, (c.d * (0.92 + 0.08 * Math.sin((x - c.x) * 13 + c.seed * 3)) + pull) * wl * sm); }
  return dz; }
// 새김 둘레(가로 끝 + 0.12m · 위 0.12m · 아래 H + 0.12m)
export const nearCut = (x, y, cuts) => cuts.some(c => Math.abs(x - c.x) < c.w / 2 + CARVE.EDGE + 0.12 && y < c.y + Math.abs(c.tilt) * c.w + 0.12 && y > c.y - CARVE.H - 0.12);
export const carveVerts = (V, cuts) => { if (!cuts.length) return V; const out = Float64Array.from(V); for (let i = 0; i < out.length; i += 3) out[i + 2] += carveDz(out[i], out[i + 1], out[i + 2], cuts); return out; };
// 길 하나(가로 가운데 xc)에 새길 자리: 그 띠(±COL)의 손 턱을 아래에서 위로 — 지금 높이에서 GAP 안에 턱이 있으면 가장 높은 것으로, 없으면 GAP 0.9 위에 새김(좌우 SIDE 번갈아) · 띠 꼭대기 0.35m 아래까지
export function planCuts(V, holds, xc, seed = 1) { const mid = h => [(h.a[0] + h.b[0]) / 2, (h.a[1] + h.b[1]) / 2];
  let top = -1e9; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i] - xc) < 0.5) top = Math.max(top, V[i + 1]);
  const ys = holds.map(mid).filter(([x]) => Math.abs(x - xc) <= CARVE.COL).map(m => m[1]).sort((a, b) => a - b), cuts = [];
  let cur = CARVE.START, side = 1, k = 0;
  while (cur < top - 0.35 && k < 60) { const nx = CARVE.NAT ? ys.filter(y => y > cur + 0.05 && y <= cur + CARVE.GAP) : []; k++;
    if (nx.length) { cur = Math.max(...nx); continue; }
    const y = Math.min(cur + CARVE.GAP * 0.9, top - 0.3), r = i => rnd(seed * 97 + k, i);
    cuts.push({ x: +(xc + side * CARVE.SIDE + (r(1) - 0.5) * 0.12).toFixed(3), y: +y.toFixed(3), w: +(CARVE.W * (0.8 + 0.4 * r(2))).toFixed(3), d: +(CARVE.D * (0.85 + 0.3 * r(3))).toFixed(3), tilt: +((r(4) - 0.5) * 0.18).toFixed(3), seed: +(r(5) * 6.28).toFixed(3) });
    side = -side; cur = y; }
  return cuts; }

// 새긴 턱의 손 턱(바위의 제 좌표): 선을 따라 1cm마다 턱 바로 밑(선 − 1cm)의 가장 앞 면 z를 물리 면에서 읽고 → 곧은 토막(가운데 점이 TOL 안 · 길이 LEN 이상)
//   깊이 지도로 다시 찾지 않는 까닭: 스캔 면이 옆으로 기울거나 울퉁불퉁하면 같은 턱도 규칙(SIDE_NY·TOL)에 걸려 끊긴다 — 새김은 자리를 안다
export function cutHolds(V, T, cuts, H = SCAN_LIP) { const holds = [];
  for (const c of cuts) { const x0 = c.x - c.w / 2 + 0.02, x1 = c.x + c.w / 2 - 0.02, yl = x => c.y + c.tilt * (x - c.x) + 0.012 * Math.sin((x - c.x) * 9 + c.seed);
    const near = []; for (let t = 0; t < T.length; t += 3) { let lo = 1e9, hi = -1e9, ylo = 1e9, yhi = -1e9; for (let k = 0; k < 3; k++) { const v = 3 * T[t + k]; lo = Math.min(lo, V[v]); hi = Math.max(hi, V[v]); ylo = Math.min(ylo, V[v + 1]); yhi = Math.max(yhi, V[v + 1]); }
      if (hi >= x0 - 0.01 && lo <= x1 + 0.01 && yhi >= c.y - 0.1 && ylo <= c.y + 0.1) near.push(t); }
    const front = (x, y) => { let best = -1e9; for (const t of near) { const A = 3 * T[t], B = 3 * T[t + 1], C = 3 * T[t + 2], det = (V[B] - V[A]) * (V[C + 1] - V[A + 1]) - (V[C] - V[A]) * (V[B + 1] - V[A + 1]); if (Math.abs(det) < 1e-12) continue;
      const u = ((x - V[A]) * (V[C + 1] - V[A + 1]) - (V[C] - V[A]) * (y - V[A + 1])) / det, v = ((V[B] - V[A]) * (y - V[A + 1]) - (x - V[A]) * (V[B + 1] - V[A + 1])) / det; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      best = Math.max(best, V[A + 2] + u * (V[B + 2] - V[A + 2]) + v * (V[C + 2] - V[A + 2])); } return best; };
    const ch = []; for (let x = x0; x <= x1 + 1e-9; x += 0.01) { const y = yl(x) - 0.01, z = front(x, yl(x) - 0.045); if (z > -1e8) ch.push({ x, y, z }); }
    let s = 0; while (s < ch.length - 1) { let e = s + 1; const fits = (a, b) => { const A = ch[a], B = ch[b]; for (let m = a + 1; m < b; m++) { const q = (ch[m].x - A.x) / (B.x - A.x); if (Math.abs(A.y + (B.y - A.y) * q - ch[m].y) > 0.015 || Math.abs(A.z + (B.z - A.z) * q - ch[m].z) > 0.015) return false; } return true; };
      while (e + 1 < ch.length && fits(s, e + 1) && ch[e + 1].x - ch[e].x < 0.025 && Math.abs(ch[e + 1].z - ch[e].z) < 0.02) e++; const A = ch[s], B = ch[e], L = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
      // p3d-0.23.4 z 뜀(뒤 바위가 앞으로 튀어나온 자리)을 이은 토막은 턱이 아님 — 옆을 보는 "턱"이 생겨 새김을 옮기지 않던 결함(산비탈 x 3 길 2.55m)
      if (L >= H.LEN && Math.abs(B.z - A.z) < 0.5 * Math.abs(B.x - A.x)) { const sx = (B.z - A.z) / (B.x - A.x), nl = Math.hypot(sx, 1); holds.push({ a: [A.x, A.y, A.z], b: [B.x, B.y, B.z], n: [-sx / nl, 0, 1 / nl], depth: +Math.min(c.d, 0.12).toFixed(3), cut: true }); } s = e; } }
  return holds; }

// 물리 면 줄이기(꼭짓점 모으기 — 칸 PHYS(m) 안의 꼭짓점을 평균 한 점으로): 그림은 원본 그물 · 0.05는 손 턱 1/6 붙음·밀기 1.1ms · 0.12는 2/6(물리 면이 거칠어 턱이 묻힘) → 0.08(5/6)
export const PHYS = 0.08;
//   keep(x, y)가 참인 꼭짓점은 모으지 않음(새김 둘레 — 물리 면 = 그림 그물 그대로 · p3d-0.23.4)
function cluster(V, T, h = PHYS, keep = null) { const key = new Map(), sum = [], map = new Int32Array(V.length / 3);
  for (let i = 0; i < map.length; i++) { const k = keep && keep(V[3 * i], V[3 * i + 1]) ? 'v' + i : `${Math.floor(V[3 * i] / h)},${Math.floor(V[3 * i + 1] / h)},${Math.floor(V[3 * i + 2] / h)}`; if (!key.has(k)) { key.set(k, sum.length); sum.push([0, 0, 0, 0]); } const c = key.get(k), s = sum[c]; s[0] += V[3 * i]; s[1] += V[3 * i + 1]; s[2] += V[3 * i + 2]; s[3]++; map[i] = c; }
  const V2 = sum.flatMap(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), seen = new Set(), T2 = [];
  for (let t = 0; t < T.length; t += 3) { const a = map[T[t]], b = map[T[t + 1]], c = map[T[t + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(','); if (seen.has(k)) continue; seen.add(k); T2.push(a, b, c); }
  return { V: V2, T: T2 }; }
const rot = (p, r, t) => { const c = Math.cos(r), s = Math.sin(r); return [c * p[0] + s * p[2] + t[0], p[1] + t[1], -s * p[0] + c * p[2] + t[2]]; };
export function scanMap(layout = SCAN_LAYOUT) { const verts = [], tris = [], triPart = [], holds = [], parts = [], src = [], cutsAll = [];
  for (const [k, L] of layout.entries()) { const { P, I } = readGltf(L.asset), { V, T } = weld(P, I), cuts = scanCuts(L), C0 = cluster(V, T, PHYS, cuts.length ? (x, y) => nearCut(x, y, cuts) : null), C = { V: carveVerts(C0.V, cuts), T: C0.T }, base = verts.length / 3; parts.push(L.asset); cutsAll.push(...cuts.map(c => ({ ...c, part: L.asset })));
    for (let i = 0; i < C.V.length; i += 3) verts.push(...rot([C.V[i], C.V[i + 1], C.V[i + 2]], L.rotY, L.pos).map(x => +x.toFixed(4)));
    for (let t = 0; t < C.T.length; t += 3) { tris.push(C.T[t] + base, C.T[t + 1] + base, C.T[t + 2] + base); triPart.push(k); }
    // 새김 자리의 깊이 지도 턱은 빼고(겹침) 새긴 턱을 넣음
    const inCut = h => cuts.some(c => Math.abs((h.a[0] + h.b[0]) / 2 - c.x) < c.w / 2 + 0.08 && Math.abs((h.a[1] + h.b[1]) / 2 - c.y) < 0.12);
    const hs = [...scanLips(C.V, C.T).holds.filter(h => !inCut(h)), ...cutHolds(C.V, C.T, cuts)]; for (const h of hs) { const a = rot(h.a, L.rotY, L.pos), b = rot(h.b, L.rotY, L.pos), n = rot(h.n, L.rotY, [0, 0, 0]);
      if (Math.min(a[1], b[1]) > 0.15) holds.push({ a: a.map(x => +x.toFixed(4)), b: b.map(x => +x.toFixed(4)), n: n.map(x => +x.toFixed(4)), depth: h.depth, part: L.asset }); }
    src.push(`${L.asset} (Poly Haven CC0 · ${RES})`); }
  // 도착 = 가운데 바위(첫째)의 가장 높은 손 턱 · 시작 = 그 바위 앞 6m
  const top = holds.filter(h => h.part === layout[0].asset).sort((p, q) => (q.a[1] + q.b[1]) - (p.a[1] + p.b[1]))[0], gp = top ? top.a.map((x, i) => (x + top.b[i]) / 2) : [0, 5, 0];
  return { id: 'scanrock', revision: 1, title: '바위 시험장(스캔)', subtitle: 'Poly Haven 사진 스캔 · CC0', height: +gp[1].toFixed(2), unit: 'meter', coordinate_system: 'game Y-up', source: src.join(' + '),
    parts, verts, tris, triPart, holds, route: [], spawn: [layout[0].pos[0], 0, layout[0].pos[2] + 6], goal: [gp[0], +(gp[1] - 2.2).toFixed(3), gp[2]], zones: [], openBottom: true, floorGround: true, cuts: cutsAll }; }

// 그림 그물에 같은 새김(꼭짓점 z) + 새김에 닿은 꼭짓점의 법선을 다시 셈(면적 가중) — 원본 bins를 복사해 고친다
function carveGltf(L) { const R = readGltf(L.asset), cuts = scanCuts(L); if (!cuts.length) return R;
  const { g, bins, P, I } = R, pr = g.meshes[g.nodes.find(n => n.mesh != null).mesh].primitives[0], nb = bins.map(b => Buffer.from(b));
  const view = ai => { const A = g.accessors[ai], v = g.bufferViews[A.bufferView]; return new Float32Array(nb[v.buffer].buffer, nb[v.buffer].byteOffset + (v.byteOffset || 0) + (A.byteOffset || 0), A.count * 3); };
  const Pw = view(pr.attributes.POSITION), n = P.length / 3, moved = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const dz = carveDz(P[3 * i], P[3 * i + 1], P[3 * i + 2], cuts); if (dz) { Pw[3 * i + 2] = P[3 * i + 2] + dz; moved[i] = 1; } }
  if (pr.attributes.NORMAL != null) { const Nw = view(pr.attributes.NORMAL), aff = new Uint8Array(n), acc = new Float64Array(n * 3);
    for (let t = 0; t < I.length; t += 3) if (moved[I[t]] || moved[I[t + 1]] || moved[I[t + 2]]) aff[I[t]] = aff[I[t + 1]] = aff[I[t + 2]] = 1;
    for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (!aff[a] && !aff[b] && !aff[c]) continue;
      const ux = Pw[3 * b] - Pw[3 * a], uy = Pw[3 * b + 1] - Pw[3 * a + 1], uz = Pw[3 * b + 2] - Pw[3 * a + 2], vx = Pw[3 * c] - Pw[3 * a], vy = Pw[3 * c + 1] - Pw[3 * a + 1], vz = Pw[3 * c + 2] - Pw[3 * a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const v of [a, b, c]) if (aff[v]) { acc[3 * v] += nx; acc[3 * v + 1] += ny; acc[3 * v + 2] += nz; } }
    for (let i = 0; i < n; i++) if (aff[i]) { const l = Math.hypot(acc[3 * i], acc[3 * i + 1], acc[3 * i + 2]) || 1; Nw[3 * i] = acc[3 * i] / l; Nw[3 * i + 1] = acc[3 * i + 1] / l; Nw[3 * i + 2] = acc[3 * i + 2] / l; } }
  // 위치 범위(min/max)도 고침
  const A = g.accessors[pr.attributes.POSITION]; if (A.max) { let m = -1e9; for (let i = 2; i < Pw.length; i += 3) m = Math.max(m, Pw[i]); A.max = [...A.max]; A.max[2] = Math.max(A.max[2], m); }
  return { ...R, bins: nb }; }
// 보이는 모델: 바위마다의 glTF(그물 + 질감 jpg)를 GLB 하나로(놓는 자리 = 노드 변환 — 물리 면과 같은 SCAN_LAYOUT · 그물은 원본)
export function scanGlb(layout = SCAN_LAYOUT) { const out = { asset: { version: '2.0', generator: 'p3d scan_map' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [], accessors: [], bufferViews: [], buffers: [] }, chunks = []; let len = 0;
  const put = b => { const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; } const off = len; chunks.push(b); len += b.length; return off; };
  for (const L of layout) { const { g, dir, bins } = carveGltf(L), base = { bv: out.bufferViews.length, acc: out.accessors.length, img: out.images.length, smp: out.samplers.length, tex: out.textures.length, mat: out.materials.length, mesh: out.meshes.length };
    const binOff = bins.map(b => put(b));
    for (const v of g.bufferViews) out.bufferViews.push({ ...v, buffer: 0, byteOffset: binOff[v.buffer] + (v.byteOffset || 0) });
    for (const a of g.accessors) out.accessors.push({ ...a, bufferView: a.bufferView + base.bv });
    for (const im of g.images || []) { const b = fs.readFileSync(path.join(dir, decodeURIComponent(im.uri))), o = put(b); out.bufferViews.push({ buffer: 0, byteOffset: o, byteLength: b.length }); out.images.push({ name: im.name, mimeType: /\.png$/i.test(im.uri) ? 'image/png' : 'image/jpeg', bufferView: out.bufferViews.length - 1 }); }
    for (const s of g.samplers || []) out.samplers.push(s);
    for (const t of g.textures || []) out.textures.push({ ...t, source: t.source + base.img, ...(t.sampler != null ? { sampler: t.sampler + base.smp } : {}) });
    const tx = o => o ? { ...o, index: o.index + base.tex } : undefined;
    for (const m of g.materials || []) { const pb = m.pbrMetallicRoughness || {}; out.materials.push(JSON.parse(JSON.stringify({ ...m, pbrMetallicRoughness: { ...pb, baseColorTexture: tx(pb.baseColorTexture), metallicRoughnessTexture: tx(pb.metallicRoughnessTexture) }, normalTexture: tx(m.normalTexture), occlusionTexture: tx(m.occlusionTexture) }))); }
    for (const m of g.meshes) out.meshes.push({ ...m, primitives: m.primitives.map(p => ({ ...p, indices: p.indices + base.acc, attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, v + base.acc])), ...(p.material != null ? { material: p.material + base.mat } : {}) })) });
    const node = g.nodes.find(n => n.mesh != null); out.nodes.push({ name: L.asset, mesh: node.mesh + base.mesh, translation: L.pos, rotation: [0, Math.sin(L.rotY / 2), 0, Math.cos(L.rotY / 2)] }); out.scenes[0].nodes.push(out.nodes.length - 1); }
  { const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; } }
  out.buffers.push({ byteLength: len }); for (const k of ['samplers', 'textures', 'images', 'materials']) if (!out[k].length) delete out[k];
  let js = Buffer.from(JSON.stringify(out)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]); const bin = Buffer.concat(chunks), head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const c0 = Buffer.alloc(8), c1 = Buffer.alloc(8); c0.writeUInt32LE(js.length, 0); c0.writeUInt32LE(0x4e4f534a, 4); c1.writeUInt32LE(bin.length, 0); c1.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, c0, js, c1, bin]); }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const OUT = process.argv[2]; const t0 = Date.now(), J = scanMap();
  console.log(`${J.title}: 삼각형 ${J.tris.length / 3} · 꼭짓점 ${J.verts.length / 3} · 손 턱 ${J.holds.length} (${J.parts.map(p => `${p} ${J.holds.filter(h => h.part === p).length}`).join(' · ')}) · 도착 ${J.goal} · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
  if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'terrain.json'), JSON.stringify(J)); const glb = scanGlb(); fs.writeFileSync(path.join(OUT, 'scan.glb'), glb); console.log(`${OUT}: terrain.json · scan.glb ${(glb.length / 1e6).toFixed(1)}MB`); } }
