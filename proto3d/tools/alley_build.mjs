// 골목 맵 시험 빌드(p3d-0.17.38 — 사용자 "서원 수리점 맵을 현재 캐릭터로 플레이할 수 있게 별도 HTML 시험 빌드에"):
//   빌드 HTML에 골목 자료(접촉 = GPT alley-map.json · 몸 충돌 = alley-collision.json)와 보이는 모델(GLB, base64)을 넣은 사본을 만든다.
//   설정 = 능선 컵 실행용과 같음(play_build.mjs의 PROFILE · 조용한 화면). 캡처·UTA 빌드로 만든 파일은 저장소·GPT 묶음에 넣지 않는다.
// 사용: [CC=1] node tools/alley_build.mjs <빌드.html> <출력.html>   (먼저 node tools/alley_collision.mjs)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, '../docs/골목_p3d-0.17.38'), [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('사용: node tools/alley_build.mjs 빌드.html 출력.html'); process.exit(1); }
const read = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), map = read('alley-map.json'), coll = read('alley-collision.json'), glb = fs.readFileSync(path.join(DIR, 'Alley_Terrace.glb'));
let PROFILE = (fs.readFileSync(path.join(HERE, 'play_build.mjs'), 'utf8').match(/const PROFILE = '([^']+)'/) || [])[1]; if (!PROFILE) throw new Error('play_build.mjs의 PROFILE을 못 읽음');
// CC=1 = 동작 중심 등반(p3d-0.18.0 clipClimb — 받은 동작 UTA가 든 빌드에서만 뜻이 있다)
if (process.env.CC === '1') PROFILE += '&cc=1';
// CCPICK=1 = 손발 고르기(p3d-0.18.1 ccPick — 클릭 = 손 · Shift+클릭 = 발 · WASD = 몸 자리)
if (process.env.CCPICK === '1') PROFILE += '&cc=1&ccpick=1';
let h = fs.readFileSync(src, 'utf8'); const i = h.indexOf('<script'); if (i < 0) throw new Error('script 없음');
const js = v => JSON.stringify(v).replace(/</g, '\\u003c');
h = h.slice(0, i) + `<script>globalThis.P3D_ALLEY=${js({ map, coll })};globalThis.P3D_ALLEY_GLB=${js(glb.toString('base64'))};globalThis.P3D_PROFILE=${js(PROFILE)};globalThis.P3D_QUIET=true;</script>\n` + h.slice(i);
h = h.replace('<title>등반 3D 모션 시제품</title>', '<title>골목 시험 — 서원 수리점</title>');
fs.writeFileSync(out, h); console.log(out, `${(h.length / 1e6).toFixed(1)}MB · 골목 ${map.id} ${map.revision} · 충돌 상자 ${coll.boxes.length} · 설정 ${PROFILE}`);
