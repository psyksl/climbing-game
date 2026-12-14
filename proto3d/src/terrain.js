// p3d-0.23.0 자연 지형의 면 자료(맵 계획 5단계 ① — docs/자연지형_설계_p3d-0.22.2.md "만들 것" 1·2).
//   자료 = tools/terrain_lib.mjs가 충돌 GLB에서 옮긴 terrain.json(게임 좌표 꼭짓점 · 삼각형 · 손 턱 선).
//   삼각형을 가로 1m 칸(XZ)에 미리 나눈다(삼각형의 가로 범위를 PAD만큼 키워 걸친 칸 모두 → 점에서 PAD 안의 면은 그 점의 칸에 다 있다).
//   묻는 것(world.js·climb.js·clipclimb.js가 world.terrain이 있을 때만 함께 본다 — 상자 맵은 그대로):
//     terrGround = (x,z)에서 y 아래 가장 높은 걷는 면(기울기 WALK_NY 안) · terrRay = 선분이 면에 처음 닿는 비율 · terrSolid = 점이 바위 안(또는 면에서 r 안)인가
//     terrPush = 몸 원기둥이 가파른 면(걷는 면이 아닌 것)에 들면 밖으로 민다
//   손 턱 = 턱 선마다 얇은 돌린 상자(arena.js의 돌린 홀드와 같은 틀 — 손 모서리 하나 · edge.up)를 바위 안 턱 바로 밑에 둔다. 손 판정·잡기는 상자 맵과 같은 함수를 쓴다.
//   턱 위·앞에 손이 들어갈 자리가 없으면(바위 안) 턱으로 쓰지 않는다. 발은 아직 턱 윗면만(면 위 발 디딤은 다음 단계).
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 걷는 면 = 법선 y ≥ cos 40° · 칸 = 1m · 칸에 넣을 때 키우는 폭(몸 반지름·손 공보다 크게)
export const TERR = { WALK_NY: Math.cos(40 * Math.PI / 180), CELL: 1, PAD: 0.35, HOLD_H: 0.04, HOLD_D: 0.06 };
const key = (i, j) => i * 65537 + j;
export function makeTerrain(J) {
  const P = Float64Array.from(J.verts), I = Int32Array.from(J.tris), n = I.length / 3, N = new Float64Array(n * 3), cells = new Map();
  for (let t = 0; t < n; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; N[t * 3] = nx / l; N[t * 3 + 1] = ny / l; N[t * 3 + 2] = nz / l;
    const x0 = Math.min(P[a], P[b], P[c]) - TERR.PAD, x1 = Math.max(P[a], P[b], P[c]) + TERR.PAD, z0 = Math.min(P[a + 2], P[b + 2], P[c + 2]) - TERR.PAD, z1 = Math.max(P[a + 2], P[b + 2], P[c + 2]) + TERR.PAD;
    for (let i = Math.floor(x0 / TERR.CELL); i <= Math.floor(x1 / TERR.CELL); i++) for (let j = Math.floor(z0 / TERR.CELL); j <= Math.floor(z1 / TERR.CELL); j++) { const k = key(i, j); let L = cells.get(k); if (!L) cells.set(k, L = []); L.push(t); } }
  for (const [k, L] of cells) cells.set(k, Int32Array.from(L));
  // 삼각형의 높이 범위(p3d-0.23.3 — 높은 스캔 절벽은 1m 칸 기둥에 삼각형이 수천: 높이로 먼 것은 가장 가까운 점·감김 계산을 건너뛴다 · 결과는 같다)
  const Y0 = new Float64Array(n), Y1 = new Float64Array(n); for (let t = 0; t < n; t++) { const a = I[t * 3] * 3 + 1, b = I[t * 3 + 1] * 3 + 1, c = I[t * 3 + 2] * 3 + 1; Y0[t] = Math.min(P[a], P[b], P[c]); Y1[t] = Math.max(P[a], P[b], P[c]); }
  //   칸마다 높이 층(SLAB m)으로도 나눔(삼각형 높이 범위가 걸친 층 모두) — 가장 가까운 면은 그 높이의 층부터, 높이 차가 지금 거리보다 작은 층까지만 본다
  const slabs = new Map(); for (const [k, L] of cells) { const m = new Map(); for (const t of L) for (let q = Math.floor(Y0[t] / SLAB); q <= Math.floor(Y1[t] / SLAB); q++) { let A = m.get(q); if (!A) m.set(q, A = []); A.push(t); }
    slabs.set(k, new Map([...m].map(([q, A]) => [q, Int32Array.from(A)]))); }
  //   삼각형이 많은 칸(FINE_MIN 넘음)은 가로 FINE m 작은 칸으로도 나눔(PAD 없이 가로 범위가 걸친 작은 칸 — 감김 수는 그 점의 가로 투영을 지나는 면만 본다 · 칸 안 순서는 그대로라 결과가 같다)
  const fine = new Map(), FN = Math.round(TERR.CELL / FINE), E = 1e-6;
  for (const [k, L] of cells) { if (L.length <= FINE_MIN) continue; const i = Math.floor(k / 65537 + 0.5), j = k - i * 65537, sub = Array.from({ length: FN * FN }, () => []);
    for (const t of L) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const f0 = Math.max(i * FN, Math.floor((Math.min(P[a], P[b], P[c]) - E) / FINE)), f1 = Math.min(i * FN + FN - 1, Math.floor((Math.max(P[a], P[b], P[c]) + E) / FINE));
      const g0 = Math.max(j * FN, Math.floor((Math.min(P[a + 2], P[b + 2], P[c + 2]) - E) / FINE)), g1 = Math.min(j * FN + FN - 1, Math.floor((Math.max(P[a + 2], P[b + 2], P[c + 2]) + E) / FINE));
      for (let f = f0; f <= f1; f++) for (let g = g0; g <= g1; g++) sub[(f - i * FN) * FN + (g - j * FN)].push(t); }
    fine.set(k, sub.map(A => Int32Array.from(A))); }
  //   같은 칸은 가장 가까운 면 찾기용 3D 상자(가로 BIN m · 높이 BIN m)로도 나눔 — 칸 목록의 삼각형만(후보가 같아 결과가 같다) · 가장자리 상자는 바깥으로 끝없이(밖의 점도 아래 한계가 맞다)
  const bins = new Map(), BX = Math.ceil((TERR.CELL + 2 * TERR.PAD) / BIN - 1e-9);
  for (const k of fine.keys()) { const L = cells.get(k), i = Math.floor(k / 65537 + 0.5), j = k - i * 65537, ox = i * TERR.CELL - TERR.PAD, oz = j * TERR.CELL - TERR.PAD;
    let oy = Infinity, ty = -Infinity; for (const t of L) { oy = Math.min(oy, Y0[t]); ty = Math.max(ty, Y1[t]); } const BY = Math.max(1, Math.ceil((ty - oy) / BIN));
    const cl = (v, m) => Math.min(m - 1, Math.max(0, v)), A = Array.from({ length: BX * BX * BY }, () => []);
    for (const t of L) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const f0 = cl(Math.floor((Math.min(P[a], P[b], P[c]) - ox) / BIN), BX), f1 = cl(Math.floor((Math.max(P[a], P[b], P[c]) - ox) / BIN), BX), g0 = cl(Math.floor((Math.min(P[a + 2], P[b + 2], P[c + 2]) - oz) / BIN), BX), g1 = cl(Math.floor((Math.max(P[a + 2], P[b + 2], P[c + 2]) - oz) / BIN), BX);
      const h0 = cl(Math.floor((Y0[t] - oy) / BIN), BY), h1 = cl(Math.floor((Y1[t] - oy) / BIN), BY);
      for (let f = f0; f <= f1; f++) for (let g = g0; g <= g1; g++) for (let h = h0; h <= h1; h++) A[(f * BX + g) * BY + h].push(t); }
    bins.set(k, { ox, oy, oz, BX, BY, A: A.map(x => Int32Array.from(x)) }); }
  return { P, I, N, n, cells, slabs, fine, bins, Y0, Y1, stamp: new Uint32Array(n), q: 0, seen: new Uint32Array(n), sq: 0, id: J.id, part: J.triPart || null };
}
const BIN = 0.25;
// 3D 상자로 가까운 것부터: 점의 상자에서 고리(체비쇼프 거리 r)로 넓혀 가며, 상자까지의 거리가 지금 가장 가까운 거리보다 크면 건너뛰고 고리 전체가 멀면 멈춘다
function nearBins(B, x, y, z, visit, maxD = Infinity) { const { ox, oy, oz, BX, BY, A } = B, cl = (v, m) => Math.min(m - 1, Math.max(0, v));
  const ci = cl(Math.floor((x - ox) / BIN), BX), cj = cl(Math.floor((z - oz) / BIN), BX), ck = cl(Math.floor((y - oy) / BIN), BY);
  const gap = (p, o, idx, m) => { const lo = idx === 0 ? -Infinity : o + idx * BIN, hi = idx === m - 1 ? Infinity : o + (idx + 1) * BIN; return p < lo ? lo - p : p > hi ? p - hi : 0; };
  let d = maxD; const R = Math.max(BX, BY);
  for (let r = 0; r <= R; r++) { if (r > 0 && (r - 1) * BIN > d) break;
    for (let a = Math.max(0, ci - r); a <= Math.min(BX - 1, ci + r); a++) { const ga = gap(x, ox, a, BX), ra = Math.abs(a - ci);
      for (let b = Math.max(0, cj - r); b <= Math.min(BX - 1, cj + r); b++) { const gb = gap(z, oz, b, BX), rab = Math.max(ra, Math.abs(b - cj));
        for (let c = Math.max(0, ck - r); c <= Math.min(BY - 1, ck + r); c++) { if (Math.max(rab, Math.abs(c - ck)) !== r) continue; const L = A[(a * BX + b) * BY + c]; if (!L.length) continue;
          const gc = gap(y, oy, c, BY); if (Math.hypot(ga, gb, gc) > d) continue; d = Math.min(maxD, visit(L)); } } } } }
// 가까운 면 찾기: 3D 상자가 있는 칸은 그것으로, 없으면 높이 층으로(같은 삼각형을 두 번 보지 않게 T.seen)
function nearTris(T, x, z, y, visit, maxD = Infinity) { T.sq++; const B = T.bins.get(key(Math.floor(x / TERR.CELL), Math.floor(z / TERR.CELL))); if (B) nearBins(B, x, y, z, visit, maxD); else nearSlabs(T, x, z, y, visit); }
const FINE = 0.1, FINE_MIN = 64;
// 감김 수가 볼 삼각형: 작은 칸이 있으면 그 작은 칸, 없으면 1m 칸
function crossCell(T, x, z) { const i = Math.floor(x / TERR.CELL), j = Math.floor(z / TERR.CELL), k = key(i, j), S = T.fine.get(k); if (!S) return T.cells.get(k) || NONE; const FN = Math.round(TERR.CELL / FINE);
  const f = Math.min(FN - 1, Math.max(0, Math.floor(x / FINE) - i * FN)), g = Math.min(FN - 1, Math.max(0, Math.floor(z / FINE) - j * FN)); return S[f * FN + g]; }
const NONE = new Int32Array(0), SLAB = 0.5;
// 높이 y에서 가까운 층부터 — visit(삼각형 목록)이 지금 가장 가까운 거리를 돌려주면 그보다 높이 차가 큰 층은 보지 않는다(결과는 칸 전체를 본 것과 같다 — 같은 거리면 작은 삼각형 번호)
function nearSlabs(T, x, z, y, visit) { const S = T.slabs.get(key(Math.floor(x / TERR.CELL), Math.floor(z / TERR.CELL))); if (!S) return; const q0 = Math.floor(y / SLAB); let d = visit(S.get(q0) || NONE);
  for (let k = 1; k < 400; k++) { const up = (q0 + k) * SLAB - y, dn = y - (q0 - k + 1) * SLAB; if (up >= d && dn >= d) break; if (up < d) d = visit(S.get(q0 + k) || NONE); if (dn < d) d = visit(S.get(q0 - k) || NONE); } }
export const terrCell = (T, x, z) => T.cells.get(key(Math.floor(x / TERR.CELL), Math.floor(z / TERR.CELL))) || NONE;
// (x,z)가 삼각형 t의 가로 투영 안이면 그 자리의 면 높이, 아니면 NaN(가장자리 1e-9 포함)
function triY(T, t, x, z) { const P = T.P, I = T.I, a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ny = T.N[t * 3 + 1]; if (Math.abs(ny) < 1e-6) return NaN;
  const d1 = (P[b] - P[a]) * (z - P[a + 2]) - (P[b + 2] - P[a + 2]) * (x - P[a]), d2 = (P[c] - P[b]) * (z - P[b + 2]) - (P[c + 2] - P[b + 2]) * (x - P[b]), d3 = (P[a] - P[c]) * (z - P[c + 2]) - (P[a + 2] - P[c + 2]) * (x - P[c]), e = 1e-9;
  if ((d1 < -e || d2 < -e || d3 < -e) && (d1 > e || d2 > e || d3 > e)) return NaN;
  return P[a + 1] - (T.N[t * 3] * (x - P[a]) + T.N[t * 3 + 2] * (z - P[a + 2])) / ny; }
// (x,z)에서 yMax 아래 가장 높은 걷는 면 — { y, t, n } 또는 null
export function terrGround(T, x, z, yMax, minNy = TERR.WALK_NY) { let best = null;
  for (const t of crossCell(T, x, z)) { if (T.N[t * 3 + 1] < minNy) continue; const y = triY(T, t, x, z); if (!(y <= yMax + 1e-6) || (best && y <= best.y)) continue; best = { y, t }; }
  if (best) best.n = V(T.N[best.t * 3], T.N[best.t * 3 + 1], T.N[best.t * 3 + 2]); return best; }
// 점 위로 지나는 면의 감김 수(위로 쏜 반직선이 지나는 면: 위를 보는 면(나감) +1 · 아래를 보는 면(들어옴) −1 — 같은 높이·같은 쪽 둘은 한 번으로(이웃 삼각형의 모서리)).
//   1 이상이면 바위 안. 겹친 조각(조각한 턱이 본 바위에 겹쳐 붙음)이 있어 홀짝(짝수 번 지나면 밖)은 틀린다 — 400곳 가운데 2곳(p3d-0.23.0 시험)
function upCross(T, x, y, z, down = false) { const ys = []; for (const t of crossCell(T, x, z)) { if (down ? T.Y0[t] >= y : T.Y1[t] <= y) continue; const h = triY(T, t, x, z); if (down ? h < y : h > y) ys.push([h, (T.N[t * 3 + 1] > 0) !== down ? 1 : -1]); } ys.sort((a, b) => (down ? b[0] - a[0] : a[0] - b[0]));
  let w = 0, last = NaN, ls = 0; for (const [h, sg] of ys) { if (!(Math.abs(h - last) <= 1e-5) || sg !== ls) w += sg; last = h; ls = sg; } return { w, top: ys.length ? ys[0][0] : null }; }
// 시험용: 위로·아래로 쏜 감김 수(닫힌 면이면 같다)
export const terrWind = (T, p, down = false) => upCross(T, p.x, p.y, p.z, down).w;
// 점에서 삼각형 t의 가장 가까운 점(Ericson 5.1.5) → out(배열 3)
function closest(T, t, px, py, pz, out) { const P = T.P, I = T.I, a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
  const ax = P[a], ay = P[a + 1], az = P[a + 2], abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az, acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const set = (u, v) => { out[0] = ax + abx * u + acx * v; out[1] = ay + aby * u + acy * v; out[2] = az + abz * u + acz * v; };
  if (d1 <= 0 && d2 <= 0) return set(0, 0);
  const bpx = px - P[b], bpy = py - P[b + 1], bpz = pz - P[b + 2], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return set(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(d1 / (d1 - d3), 0);
  const cpx = px - P[c], cpy = py - P[c + 1], cpz = pz - P[c + 2], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return set(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return set(1 - w, w); }
  const den = 1 / (va + vb + vc); return set(vb * den, vc * den); }
const C = [0, 0, 0];
// 점에서 가장 가까운 면의 점(그 칸 안 — PAD 안에서만 믿을 수 있다) — { d, p:[x,y,z], t } 또는 null
//   maxD: 그보다 먼 면은 찾지 않아도 되면(돌려준 것이 maxD 이상이거나 null일 수 있다 — maxD 안의 답은 같다)
export function terrNearest(T, p, filter = null, maxD = Infinity) { let best = null;
  nearTris(T, p.x, p.z, p.y, L => { for (const t of L) { if (T.seen[t] === T.sq) continue; T.seen[t] = T.sq; if (best && (T.Y0[t] - p.y >= best.d || p.y - T.Y1[t] >= best.d)) continue; if (filter && !filter(t)) continue; closest(T, t, p.x, p.y, p.z, C); const d = Math.hypot(p.x - C[0], p.y - C[1], p.z - C[2]); if (!best || d < best.d || (d === best.d && t < best.t)) best = { d, p: [C[0], C[1], C[2]], t }; } return best ? best.d : Infinity; }, maxD);
  return best; }
// 점이 바위 안이거나 면에서 r 안이면 { p(가장 가까운 면의 점), inside, d } — 아니면 null
export function terrSolid(T, p, r = 0) { const u = upCross(T, p.x, p.y, p.z), inside = u.w > 0;
  if (!inside && r <= 0) return null; const nb = terrNearest(T, p, null, inside ? Infinity : r); if (inside) return { inside, d: nb ? nb.d : 0, p: nb && nb.d < TERR.PAD ? nb.p : [p.x, u.top, p.z] };
  return nb && nb.d < r ? { inside, d: nb.d, p: nb.p } : null; }
// 선분 a → b가 처음 닿는 면까지의 비율(0~1, 닿지 않으면 1) — 가로 칸을 선을 따라 걷는다(Amanatides–Woo)
// 맞은 삼각형은 T.hitTri(p3d-0.23.1 — 발 자리가 면의 법선을 읽음 · 안 맞으면 -1)
export function terrRay(T, a, b) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, P = T.P, I = T.I; let best = 1; const q = ++T.q; T.hitTri = -1;
  const test = L => { for (const t of L) { if (T.stamp[t] === q) continue; T.stamp[t] = q; const i0 = I[t * 3] * 3, i1 = I[t * 3 + 1] * 3, i2 = I[t * 3 + 2] * 3;
    const e1x = P[i1] - P[i0], e1y = P[i1 + 1] - P[i0 + 1], e1z = P[i1 + 2] - P[i0 + 2], e2x = P[i2] - P[i0], e2y = P[i2 + 1] - P[i0 + 1], e2z = P[i2 + 2] - P[i0 + 2];
    const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-12) continue;
    const f = 1 / det, sx = a.x - P[i0], sy = a.y - P[i0 + 1], sz = a.z - P[i0 + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < 0 || u + v > 1) continue;
    const s = f * (e2x * qx + e2y * qy + e2z * qz); if (s > 0 && s < best) { best = s; T.hitTri = t; } } };
  const S = TERR.CELL; let i = Math.floor(a.x / S), j = Math.floor(a.z / S); const i1 = Math.floor(b.x / S), j1 = Math.floor(b.z / S), si = Math.sign(dx), sj = Math.sign(dz);
  let tx = dx ? ((si > 0 ? (i + 1) * S - a.x : a.x - i * S) / Math.abs(dx)) : Infinity, tz = dz ? ((sj > 0 ? (j + 1) * S - a.z : a.z - j * S) / Math.abs(dz)) : Infinity; const ddx = dx ? S / Math.abs(dx) : Infinity, ddz = dz ? S / Math.abs(dz) : Infinity;
  for (let k = 0; k < 4096; k++) { const L = T.cells.get(key(i, j)); if (L) test(L); if (Math.min(tx, tz) > best) break; if (i === i1 && j === j1) break; if (tx < tz) { i += si; tx += ddx; } else { j += sj; tz += ddz; } }
  return best; }
// 몸 원기둥(반지름 r, y0+stepUp ~ y1)이 가파른 면(걷는 면이 아닌 것)에 들면 가로로 밀어낸다 — 높이를 0.2m씩 재어 가장 깊은 것부터(세 번까지). 민 것 { nx, nz } 또는 null
//   높이마다 가장 가까운 가파른 면 하나: 그 앞이면 가로 거리 r 안일 때 r − 거리만큼 · 뒤이고 점이 바위 안이면(감김 수) 그 면 바깥쪽으로 거리 + r만큼
export function terrPush(T, pos, r, y0, y1, stepUp) { let hit = null; const lo = y0 + stepUp, hs = [];
  for (let y = lo; y < y1; y += 0.2) hs.push(y); hs.push(y1);
  for (let it = 0; it < 3; it++) { let worst = null;
    for (const y of hs) { let nb = null;
      nearTris(T, pos.x, pos.z, y, L => { for (const t of L) { if (T.seen[t] === T.sq) continue; T.seen[t] = T.sq; if (T.N[t * 3 + 1] >= TERR.WALK_NY || T.Y1[t] < lo - 1e-6 || T.Y0[t] > y1 + 1e-6 || (nb && (T.Y0[t] - y >= nb.d || y - T.Y1[t] >= nb.d))) continue; closest(T, t, pos.x, y, pos.z, C); if (C[1] < lo - 1e-6 || C[1] > y1 + 1e-6) continue;
        const d = Math.hypot(pos.x - C[0], y - C[1], pos.z - C[2]); if (!nb || d < nb.d || (d === nb.d && t < nb.t)) nb = { d, t, cx: C[0], cz: C[2], cy: C[1] }; } return nb ? nb.d : Infinity; });
      if (!nb) continue; const t = nb.t, nx = T.N[t * 3], nz = T.N[t * 3 + 2], nxz = Math.hypot(nx, nz); if (nxz < 1e-6) continue;
      const hx = pos.x - nb.cx, hz = pos.z - nb.cz, hd = Math.hypot(hx, hz), front = hx * nx + (y - nb.cy) * T.N[t * 3 + 1] + hz * nz >= 0;
      let s, dx, dz; if (!front && upCross(T, pos.x, y, pos.z).w > 0) { s = hd + r; dx = nx / nxz; dz = nz / nxz; } else { if (nb.d >= r || hd < 1e-6) continue; s = r - hd; dx = hx / hd; dz = hz / hd; }
      if (s > 1e-6 && (!worst || s > worst.s)) worst = { s, dx, dz }; }
    if (!worst) break; pos.x += worst.dx * worst.s; pos.z += worst.dz * worst.s; hit = { nx: worst.dx, nz: worst.dz }; }
  return hit; }
// 상자 함수가 돌려주는 "닿은 것" 자리에 쓰는 바위 조각(그 점 둘레 1m — 넓은 면으로 본다 · min=max 높이 = 면 높이)
export const terrBox = (x, y, z, n = null) => ({ name: '바위', kind: 'terrain', terrain: true, min: V(x - 0.5, y - 1, z - 0.5), max: V(x + 0.5, y, z + 0.5), n });
// 점에 닿은 면 조각(클립 등반의 solid 자리) — min=max = 가장 가까운 면의 점(앞면 = 그 점 · clearNeed가 그 점에서 바깥으로 민다)
export const terrSolidBox = h => ({ name: '바위', kind: 'terrain', terrain: true, min: V(h.p[0], h.p[1], h.p[2]), max: V(h.p[0], h.p[1], h.p[2]) });

// ── 손 턱 선 찾기(맵 모양에서) ── tools/terrain_lib.mjs(GPT 충돌 GLB)와 src/natrock.js(시험 바위)가 함께 쓴다 · p3d-0.22.3 계산 그대로(p3d-0.23.1에 여기로 옮김)
//   두 삼각형이 나눈 모서리 가운데 한쪽이 윗면 · 다른 쪽이 가파른 면이고 볼록(윗면의 남은 꼭짓점이 가파른 면 뒤)
//   문턱(실험값): TOP_NY = 윗면 법선 y 하한 · SIDE_NY = 가파른 면 |법선 y| 상한 · DEPTH = 윗면이 모서리에서 안쪽으로 든 깊이 하한 · LEN = 모서리 길이 하한
//   p3d-0.23.1 SIDE_NY 0.35 → 0.5: 슬랩(60~70°)의 턱도 손 턱 — 바위 시험장 아래 슬랩 66°·꼭대기 둥근 곳에 턱이 하나도 안 잡히던 것(GPT 화강암 904 → 1288 · 절벽 1677 → 2054 · 설산 559 → 944)
export const LIP = { TOP_NY: 0.6, SIDE_NY: 0.5, DEPTH: 0.03, LEN: 0.15 };
export function findLips(P, I, H = LIP) { const nt = I.length / 3, X = i => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a), nz = a => { const l = len(a) || 1; return a.map(x => x / l); };
  const N = []; for (let t = 0; t < nt; t++) { const a = X(I[3 * t]), b = X(I[3 * t + 1]), c = X(I[3 * t + 2]); N.push(nz(cross(sub(b, a), sub(c, a)))); }
  const E = new Map(); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = I[3 * t + k], b = I[3 * t + (k + 1) % 3], kk = a < b ? a + ',' + b : b + ',' + a; if (!E.has(kk)) E.set(kk, []); E.get(kk).push(t); }
  const holds = []; let open = 0;
  for (const [kk, ts] of E) { if (ts.length !== 2) { open++; continue; } const [a, b] = kk.split(',').map(Number), A = X(a), B = X(b);
    for (const [ti, si] of [[ts[0], ts[1]], [ts[1], ts[0]]]) { const nt_ = N[ti], ns = N[si]; if (nt_[1] < H.TOP_NY || Math.abs(ns[1]) > H.SIDE_NY) continue;
      const far = [I[3 * ti], I[3 * ti + 1], I[3 * ti + 2]].find(v => v !== a && v !== b), mid = A.map((x, i) => (x + B[i]) / 2), toFar = sub(X(far), mid);
      // 볼록이 아니면(윗면이 가파른 면 앞) 뺌
      if (dot(ns, toFar) > -1e-4) continue;
      const n = nz([ns[0], 0, ns[2]]), d = -dot(toFar, n), L = len(sub(B, A));
      if (d < H.DEPTH || L < H.LEN) continue;
      holds.push({ a: A, b: B, n: n.map(x => +x.toFixed(4)), depth: +d.toFixed(3), tri: ti }); break; } }
  return { holds, open }; }

// ── 자연 지형 맵 ── terrain.json → 게임 지형(바닥 상자 + 손 턱 돌린 상자 + world.terrain) · 시작·도착은 맵 자료
export function holdBox(h, i) { const a = V(...h.a), b = V(...h.b), u = b.clone().sub(a), L = u.length(); u.normalize();
  const normal = V(h.n[0], 0, h.n[2]); normal.addScaledVector(u, -normal.dot(u)).normalize(); const v = new THREE.Vector3().crossVectors(normal, u); if (v.y < 0) { v.negate(); u.negate(); }
  const hz = Math.min(h.depth, TERR.HOLD_D) / 2, hy = TERR.HOLD_H / 2, mid = a.clone().add(b).multiplyScalar(0.5), origin = mid.clone().addScaledVector(v, -hy).addScaledVector(normal, -hz), half = V(L / 2, hy, hz);
  const ext = V(Math.abs(u.x) * half.x + Math.abs(v.x) * hy + Math.abs(normal.x) * hz, Math.abs(u.y) * half.x + Math.abs(v.y) * hy + Math.abs(normal.y) * hz, Math.abs(u.z) * half.x + Math.abs(v.z) * hy + Math.abs(normal.z) * hz);
  return { name: `턱 ${i}`, kind: 'ledge', hidden: true, terrHold: i, depth: h.depth, face: normal.clone(), arenaPad: 1, min: origin.clone().sub(ext), max: origin.clone().add(ext),
    arenaRotation: { angle: Math.asin(Math.max(-1, Math.min(1, u.y))), origin, u, v, normal, half, localBox: { min: half.clone().negate(), max: half } } }; }
export function makeTerrainWorld(J) {
  const T = makeTerrain(J), boxes = [{ name: '바닥', min: V(-40, -1, -40), max: V(40, 0, 40), kind: 'floor', hidden: true }], out = (p, dx, dy, dz) => terrSolid(T, V(p.x + dx, p.y + dy, p.z + dz));
  // 손이 들어갈 자리: 턱 위(손가락이 얹힐 곳 — 모서리 위 3cm, 안쪽 1cm)와 앞(손바닥 — 앞 4cm, 아래 3cm)이 바위 밖이어야
  let drop = 0; J.holds.forEach((h, i) => { const m = V((h.a[0] + h.b[0]) / 2, (h.a[1] + h.b[1]) / 2, (h.a[2] + h.b[2]) / 2), n = h.n;
    if (out(m, -n[0] * 0.01, 0.03, -n[2] * 0.01) || out(m, n[0] * 0.04, -0.03, n[2] * 0.04)) { drop++; return; } boxes.push(holdBox(h, i)); });
  // p3d-0.23.5 정상이 길마다 따로(암장 R1 goals)면 도착 범위 = 그 정상들을 다 덮는 상자(높이는 가장 낮은 정상)
  const GL = J.goals && J.goals.length > 1 ? J.goals : null;
  const sp = J.spawn, g = J.goal, R = 1.5, route = (J.route || []).flatMap(r => r.stops.map(s => ({ id: `${r.id}:${s.id}`, feature: s.kind || s.action, limbs: /smear|foot|start/.test(s.action) ? ['foot'] : ['hand'], p: V(...s.p) })));
  // p3d-0.24.0 하켄 판(src/pitonwall.js): 실금이 있으면 하켄 박기·로프(src/piton.js)가 켜진다
  return { boxes, custom: true, terrain: T, terrainInfo: { holds: J.holds.length, dropped: drop }, pitMap: J.seams ? { seams: J.seams, count: J.piton?.count ?? 16, belay: J.piton?.belay || null, sections: J.piton?.sections || null, base: null, sig: null } : null, alley: { id: J.id, rev: J.revision, title: J.title, route, trav: null, terrain: true,
    landing: GL ? { min: V(Math.min(...GL.map(q => q[0])) - R, Math.min(...GL.map(q => q[1])), Math.min(...GL.map(q => q[2])) - R), max: V(Math.max(...GL.map(q => q[0])) + R, Math.max(...GL.map(q => q[1])) + 2, Math.max(...GL.map(q => q[2])) + R) } : { min: V(g[0] - R, g[1], g[2] - R), max: V(g[0] + R, g[1] + 2, g[2] + R) } }, spawn: { pos: [sp[0], sp[1], sp[2]], yaw: Math.PI } };
}
export const isTerrainData = J => !!(J && Array.isArray(J.verts) && Array.isArray(J.tris) && Array.isArray(J.holds));
