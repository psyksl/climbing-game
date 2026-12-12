// p3d-0.23.6 크랙 시험 벽 — 손 자리를 바위에 붙인 막대가 아니라 바위 안으로 파인 틈(크랙)으로만 둔 벽.
//   사용자(2026-12-12): 암장 R1의 손 턱이 막대를 붙인 것처럼 보임 → "바위에 크랙이 가 있어야 하는 것 아냐?"
//   사용자(같은 날, 첫 시험 벽을 보고): 사다리 같다 → 듬성듬성, 틈마다 크기·자리·각도·깊이가 다르게.
//   이 벽으로 게임 규칙(terrain.js findLips · 손 자리 검사 · 동작 중심 등반)이 그런 틈을 잡는지 본다. 맵 검사기 MAP=crack.
//   면 = z 0의 평평한 수직 벽(폭 W · 높이 H) · 틈 = 면에 난 네모 입구 + 안쪽 빈 곳(아랫면이 손 턱) · 꼭대기 = 평평한 윗면(깊이 D) · 밑면은 열림.
//   앞면은 구멍 뚫린 면을 귀 자르기(THREE.ShapeUtils)로 나눠서, 틈 아랫모서리가 토막 나지 않고 변 하나가 된다.
import * as THREE from 'three';
import { findLips } from '../src/terrain.js';
export const CRACK = { W: 6, H: 8, D: 2 };
// 틈: { a, b = 아랫모서리 두 끝 [x, y] · o = 두 끝의 벌어짐 [m] · d = 두 끝의 깊이 [m] }
//   긴 사선 틈(손이 그 위를 두세 번 옮겨 감) · 짧고 깊은 틈 · 얕고 좁은 틈 · 내려가는 틈을 섞고, 높이 사이는 0.45~0.75m
export const CRACKS = [
  { a: [-1.10, 1.55], b: [0.10, 1.80], o: [0.07, 0.05], d: [0.10, 0.06] },
  { a: [0.55, 2.30], b: [0.95, 2.42], o: [0.09, 0.06], d: [0.18, 0.12] },
  { a: [-1.60, 2.95], b: [-0.20, 2.70], o: [0.05, 0.08], d: [0.05, 0.09] },
  { a: [-0.05, 3.45], b: [1.65, 4.35], o: [0.06, 0.04], d: [0.08, 0.05] },
  { a: [-1.40, 5.05], b: [0.35, 4.80], o: [0.10, 0.06], d: [0.20, 0.10] },
  { a: [0.70, 5.55], b: [1.10, 5.70], o: [0.06, 0.06], d: [0.07, 0.07] },
  { a: [-0.60, 6.25], b: [0.40, 6.50], o: [0.05, 0.07], d: [0.06, 0.08] },
  { a: [-1.30, 6.95], b: [-0.75, 7.25], o: [0.06, 0.05], d: [0.09, 0.07] },
];
export function crackWall(cracks = CRACKS) { const { W, H, D } = CRACK;
  const V = [], T = [], v = (x, y, z) => (V.push([x, y, z]), V.length - 1);
  // 바깥(want) 쪽을 보게 감김을 맞춰 넣는다
  const tri = (a, b, c, want) => { const A = V[a], B = V[b], C = V[c], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; T.push(n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0 ? [a, b, c] : [a, c, b]); };
  const quad = (a, b, c, d, want) => { tri(a, b, c, want); tri(a, c, d, want); };
  // 앞면: 네 모서리 + 틈 입구(아래 a · 아래 b · 위 b · 위 a)
  const corner = [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]], mouths = cracks.map(k => [[k.a[0], k.a[1]], [k.b[0], k.b[1]], [k.b[0], k.b[1] + k.o[1]], [k.a[0], k.a[1] + k.o[0]]]);
  const front = [...corner, ...mouths.flat()].map(([x, y]) => v(x, y, 0));
  for (const f of THREE.ShapeUtils.triangulateShape(corner.map(([x, y]) => new THREE.Vector2(x, y)), mouths.map(m => m.map(([x, y]) => new THREE.Vector2(x, y))))) tri(front[f[0]], front[f[1]], front[f[2]], [0, 0, 1]);
  // 틈 안: 아랫면 · 윗면 · 안쪽 벽 · 두 끝 벽(바깥 = 틈 빈 곳 쪽)
  cracks.forEach((k, i) => { const [fa, fb, cb, ca] = front.slice(4 + 4 * i, 8 + 4 * i), ia = v(k.a[0], k.a[1], -k.d[0]), ib = v(k.b[0], k.b[1], -k.d[1]), jb = v(k.b[0], k.b[1] + k.o[1], -k.d[1]), ja = v(k.a[0], k.a[1] + k.o[0], -k.d[0]);
    const ux = k.b[0] - k.a[0], uy = k.b[1] - k.a[1], up = [-uy, ux, 0];
    quad(fa, fb, ib, ia, up); quad(ca, cb, jb, ja, [-up[0], -up[1], 0]); quad(ia, ib, jb, ja, [0, 0, 1]); quad(fa, ia, ja, ca, [ux, uy, 0]); quad(fb, ib, jb, cb, [-ux, -uy, 0]); });
  // 뒷면 · 옆면 · 윗면(밑면은 열림)
  const [f0, f1, f2, f3] = front, b0 = v(-W / 2, 0, -D), b1 = v(W / 2, 0, -D), b2 = v(W / 2, H, -D), b3 = v(-W / 2, H, -D);
  quad(b0, b1, b2, b3, [0, 0, -1]); quad(f0, b0, b3, f3, [-1, 0, 0]); quad(f1, b1, b2, f2, [1, 0, 0]); quad(f3, f2, b2, b3, [0, 1, 0]);
  const verts = V.flat(), tris = T.flat(), { holds: lips, open } = findLips(verts, tris);
  const holds = lips.filter(h => Math.min(h.a[1], h.b[1]) > 0.15).map(h => ({ a: h.a, b: h.b, n: h.n, depth: h.depth, part: h.a[1] > H - 0.01 ? '꼭대기' : '크랙' }));
  return { id: 'crack', revision: 2, title: '크랙 시험 벽', subtitle: '듬성듬성한 여러 모양 틈', height: H, unit: 'meter', coordinate_system: 'game Y-up', source: 'test/crack_wall.mjs',
    parts: ['바위'], verts, tris, triPart: T.map(() => 0), holds, open, route: [], spawn: [0, 0, 2.5], goal: [0, H, -D / 2], zones: [] }; }
