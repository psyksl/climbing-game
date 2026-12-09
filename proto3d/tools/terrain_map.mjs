// p3d-0.22.3 자연 지형(GPT R5 rock · cliff · snow)의 충돌 GLB(삼각형 면)를 게임이 읽는 면 자료로 옮긴다 — docs/자연지형_설계_p3d-0.22.2.md
//   terrain.json = 붙인 꼭짓점(게임 좌표 Y-up, mm 반올림) · 삼각형 번호 · 손 턱 선(윗면이 가파른 면과 만나는 볼록한 모서리) · 경로 점 · 시작·도착
//   좌표: 자료 JSON = Blender Z-up → 게임 (x, z, -y) · GLB는 이미 게임 좌표.
// 사용: node tools/terrain_map.mjs <푼 R5 폴더의 rock|cliff|snow 폴더> <출력 폴더>
import fs from 'fs'; import path from 'path';
const [SRC, OUT] = process.argv.slice(2); if (!SRC || !OUT) { console.error('사용: node tools/terrain_map.mjs <rock 폴더> <출력 폴더>'); process.exit(1); }
const NAME = path.basename(path.resolve(SRC)), J = JSON.parse(fs.readFileSync(path.join(SRC, NAME + '.json'), 'utf8'));
// 손 턱 선의 문턱(실험값): TOP_NY = 윗면 법선 y 하한 · SIDE_NY = 가파른 면 |법선 y| 상한 · DEPTH = 윗면이 모서리에서 안쪽으로 든 깊이 하한 · LEN = 모서리 길이 하한
const H = { TOP_NY: 0.6, SIDE_NY: 0.35, DEPTH: 0.03, LEN: 0.15 };
function readGlb(file) { const b = fs.readFileSync(file), L = b.readUInt32LE(12), js = JSON.parse(b.toString('utf8', 20, 20 + L)), bin = 20 + L + 8;
  const acc = i => { const a = js.accessors[i], v = js.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type], sz = { 5126: 4, 5123: 2, 5125: 4 }[a.componentType], st = v.byteStride || sz * n, off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = [];
    for (let k = 0; k < a.count; k++) { const r = []; for (let c = 0; c < n; c++) { const o = off + k * st + c * sz; r.push(a.componentType === 5126 ? b.readFloatLE(o) : a.componentType === 5123 ? b.readUInt16LE(o) : b.readUInt32LE(o)); } out.push(n === 1 ? r[0] : r); }
    return out; };
  return js.nodes.filter(n => n.mesh != null).map(n => { const p = js.meshes[n.mesh].primitives[0]; if (n.rotation || n.scale || n.matrix) throw new Error('노드 변환이 있음: ' + n.name);
    const t = n.translation || [0, 0, 0]; return { name: n.name, pos: acc(p.attributes.POSITION).map(q => q.map((x, i) => x + t[i])), idx: p.indices != null ? acc(p.indices) : null }; }); }
const B2G = p => [p[0], p[2], -p[1]];
// 꼭짓점 붙이기(1mm) · 조각 이름은 삼각형마다
const V = [], key = new Map(), T = [], part = [], parts = [];
for (const m of readGlb(path.join(SRC, NAME + '_Collision.glb'))) { parts.push(m.name); const id = q => { const r = q.map(x => Math.round(x * 1000)), k = r.join(','); if (!key.has(k)) { key.set(k, V.length); V.push(r.map(x => x / 1000)); } return key.get(k); };
  const idx = m.idx || m.pos.map((_, i) => i); for (let t = 0; t < idx.length; t += 3) { const a = id(m.pos[idx[t]]), b = id(m.pos[idx[t + 1]]), c = id(m.pos[idx[t + 2]]); if (a === b || b === c || a === c) continue; T.push([a, b, c]); part.push(parts.length - 1); } }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a), nz = a => { const l = len(a) || 1; return a.map(x => x / l); };
const N = T.map(([a, b, c]) => nz(cross(sub(V[b], V[a]), sub(V[c], V[a]))));
// 손 턱 선: 두 삼각형이 나눈 모서리 가운데 한쪽이 윗면 · 다른 쪽이 가파른 면이고 볼록(윗면의 남은 꼭짓점이 가파른 면 뒤)
const E = new Map(); T.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], kk = a < b ? a + ',' + b : b + ',' + a; if (!E.has(kk)) E.set(kk, []); E.get(kk).push(i); } });
const holds = []; let open = 0;
for (const [kk, ts] of E) { if (ts.length !== 2) { open++; continue; } const [a, b] = kk.split(',').map(Number);
  for (const [ti, si] of [[ts[0], ts[1]], [ts[1], ts[0]]]) { const nt = N[ti], ns = N[si]; if (nt[1] < H.TOP_NY || Math.abs(ns[1]) > H.SIDE_NY) continue;
    const far = T[ti].find(v => v !== a && v !== b), mid = V[a].map((x, i) => (x + V[b][i]) / 2), toFar = sub(V[far], mid);
    if (dot(ns, toFar) > -1e-4) continue; // 볼록이 아님(윗면이 가파른 면 앞)
    const n = nz([ns[0], 0, ns[2]]), d = -dot(toFar, n), L = len(sub(V[b], V[a]));
    if (d < H.DEPTH || L < H.LEN) continue;
    holds.push({ a: V[a], b: V[b], n: n.map(x => +x.toFixed(4)), depth: +d.toFixed(3), part: parts[part[ti]] }); break; } }
const route = J.routes.map(r => ({ id: r.id, label: r.label, stops: r.stops.map(s => ({ id: s.id, label: s.label, action: s.action, kind: s.contact_kind || null, p: B2G(s.p), n: s.normal ? B2G(s.normal) : null })) }));
const out = { id: J.id, revision: J.revision, title: J.title, subtitle: J.subtitle, height: J.height, unit: 'meter', coordinate_system: 'game Y-up (= Blender (x, z, -y))', source: NAME + '_Collision.glb',
  thresholds: H, parts, verts: V.flat(), tris: T.flat(), triPart: part, holds, route, spawn: B2G(J.start_position), goal: B2G(J.goal_position), zones: (J.zones || []).map(z => ({ id: z.id, behavior: z.behavior, min: B2G(z.min), max: B2G(z.max) })) };
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'terrain.json'), JSON.stringify(out)); fs.copyFileSync(path.join(SRC, NAME + '.glb'), path.join(OUT, NAME + '.glb'));
const hl = holds.reduce((s, h) => s + len(sub(h.b, h.a)), 0), hist = {}; for (const h of holds) { const y = Math.floor((h.a[1] + h.b[1]) / 2); hist[y] = (hist[y] || 0) + 1; }
console.log(`${J.title} · 꼭짓점 ${V.length} · 삼각형 ${T.length} · 열린 모서리 ${open} · 손 턱 선 ${holds.length}(길이 ${hl.toFixed(0)}m) · 높이별 ${JSON.stringify(hist)} · 경로 ${route.length}`);
