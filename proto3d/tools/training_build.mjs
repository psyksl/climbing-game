// 한 파일 훈련 빌드(p3d-0.17.10 — 사용자 지시 "실행용 HTML은 버전당 하나" · 0.17.11 — "켜면 모드 카드"): 빌드 HTML에 모드 목록과 벽 자료·손 옵션별 설정을 적어 넣는다(P3D_DRILL — main.js가 켤 때 카드로 보여 준다).
//   고른 모드는 주소의 drill=모드 id(없으면 카드 화면). 벽 자료는 docs의 파일 그대로, 설정은 0.17.8~0.17.9의 드릴 설정 그대로다. 캡처 빌드로 만든 파일은 저장소·GPT 묶음에 넣지 않는다.
// 사용: node tools/training_build.mjs <빌드.html> <출력.html>
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { makeGymData, makeGym } from '../src/world.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), [src, out] = process.argv.slice(2); if (!src || !out) { console.error('사용: node tools/training_build.mjs 빌드.html 출력.html'); process.exit(1); }
const wall = f => JSON.parse(fs.readFileSync(path.join(HERE, '../docs', f), 'utf8')), OFF = 'use=1&keys=1&soft=1&pass=1&side=1&back=1&knee=1&kneemax=0.36&hand=2&topclip=1&foot=0';
// 모드 = 카드 하나(벽 + 손 옵션 + 설명 + 중점적으로 볼 것). 판이 바뀌면 여기의 설명·볼 것을 그 판에 맞게 고친다(파일을 늘리지 않는다)
const DRILL = {
  walls: { vertical: { label: '수직 수정벽', data: wall('벽_설계_p3d-0.17.1_GPT_수직수정.json') }, shallow: { label: '얕고 좁은 턱', data: wall('벽_시험_p3d-0.17.8_수직수정_얕은좁은턱.json') }, overhang: { label: '높인 오버행', data: wall('벽_설계_p3d-0.17.1_GPT_오버행높이시험.json') }, gym: { label: '클라이밍장(낮은 대)', data: null },
    // p3d-0.17.26: GPT의 능선 컵 경기장(사용자 "앞으로 벽은 이걸로") — art = 그림 자료(홀드 모양·방·이름표 · main.js의 P3D_ARENA)
    'ridge-cup': { label: '능선 컵', data: wall('벽_능선컵_GPT_p3d-0.17.26.json'), art: wall('능선컵_그림_GPT_p3d-0.17.26.json') } },
  hands: { off: { label: '끔', profile: OFF }, on: { label: '켬', profile: OFF + '&grip=frame&palm=1' } },
  modes: [
    // p3d-0.17.26: 능선 컵(GPT 카드 — arena.card.json의 제목·설명·볼 것 + 개발 쪽 한 줄(임시)). 맨 앞에 두어 카드 화면 뒤에 이 경기장이 보인다(번호는 9 — 있던 번호는 바꾸지 않는다)
    { no: 9, id: 'ridge-cup', title: '능선 컵 경기장', wall: 'ridge-cup', hands: 'off', desc: 'ㄱ자형 대회장입니다. 코스 선택으로 시작 위치를 잡고 같은 색 TOP 홀드까지 오르세요.',
      focus: ['슬랩 · 햇살 / 능선', '중앙 수직벽 · 물길 / 가로지르기', '오른쪽 리턴 · 폭풍', '기울어진 홀드를 잡을 때 손이 홀드의 기울기를 따라 걸리는지 · 기운 발판 위에 발이 서는지(0.17.26에서 처음 옮겨 붙임 — 개발 쪽 임시 문구)', '잡은 손을 옮길 때(손 조작 2) 몸 앞을 가로지르는 손이 "팔이 머리를 지나감"으로 떼어지지도 않던 자리에서 이제 잡히는지 · 그때 팔이 머리를 뚫고 지나가 보이지 않는지(0.17.27 — 개발 쪽 임시 문구)'] },
    { no: 1, id: 'top', title: '꼭대기 올라서기', wall: 'vertical', hands: 'off', desc: '수직 벽을 올라 꼭대기 모서리를 두 손으로 잡고, W를 누르고 있으면 벽 위로 올라섭니다.',
      focus: ['올라가는 도중에 W를 떼면 그 자리에서 멈추고, 다시 누르면 이어 올라가는지(0.17.14에서 넣은 것 — 전에는 손 하나가 떠난 뒤엔 끝까지 저절로 갔어요)', '멈춘 자세가 버틸 만해 보이는지(한 손은 모서리·한 손은 윗면을 짚음 / 윗면에 웅크림)', '손을 떼고 다시 짚는 동안 손이 뒤집히거나 주먹이 되지 않는지(0.17.12에서 고친 것)'] },
    { no: 2, id: 'press', title: '홀드 위로 몸 올리기', wall: 'vertical', hands: 'on', desc: '시작 홀드를 두 손으로 잡고 발판을 차례로 디디며 W로 몸을 홀드 위까지 올립니다. 손이 잡는 모양에서 누르는 모양으로 바뀝니다.',
      focus: ['손가락으로 누르는 손(몸에서 먼 쪽 손)이 손끝으로 윗면을 누르는 모양으로 보이는지(이번에 바꾼 것)', '차례를 기다리는 손의 손목이 옆으로 꺾여 보이지 않는지', '매달려 가만히 있을 때 몸이 저절로 튀어 오르지 않는지 · 손을 옮길 때 놓치는 일이 잦은지'] },
    { no: 3, id: 'edge', title: '얕은 턱 잡기', wall: 'shallow', hands: 'off', desc: '첫발 코스의 손 2~5번이 얕고 좁은 턱입니다(깊이 2cm · 8mm · 폭 4cm). 차례로 잡으며 오릅니다.',
      focus: ['손끝이 턱 위에 걸려 있는지(뒤의 벽에 박히지 않는지)', '너무 멀리서 잡히는 느낌은 없는지', '폭 4cm 턱에 손가락 둘이 얹히는지', '바닥에 서서 보낸 손: 미리보기의 "닿음/닿지 않음"과 실제가 같은지 · 손을 뻗는 동안 몸이 굳어 보이지 않는지(0.17.34)'] },
    { no: 4, id: 'edge-press', title: '얕은 턱 + 손바닥 누르기', wall: 'shallow', hands: 'on', desc: '얕고 좁은 턱 벽을 손 옵션을 켠 채로 오릅니다. "얕은 턱 잡기"와 견주어 보는 모드입니다.',
      focus: ['잡은 손의 모양·닿는 거리가 "얕은 턱 잡기"와 어떻게 다른지', '얕은 턱 위로 몸을 올릴 때 손이 버티는지', '손을 옮길 때 놓치는 일이 더 잦은지', '손이 몸에 막혀 홀드 바로 앞에서 멈출 때 잡히는지 · 잡히는 순간 손이 튀어 보이지 않는지(0.17.25)'] },
    { no: 5, id: 'overhang', title: '기운 벽과 꼭대기', wall: 'overhang', hands: 'on', desc: '15° 기운 벽입니다. 두 손으로 매달리면 발이 뜨고, 발을 다시 디뎌 꼭대기까지 올라 올라섭니다.',
      focus: ['매달린 채 발을 다시 디딜 수 있는지', '기운 벽 꼭대기에서 올라설 때 두 손이 수직 벽과 같게 움직이는지', '몸이 저절로 튀거나 순간 이동하는 일은 없는지'] },
    { no: 6, id: 'ledge', title: '가슴 높이 모서리 직접 잡기', wall: 'gym', hands: 'off', desc: '낮은 대(가슴 높이) 앞에 서서 모서리를 두 손으로 직접 잡고, W로 대 위에 올라섭니다. 준비된 상태가 아니라 처음부터 직접 잡는 시험입니다.',
      focus: ['첫 손이 몸 가운데 앞을 잡은 뒤에도 둘째 손이 바로 옆을 잡는지(0.17.14에서 고친 것 — 전에는 "몸에 막혀 닿지 않음"으로 거부됐어요)', '둘째 손의 팔이 가슴 앞을 돌아갈 때 몸을 지나가거나 튀지 않는지', '대충 눌러도(두 손의 간격·순서를 바꿔도) 잡히는지'] },
    // p3d-0.17.15(GPT 0.17.13 검토: "카드 1을 고르면 바로 동작을 볼 수 있는 흐름과 별도로, 바닥에서 접근해 스스로 모서리를 잡는 시험도 같은 HTML에서")
    { no: 7, id: 'climb-top', title: '바닥에서 꼭대기까지', wall: 'vertical', hands: 'off', desc: '1번 카드와 같은 수직 벽을 바닥에서 시작합니다. 첫발 코스를 직접 올라 꼭대기 모서리를 두 손으로 잡고, W로 올라섭니다.',
      focus: ['꼭대기 모서리를 스스로 잡을 수 있는지(1번 카드는 잡은 상태에서 시작해요)', '모서리를 잡은 뒤 W로 올라서는 흐름이 1번 카드와 같은지 · 도중에 W를 떼면 멈추는지', '오르는 중간에 손발을 놓치는 곳이 있는지', 'W를 누른 채(몸이 오르는 중에) 손을 보내도 바로 나가는지(0.17.22에서 고친 것 — 전에는 "자세 확인이 끝나지 않아 취소됨"이 나올 때가 있었어요)', '완등 홀드로 첫 손을 보낼 때 "버티는 팔이 몸에 걸려 그렇게는 뻗지 못함"으로 막히지 않는지(0.17.23 — 몸이 잡은 손 바로 아래로 치우쳐 매달린 자세에서 막히던 것)', '손을 보내다 팔뚝이 옆 홀드에 걸려 멈추면 팔꿈치가 다른 쪽으로 돌아 빠져나가는지 · 그때 팔 모양이 어색하지 않은지(0.17.24)', '마지막 홀드에 두 손을 모을 때 손이 몸에 막혀 바로 앞에서 멈추면 잡히는지(0.17.25)'] },
    // p3d-0.17.17(사용자 결정 2026-12-02 — 파워 점프): Space를 누르면 앉고 떼면 뜀 · 짧게 = 짧은 점프 · 길게 = 게이지
    { no: 8, id: 'pjump', title: '파워 점프', wall: 'vertical', hands: 'off', desc: 'Space를 누르면 앉고, 떼는 순간 뜁니다. 짧게 눌렀다 떼면 짧게, 길게 누르면 게이지가 오가고 떼는 때의 세기만큼 뜁니다. 바닥에서 해 보고, 시작 홀드를 잡고 벽에서도 해 봅니다.',
      focus: ['누르는 순간이 아니라 떼는 순간에 뛰는지 · 짧게 눌렀다 뗐을 때의 늦음이 거슬리는지', '게이지를 보고 세기를 맞출 만한지(오가는 빠르기 · 막대의 자리와 모양은 임시)', '벽에서는 굽힐 수 있는 만큼만 앉는지 — 발이 뜬 채 매달려 있으면 거의 못 앉고 낮게 뛰어요', '누른 채 A/D/S = 뛸 방향(몸은 옮기지 않아요)'] },
  ] };
for (const m of DRILL.modes) if (!DRILL.walls[m.wall] || !DRILL.hands[m.hands]) throw new Error('모드의 벽·손 옵션이 목록에 없다: ' + m.id);
// 카드별 시험 장면(p3d-0.17.13 — 사용자 지시 2026-12-02: "T를 누르면 내가 테스트해야 되는 구간으로 이동하고, 턱을 잡고 있어야 되면 잡고 있는 상태에서, 어떤 식으로 동작해야 되는지 표시해 줘 · 벽이랑 턱에 표시해 줘도 좋아"):
//   scene = { setup: 준비 동작(main.js의 drillscene이 계산 걸음으로 차례대로 — 실제 판정 그대로, 순간 이동 없음), cam, marks: 벽·턱에 그리는 표시(번호·글), steps: 화면의 "해 볼 것"(조건을 채우면 ✓) }.
//   자리는 여기서 벽 자료(게임과 같은 makeGymData)로 숫자로 정해 넣는다 — 게임이 같은 자료에서 같은 상자를 만든다.
//   p3d-0.17.15(GPT 0.17.13 검토의 카드 화면 시안): ready(준비된 상태 한 줄) · steps[{ mark(벽 표시의 단계 숫자 — 그 단계에서만 테두리), now(오른쪽 위 "다음 동작" 한 줄), key(누를 키 — {키 id}는 화면이 실제 배정으로 바꾼다),
//   more(전체 순서에서만), cond(채우면 ✓) }] · see(볼 것 — ✓ 없음) · opt(다음 동작 옆 꼬리표). 첫 지시는 GPT의 카드 안내 예시(1번은 0.17.14의 멈춤 시험에 맞춰 고침), 그 밖의 문구는 임시.
const W3 = {}; for (const k of Object.keys(DRILL.walls)) W3[k] = DRILL.walls[k].data ? makeGymData(DRILL.walls[k].data) : makeGym();
const BX = (w, name) => { const b = W3[w].boxes.find(x => x.name === name); if (!b) throw new Error(`상자 없음: ${w} ${name}`); return b; }, r3 = v => +v.toFixed(4), A = v => [r3(v.x), r3(v.y), r3(v.z)];
const FRONT = (w, name, t = 0.5) => { const b = BX(w, name); return [r3(b.min.x + (b.max.x - b.min.x) * t), r3(b.max.y), r3(b.max.z)]; }, FOOT = (w, name) => { const b = BX(w, name); return [r3((b.min.x + b.max.x) / 2), r3(b.max.y - 0.012), r3(b.max.z)]; };
const MK = (w, name, n, text, pad = 0.012) => { const b = BX(w, name); return { n, text, box: name, min: [r3(b.min.x - pad), r3(b.min.y - pad), r3(b.min.z - pad)], max: [r3(b.max.x + pad), r3(b.max.y + pad), r3(b.max.z + pad)] }; };
// p3d-0.17.26: 카드를 번호 자리가 아니라 id로 찾는다(능선 컵 카드를 맨 앞에 넣었다)
const MODE = id => { const m = DRILL.modes.find(x => x.id === id); if (!m) throw new Error('모드 없음: ' + id); return m; };
const COURSE = (w, id) => W3[w].courses.find(c => c.id === id);
const camOf = (C, o) => ({ yaw: r3(Math.atan2(C.frame.n[0], C.frame.n[2]) + (o.off ?? 0.25)), pitch: o.pitch ?? 0.12, dist: o.dist ?? 3.0, target: o.target });
const startHolds = (w, cid) => { const C = COURSE(w, cid), st = C.holds.find(h => h.role === 'start').name, f = n => `${C.name} 발${n}`;
  return [{ do: 'reset', pos: C.startPos.map(r3), yaw: r3(C.startYaw) }, { do: 'idle', s: 0.25 }, { do: 'hand', i: 0, p: FRONT(w, st, 0.25), box: st }, { do: 'hand', i: 1, p: FRONT(w, st, 0.75), box: st },
    { do: 'foot', i: 0, p: FOOT(w, f(1)), box: f(1) }, { do: 'foot', i: 1, p: FOOT(w, f(2)), box: f(2) }, { do: 'idle', s: 0.6 }]; };
{ // 1번 꼭대기 올라서기 — 수직 수정벽 꼭대기 모서리를 두 손으로 잡고 두 발을 아래 턱에, 왼발 한 칸 위(0.17.6 영상 A의 장면 a05와 같은 준비)
  const w = 'vertical', L = BX(w, '입문 벽'), x0 = BX(w, '첫발 시작').min.x / 2 + BX(w, '첫발 시작').max.x / 2, lip = L.max.y, z = L.max.z, plat = r3(lip - 1.75);
  MODE('top').scene = { cam: { yaw: 0.95, pitch: 0.22, dist: 2.6, target: [r3(x0), r3(lip - 0.25), r3(z + 0.2)] },
    setup: [{ do: 'reset', pos: [r3(x0), plat, r3(z + 0.42)], yaw: r3(Math.PI) }, { do: 'plat', min: [r3(x0 - 0.9), 0, r3(z)], max: [r3(x0 + 0.9), plat, r3(z + 1.6)] }, { do: 'idle', s: 0.25 },
      { do: 'hand', i: 0, p: [r3(x0 - 0.2), r3(lip), r3(z)], box: '입문 벽' }, { do: 'hand', i: 1, p: [r3(x0 + 0.2), r3(lip), r3(z)], box: '입문 벽' },
      { do: 'foot', i: 0, p: FOOT(w, '첫발 3'), box: '첫발 3' }, { do: 'foot', i: 1, p: FOOT(w, '첫발 4'), box: '첫발 4' }, { do: 'plat' }, { do: 'idle', s: 1.0 },
      { do: 'foot', i: 0, p: FOOT(w, '첫발 5'), box: '첫발 5' }, { do: 'idle', s: 0.6 }, { do: 'expect', hands: ['hold', 'hold'] }],
    marks: [{ n: 1, text: '두 손이 잡고 있는 꼭대기 모서리', min: [r3(x0 - 0.42), r3(lip - 0.02), r3(z - 0.02)], max: [r3(x0 + 0.42), r3(lip + 0.02), r3(z + 0.02)] }, { ...MK(w, '첫발 5', 0, '왼발(디딘 채)') }],
    ready: '두 손으로 꼭대기 모서리를 잡고, 왼발은 한 칸 위 턱에 디뎠어요.',
    steps: [{ now: 'W로 올라가다가 한 손이 윗면을 짚으면 W를 떼세요', key: '{bodyU} 누르고 있다가 떼기 — 그 자리에서 멈춰요', more: '예: 누른 지 2초쯤. 화면이 느려도 손이 윗면을 짚었는지 보고 떼면 돼요(전에는 떼어도 끝까지 저절로 갔어요)', cond: { held: true } },
      { now: 'W를 다시 눌러 정상에 서기', key: '{bodyU} 누르고 있기', more: '윗면에 웅크려 멈췄을 때는 {bodyL}·{bodyR}·{bodyD}나 {jump}으로 바로 움직일 수도 있어요', cond: { top: r3(lip) } }],
    see: ['멈춘 자세가 버틸 만해 보이는지', '손을 떼고 다시 짚는 동안 손이 뒤집히거나 주먹이 되지 않는지', '시점은 {viewMode}를 누르고 마우스 오른쪽 끌기로 돌려요'] }; }
{ // 2번 홀드 위로 몸 올리기 — 첫발 시작 홀드 두 손 + 발1·발2(손바닥 누르기 시험 palm_press와 같은 준비)
  const w = 'vertical', C = COURSE(w, 'first_steps'), st = C.holds.find(h => h.role === 'start').name, b = BX(w, st);
  MODE('press').scene = { cam: camOf(C, { off: 0.55, dist: 2.3, pitch: 0.18, target: [r3((b.min.x + b.max.x) / 2), 1.35, r3(b.max.z + 0.3)] }), setup: startHolds(w, 'first_steps').concat([{ do: 'expect', hands: ['hold', 'hold'] }]),
    marks: [MK(w, st, 1, '두 손이 잡은 시작 홀드'), MK(w, '첫발 발3', 2, '왼발'), MK(w, '첫발 발4', 2, '오른발'), MK(w, '첫발 발5', 3, '왼발'), MK(w, '첫발 발6', 3, '오른발')],
    ready: '두 손으로 시작 홀드, 두 발은 맨 아래 발판.',
    steps: [{ mark: 1, now: 'W를 눌러 시작 홀드를 짚기', key: '{bodyU} 2초 누르고 있기', more: '몸이 홀드 위로 오르며 손이 누르는 모양으로 바뀌어요(먼 손은 손끝, 가까운 손은 손바닥)', cond: { palm: 0.5 } },
      { mark: 2, now: '발판에 양발 디디기', key: '{footMod} + {limbL} / {limbR} — 그다음 {bodyU} 2초', cond: { feet: ['첫발 발3', '첫발 발4'] } },
      { mark: 3, now: '발판에 양발 디디기', key: '{footMod} + {limbL} / {limbR} — 그다음 {bodyU} 2초', cond: { feet: ['첫발 발5', '첫발 발6'] } }],
    see: ['손끝으로 누르는 손이 위에서 잡은 주먹처럼 보이지 않는지', '차례를 기다리는 손의 손목이 옆으로 꺾여 보이지 않는지', '한 발로 서서 손을 옮길 때 디딘 발이 저절로 떨어지지 않는지(0.17.14에서 고친 것)'] }; }
for (const k of ['edge', 'edge-press']) { // 3·4번 얕은 턱 — 시작 홀드 두 손 + 발1·발2에서 손 2~5번을 차례로
  const w = 'shallow', C = COURSE(w, 'first_steps'), b = BX(w, '첫발 2');
  MODE(k).scene = { cam: camOf(C, { off: 0.5, dist: 3.1, pitch: 0.06, target: [r3((b.min.x + b.max.x) / 2), 1.95, r3(b.max.z + 0.3)] }), setup: startHolds(w, 'first_steps').concat([{ do: 'expect', hands: ['hold', 'hold'] }]),
    marks: [MK(w, '첫발 2', 1, '오른손 · 깊이 2cm'), MK(w, '첫발 3', 2, '왼손 · 깊이 8mm'), MK(w, '첫발 4', 3, '오른손 · 깊이 2cm · 폭 4cm'), MK(w, '첫발 5', 4, '왼손 · 깊이 3.5cm')], opt: k === 3 ? '손 옵션 켬' : '',
    ready: '두 손으로 시작 홀드, 두 발은 맨 아래 발판.',
    steps: [{ mark: 1, now: '오른손으로 턱 잡기', key: '{limbR} — 깊이 2cm', more: '손이 안 닿으면 발을 한 칸 위 발판으로 옮기고 {bodyU}', cond: { hand: [1, '첫발 2'] } },
      { mark: 2, now: '왼손으로 턱 잡기', key: '{limbL} — 깊이 8mm', cond: { hand: [0, '첫발 3'] } },
      { mark: 3, now: '오른손으로 턱 잡기', key: '{limbR} — 깊이 2cm · 폭 4cm', cond: { hand: [1, '첫발 4'] } },
      { mark: 4, now: '왼손으로 턱 잡기', key: '{limbL} — 깊이 3.5cm', cond: { hand: [0, '첫발 5'] } }],
    see: k === 2 ? ['손끝이 턱 위에 걸려 있는지(뒤 벽에 박히지 않는지)', '너무 멀리서 잡히지 않는지', '폭 4cm 턱에 손가락 둘이 얹히는지'] : ['3번 카드와 같은 지시·시점 — 잡은 손 모양·닿는 거리를 견주기', '얕은 턱 위로 몸을 올릴 때 손이 버티는지', '손을 옮길 때 놓치는 일이 더 잦은지'] }; }
{ // 5번 기운 벽 — 다시 디디기 5·6번을 두 손으로 잡고 발판을 치워 매달림(0.17.2에서 두 발이 뜨던 자리)
  const w = 'overhang', C = COURSE(w, 'recover_feet'), h5 = BX(w, '다시 디디기 5'), h6 = BX(w, '다시 디디기 6'), x0 = r3((h5.min.x + h5.max.x + h6.min.x + h6.max.x) / 4), plat = r3(Math.min(h5.max.y, h6.max.y) - 1.72), zf = Math.max(h5.max.z, h6.max.z);
  const below = W3[w].boxes.filter(x => x.stair && x.min.y < plat + 0.001 && x.max.y > plat - 0.15), faceZ = below.length ? Math.max(...below.map(x => x.max.z)) : -7, top = W3[w].boxes.filter(x => x.stair).sort((a, c) => c.max.y - a.max.y)[0];
  MODE('overhang').scene = { cam: camOf(C, { off: 0.9, dist: 3.2, pitch: 0.15, target: [x0, 2.0, r3(zf + 0.2)] }),
    setup: [{ do: 'reset', pos: [x0, plat, r3(zf + 0.36)], yaw: r3(C.startYaw) }, { do: 'plat', min: [r3(x0 - 0.9), 0, r3(faceZ + 0.005)], max: [r3(x0 + 0.9), plat, r3(zf + 1.6)] }, { do: 'idle', s: 0.25 },
      { do: 'hand', i: 0, p: FRONT(w, '다시 디디기 5'), box: '다시 디디기 5' }, { do: 'hand', i: 1, p: FRONT(w, '다시 디디기 6'), box: '다시 디디기 6' }, { do: 'idle', s: 0.3 }, { do: 'release', limb: 'foot', i: 0 }, { do: 'release', limb: 'foot', i: 1 }, { do: 'plat' }, { do: 'idle', s: 1.2 }, { do: 'expect', hands: ['hold', 'hold'] }],
    marks: [MK(w, '다시 디디기 5', 1, '왼손'), MK(w, '다시 디디기 6', 1, '오른손'), MK(w, '다시 디디기 발5', 2, '발'), MK(w, '다시 디디기 발6', 2, '발'), MK(w, '다시 디디기 완등', 3, '완등 홀드'),
      { n: 4, text: '꼭대기 — 두 손으로 잡고 W', min: [r3(top.min.x), r3(top.max.y - 0.02), r3(top.max.z - 0.02)], max: [r3(top.max.x), r3(top.max.y + 0.02), r3(top.max.z + 0.02)] }],
    ready: '두 손으로 매달려 두 발이 떠 있어요.',
    steps: [{ mark: 2, now: '발판에 발 다시 디디기', key: '{footMod} + {limbL} / {limbR}', more: '닿지 않으면 다른 높이도 해 보세요', cond: { anyFoot: 1 } },
      { mark: 3, now: '완등 홀드 잡기', key: '{limbL} / {limbR}', cond: { anyHand: '다시 디디기 완등' } },
      { mark: 4, now: '꼭대기 모서리를 두 손으로 잡고 W', key: '{limbL} · {limbR} → {bodyU} 누르고 있기', cond: { top: r3(top.max.y) } }],
    see: ['몸이 저절로 튀거나 순간 이동하지 않는지', '꼭대기에서 손이 뒤집히지 않는지'] }; }
{ // 6번 가슴 높이 모서리 직접 잡기 — 클라이밍장의 누르기 대(윗면 1.55m) 앞에 서서 시작(준비된 잡기 없음: 직접 잡는 것이 시험이다 — GPT 0.17.13 검토 "바닥에서 접근해 스스로 모서리를 잡는 시험도 같은 HTML에서")
  const w = 'gym', T = BX(w, '누르기 대'), PP = W3[w].pressPiece, lip = T.max.y, z = T.max.z, xc = PP.startPos[0], seg = (x, n, text) => ({ n, text, min: [r3(x - 0.08), r3(lip - 0.02), r3(z - 0.02)], max: [r3(x + 0.08), r3(lip + 0.02), r3(z + 0.02)] });
  MODE('ledge').scene = { cam: { yaw: 0.35, pitch: 0.28, dist: 3.4, target: [r3(xc), 1.25, r3(z + 0.25)] }, setup: [{ do: 'reset', pos: PP.startPos.map(r3), yaw: r3(PP.startYaw) }, { do: 'idle', s: 0.4 }],
    marks: [seg(xc, 1, '왼손: 몸 가운데 앞'), seg(xc + 0.19, 2, '오른손: 바로 옆')],
    ready: '낮은 대(가슴 높이) 앞에 서 있어요 — 처음부터 직접 잡는 시험이에요.',
    steps: [{ mark: 1, now: '왼손으로 모서리 잡기', key: '{limbL} — 몸 가운데 앞', cond: { hand: [0, '누르기 대'] } },
      { mark: 2, now: '오른손으로 바로 옆 잡기', key: '{limbR}', more: '전에는 여기서 "몸에 막혀 닿지 않음"이 났어요', cond: { hand: [1, '누르기 대'] } },
      { now: 'W를 눌러 대 위로 올라서기', key: '{bodyU} 누르고 있기', cond: { top: r3(lip) } }],
    see: ['{wallStart}로 다시 — 오른손부터 · 두 손을 더 넓게/좁게 · 일부러 대충 눌러 보기', '안 잡히면 화면 왼쪽 위의 까닭을 알려 주세요'] }; }
{ // 8번 파워 점프 — 첫발 코스 앞 바닥에서(준비는 서기만). 바닥의 짧은 점프 → 게이지 점프 → 시작 홀드를 잡고 벽에서
  const w = 'vertical', C = COURSE(w, 'first_steps'), st = C.holds.find(h => h.role === 'start').name, b = BX(w, st), x0 = (b.min.x + b.max.x) / 2;
  MODE('pjump').scene = { cam: camOf(C, { off: 0.6, dist: 3.6, pitch: 0.16, target: [r3(x0), 1.2, r3(b.max.z + 0.5)] }), setup: [{ do: 'reset', pos: C.startPos.map(r3), yaw: r3(C.startYaw) }, { do: 'idle', s: 0.4 }],
    marks: [MK(w, st, 3, '시작 홀드(두 손)'), MK(w, '첫발 발1', 3, '왼발'), MK(w, '첫발 발2', 3, '오른발')],
    ready: '첫발 코스 앞 바닥에 서 있어요.',
    steps: [{ now: '바닥에서 짧게 눌렀다 떼기 — 짧은 점프', key: '{jump} 톡', more: '누르는 동안 앉고, 떼는 순간 뛰어요', cond: { pj: ['ground', 'tap'] } },
      { now: '길게 눌러 게이지가 절반을 넘었을 때 떼기', key: '{jump} 누르고 있다가 떼기', more: '게이지는 0 → 100% → 0으로 오가요. 누른 시간이 길다고 더 깊이 앉지는 않아요', cond: { pj: ['ground', 'gauge', 0.5] } },
      { mark: 3, now: '시작 홀드를 양손으로 잡고 두 발을 발판에 디딘 뒤, 길게 눌렀다 떼기', key: '{limbL} · {limbR} → {footMod} + {limbL} / {limbR} → {jump}', more: '벽에서는 무릎이 굽는 만큼만 앉아요. 발을 디디지 않고 매달린 채로도 해 보세요(거의 못 앉고 낮게 뛰어요)', cond: { pj: ['wall', 'gauge', 0.5] } }],
    see: ['떼는 순간에 뛰는 느낌이 괜찮은지 · 짧은 점프가 늦게 느껴지는지', '게이지를 보고 세기를 맞출 만한지', '벽에서 뛴 뒤 손이 어떻게 되는지(높이 뛰면 잡던 손을 놓고 날아가요 — 다른 홀드를 겨눈 채 뛰어 보세요)', '{wallStart}로 다시'] }; }
{ // 7번 바닥에서 꼭대기까지 — 첫발 코스의 시작 자리(바닥)에서. 준비는 서기만(직접 하는 것이 시험이다)
  const w = 'vertical', C = COURSE(w, 'first_steps'), st = C.holds.find(h => h.role === 'start').name, L = BX(w, '입문 벽'), b = BX(w, st), x0 = (b.min.x + b.max.x) / 2, lip = L.max.y, z = L.max.z, fin = C.holds.find(h => h.role === 'top').name;
  MODE('climb-top').scene = { cam: camOf(C, { off: 0.45, dist: 3.4, pitch: 0.2, target: [r3(x0), 1.5, r3(b.max.z + 0.3)] }), setup: [{ do: 'reset', pos: C.startPos.map(r3), yaw: r3(C.startYaw) }, { do: 'idle', s: 0.4 }],
    marks: [MK(w, st, 1, '시작 홀드(두 손)'), MK(w, fin, 2, '코스 마지막 홀드'), { n: 3, text: '꼭대기 모서리(두 손)', min: [r3(x0 - 0.42), r3(lip - 0.02), r3(z - 0.02)], max: [r3(x0 + 0.42), r3(lip + 0.02), r3(z + 0.02)] }],
    ready: '첫발 코스 앞 바닥에 서 있어요 — 처음부터 직접 오르는 시험이에요.',
    steps: [{ mark: 1, now: '시작 홀드를 양손으로 잡기', key: '{limbL} · {limbR}', cond: { hands: [st, st] } },
      { mark: 2, now: '발판을 디디며 코스 마지막 홀드까지', key: '{footMod} + 클릭 = 발 · {limbL} / {limbR} = 손 · {bodyU} = 몸 위로', cond: { anyHand: fin } },
      { mark: 3, now: '꼭대기 모서리를 양손으로 잡기', key: '{limbL} · {limbR}', more: '오른손이 닿지 않으면 {bodyU}를 누른 채 겨눠 보세요', cond: { hands: ['입문 벽', '입문 벽'] } },
      { now: 'W를 눌러 올라서기', key: '{bodyU} 누르고 있기 — 도중에 떼면 멈춰요', cond: { top: r3(lip) } }],
    see: ['마지막 홀드 → 꼭대기 모서리, 특히 오른손이 닿는지', 'W를 뗐다가 다시 눌렀을 때의 반응(1번 카드와 같은지)'] }; }
{ // 9번 능선 컵 — 햇살 코스(슬랩) 앞 바닥에서. 다른 코스는 화면 왼쪽 아래 "코스 선택"(GPT 시안). 표시는 돌린 홀드를 감싸는 상자(임시)
  const w = 'ridge-cup', C = COURSE(w, 'sunline'), st = C.holds.filter(h => h.role === 'start').map(h => h.name), fin = C.holds.find(h => h.role === 'top').name;
  MODE('ridge-cup').scene = { cam: camOf(C, { off: C.arenaCameraYaw ?? 0.25, dist: 3.6, pitch: 0.12, target: [r3(C.startPos[0]), 1.3, r3(C.startPos[2])] }), setup: [{ do: 'reset', pos: C.startPos.map(r3), yaw: r3(C.startYaw) }, { do: 'idle', s: 0.4 }],
    marks: [...st.map(n => MK(w, n, 1, '시작 홀드(두 손)')), MK(w, fin, 2, 'TOP 홀드(두 손)')],
    ready: '햇살 코스 앞 바닥에 서 있어요 — 왼쪽 아래 "코스 선택"으로 다른 네 코스도 고를 수 있어요.',
    steps: [{ mark: 1, now: '시작 홀드를 양손으로 잡기', key: '{limbL} · {limbR}', cond: { hands: [st[0], st[st.length - 1]] } },
      { mark: 2, now: '같은 색 TOP 홀드를 양손으로 잡기', key: '{footMod} + 클릭 = 발 · {limbL} / {limbR} = 손 · {bodyU} = 몸 위로', cond: { hands: [fin, fin] } }],
    see: ['기울어진 홀드를 잡은 손이 홀드의 기울기를 따라 걸려 보이는지', '기운 발판 위에 발이 서 보이는지', '{wallStart}로 햇살 코스 처음으로'] }; }
for (const m of DRILL.modes) if (!m.scene) throw new Error('시험 장면이 없는 카드: ' + m.id);
// 카드 번호(no)는 부르는 이름이다 — 카드를 더해도 있던 번호는 바꾸지 않는다(새 카드는 다음 번호).
if (new Set(DRILL.modes.map(m => m.no)).size !== DRILL.modes.length || DRILL.modes.some(m => !(m.no >= 1))) throw new Error('모드 번호가 없거나 겹친다');
let h = fs.readFileSync(src, 'utf8'); const i = h.indexOf('<script'); if (i < 0) throw new Error('script 없음'); if (/P3D_(WALL|PROFILE|DRILL)\s*=/.test(h.slice(0, i + 200))) throw new Error('이미 벽·설정을 적어 넣은 빌드다 — 기본 빌드에서 만든다');
h = h.slice(0, i) + `<script>globalThis.P3D_DRILL=${JSON.stringify(DRILL).replace(/</g, '\\u003c')};</script>\n` + h.slice(i); fs.writeFileSync(out, h);
console.log(out, `${(h.length / 1e6).toFixed(1)}MB · 모드 ${DRILL.modes.map(m => m.no + ' ' + m.title).join(' · ')}`);
