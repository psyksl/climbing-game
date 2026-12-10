// GPT 맵 수정 요청(p3d-0.22.3)의 그림 장면: 부두 사무동 R6 기둥 0 · 발판 · 해안 층리절벽 west 위쪽. 그림은 tools/map_shots.mjs로 찍는다.
// 사용: node tools/map_request_spec_r6.mjs <cliff terrain.json(tools/terrain_map.mjs 출력)> <출력 폴더> → <출력>/spec.json
import fs from 'fs'; import path from 'path';
const [TJ, OUTA] = process.argv.slice(2), R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = path.resolve(OUTA);
const Q = R + '/docs/부두사무동_R6', qc = JSON.parse(fs.readFileSync(Q + '/alley-collision.json', 'utf8')), qm = JSON.parse(fs.readFileSync(Q + '/alley-map.json', 'utf8')), GLB = Q + '/Quay_Office_R6.glb';
const g = p => [p[0], p[2], -p[1]], gb = b => ({ min: [b.min[0], b.min[2], -b.max[1]], max: [b.max[0], b.max[2], -b.min[1]] });
const F = id => qc.boxes.find(f => f.id === id) || qm.features.find(f => f.id === id), RED = '#d62828', GRN = '#1b9e3e', YEL = '#e0a800', BLU = '#1f5fbf', ORA = '#f07800';
const box = (id, color, opacity) => ({ ...gb(F(id)), color, opacity });
const pipe = (id, color) => { const b = F(id), x = (b.min[0] + b.max[0]) / 2, y = (b.min[1] + b.max[1]) / 2; return { a: g([x, y, b.min[2]]), b: g([x, y, b.max[2]]), r: 0.09, color }; };
const band = (x0, x1, z, color) => ({ ...gb({ min: [x0, 2.81, z - 0.1], max: [x1, 2.89, z] }), color, opacity: 0.7 });
const shots = [], L = F('Former hoist landing');
const pier0 = [], others = [];
for (let n = 0; n <= 20; n++) { const z = 6.75 + 0.95 * n; pier0.push(band(-10.02, -8.94, z, z > 10.6 && z < 11.9 ? RED : GRN)); }
for (const [x0, x1] of [[-8.98, -8.65], [-6.98, -6.42], [-4.64, -4.06]]) for (let n = 0; n <= 20; n++) { const z = 6.75 + 0.95 * n; if (z > 9 && z < 14.5) others.push(band(x0, x1, z, '#8a8a8a')); }
const cut = { ...gb({ min: [L.min[0], L.min[1], L.min[2]], max: [-8.65, L.max[1], L.max[2]] }), color: RED, opacity: 0.55 };
const keep = { ...gb({ min: [-8.65, L.min[1], L.min[2]], max: [L.max[0], L.max[1], L.max[2]] }), color: BLU, opacity: 0.25 };
const rails = qc.boxes.filter(b => /Painted (end|terrace) rail/.test(b.id) && b.min[2] > 11.8 && b.max[2] < 13 && b.min[0] < -8.6).map(b => ({ ...gb(b), color: ORA, opacity: 0.9 }));
shots.push({ name: 'R6_1_기둥0_발판', glb: GLB, cam: { pos: [-14.5, 12.2, 5.2], target: [-9.0, 11.0, -2.4], fov: 40 }, title: '기둥 0(서쪽 리턴) — 띠는 6.75~25.75m까지 있지만 11.6m에서 발판 슬래브·받침에 막힘',
  boxes: [...pier0, ...others, cut, keep, box('Terrace support 1', RED, 0.7), ...rails], segs: [pipe('Cast iron downpipe 2', YEL)],
  labels: [{ p: [-9.5, 9.2, -2.7], text: '기둥 0 띠 (게임: 10.55m까지 오름)', color: GRN, dx: -170 }, { p: [-9.1, 11.75, -2.0], text: '빨강 = 빼 주세요\n발판 x −9.5 → −8.65 · 받침 1 · 끝 난간', color: RED, dx: -60, dy: -40 },
    { p: [-6.6, 11.9, -2.0], text: '파랑 = 남는 발판', color: BLU }, { p: [-9.91, 8.0, -2.6], text: '배수관 2 (그대로 둬도 됨)', color: YEL, dx: -120 }, { p: [-9.5, 14.0, -2.7], text: '발판 위 띠 → 갓돌 → 지붕: 게임에서 감', color: GRN, dx: -150 }] });
shots.push({ name: 'R6_2_기둥0_정면', glb: GLB, cam: { pos: [-7.5, 13.5, 14], target: [-8.2, 14.5, -2.6], fov: 52 }, title: '게임이 오르는 길 = 기둥 0 띠 하나로 저층동 옥상(6.2m) → 지붕(26m). 10.55m 띠까지 오르고 11.5m 띠(빨강)에서 발판에 막힘',
  boxes: [...pier0, cut, keep, box('Terrace support 1', RED, 0.7)], segs: [pipe('Cast iron downpipe 2', YEL)],
  labels: [{ p: [-10.3, 6.75, -2.7], text: '6.75', color: GRN, dx: -30 }, { p: [-10.3, 11.5, -2.7], text: '11.5 막힘', color: RED, dx: -40 }, { p: [-10.3, 25.75, -2.7], text: '25.75 → 갓돌 26.66 → 지붕', color: GRN, dx: -90 }] });
// 해안 층리절벽 west 위쪽
const T = JSON.parse(fs.readFileSync(TJ, 'utf8')), mid = h => h.a.map((x, i) => (x + h.b[i]) / 2), H = T.holds.filter(h => h.part === T.parts[0]);
const near = H.filter(h => { const m = mid(h); return m[1] > 11.5 && m[1] < 16 && m[0] > -3 && m[0] < 4 && m[2] < -2.5 && m[2] > -7.5; });
const A = [2.14, 13.51, -5.13], B = [0.93, 14.88, -6.12], P = [1.55, 14.2, -5.62];
shots.push({ name: 'cliff_west_위쪽', glb: path.join(path.dirname(TJ), 'cliff.glb'), cam: { pos: [6.5, 15.5, 2.5], target: [1.0, 13.8, -5.4], fov: 42 },
  title: '해안 층리절벽 west 위쪽 — 높이 빈틈 1.19m는 맞지만, 13.5 → 14.88m 턱 사이가 2.05m(위 1.37 · 옆 1.53)',
  segs: [...near.map(h => ({ a: h.a, b: h.b, r: 0.035, color: GRN })), { a: A, b: B, r: 0.05, color: RED }], dots: [{ p: P, r: 0.13, color: BLU }],
  labels: [{ p: A, text: '13.51 (Blender 2.14, 5.13)', color: GRN, dx: 110 }, { p: B, text: '14.88 (Blender 0.93, 6.12)', color: GRN, dx: -60, dy: -10 }, { p: P, text: '파랑 = 턱 하나 더 (약 14.2m)', color: BLU, dx: 120, dy: 20 }] });
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(OUT + '/spec.json', JSON.stringify({ shots }));
console.log(shots.map(s => s.name).join(' · '), '· 절벽 턱', near.length);
