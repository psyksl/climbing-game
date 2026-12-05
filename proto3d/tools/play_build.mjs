// 사용자에게 주는 한 파일 빌드(p3d-0.17.34 — 사용자 2026-12-05 "카드가 너무 많고 일단 다 해봤으니까 카드는 다 지워"): 카드 화면 없이 켜면 바로 능선 컵 경기장으로 연다.
//   벽 = 능선 컵(사용자 2026-12-03 "앞으로 벽은 이걸로") · 그림 자료 = GPT의 능선 컵 그림 · 설정 = 카드 9(능선 컵)에서 쓰던 것 그대로(손 조작 2 · 발 보조 끔 · 몸 쓰기 옵션들 · 꼭대기 올라서기).
//   카드 화면의 모드 목록은 tools/training_build.mjs에 시험 장면(drill_scene · card7_browser 등)으로만 남는다. 캡처 빌드로 만든 파일은 저장소·GPT 묶음에 넣지 않는다.
// 사용: node tools/play_build.mjs <빌드.html> <출력.html>
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), [src, out] = process.argv.slice(2); if (!src || !out) { console.error('사용: node tools/play_build.mjs 빌드.html 출력.html'); process.exit(1); }
const doc = f => JSON.parse(fs.readFileSync(path.join(HERE, '../docs', f), 'utf8'));
const WALL = doc('벽_능선컵_GPT_p3d-0.17.26.json'), ART = doc('능선컵_그림_GPT_p3d-0.17.26.json');
// 카드 9의 설정(training_build.mjs의 OFF와 같은 글 — 바꾸면 두 곳을 함께)
const PROFILE = 'use=1&keys=1&soft=1&pass=1&side=1&back=1&knee=1&kneemax=0.36&hand=2&topclip=1&foot=0';
let h = fs.readFileSync(src, 'utf8'); const i = h.indexOf('<script'); if (i < 0) throw new Error('script 없음');
const js = v => JSON.stringify(v).replace(/</g, '\\u003c');
h = h.slice(0, i) + `<script>globalThis.P3D_WALL=${js(WALL)};globalThis.P3D_ARENA=${js(ART)};globalThis.P3D_PROFILE=${js(PROFILE)};globalThis.P3D_QUIET=true;</script>\n` + h.slice(i);
fs.writeFileSync(out, h); console.log(out, `${(h.length / 1e6).toFixed(1)}MB · 능선 컵 · 코스 ${(WALL.코스 || []).length} · 설정 ${PROFILE}`);
