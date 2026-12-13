// p3d-0.24.0 하켄 판(사용자 2026-12-13 "하켄 판 따로 만들고 로프가 잡아주는 데까지만 · 망치질은 타이밍으로").
//   민벽 두 곳(손 턱이 없음 — 하켄을 박아야 넘는다)과 그 사이·아래의 크랙 띠(손 턱)로 된 한 면. 면 지형(terrain.js) 자료로 짓는다(크랙 시험 벽 test/crack_wall.mjs와 같은 방식).
//   면 = z 0의 평평한 수직 벽(폭 W · 높이 H) · 틈 = 면에 난 네모 입구 + 안쪽 빈 곳(아랫면이 손 턱) · 꼭대기 = 평평한 윗면(깊이 D) · 밑면은 열림.
//   실금(seams) = 하켄만 박히는 가는 금(손가락이 들어가지 않음 — 폭 PW.SEAM_W). 모양은 면 위의 선(물리 면은 평평) · 그림은 그 선을 그대로 어둡게(src/piton.js가 박는 자리를 이 선에서 찾음).
import * as THREE from 'three';
import { findLips } from './terrain.js';

export const PWALL = { W: 7, H: 12, D: 2 };
// 크랙(손 턱): { a, b = 아랫모서리 두 끝 [x, y] · o = 벌어짐 [m] · d = 깊이 [m] } — 아래 띠(땅 → 3.3m) · 가운데 띠(6.8 → 8.1m)
export const PCRACKS = [
  { a: [-1.00, 1.45], b: [0.20, 1.65], o: [0.07, 0.06], d: [0.12, 0.10] },
  { a: [0.40, 2.05], b: [1.10, 2.15], o: [0.08, 0.07], d: [0.15, 0.12] },
  { a: [-1.30, 2.60], b: [-0.10, 2.45], o: [0.06, 0.07], d: [0.10, 0.10] },
  { a: [-0.20, 3.15], b: [0.90, 3.30], o: [0.07, 0.06], d: [0.12, 0.10] },
  { a: [-0.80, 6.75], b: [0.50, 6.95], o: [0.07, 0.07], d: [0.14, 0.12] },
  { a: [0.30, 7.40], b: [1.20, 7.50], o: [0.07, 0.06], d: [0.12, 0.10] },
  { a: [-1.20, 7.95], b: [0.00, 8.10], o: [0.06, 0.07], d: [0.12, 0.10] },
];
// 실금: 면 위 꺾은선 [x, y] 점들(민벽 A 3.3 → 6.8m · 민벽 B 8.1 → 12m)
export const PSEAMS = [
  [[-0.45, 3.05], [-0.30, 4.10], [-0.38, 5.20], [-0.20, 6.10], [-0.25, 6.70]],
  [[0.75, 3.45], [0.62, 4.40], [0.70, 5.30], [0.55, 6.45]],
  [[-0.55, 8.20], [-0.35, 9.20], [-0.45, 10.20], [-0.20, 11.10], [-0.30, 11.85]],
  [[0.80, 8.45], [0.65, 9.40], [0.75, 10.40], [0.55, 11.45]],
];
export function pitonWall() { const { W, H, D } = PWALL, cracks = PCRACKS;
  const V = [], T = [], v = (x, y, z) => (V.push([x, y, z]), V.length - 1);
  const tri = (a, b, c, want) => { const A = V[a], B = V[b], C = V[c], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; T.push(n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0 ? [a, b, c] : [a, c, b]); };
  const quad = (a, b, c, d, want) => { tri(a, b, c, want); tri(a, c, d, want); };
  const corner = [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]], mouths = cracks.map(k => [[k.a[0], k.a[1]], [k.b[0], k.b[1]], [k.b[0], k.b[1] + k.o[1]], [k.a[0], k.a[1] + k.o[0]]]);
  const front = [...corner, ...mouths.flat()].map(([x, y]) => v(x, y, 0));
  for (const f of THREE.ShapeUtils.triangulateShape(corner.map(([x, y]) => new THREE.Vector2(x, y)), mouths.map(m => m.map(([x, y]) => new THREE.Vector2(x, y))))) tri(front[f[0]], front[f[1]], front[f[2]], [0, 0, 1]);
  cracks.forEach((k, i) => { const [fa, fb, cb, ca] = front.slice(4 + 4 * i, 8 + 4 * i), ia = v(k.a[0], k.a[1], -k.d[0]), ib = v(k.b[0], k.b[1], -k.d[1]), jb = v(k.b[0], k.b[1] + k.o[1], -k.d[1]), ja = v(k.a[0], k.a[1] + k.o[0], -k.d[0]);
    const ux = k.b[0] - k.a[0], uy = k.b[1] - k.a[1], up = [-uy, ux, 0];
    quad(fa, fb, ib, ia, up); quad(ca, cb, jb, ja, [-up[0], -up[1], 0]); quad(ia, ib, jb, ja, [0, 0, 1]); quad(fa, ia, ja, ca, [ux, uy, 0]); quad(fb, ib, jb, cb, [-ux, -uy, 0]); });
  const [f0, f1, f2, f3] = front, b0 = v(-W / 2, 0, -D), b1 = v(W / 2, 0, -D), b2 = v(W / 2, H, -D), b3 = v(-W / 2, H, -D);
  quad(b0, b1, b2, b3, [0, 0, -1]); quad(f0, b0, b3, f3, [-1, 0, 0]); quad(f1, b1, b2, f2, [1, 0, 0]); quad(f3, f2, b2, b3, [0, 1, 0]);
  const verts = V.flat(), tris = T.flat(), { holds: lips, open } = findLips(verts, tris);
  const holds = lips.filter(h => Math.min(h.a[1], h.b[1]) > 0.15).map(h => ({ a: h.a, b: h.b, n: h.n, depth: h.depth, part: h.a[1] > H - 0.01 ? '꼭대기' : '크랙' }));
  // 실금은 면(z 0) 위 — 3D 점과 바깥 방향
  const seams = PSEAMS.map(L => ({ pts: L.map(([x, y]) => [x, y, 0]), n: [0, 0, 1] }));
  return { id: 'pitonwall', revision: 1, title: '하켄 벽', subtitle: '민벽은 하켄을 박아 넘는다', height: H, unit: 'meter', coordinate_system: 'game Y-up', source: 'src/pitonwall.js',
    parts: ['바위'], verts, tris, triPart: T.map(() => 0), holds, open, seams, piton: { count: 20 }, route: [], spawn: [0, 0, 2.5], goal: [0, H, -D / 2], zones: [] }; }
