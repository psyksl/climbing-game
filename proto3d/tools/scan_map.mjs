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
export const SCAN_LAYOUT = [{ asset: 'mountainside', pos: [0, 0, 0], rotY: 0 }, { asset: 'namaqualand_cliff_02', pos: [16.5, 0, -0.4], rotY: -0.25 }];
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

// 물리 면 줄이기(꼭짓점 모으기 — 칸 PHYS(m) 안의 꼭짓점을 평균 한 점으로): 그림은 원본 그물 · 0.05는 손 턱 1/6 붙음·밀기 1.1ms · 0.12는 2/6(물리 면이 거칠어 턱이 묻힘) → 0.08(5/6)
export const PHYS = 0.08;
function cluster(V, T, h = PHYS) { const key = new Map(), sum = [], map = new Int32Array(V.length / 3);
  for (let i = 0; i < map.length; i++) { const k = `${Math.floor(V[3 * i] / h)},${Math.floor(V[3 * i + 1] / h)},${Math.floor(V[3 * i + 2] / h)}`; if (!key.has(k)) { key.set(k, sum.length); sum.push([0, 0, 0, 0]); } const c = key.get(k), s = sum[c]; s[0] += V[3 * i]; s[1] += V[3 * i + 1]; s[2] += V[3 * i + 2]; s[3]++; map[i] = c; }
  const V2 = sum.flatMap(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), seen = new Set(), T2 = [];
  for (let t = 0; t < T.length; t += 3) { const a = map[T[t]], b = map[T[t + 1]], c = map[T[t + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(','); if (seen.has(k)) continue; seen.add(k); T2.push(a, b, c); }
  return { V: V2, T: T2 }; }
const rot = (p, r, t) => { const c = Math.cos(r), s = Math.sin(r); return [c * p[0] + s * p[2] + t[0], p[1] + t[1], -s * p[0] + c * p[2] + t[2]]; };
export function scanMap(layout = SCAN_LAYOUT) { const verts = [], tris = [], triPart = [], holds = [], parts = [], src = [];
  for (const [k, L] of layout.entries()) { const { P, I } = readGltf(L.asset), { V, T } = weld(P, I), C = cluster(V, T), base = verts.length / 3; parts.push(L.asset);
    for (let i = 0; i < C.V.length; i += 3) verts.push(...rot([C.V[i], C.V[i + 1], C.V[i + 2]], L.rotY, L.pos).map(x => +x.toFixed(4)));
    for (let t = 0; t < C.T.length; t += 3) { tris.push(C.T[t] + base, C.T[t + 1] + base, C.T[t + 2] + base); triPart.push(k); }
    const { holds: hs } = scanLips(C.V, C.T); for (const h of hs) { const a = rot(h.a, L.rotY, L.pos), b = rot(h.b, L.rotY, L.pos), n = rot(h.n, L.rotY, [0, 0, 0]);
      if (Math.min(a[1], b[1]) > 0.15) holds.push({ a: a.map(x => +x.toFixed(4)), b: b.map(x => +x.toFixed(4)), n: n.map(x => +x.toFixed(4)), depth: h.depth, part: L.asset }); }
    src.push(`${L.asset} (Poly Haven CC0 · ${RES})`); }
  // 도착 = 가운데 바위(첫째)의 가장 높은 손 턱 · 시작 = 그 바위 앞 6m
  const top = holds.filter(h => h.part === layout[0].asset).sort((p, q) => (q.a[1] + q.b[1]) - (p.a[1] + p.b[1]))[0], gp = top ? top.a.map((x, i) => (x + top.b[i]) / 2) : [0, 5, 0];
  return { id: 'scanrock', revision: 1, title: '바위 시험장(스캔)', subtitle: 'Poly Haven 사진 스캔 · CC0', height: +gp[1].toFixed(2), unit: 'meter', coordinate_system: 'game Y-up', source: src.join(' + '),
    parts, verts, tris, triPart, holds, route: [], spawn: [layout[0].pos[0], 0, layout[0].pos[2] + 6], goal: [gp[0], +(gp[1] - 2.2).toFixed(3), gp[2]], zones: [], openBottom: true, floorGround: true }; }

// 보이는 모델: 바위마다의 glTF(그물 + 질감 jpg)를 GLB 하나로(놓는 자리 = 노드 변환 — 물리 면과 같은 SCAN_LAYOUT · 그물은 원본)
export function scanGlb(layout = SCAN_LAYOUT) { const out = { asset: { version: '2.0', generator: 'p3d scan_map' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [], accessors: [], bufferViews: [], buffers: [] }, chunks = []; let len = 0;
  const put = b => { const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; } const off = len; chunks.push(b); len += b.length; return off; };
  for (const L of layout) { const { g, dir, bins } = readGltf(L.asset), base = { bv: out.bufferViews.length, acc: out.accessors.length, img: out.images.length, smp: out.samplers.length, tex: out.textures.length, mat: out.materials.length, mesh: out.meshes.length };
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
