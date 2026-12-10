// p3d-0.22.0 부두 사무동 R5(GPT 0.18.36 인수 묶음 05_MAPS/Climbing_Maps_Claude_R5.zip의 building/)를 골목 자료 형식으로 옮긴다.
//   충돌 GLB(삼각형) → 이어진 조각마다 축 정렬 상자(거의 모두 상자 — 원통·난간은 감싸는 상자로 어림) = alley-collision.json
//   손발 접촉 = 이름으로 고른 구조면(창턱·돌 인방·띠·두겁·테라스 턱 …) = alley-map.json의 features(kind·hand·normal을 자료에 적음)
//   경로 예시(routes)의 점 = route(디버그 표시) · 배수관(pole_climb) = traversal.json(세로 배관 pole.js와 같은 꼴)
//   좌표: 자료 JSON = Blender Z-up · GLB = Y-up(게임 좌표 그대로) → 상자는 Blender로 되돌려 적는다(골목 자료와 같게 — alley.js가 (x,z,-y)로 바꿈).
// p3d-0.22.3 R6(2026-12-10 인수 02_MAPS/Climbing_Maps_Claude_R6.zip)도 같은 도구로 옮긴다 — 맵 id는 개정 번호 없이 quay-office, 개정은 revision · GLB 이름에 붙임.
// 사용: node tools/r5_map.mjs <푼 R5·R6 폴더의 building/> <출력 폴더>
import fs from 'fs'; import path from 'path';
const [SRC, OUT] = process.argv.slice(2); if (!SRC || !OUT) { console.error('사용: node tools/r5_map.mjs <building 폴더> <출력 폴더>'); process.exit(1); }
const J = JSON.parse(fs.readFileSync(path.join(SRC, 'building.json'), 'utf8'));
// GLB 읽기(바깥 라이브러리 없이 — 위치·번호만)
function readGlb(file) { const b = fs.readFileSync(file), L = b.readUInt32LE(12), js = JSON.parse(b.toString('utf8', 20, 20 + L)), bin = 20 + L + 8;
  const acc = i => { const a = js.accessors[i], v = js.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type], sz = { 5126: 4, 5123: 2, 5125: 4 }[a.componentType], st = v.byteStride || sz * n, off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = [];
    for (let k = 0; k < a.count; k++) { const r = []; for (let c = 0; c < n; c++) { const o = off + k * st + c * sz; r.push(a.componentType === 5126 ? b.readFloatLE(o) : a.componentType === 5123 ? b.readUInt16LE(o) : b.readUInt32LE(o)); } out.push(n === 1 ? r[0] : r); }
    return out; };
  return js.nodes.filter(n => n.mesh != null).map(n => { const p = js.meshes[n.mesh].primitives[0]; if (n.rotation || n.scale || n.matrix) throw new Error('노드 변환이 있음: ' + n.name);
    const t = n.translation || [0, 0, 0]; return { name: n.name, pos: acc(p.attributes.POSITION).map(q => q.map((x, i) => x + t[i])), idx: acc(p.indices) }; }); }
// 이어진 조각(같은 자리 꼭짓점 + 삼각형)마다 감싸는 상자 · 상자 모양인지(꼭짓점 8자리 · 축마다 값 둘)
function pieces(m) { const par = m.pos.map((_, i) => i), f = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }, key = new Map();
  m.pos.forEach((q, i) => { const k = q.map(x => x.toFixed(4)).join(','); if (key.has(k)) par[f(i)] = f(key.get(k)); else key.set(k, i); });
  for (let t = 0; t < m.idx.length; t += 3) { par[f(m.idx[t + 1])] = f(m.idx[t]); par[f(m.idx[t + 2])] = f(m.idx[t]); }
  const g = new Map(); m.pos.forEach((q, i) => { const r = f(i); if (!g.has(r)) g.set(r, []); g.get(r).push(q); });
  return [...g.values()].map(P => { const mn = [0, 1, 2].map(k => Math.min(...P.map(q => q[k]))), mx = [0, 1, 2].map(k => Math.max(...P.map(q => q[k])));
    const u = new Set(P.map(q => q.map(x => x.toFixed(4)).join(','))), axv = [0, 1, 2].map(k => new Set(P.map(q => q[k].toFixed(4))).size);
    return { mn, mx, box: u.size === 8 && axv.every(n => n === 2) }; })
    .sort((a, b) => a.mn[1] - b.mn[1] || a.mn[0] - b.mn[0]); }
// 게임(Y-up) → Blender(Z-up): (x, y, z)_game = (x, z_b, -y_b) → (x_b, y_b, z_b) = (x, -z, y)
const toB = (mn, mx) => ({ min: [mn[0], -mx[2], mn[1]].map(r3), max: [mx[0], -mn[2], mx[1]].map(r3) }); function r3(v) { return Math.round(v * 1000) / 1000; }
// 손발 접촉으로 쓰는 구조면(GPT README 6: 창유리·문·창살·얇은 벽돌 표면은 손 후보에서 뺀다).
//   kind: block = 윗면에 올라설 수 있음 · ledge = 잡는 턱(올라설 면 아님) · hand = 손으로 잡힘(아니면 발만) · 벽 방향 = 사무동 정면(+z 게임 = Blender -y)
const FRONT = [0, -1, 0];
const CONTACT = {
  'Loading dock': { kind: 'block', hand: true }, 'Mechanical condenser': { kind: 'block', hand: true }, 'Loading canopy sheet': { kind: 'block', hand: true },
  'Limestone window sill': { kind: 'block', hand: true }, 'Stone lintel on brick piers': { kind: 'ledge', hand: true }, 'Structural stringcourse': { kind: 'ledge', hand: true },
  'Former hoist landing': { kind: 'block', hand: true }, 'Terrace edge coping': { kind: 'block', hand: true }, 'Upper service loggia': { kind: 'block', hand: true },
  'Coped warehouse parapet': { kind: 'block', hand: true }, 'Quay plinth band': { kind: 'block', hand: true }, 'Granite plinth': { kind: 'block', hand: false },
  'Annex continuous floor band': { kind: 'block', hand: true }, 'Annex outside terrace': { kind: 'block', hand: true }, 'West office setback': { kind: 'block', hand: true },
};
const coll = [], features = []; let nBox = 0, nApprox = 0;
for (const m of readGlb(path.join(SRC, 'building_Collision.glb'))) { const P = pieces(m);
  P.forEach((p, i) => { const id = P.length > 1 ? `${m.name} ${i + 1}` : m.name, b = toB(p.mn, p.mx); if (p.box) nBox++; else nApprox++;
    const c = CONTACT[m.name]; if (c) features.push({ id, material: m.name, ...b, kind: c.kind, hand: c.hand, normal: FRONT });
    else coll.push({ id, kind: 'block', ...b, ...(p.box ? {} : { approx: 'bounding box of non-box piece' }) }); }); }
// 경로 예시의 점 → route(가장 가까운 접촉 부위 · 손발) · 배수관 → traversal
const dist = (p, f) => Math.hypot(...[0, 1, 2].map(k => Math.max(f.min[k] - p[k], 0, p[k] - f.max[k])));
// p3d-0.22.2 배수관 꼭대기에서 건너 잡을 발판(pole.js topHang) — 배수관 1은 저층동 옥상 앞 띠(6.2) · 배수관 2·3은 아직(2는 하역 문 앞 발판을 뚫음 — README)
const UPPER = { podium_drain: 'Quay plinth band', ...(J.revision >= 6 ? { loading_return: 'Former hoist landing' } : {}) };
const route = [], inter = [], seen = new Set();
for (const R of J.routes) for (const s of R.stops) { if (!s.p || seen.has(s.id)) continue; seen.add(s.id);
  if (s.action === 'pole_climb' && s.axis) { const [a, b] = s.axis, n = s.normal || FRONT;
    inter.push({ id: s.id, action: 'pole_climb', label: s.label, entry: [a[0] + n[0] * 0.9, a[1] + n[1] * 0.9, a[2]], target: b, geometry: { a, b, radius: s.radius, approach_normal: n, exit_requires_mantle: true, ...(UPPER[s.id] ? { upper_platform: UPPER[s.id] } : {}) } }); continue; }
  let best = null, bd = 0.35; for (const f of features) { const d = dist(s.p, f); if (d < bd) { bd = d; best = f; } }
  if (!best) continue; const limbs = s.contact_kind === 'foot' ? ['foot'] : s.contact_kind === 'hand' ? ['hand'] : ['hand', 'foot'];
  route.push({ id: s.id, label: s.label, feature: best.id, limbs, point: s.p, normal: s.normal, mode: s.action }); }
// 도착 = 창고동 옥상(goal_position)이 든 지붕 윗면 · 시작 = start_position
const G = J.goal_position, roof = coll.find(c => c.min[0] <= G[0] && c.max[0] >= G[0] && c.min[1] <= G[1] && c.max[1] >= G[1] && Math.abs(c.max[2] - G[2]) < 0.05);
if (!roof) throw new Error('도착 지붕 상자 없음');
const REV = 'R' + J.revision, GLBNAME = `Quay_Office_${REV}.glb`;
const map = { id: 'quay-office', revision: String(J.revision), unit: 'meter', coordinate_system: 'Blender Z-up. GLB/game = (x,z,-y).', title: J.title,
  source: `GPT Climbing_Maps_Claude_${REV} building — converted by tools/r5_map.mjs`, glb: GLBNAME,
  spawn: J.start_position, landing: { min: [roof.min[0] + 0.3, roof.min[1] + 0.3, roof.max[2]], max: [roof.max[0] - 0.3, roof.max[1] - 0.3, roof.max[2] + 0.02] }, features, route };
fs.mkdirSync(OUT, { recursive: true });
const w = (f, v) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, 1));
w('alley-map.json', map); w('alley-collision.json', { id: 'quay-office-collision', coordinate_system: 'Blender Z-up', boxes: coll });
w('traversal.json', { map: 'quay-office', unit: 'meter', coordinate_system: 'Blender Z-up', routes: J.routes.map(r => ({ id: r.id, label: r.label, stops: r.stops.map(s => s.id) })), interactions: inter });
fs.copyFileSync(path.join(SRC, 'building.glb'), path.join(OUT, GLBNAME));
console.log(`상자 ${nBox} · 어림 ${nApprox} · 몸 충돌 ${coll.length} · 접촉 ${features.length}(손 ${features.filter(f => f.hand).length}) · 경로 점 ${route.length} · 배관 ${inter.length} · 도착 지붕 ${roof.id} y ${roof.max[2]}`);
