// p3d-0.22.3 자연 지형(GPT R5 rock · cliff · snow)의 충돌 GLB(삼각형 면)를 게임이 읽는 면 자료로 옮긴다 — docs/자연지형_설계_p3d-0.22.2.md
//   terrain.json = 붙인 꼭짓점(게임 좌표 Y-up, mm 반올림) · 삼각형 번호 · 손 턱 선(윗면이 가파른 면과 만나는 볼록한 모서리) · 경로 점 · 시작·도착
//   계산은 tools/terrain_lib.mjs(p3d-0.23.0 — 빌드도 같은 것을 씀)
// 사용: node tools/terrain_map.mjs <푼 R5 폴더의 rock|cliff|snow 폴더> <출력 폴더>
import fs from 'fs'; import path from 'path'; import { terrainFromFolder } from './terrain_lib.mjs';
const [SRC, OUT] = process.argv.slice(2); if (!SRC || !OUT) { console.error('사용: node tools/terrain_map.mjs <rock 폴더> <출력 폴더>'); process.exit(1); }
const { out, NAME, open, holds, route, J } = terrainFromFolder(SRC), len = a => Math.hypot(...a), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'terrain.json'), JSON.stringify(out)); fs.copyFileSync(path.join(SRC, NAME + '.glb'), path.join(OUT, NAME + '.glb'));
const hl = holds.reduce((s, h) => s + len(sub(h.b, h.a)), 0), hist = {}; for (const h of holds) { const y = Math.floor((h.a[1] + h.b[1]) / 2); hist[y] = (hist[y] || 0) + 1; }
console.log(`${J.title} · 꼭짓점 ${out.verts.length / 3} · 삼각형 ${out.tris.length / 3} · 열린 모서리 ${open} · 손 턱 선 ${holds.length}(길이 ${hl.toFixed(0)}m) · 높이별 ${JSON.stringify(hist)} · 경로 ${route.length}`);
