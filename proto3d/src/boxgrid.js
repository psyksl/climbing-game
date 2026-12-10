// 상자 칸 나누기(p3d-0.22.5 clipclimb.js에서 옮김 — 0.22.6 climb.js의 잡을 곳 찾기도 씀. 끊김: 부두 사무동 상자 264개를 점마다 모두 훑었다)
//   바닥이 아닌 상자를 1m 정육면체 칸에 미리 나눠 둔다(상자를 PAD만큼 키워 걸친 칸 모두). 칸 목록은 원래 순서를 지킨다 → find로 찾는 상자가 전과 같다.
//   점 p에서 r ≤ PAD 안에 걸치는 상자는 반드시 p의 칸 목록에 있다. 바닥 상자는 floors에 따로(넓어서 칸에 넣지 않는다). 상자 목록이 바뀌면(배열·길이) 다시 나눈다.
export const GRID = 1, GRID_PAD = 0.3;
const gKey = (i, h, j) => (i * 4099 + h) * 4099 + j, NONE = [];
export function boxGrid(W) { const bs = W.boxes; let G = W._ccGrid; if (G && G.src === bs && G.n === bs.length) return G;
  G = { src: bs, n: bs.length, m: new Map(), floors: bs.filter(x => x.kind === 'floor') }; const c = v => Math.floor(v / GRID);
  for (const x of bs) { if (x.kind === 'floor') continue; for (let i = c(x.min.x - GRID_PAD); i <= c(x.max.x + GRID_PAD); i++) for (let h = c(x.min.y - GRID_PAD); h <= c(x.max.y + GRID_PAD); h++) for (let j = c(x.min.z - GRID_PAD); j <= c(x.max.z + GRID_PAD); j++) { const k = gKey(i, h, j); let L = G.m.get(k); if (!L) G.m.set(k, (L = [])); L.push(x); } }
  W._ccGrid = G; return G; }
// p의 칸에 걸친 바닥 아닌 상자(원래 순서). r > GRID_PAD로 찾을 때는 쓰지 않는다
export const cellBoxes = (W, p) => boxGrid(W).m.get(gKey(Math.floor(p.x / GRID), Math.floor(p.y / GRID), Math.floor(p.z / GRID))) || NONE;
