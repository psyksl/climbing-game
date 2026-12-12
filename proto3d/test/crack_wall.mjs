// p3d-0.23.6 크랙 시험 벽 — 손 자리를 바위에 붙인 막대가 아니라 바위 안으로 파인 가로 틈(크랙)으로만 둔 벽.
//   사용자(2026-12-12): 암장 R1의 손 턱이 막대를 붙인 것처럼 보임 → "바위에 크랙이 가 있어야 하는 것 아냐?"
//   이 벽으로 게임 규칙(terrain.js findLips · 손 자리 검사 · 동작 중심 등반)이 파인 틈을 잡는지 본다. 맵 검사기 MAP=crack.
//   면 = z 0의 평평한 수직 벽(폭 W · 높이 H) · 틈 = 가로 홈(아랫면이 손 턱 · 윗면은 지붕) · 꼭대기 = 평평한 윗면(깊이 D) · 밑면은 열림.
import { findLips } from '../src/terrain.js';
export const CRACK = { W: 6, H: 8, D: 2, EPS: 0.004 };
// 틈: [가운데 x, 아랫면 높이, 길이, 벌어짐, 깊이] — 길 하나(x 0 둘레)에 0.45~0.6m 간격 · 왼쪽(x −0.85~−0.05)·오른쪽(0.05~0.85) 엇갈림
//   그물 세로 줄이 모든 틈에 함께 쓰이므로 왼쪽·오른쪽 틈은 같은 x 범위로 둔다(다른 틈의 줄에 잘려 토막 나지 않게)
const Lc = -0.45, Rc = 0.45, LEN = 0.8;
export const CRACKS = [[Lc, 1.45, LEN, 0.07, 0.08], [Rc, 1.95, LEN, 0.06, 0.07], [Lc, 2.45, LEN, 0.08, 0.09], [Rc, 2.95, LEN, 0.05, 0.06], [Lc, 3.5, LEN, 0.07, 0.08],
  [Rc, 4.0, LEN, 0.06, 0.07], [Lc, 4.5, LEN, 0.07, 0.10], [Rc, 5.05, LEN, 0.06, 0.08], [Lc, 5.55, LEN, 0.05, 0.06], [Rc, 6.05, LEN, 0.07, 0.08], [Lc, 6.6, LEN, 0.06, 0.07], [Rc, 7.15, LEN, 0.07, 0.08]];
export function crackWall(cracks = CRACKS) { const { W, H, D, EPS } = CRACK;
  const xs = new Set([-W / 2, W / 2]), ys = new Set([0, H]);
  for (const [cx, yb, L, o] of cracks) { for (const x of [cx - L / 2, cx - L / 2 + EPS, cx + L / 2 - EPS, cx + L / 2]) xs.add(+x.toFixed(4)); for (const y of [yb, yb + EPS, yb + o - EPS, yb + o]) ys.add(+y.toFixed(4)); }
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b), nx = X.length, ny = Y.length;
  const dep = (x, y) => { for (const [cx, yb, L, o, d] of cracks) if (x > cx - L / 2 + EPS / 2 && x < cx + L / 2 - EPS / 2 && y > yb + EPS / 2 && y < yb + o - EPS / 2) return d; return 0; };
  const V = [], T = [], v = (x, y, z) => (V.push([x, y, z]), V.length - 1), tri = (a, b, c) => T.push([a, b, c]);
  // 앞면(바깥 = +z) · 뒷면(z = -D · 바깥 = -z)
  const F = X.map(x => Y.map(y => v(x, y, -dep(x, y)))), B = X.map(x => Y.map(y => v(x, y, -D)));
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) { tri(F[i][j], F[i + 1][j], F[i + 1][j + 1]); tri(F[i][j], F[i + 1][j + 1], F[i][j + 1]); tri(B[i][j], B[i + 1][j + 1], B[i + 1][j]); tri(B[i][j], B[i][j + 1], B[i + 1][j + 1]); }
  // 옆면(x = ±W/2) · 윗면(y = H)
  for (let j = 0; j < ny - 1; j++) { const L = 0, R = nx - 1; tri(F[L][j], F[L][j + 1], B[L][j + 1]); tri(F[L][j], B[L][j + 1], B[L][j]); tri(F[R][j], B[R][j + 1], F[R][j + 1]); tri(F[R][j], B[R][j], B[R][j + 1]); }
  for (let i = 0; i < nx - 1; i++) { const t = ny - 1; tri(F[i][t], F[i + 1][t], B[i + 1][t]); tri(F[i][t], B[i + 1][t], B[i][t]); }
  const verts = V.flat(), tris = T.flat(), { holds: lips, open } = findLips(verts, tris);
  const holds = lips.filter(h => Math.min(h.a[1], h.b[1]) > 0.15).map(h => ({ a: h.a, b: h.b, n: h.n, depth: h.depth, part: h.a[1] > H - 0.01 ? '꼭대기' : '크랙' }));
  return { id: 'crack', revision: 1, title: '크랙 시험 벽', subtitle: '파인 가로 틈만', height: H, unit: 'meter', coordinate_system: 'game Y-up', source: 'test/crack_wall.mjs',
    parts: ['바위'], verts, tris, triPart: T.map(() => 0), holds, open, route: [], spawn: [0, 0, 2.5], goal: [0, H, -D / 2], zones: [] }; }
