// p3d-0.23.0 자연 지형 충돌 GLB → 면 자료(terrain.json의 내용) — tools/terrain_map.mjs(파일로 씀)와 tools/alley_build.mjs(MAP=rock|cliff|snow — 빌드에 넣음)가 함께 쓴다.
//   p3d-0.22.3 terrain_map.mjs에 있던 계산을 그대로 옮김(결과 같음). 좌표: 자료 JSON = Blender Z-up → 게임 (x, z, -y) · GLB는 이미 게임 좌표.
import fs from 'fs'; import path from 'path';
import { LIP as H, findLips } from '../src/terrain.js';
export { H };
function readGlb(file) { const b = fs.readFileSync(file), L = b.readUInt32LE(12), js = JSON.parse(b.toString('utf8', 20, 20 + L)), bin = 20 + L + 8;
  const acc = i => { const a = js.accessors[i], v = js.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type], sz = { 5126: 4, 5123: 2, 5125: 4 }[a.componentType], st = v.byteStride || sz * n, off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = [];
    for (let k = 0; k < a.count; k++) { const r = []; for (let c = 0; c < n; c++) { const o = off + k * st + c * sz; r.push(a.componentType === 5126 ? b.readFloatLE(o) : a.componentType === 5123 ? b.readUInt16LE(o) : b.readUInt32LE(o)); } out.push(n === 1 ? r[0] : r); }
    return out; };
  return js.nodes.filter(n => n.mesh != null).map(n => { const p = js.meshes[n.mesh].primitives[0]; if (n.rotation || n.scale || n.matrix) throw new Error('노드 변환이 있음: ' + n.name);
    const t = n.translation || [0, 0, 0]; return { name: n.name, pos: acc(p.attributes.POSITION).map(q => q.map((x, i) => x + t[i])), idx: p.indices != null ? acc(p.indices) : null }; }); }
export const B2G = p => [p[0], p[2], -p[1]];
// p3d-0.23.5 goals = 길마다 정상 점(암장 R1처럼 길마다 top_height_m이 있을 때만 — 도착 범위가 세 정상을 다 덮게)
// SRC = 푼 묶음의 rock|cliff|snow 폴더 → { out(terrain.json 내용), NAME, open(열린 모서리 수), holds, route, J(자료 JSON) }
export function terrainFromFolder(SRC) { const NAME = path.basename(path.resolve(SRC)), J = JSON.parse(fs.readFileSync(path.join(SRC, NAME + '.json'), 'utf8'));
// 꼭짓점 붙이기(1mm) · 조각 이름은 삼각형마다
const V = [], key = new Map(), T = [], part = [], parts = [];
for (const m of readGlb(path.join(SRC, NAME + '_Collision.glb'))) { parts.push(m.name); const id = q => { const r = q.map(x => Math.round(x * 1000)), k = r.join(','); if (!key.has(k)) { key.set(k, V.length); V.push(r.map(x => x / 1000)); } return key.get(k); };
  const idx = m.idx || m.pos.map((_, i) => i); for (let t = 0; t < idx.length; t += 3) { const a = id(m.pos[idx[t]]), b = id(m.pos[idx[t + 1]]), c = id(m.pos[idx[t + 2]]); if (a === b || b === c || a === c) continue; T.push([a, b, c]); part.push(parts.length - 1); } }
// 손 턱 선 = src/terrain.js findLips(같은 계산 · 문턱 LIP)
const { holds: lips, open } = findLips(V.flat(), T.flat(), H), holds = lips.map(h => ({ a: h.a, b: h.b, n: h.n, depth: h.depth, part: parts[part[h.tri]] }));
const route = J.routes.map(r => ({ id: r.id, label: r.label, stops: r.stops.map(s => ({ id: s.id, label: s.label, action: s.action, kind: s.contact_kind || null, p: B2G(s.p), n: s.normal ? B2G(s.normal) : null })) }));
const out = { id: J.id, revision: J.revision, title: J.title, subtitle: J.subtitle, height: J.height, unit: 'meter', coordinate_system: 'game Y-up (= Blender (x, z, -y))', source: NAME + '_Collision.glb',
  thresholds: H, parts, verts: V.flat(), tris: T.flat(), triPart: part, holds, route, spawn: B2G(J.start_position), goal: B2G(J.goal_position), goals: J.routes.every(r => r.top_height_m != null) ? J.routes.map(r => B2G(r.stops[r.stops.length - 1].p)) : null, zones: (J.zones || []).map(z => ({ id: z.id, behavior: z.behavior, min: B2G(z.min), max: B2G(z.max) })) };
// p3d-0.24.1 하켄 암벽(GPT R1): piton_seams(점마다 법선 normals — 곡면) · piton_sections(민벽 높이) · belay_position(땅의 확보자) → 게임 좌표
//   하켄 수는 맵에 없음 → 민벽 높이 합 ÷ 0.4m(요청서의 하켄 간격) + 여유 10(시험 봇이 R1에서 22~25개 씀 — 휜 하켄·촘촘히 박기 몫)
if (J.piton_seams) { const nz = a => { const l = Math.hypot(...a) || 1; return a.map(x => +(x / l).toFixed(5)); };
  out.seams = J.piton_seams.map(s => { const pts = s.points.map(B2G), ns = (s.normals || s.points.map(() => s.normal)).map(n => nz(B2G(n))); return { id: s.id, section: s.section, pts, ns, n: nz(ns.reduce((a, n) => a.map((x, i) => x + n[i]), [0, 0, 0])) }; });
  // p3d-0.24.2 R2: 민벽이 길마다(route) — 길마다 민벽 높이 합 중 큰 값(한 사람은 한 길만 오름) · 길 없는 R1은 모두 한 길
  const secs = J.piton_sections || [], byRoute = {}; for (const c of secs) byRoute[c.route || '-'] = (byRoute[c.route || '-'] || 0) + c.z_to - c.z_from;
  const tall = Math.max(0, ...Object.values(byRoute)) || out.seams.reduce((t, s) => t + Math.abs(s.pts.at(-1)[1] - s.pts[0][1]), 0) / 2;
  // p3d-0.24.1 맵이 piton_count(하켄 수 — 맵 난이도)를 주면 그 값 · 없으면 위 규칙
  out.piton = { count: J.piton_count > 0 ? Math.round(J.piton_count) : Math.ceil(tall / 0.4 - 1e-9) + 10, belay: J.belay_position ? B2G(J.belay_position) : null, sections: secs.map(c => ({ id: c.id, route: c.route || null, y0: c.z_from, y1: c.z_to, x0: c.x_from ?? null, x1: c.x_to ?? null, seams: c.seams })) }; }
return { out, NAME, open, holds, route, J }; }
