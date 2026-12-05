// 서원 수리점 골목(GPT 맵 시안 v0.1 — docs/골목_p3d-0.17.38/)의 몸 충돌 상자를 만든다(p3d-0.17.38).
//   손발 접촉 부위 8개(alley-map.json의 features)는 그 자료를 그대로 쓴다. 나머지(외벽·창 오목·아치 돌·처마·테라스·난간·배수관 등)는
//   GPT의 build_alley.py에 적힌 치수를 옮겨 적은 **개발 쪽 어림**이다(엔진의 지형은 축에 나란한 상자뿐 — 둥근 아치·기운 처마·벽돌 요철·둥근 관은 상자로 근사).
//   좌표는 alley-map.json과 같은 Blender Z-up(m). 게임 좌표로는 src/alley.js가 (x, z, -y)로 옮긴다.
// 사용: node tools/alley_collision.mjs  → docs/골목_p3d-0.17.38/alley-collision.json
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, '../docs/골목_p3d-0.17.38');
const r3 = v => Math.round(v * 1000) / 1000, out = [];
const B = (id, min, max, kind, note) => out.push({ id, kind, min: min.map(r3), max: max.map(r3), ...(note ? { note } : {}) });
// build_alley.py의 기준값
const left = -3.71, corner = 2.71, right = 3.64, cx = -1.65, spring = 2.145, radius = 0.665, sill = 1.47, doorL = 0.66, doorR = 2.06, doorTop = 2.46;
const BRICK = -0.032; // 벽돌이 모르타르 면(y=0)보다 튀어나온 평균(0.027~0.037) — 외벽 상자의 앞면
const SLAB0 = 3.288, BACK = 3.45, archW = z => z <= spring ? radius : Math.sqrt(Math.max(0, radius ** 2 - (z - spring) ** 2));
// 외벽(아치 창·가게 문은 뚫음)
B('외벽 왼쪽', [left, BRICK, 0], [cx - radius, BACK, SLAB0], 'wall');
B('창 아래 벽', [cx - radius, BRICK, 0], [cx + radius, BACK, sill], 'wall');
B('창 위 벽', [cx - radius, BRICK, spring + radius], [cx + radius, BACK, SLAB0], 'wall');
// 아치 윗부분: 둥근 개구부 바깥을 띠 셋으로 채움(띠 위 끝의 폭 — 띠 아래쪽은 개구부를 조금 덮는다)
for (const [z0, z1] of [[spring, 2.40], [2.40, 2.60], [2.60, spring + radius]]) { const w = archW(z1); B(`아치 둘레 왼 ${z0}`, [cx - radius, BRICK, z0], [cx - w, BACK, z1], 'wall'); B(`아치 둘레 오른 ${z0}`, [cx + w, BRICK, z0], [cx + radius, BACK, z1], 'wall'); }
B('창 오목 안쪽(창살·유리)', [cx - radius, 0.106, sill], [cx + radius, BACK, spring + radius], 'wall', '가로 창살 앞면 y=0.106 — 창 오목의 깊이 약 14cm(벽돌 앞면에서)');
B('외벽 가운데', [cx + radius, BRICK, 0], [doorL, BACK, SLAB0], 'wall');
B('문 위 벽', [doorL, BRICK, doorTop], [doorR, BACK, SLAB0], 'wall');
B('가게 문 안쪽', [doorL, 0.20, 0], [doorR, BACK, doorTop], 'wall');
B('외벽 오른쪽', [doorR, BRICK, 0], [corner, BACK, SLAB0], 'wall');
B('꺾인 모서리(어림)', [corner, 0.42, 0.04], [right, BACK, SLAB0], 'wall', '45° 모서리를 상자 하나로');
B('기단', [left - 0.018, -0.063, 0.015], [corner, BRICK, 0.255], 'block');
// 아치 돌 15개(튀어나옴 11.7cm) — 돌 하나를 감싸는 상자를 2cm 줄여 씀(기운 돌은 모서리가 조금 남는다)
for (let i = 0; i < 15; i++) { const a = i * Math.PI / 15 + 0.009, b = (i + 1) * Math.PI / 15 - 0.009, ro = 0.808 + (i === 7 ? 0.029 : 0), ri = 0.655, P = [];
  for (const t of [a, (a + b) / 2, b]) for (const r of [ri, ro]) P.push([cx + r * Math.cos(t), spring + r * Math.sin(t)]);
  const xs = P.map(p => p[0]), zs = P.map(p => p[1]), sh = 0.02, x0 = Math.min(...xs) + sh, x1 = Math.max(...xs) - sh, z0 = Math.min(...zs) + (i === 0 || i === 14 ? 0.006 : sh), z1 = Math.max(...zs) - sh;
  B(`아치 돌 ${i + 1}`, [x0, i === 7 ? -0.155 : -0.117, z0], [x1, BRICK, z1], 'block'); }
// 창 옆 돌(좌우 5개씩, 튀어나옴 10.4cm)
// 다섯 돌 사이는 7mm 틈뿐이라 한 상자로 합침(틈마다 윗면이 생기면 발·손이 7mm 틈에 걸린다)
for (const s of [-1, 1]) { const xa = cx + s * 0.651, xb = cx + s * 0.807; B(`창 옆 돌 ${s < 0 ? '왼' : '오른'}`, [Math.min(xa, xb), -0.104, 1.49], [Math.max(xa, xb), BRICK, 1.49 + 4 * 0.131 + 0.124], 'block', '돌 다섯(틈 7mm)을 한 상자로'); }
// 가게 앞
B('가게 문턱', [0.57, -0.179, 0.006], [2.18, 0.13, 0.094], 'block');
B('간판', [0.59, -0.133, 2.489], [2.139, BRICK, 2.674], 'block');
B('번지 판', [-0.498, -0.07, 1.94], [-0.192, BRICK, 2.115], 'block');
for (const [x, z] of [[-2.732, 0.79], [-0.52, 0.61], [2.33, 0.68]]) B(`환기구 돌 ${x}`, [x - 0.262, -0.07, z - 0.095], [x + 0.262, BRICK, z + 0.095], 'block');
B('전기 함', [2.235, -0.131, 1.02], [2.534, BRICK, 1.429], 'block');
B('보안등', [2.321, -0.139, 2.48], [2.543, BRICK, 2.689], 'block');
B('배수관(어림)', [-3.336, -0.22, 0.30], [-3.248, BRICK, 3.23], 'block', '둥근 관(지름 8.9cm)을 상자로');
// 처마(기운 함석, 벽 쪽 2.95m → 앞 끝 2.729m): 앞뒤로 셋으로 나눈 계단
{ const n = 3; for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, L = t => [-3.52 + 0.10 * t, -2.38 - 0.11 * t], y = t => -0.074 - 0.858 * t, z = t => 2.95 - 0.221 * t, [xa, xb] = L(t1);
  B(`처마 ${k + 1}`, [xa, y(t1), z(t1) - 0.033], [xb, y(t0), z(t0)], 'block', '기운 판을 계단 셋으로'); } }
for (const x of [-3.367, -2.624]) { B(`처마 받침 ${x} 아래`, [x - 0.019, -0.47, 2.32], [x + 0.019, -0.11, 2.52], 'block', '대각 받침을 상자 둘로'); B(`처마 받침 ${x} 위`, [x - 0.019, -0.83, 2.52], [x + 0.019, -0.47, 2.71], 'block'); }
// 테라스: 바닥판(앞 y=-0.04) + 돌 갓(앞 y=-0.115, 위 3.50) — 열린 구간은 alley-map.json의 roof-lip(앞 y=-0.202)이 갓을 대신한다
const RL = [-0.035, 1.288];
B('테라스 바닥판', [-3.76, -0.04, SLAB0], [2.637, 3.6, 3.443], 'block');
B('테라스 바닥판 모서리(어림)', [2.637, 0.40, SLAB0], [3.72, 3.6, 3.443], 'block');
B('테라스 갓 왼쪽', [-3.84, -0.115, 3.443], [RL[0], 3.63, 3.50], 'block');
B('테라스 갓 열린 구간 뒤', [RL[0], 0.03, 3.443], [RL[1], 3.63, 3.50], 'block');
B('테라스 갓 오른쪽', [RL[1], -0.115, 3.443], [2.662, 3.63, 3.50], 'block');
B('테라스 갓 모서리(어림)', [2.662, 0.40, 3.443], [3.799, 3.63, 3.50], 'block');
// 난간(높이 3.498~4.164, 살 간격 17cm): 살 사이를 막은 얇은 판으로 어림(팔이 살 사이로 들어가지 못한다)
const RY = 0.123, RH = [3.50, 4.174];
B('난간 왼쪽', [-3.69, RY - 0.021, RH[0]], [-0.054, RY + 0.021, RH[1]], 'block', '살 사이를 막은 판(어림)');
B('난간 왼쪽 옆', [-3.69, RY, RH[0]], [-3.65, 1.81, RH[1]], 'block');
B('난간 오른쪽', [1.305, RY - 0.021, RH[0]], [2.61, RY + 0.021, RH[1]], 'block', '살 사이를 막은 판(어림) — 열린 구간 x -0.054 ~ 1.305');
for (let k = 0; k < 3; k++) { const t0 = k / 3, t1 = (k + 1) / 3, x = t => 2.59 + 0.94 * t, y = t => 0.123 + 0.72 * t; B(`난간 꺾인 곳 ${k + 1}`, [x(t0), y(t0) - 0.02, RH[0]], [x(t1), y(t1) + 0.02, RH[1]], 'block', '대각 난간을 계단 셋으로'); }
B('난간 오른쪽 옆', [3.51, 0.843, RH[0]], [3.55, 2.16, RH[1]], 'block');
// 2층(뒤로 물린 벽)·화분
B('2층 벽', [-3.61, 1.65, 3.50], [1.76, 3.77, 5.55], 'wall');
B('2층 벽 꺾인 곳(어림)', [1.76, 2.0, 3.50], [2.622, 3.77, 5.55], 'wall');
for (const [nm, x, y, z, s] of [['테라스 화분 큰', 2.386, 1.09, 3.518, 1.22], ['테라스 화분 작은', 2.72, 1.29, 3.518, 0.82], ['골목 화분 큰', -4.09, -0.64, 0.006, 1.62], ['골목 화분 작은', -4.51, -0.46, 0.006, 0.97], ['옆 화분', 3.94, 0.63, 0.002, 1.21]]) { const r = 0.20 * s; B(nm, [x - r, y - r, z], [x + r, y + r, z + 0.34 * s], 'block', '화분(잎은 뺌)'); }
// 옆 건물
B('옆 건물', [-6.87, 0.87, -0.03], [-4.72, 4.37, 4.24], 'wall');
const doc = { id: 'seowon-repair-alley-collision', made: 'p3d-0.17.38 (Claude — build_alley.py의 치수를 상자로 어림)', coordinate_system: 'alley-map.json과 같음(Blender Z-up)', kinds: 'wall = 큰 벽 · block = 붙은 것(윗모서리는 잡히고 윗면은 디딤)', boxes: out };
fs.writeFileSync(path.join(DIR, 'alley-collision.json'), JSON.stringify(doc, null, 1)); console.log('상자', out.length);
