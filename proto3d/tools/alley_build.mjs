// 골목 맵 시험 빌드(p3d-0.17.38 — 사용자 "서원 수리점 맵을 현재 캐릭터로 플레이할 수 있게 별도 HTML 시험 빌드에"):
//   빌드 HTML에 골목 자료(접촉 = GPT alley-map.json · 몸 충돌 = alley-collision.json)와 보이는 모델(GLB, base64)을 넣은 사본을 만든다.
//   설정 = 능선 컵 실행용과 같음(play_build.mjs의 PROFILE · 조용한 화면). 캡처·UTA 빌드로 만든 파일은 저장소·GPT 묶음에 넣지 않는다.
// 사용: [CC=1] node tools/alley_build.mjs <빌드.html> <출력.html>   (먼저 node tools/alley_collision.mjs)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
// p3d-0.20.0 MAP=pump = 제4양수장(docs/양수장_p3d-0.20.0 — 같은 자료 형식 + traversal.json) · p3d-0.22.0 MAP=quay = 부두 사무동(tools/r5_map.mjs로 옮긴 것 — p3d-0.22.4부터 R7)
const MAPS = { alley: { dir: '골목_p3d-0.17.38', glb: 'Alley_Terrace.glb', title: '골목 시험 — 서원 수리점' }, pump: { dir: '양수장_p3d-0.20.0', glb: 'Pump_Station_04.glb', title: '제4양수장', trav: 'traversal.json' },
  quay: { dir: '부두사무동_R7', glb: 'Quay_Office_R7.glb', title: '부두 사무동', trav: 'traversal.json' },
  quay8: { dir: '부두사무동_R8', glb: 'Quay_Office_R8.glb', title: '부두 사무동 R8', trav: 'traversal.json' },
  // p3d-0.23.0 자연 지형(면 지형 — src/terrain.js): 충돌 GLB를 tools/terrain_lib.mjs로 옮겨 P3D_TERRAIN으로 넣는다
  rock: { dir: '자연지형/rock', glb: 'rock.glb', title: '화강암 암벽', terrain: true }, cliff: { dir: '자연지형/cliff', glb: 'cliff.glb', title: '해안 층리절벽', terrain: true }, snow: { dir: '자연지형/snow', glb: 'snow.glb', title: '북릉 설산', terrain: true },
  // p3d-0.23.5 GPT 솔바람 암장 R1(일반 암장 · 길 셋 — docs/암장_R1)
  crag: { dir: '자연지형/crag', glb: 'crag.glb', title: '솔바람 암장', terrain: true },
  gorge: { dir: '자연지형/gorge', glb: 'gorge.glb', title: '야생 화강암 협곡', terrain: true },
  // p3d-0.23.1 자연 바위 시험장(src/natrock.js가 씨앗으로 지음 — 자료·GLB 없음 · SEED)
  natrock: { gen: 'natrock', title: '바위 시험장' },
  // p3d-0.24.0 하켄 판(src/pitonwall.js가 지음 — 자료·GLB 없음)
  piton: { gen: 'pitonwall', title: '하켄 벽' },
  granite: { dir: '자연지형/piton', glb: 'piton.glb', title: '화강암 하켄 암벽', terrain: true },
  // p3d-0.23.3 스캔 바위 시험장(tools/scan_map.mjs — Poly Haven CC0 사진 스캔 · 원본은 assets_local/polyhaven · tools/fetch_polyhaven.mjs로 받음)
  scan: { scan: true, title: '바위 시험장(스캔)' } };
const M = MAPS[process.env.MAP || 'alley']; if (!M) throw new Error('MAP = ' + Object.keys(MAPS).join(' | '));
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = M.gen || M.scan ? null : path.join(HERE, '../docs', M.dir), [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('사용: node tools/alley_build.mjs 빌드.html 출력.html'); process.exit(1); }
const SCAN = M.scan ? await import('./scan_map.mjs') : null;
const read = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), map = M.terrain || M.gen || M.scan ? null : read('alley-map.json'), coll = M.terrain || M.gen || M.scan ? null : read('alley-collision.json'), trav = M.trav ? read(M.trav) : null, glb = M.gen ? null : SCAN ? SCAN.scanGlb() : fs.readFileSync(path.join(DIR, M.glb));
const gen = M.gen ? { gen: M.gen, seed: +(process.env.SEED || 1) } : null, terr = SCAN ? SCAN.scanMap() : M.terrain ? (await import('./terrain_lib.mjs')).terrainFromFolder(DIR).out : null;
let PROFILE = (fs.readFileSync(path.join(HERE, 'play_build.mjs'), 'utf8').match(/const PROFILE = '([^']+)'/) || [])[1]; if (!PROFILE) throw new Error('play_build.mjs의 PROFILE을 못 읽음');
// CC=1 = 동작 중심 등반(p3d-0.18.0 clipClimb — 받은 동작 UTA가 든 빌드에서만 뜻이 있다)
if (process.env.CC === '1') PROFILE += '&cc=1';
// CCPICK=1 = 손발 고르기(p3d-0.18.1 ccPick — 클릭 = 손 · Shift+클릭 = 발 · WASD = 몸 자리)
if (process.env.CCPICK === '1') PROFILE += '&cc=1&ccpick=1';
let h = fs.readFileSync(src, 'utf8'); const i = h.indexOf('<script'); if (i < 0) throw new Error('script 없음');
const js = v => JSON.stringify(v).replace(/</g, '\\u003c');
h = h.slice(0, i) + `<script>${gen ? `globalThis.P3D_TERRAIN=${js(gen)};` : terr ? `globalThis.P3D_TERRAIN=${js(terr)};` : `globalThis.P3D_ALLEY=${js({ map, coll, trav })};`}${glb ? `globalThis.P3D_ALLEY_GLB=${js(glb.toString('base64'))};` : ''}globalThis.P3D_PROFILE=${js(PROFILE)};globalThis.P3D_QUIET=true;</script>\n` + h.slice(i);
h = h.replace('<title>등반 3D 모션 시제품</title>', `<title>${M.title}</title>`);
fs.writeFileSync(out, h); console.log(out, `${(h.length / 1e6).toFixed(1)}MB · ${gen ? (gen.gen === "natrock" ? `바위 시험장 씨앗 ${gen.seed}` : M.title) : terr ? `면 지형 ${terr.id} ${terr.revision} · 삼각형 ${terr.tris.length / 3} · 손 턱 선 ${terr.holds.length}` : `골목 ${map.id} ${map.revision} · 충돌 상자 ${coll.boxes.length}`} · 설정 ${PROFILE}`);
