// 한 파일 훈련 빌드(p3d-0.17.10 — 사용자 지시 "실행용 HTML은 버전당 하나" · 0.17.11 — "켜면 모드 카드"): 빌드 HTML에 모드 목록과 벽 자료·손 옵션별 설정을 적어 넣는다(P3D_DRILL — main.js가 켤 때 카드로 보여 준다).
//   고른 모드는 주소의 drill=모드 id(없으면 카드 화면). 벽 자료는 docs의 파일 그대로, 설정은 0.17.8~0.17.9의 드릴 설정 그대로다. 캡처 빌드로 만든 파일은 저장소·GPT 묶음에 넣지 않는다.
// 사용: node tools/training_build.mjs <빌드.html> <출력.html>
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), [src, out] = process.argv.slice(2); if (!src || !out) { console.error('사용: node tools/training_build.mjs 빌드.html 출력.html'); process.exit(1); }
const wall = f => JSON.parse(fs.readFileSync(path.join(HERE, '../docs', f), 'utf8')), OFF = 'use=1&keys=1&soft=1&pass=1&side=1&back=1&knee=1&kneemax=0.36&hand=2&topclip=1&foot=0';
// 모드 = 카드 하나(벽 + 손 옵션 + 설명 + 중점적으로 볼 것). 판이 바뀌면 여기의 설명·볼 것을 그 판에 맞게 고친다(파일을 늘리지 않는다)
const DRILL = {
  walls: { vertical: { label: '수직 수정벽', data: wall('벽_설계_p3d-0.17.1_GPT_수직수정.json') }, shallow: { label: '얕고 좁은 턱', data: wall('벽_시험_p3d-0.17.8_수직수정_얕은좁은턱.json') }, overhang: { label: '높인 오버행', data: wall('벽_설계_p3d-0.17.1_GPT_오버행높이시험.json') } },
  hands: { off: { label: '끔', profile: OFF }, on: { label: '켬', profile: OFF + '&grip=frame&palm=1' } },
  modes: [
    { no: 1, id: 'top', title: '꼭대기 올라서기', wall: 'vertical', hands: 'off', desc: '수직 벽을 올라 꼭대기 모서리를 두 손으로 잡고, W를 누르고 있으면 벽 위로 올라섭니다.',
      focus: ['손을 떼고 다시 짚는 동안 손이 뒤집히거나 주먹이 되지 않는지(이번에 고친 것)', '다시 짚기 전에 손이 내려오며 손바닥이 미리 아래를 보는지', '모서리를 잡은 손이 윗면 위로 올라올 때 손바닥이 모서리를 넘어가는 모양이 어색하지 않은지'] },
    { no: 2, id: 'press', title: '홀드 위로 몸 올리기', wall: 'vertical', hands: 'on', desc: '시작 홀드를 두 손으로 잡고 발판을 차례로 디디며 W로 몸을 홀드 위까지 올립니다. 손이 잡는 모양에서 누르는 모양으로 바뀝니다.',
      focus: ['손가락으로 누르는 손(몸에서 먼 쪽 손)이 손끝으로 윗면을 누르는 모양으로 보이는지(이번에 바꾼 것)', '차례를 기다리는 손의 손목이 옆으로 꺾여 보이지 않는지', '매달려 가만히 있을 때 몸이 저절로 튀어 오르지 않는지 · 손을 옮길 때 놓치는 일이 잦은지'] },
    { no: 3, id: 'edge', title: '얕은 턱 잡기', wall: 'shallow', hands: 'off', desc: '첫발 코스의 손 2~5번이 얕고 좁은 턱입니다(깊이 2cm · 8mm · 폭 4cm). 차례로 잡으며 오릅니다.',
      focus: ['손끝이 턱 위에 걸려 있는지(뒤의 벽에 박히지 않는지)', '너무 멀리서 잡히는 느낌은 없는지', '폭 4cm 턱에 손가락 둘이 얹히는지'] },
    { no: 4, id: 'edge-press', title: '얕은 턱 + 손바닥 누르기', wall: 'shallow', hands: 'on', desc: '얕고 좁은 턱 벽을 손 옵션을 켠 채로 오릅니다. "얕은 턱 잡기"와 견주어 보는 모드입니다.',
      focus: ['잡은 손의 모양·닿는 거리가 "얕은 턱 잡기"와 어떻게 다른지', '얕은 턱 위로 몸을 올릴 때 손이 버티는지', '손을 옮길 때 놓치는 일이 더 잦은지'] },
    { no: 5, id: 'overhang', title: '기운 벽과 꼭대기', wall: 'overhang', hands: 'on', desc: '15° 기운 벽입니다. 두 손으로 매달리면 발이 뜨고, 발을 다시 디뎌 꼭대기까지 올라 올라섭니다.',
      focus: ['매달린 채 발을 다시 디딜 수 있는지', '기운 벽 꼭대기에서 올라설 때 두 손이 수직 벽과 같게 움직이는지', '몸이 저절로 튀거나 순간 이동하는 일은 없는지'] },
  ] };
for (const m of DRILL.modes) if (!DRILL.walls[m.wall] || !DRILL.hands[m.hands]) throw new Error('모드의 벽·손 옵션이 목록에 없다: ' + m.id);
// 카드 번호(no)는 부르는 이름이다 — 카드를 더해도 있던 번호는 바꾸지 않는다(새 카드는 다음 번호).
if (new Set(DRILL.modes.map(m => m.no)).size !== DRILL.modes.length || DRILL.modes.some(m => !(m.no >= 1))) throw new Error('모드 번호가 없거나 겹친다');
let h = fs.readFileSync(src, 'utf8'); const i = h.indexOf('<script'); if (i < 0) throw new Error('script 없음'); if (/P3D_(WALL|PROFILE|DRILL)\s*=/.test(h.slice(0, i + 200))) throw new Error('이미 벽·설정을 적어 넣은 빌드다 — 기본 빌드에서 만든다');
h = h.slice(0, i) + `<script>globalThis.P3D_DRILL=${JSON.stringify(DRILL).replace(/</g, '\\u003c')};</script>\n` + h.slice(i); fs.writeFileSync(out, h);
console.log(out, `${(h.length / 1e6).toFixed(1)}MB · 모드 ${DRILL.modes.map(m => m.no + ' ' + m.title).join(' · ')}`);
