// 한 파일 훈련 빌드(p3d-0.17.10 — 사용자 지시 "실행용 HTML은 버전당 하나"): 빌드 HTML에 훈련벽 여럿과 손 옵션별 설정을 적어 넣는다(P3D_DRILL — main.js가 화면의 "훈련 설정"으로 고르게 한다).
//   고른 것은 주소의 drillWall · drillHands(없으면 기본). 벽 자료는 docs의 파일 그대로, 설정은 0.17.8~0.17.9의 드릴 설정 그대로다. 캡처 빌드로 만든 파일은 저장소·GPT 묶음에 넣지 않는다.
// 사용: node tools/training_build.mjs <빌드.html> <출력.html>
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), [src, out] = process.argv.slice(2); if (!src || !out) { console.error('사용: node tools/training_build.mjs 빌드.html 출력.html'); process.exit(1); }
const wall = f => JSON.parse(fs.readFileSync(path.join(HERE, '../docs', f), 'utf8')), OFF = 'use=1&keys=1&soft=1&pass=1&side=1&back=1&knee=1&kneemax=0.36&hand=2&topclip=1&foot=0';
const DRILL = { defWall: 'vertical', defHands: { vertical: 'off', shallow: 'off', overhang: 'on' }, handsTitle: '접촉 틀 + 손바닥 누르기',
  walls: { vertical: { label: '수직 수정벽', data: wall('벽_설계_p3d-0.17.1_GPT_수직수정.json') }, shallow: { label: '얕고 좁은 턱', data: wall('벽_시험_p3d-0.17.8_수직수정_얕은좁은턱.json') }, overhang: { label: '높인 오버행', data: wall('벽_설계_p3d-0.17.1_GPT_오버행높이시험.json') } },
  hands: { off: { label: '끔', profile: OFF }, on: { label: '켬', profile: OFF + '&grip=frame&palm=1' } } };
let h = fs.readFileSync(src, 'utf8'); const i = h.indexOf('<script'); if (i < 0) throw new Error('script 없음'); if (/P3D_(WALL|PROFILE|DRILL)\s*=/.test(h.slice(0, i + 200))) throw new Error('이미 벽·설정을 적어 넣은 빌드다 — 기본 빌드에서 만든다');
h = h.slice(0, i) + `<script>globalThis.P3D_DRILL=${JSON.stringify(DRILL).replace(/</g, '\\u003c')};</script>\n` + h.slice(i); fs.writeFileSync(out, h);
console.log(out, `${(h.length / 1e6).toFixed(1)}MB · 훈련벽 ${Object.values(DRILL.walls).map(w => w.label).join(' · ')} · 손 옵션 ${Object.values(DRILL.hands).map(x => x.label).join(' · ')}`);
