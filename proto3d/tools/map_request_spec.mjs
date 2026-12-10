// GPT 맵 수정 요청(p3d-0.22.2)의 그림 장면 + 손 턱 자료(블렌더 좌표)를 만든다. 그림은 tools/map_shots.mjs로 찍는다.
// 사용: node tools/map_request_spec.mjs <terrain_map 출력 상위 폴더(out_rock·out_cliff·out_snow가 든 곳)> <출력 폴더>
// → <출력>/spec.json(장면) · <출력>/pkg/data/(손 턱 csv · 빈틈 json). 다음: node tools/map_shots.mjs <출력>/spec.json <출력>/pkg/shots
import fs from 'fs'; import path from 'path';
const [SPT, OUTA] = process.argv.slice(2), SP = path.resolve(SPT), R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = path.resolve(OUTA);
const Q = R + '/docs/부두사무동_p3d-0.22.0', qm = JSON.parse(fs.readFileSync(Q + '/alley-map.json', 'utf8')), qc = JSON.parse(fs.readFileSync(Q + '/alley-collision.json', 'utf8'));
const g = p => [p[0], p[2], -p[1]], gb = b => ({ min: [b.min[0], b.min[2], -b.max[1]], max: [b.max[0], b.max[2], -b.min[1]] });
const F = id => qm.features.find(f => f.id === id) || qc.boxes.find(f => f.id === id);
const ORA = '#f07800', RED = '#d62828', GRN = '#1b9e3e', YEL = '#e0a800', BLU = '#1f5fbf', GLB = Q + '/Quay_Office_R5.glb';
const box = (id, color, opacity) => ({ ...gb(F(id)), color, opacity });
const pipe = (id, color) => { const b = F(id), x = (b.min[0] + b.max[0]) / 2, y = (b.min[1] + b.max[1]) / 2; return { a: g([x, y, b.min[2]]), b: g([x, y, b.max[2]]), r: 0.09, color }; };
const shots = [];
// ── 부두 1: 전체
shots.push({ name: 'R5_1_전체_경로', glb: GLB, cam: { pos: [-1, 13, 40], target: [-1, 12.5, -2], fov: 42 }, title: '부두 사무동 R5 — 초록 = 게임에서 감(스크립트 시험) · 빨강 = 막힘',
  boxes: [box('Loading dock', GRN, 0.35), box('Loading canopy sheet', GRN, 0.35), box('Quay plinth band', GRN, 0.5), box('Limestone window sill 1', RED, 0.6), box('Stone lintel on brick piers 1', RED, 0.6), box('Limestone window sill 6', RED, 0.6), box('Former hoist landing', RED, 0.5), box('Mechanical condenser', YEL, 0.6)],
  segs: [pipe('Cast iron downpipe 1', GRN), pipe('Cast iron downpipe 2', RED), pipe('Cast iron downpipe 3', YEL)],
  labels: [{ p: [-8.8, 0.9, 3.2], text: '① 하역장 0.88m (올라섬)', color: GRN }, { p: [-6, 3.4, 2.8], text: '② 캐노피 3.38m (뛰어 잡고 올라섬)', color: GRN }, { p: [-14.5, 5.2, 0.3], text: '③ 배수관 1 → 저층동 옥상 6.2m', color: GRN },
    { p: [-7.8, 9.8, -2.8], text: '④ 창 기둥 1: 창턱 1에서 막힘', color: RED }, { p: [-3.5, 12.3, -2], text: '⑤ 배수관 2가 발판 슬래브를 뚫음', color: RED }, { p: [-13.3, 1.9, 1.2], text: '실외기: 캐노피 밑', color: YEL }, { p: [-4, 26.3, -7], text: '도착 창고동 옥상 26m', color: BLU }] });
// ── 부두 2: 창 기둥 1
const col = qm.features.filter(f => /sill|lintel/.test(f.id) && f.min[0] < -6.5 && f.max[0] > -9 && f.min[0] > -8.8);
const dim = (x, y0, y1, z, t, c) => [{ a: [x, y0, z], b: [x, y1, z], r: 0.035, color: c }, { a: [x - 0.15, y0, z], b: [x + 0.15, y0, z], r: 0.025, color: c }, { a: [x - 0.15, y1, z], b: [x + 0.15, y1, z], r: 0.025, color: c }];
shots.push({ name: 'R5_2_창기둥_층간격', glb: GLB, cam: { pos: [-1.5, 9.5, 6.5], target: [-7.8, 9.2, -2.8], fov: 40 }, title: '창 기둥 1 — 층 간격 2.8m에 손발 자리가 창턱·인방뿐',
  boxes: col.filter(f => f.min[2] < 12).map(f => ({ ...gb(f), color: /sill/.test(f.id) ? GRN : BLU, opacity: 0.6 })),
  segs: [...dim(-9.3, 6.8, 8.59, -2.5, '', RED), ...dim(-10.0, 6.8, 9.6, -2.5, '', YEL), ...dim(-6.4, 6.8, 8.48, -2.6, '', BLU)],
  labels: [{ p: [-9.3, 7.75, -2.5], text: '창턱 1 → 인방 1 윗면 1.79m\n발 디딜 곳 없음', color: RED }, { p: [-10.0, 9.4, -2.5], text: '발(창턱 1) → 다음 손(창턱 2) 2.8m\n팔 닿는 한계 약 1.8~2.0m', color: YEL },
    { p: [-6.4, 7.9, -2.6], text: '창 안 높이 1.68m\n(서려면 1.9m)', color: BLU }, { p: [-7.8, 6.95, -2.6], text: '창턱 1  6.8m', color: GRN }, { p: [-7.8, 9.75, -2.6], text: '창턱 2  9.6m', color: GRN }, { p: [-7.8, 8.75, -3.5], text: '인방 1 (벽에서 15cm)', color: BLU }] });
// ── 부두 3: 배수관 2 + 발판 슬래브
shots.push({ name: 'R5_3_배수관2_발판', glb: GLB, cam: { pos: [-15.5, 12.5, 3.5], target: [-8.5, 10.5, -2.3], fov: 40 }, title: '배수관 2 — 옛 하역 문 앞 발판 슬래브를 뚫고 지나감',
  boxes: [box('Former hoist landing', RED, 0.45)], segs: [pipe('Cast iron downpipe 2', YEL)],
  labels: [{ p: [-8.91, 8.5, -2.61], text: '배수관 2 (6.2~11.86m)', color: YEL }, { p: [-7, 12.2, -2.2], text: '발판 11.61~11.85m · 벽에서 1.6m\n관을 오르면 머리가 슬래브 밑에 닿음', color: RED }] });
// ── 부두 4: 실외기
shots.push({ name: 'R5_4_실외기_캐노피', glb: GLB, cam: { pos: [-19.5, 2.6, 5.5], target: [-11.4, 2.2, 1.2], fov: 38 }, title: '실외기 — 캐노피 바로 밑이라 위에 서지 못함',
  boxes: [box('Mechanical condenser', YEL, 0.6), box('Loading canopy sheet', BLU, 0.4)], segs: dim(-12.4, 1.88, 3.17, 1.1, '', RED),
  labels: [{ p: [-12.4, 2.6, 1.1], text: '실외기 윗면 1.88 → 캐노피 밑 3.17\n머리 여유 1.29m (서려면 1.85m)', color: RED }] });
// ── 자연 지형
const T = { rock: { name: '화강암 암벽' }, cliff: { name: '해안 층리절벽' }, snow: { name: '북릉 설산' } }, data = {};
for (const k of Object.keys(T)) {
  const D = JSON.parse(fs.readFileSync(`${SP}/out_${k}/terrain.json`, 'utf8')), glb = `${SP}/out_${k}/${k}.glb`, mid = h => h.a.map((x, i) => (x + h.b[i]) / 2);
  D.holds = D.holds.filter(h => h.part === D.parts[0]);
  const VV = i => [D.verts[3 * i], D.verts[3 * i + 1], D.verts[3 * i + 2]], tc = [];
  for (let t = 0; t < D.tris.length; t += 3) { const a = VV(D.tris[t]), b = VV(D.tris[t + 1]), c = VV(D.tris[t + 2]), u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    tc.push({ c: [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3), ny: n[1] / Math.hypot(...n) }); }
  const slope = p => { let best = null, bd = 1e9; for (const t of tc) { const d = (t.c[0] - p[0]) ** 2 + (t.c[1] - p[1]) ** 2 + (t.c[2] - p[2]) ** 2; if (d < bd) { bd = d; best = t; } } return !best || bd > 2.25 ? 'air' : best.ny >= 0.77 ? 'walk' : best.ny >= 0.5 ? 'scramble' : 'steep'; };
  const segs = D.holds.map(h => ({ a: h.a, b: h.b, r: 0.04, color: GRN, depth: true })), labels = [], dots = [], gapsOut = [];
  let all = [], nrm = [0, 0], ri = 0;
  for (const r of D.route) {
    const S = r.stops.map(s => s.p); for (const s of r.stops) if (s.action !== 'start') { nrm[0] += s.n[0]; nrm[1] += s.n[2]; }
    const samp = [], ys = new Set();
    for (let i = 0; i + 1 < S.length; i++) { const a = S[i], b = S[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.25);
      for (let j = 0; j <= n; j++) { const t = j / n, p = a.map((x, q) => x + (b[q] - x) * t); samp.push(p);
        for (const h of D.holds) { const m = mid(h); if (Math.hypot(m[0] - p[0], m[2] - p[2]) < 2 && Math.abs(m[1] - p[1]) < 1) ys.add(+m[1].toFixed(2)); } } }
    const Y = [...ys].sort((a, b) => a - b), gaps = []; for (let i = 1; i < Y.length; i++) if (Y[i] - Y[i - 1] > 1.2) gaps.push([Y[i - 1], Y[i]]);
    if (Y.length && Y[0] - S[0][1] > 1.2) gaps.unshift([+S[0][1].toFixed(2), Y[0]]);
    const top = S[S.length - 1][1]; if (Y.length && top - Y[Y.length - 1] > 1.2) gaps.push([Y[Y.length - 1], +top.toFixed(2)]);
    const inGap = y => gaps.some(([a, b]) => y > a && y < b);
    const cls = samp.map(slope);
    for (let i = 0; i + 1 < samp.length; i++) { const gp = inGap((samp[i][1] + samp[i + 1][1]) / 2); segs.push({ a: samp[i], b: samp[i + 1], r: 0.07, color: gp && cls[i] === 'steep' ? RED : gp && cls[i] === 'scramble' ? ORA : YEL }); }
    for (const [a, b] of gaps) { const p = samp.reduce((best, q) => Math.abs(q[1] - (a + b) / 2) < Math.abs(best[1] - (a + b) / 2) ? q : best); const ins0 = cls.filter((c, i) => samp[i][1] > a && samp[i][1] < b && c !== 'air'), st = ins0.length ? Math.round(100 * ins0.filter(x => x === 'steep').length / ins0.length) : 0;
      if (st >= 20) labels.push({ p, text: `${r.id}: ${a.toFixed(1)}→${b.toFixed(1)}m 손 턱 없음 (가파름 ${st}%)`, color: RED, dx: ri % 2 ? -150 : 150, dy: 12 });
      const pa = samp.find(q => q[1] >= a) || samp[0], pb = samp.find(q => q[1] >= b) || samp[samp.length - 1], ins = cls.filter((c, i) => samp[i][1] > a && samp[i][1] < b && c !== 'air'), pct = c => ins.length ? Math.round(100 * ins.filter(x => x === c).length / ins.length) : 0;
      gapsOut.push({ route: r.id, from_height: a, to_height: b, length: +(b - a).toFixed(2), slope_percent: { walk_under_40deg: pct('walk'), scramble_40_60deg: pct('scramble'), steep_over_60deg: pct('steep') }, route_point_from_blender: [pa[0], -pa[2], pa[1]].map(v => +v.toFixed(2)), route_point_to_blender: [pb[0], -pb[2], pb[1]].map(v => +v.toFixed(2)) }); }
    dots.push({ p: S[0], color: BLU, r: 0.25 }); all.push(...samp);
    dots.push({ p: S[S.length - 1], color: BLU, r: 0.25 }); ri++;
  }
  const c = [0, 1, 2].map(i => all.reduce((s, p) => s + p[i], 0) / all.length), L = Math.hypot(...nrm), n = [nrm[0] / L, nrm[1] / L], H = D.height, dist = H * 1.55;
  const front = { pos: [c[0] + n[0] * dist, c[1] + H * 0.15, c[2] + n[1] * dist], target: c, fov: 45 }, side = { pos: [c[0] - n[1] * dist, c[1] + H * 0.1, c[2] + n[0] * dist], target: c, fov: 45 };
  const t = `${T[k].name} — 초록 = 손 턱으로 읽히는 모서리 · 노랑 = 경로 예시(${D.route.map(r => r.id).join(' · ')}) \n빨강 = 1.2m 넘게 손 턱이 없고 60°보다 가파름 · 주황 = 손 턱 없고 40~60° · 파랑 점 = 시작·끝`;
  shots.push({ name: `${k}_1_정면`, glb, cam: front, title: t, segs, labels, dots }, { name: `${k}_2_옆`, glb, cam: side, title: t + ' (옆에서)', segs, labels, dots });
  data[k] = { title: T[k].name, holds: D.holds.length, gaps: gapsOut, csv: 'ax,ay,az,bx,by,bz,depth\n' + D.holds.map(h => [...[h.a[0], -h.a[2], h.a[1]], ...[h.b[0], -h.b[2], h.b[1]], h.depth].map(v => +v.toFixed(3)).join(',')).join('\n') + '\n' };
}
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(OUT + '/spec.json', JSON.stringify({ shots }));
fs.mkdirSync(OUT + '/pkg/data', { recursive: true });
for (const k in data) { fs.writeFileSync(`${OUT}/pkg/data/${k}_hand_lips_blender.csv`, data[k].csv); }
fs.writeFileSync(OUT + '/pkg/data/hand_lip_gaps_blender.json', JSON.stringify(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, { title: v.title, hand_lips: v.holds, gaps: v.gaps }])), null, 1));
for (const k in data) console.log(k, data[k].holds, JSON.stringify(data[k].gaps.map(g => g.route + ' ' + g.from_height + '→' + g.to_height + ' 가파름' + g.slope_percent.steep_over_60deg + '% 기기' + g.slope_percent.scramble_40_60deg)));
