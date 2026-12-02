// 카드별 시험 장면(p3d-0.17.13)을 실제 화면에서 확인한다: 카드를 고르면 준비가 끝나는가(손·발이 장면대로 붙었나) · 표시·"해 볼 것"이 보이는가 · 손·발 이름표가 숨었나 ·
//   T로 다시 준비되는가 · 첫 "해 볼 것"을 스크립트가 해 보면(W 누르기 등 — 실제 키 이벤트, 사람 손 아님) ✓가 붙는가. 그림을 OUT에 남긴다.
// 사용: BUILD=한파일빌드.html [OUT=폴더] [ONLY=top,press] node test/drill_scene.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD), OUT = E.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'scene-')); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 300)));
const res = [], ok = (name, cond, note = '') => { res.push(cond); console.log(`${cond ? '통과' : '실패'} · ${name}${note ? ' · ' + note : ''}`); };
const st = () => pg.evaluate(() => { const L = __p3.climb(), S = __p3.scene(), tagsShown = [...document.querySelectorAll('.tag')].filter(d => d.style.display === 'block' && /잡고 있음|디딤|닿아만|보내는 중/.test(d.textContent)).length;
  return { S, hands: L.hands.map(h => h.st + ':' + (h.box || '')), feet: L.feet.map(f => (f.st === 'plant' ? f.box : f.st)), on: L.on, marks: [...document.querySelectorAll('.scnmark')].filter(d => d.style.display === 'block').length, panel: (document.getElementById('scnpanel') || {}).innerText || '', tagsShown, y: __p3.body().pos[1] }; });
const waitReady = async (max = 90) => { for (let k = 0; k < max; k++) { await pg.waitForTimeout(500); const s = await st(); if (s.S && !s.S.busy && s.S.ready) return s; } return st(); };
const hold = async (key, ms) => { await pg.keyboard.down(key); await pg.waitForTimeout(ms); await pg.keyboard.up(key); };
// 카드 1(p3d-0.17.14): W를 누르다 첫 손이 떠난 뒤(동작 1.6초쯤) 떼면 멈추고(✓ 1), 다시 누르고 있으면 윗면에 선다(✓ 2). 떼는 때는 실제 시간이 아니라 동작의 시각으로 잰다(이 기계는 게임이 실제의 절반 빠르기)
const act = () => pg.evaluate(() => __p3.actInfo()), topAct = async () => { await pg.keyboard.down('KeyW'); for (let k = 0; k < 200; k++) { await pg.waitForTimeout(60); const a = await act(); if (a && a.commit && a.t - a.from > 1.6) break; } await pg.keyboard.up('KeyW'); await pg.waitForTimeout(1500); const s1 = await st(); await pg.keyboard.down('KeyW'); for (let k = 0; k < 250; k++) { await pg.waitForTimeout(100); const s = await st(); if (s.S && s.S.done[2]) break; } await pg.keyboard.up('KeyW'); return s1; };
// 카드 6(p3d-0.17.14): 표시 ①·②의 가운데를 왼쪽·오른쪽 버튼으로 눌러 직접 잡는다(손 조작 2 — 빈손은 누르는 동안 뻗고 떼면 잡는다)
const clickMark = async (k, button) => { const b = await pg.evaluate(k => { const d = [...document.querySelectorAll('.scnmark')][k], r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom + r.height * 0.3 }; }, k); await pg.mouse.move(b.x - 12, b.y + 8); await pg.mouse.move(b.x, b.y, { steps: 4 }); await pg.waitForTimeout(300); await pg.mouse.down({ button }); for (let q = 0; q < 50; q++) { await pg.waitForTimeout(100); const L = await pg.evaluate(i => { const h = __p3.climb().hands[i]; return h.st; }, button === 'left' ? 0 : 1); if (L !== 'free' && q > 12) break; } await pg.mouse.up({ button }); for (let q = 0; q < 40; q++) { await pg.waitForTimeout(100); if (await pg.evaluate(i => __p3.climb().hands[i].st === 'hold', button === 'left' ? 0 : 1)) break; } };
const EXPECT = { top: { hands: ['hold:입문 벽', 'hold:입문 벽'], act: topAct, step: 1, mid: 0, midTest: true }, ledge: { hands: ['free:', 'free:'], act: async () => { await clickMark(0, 'left'); await clickMark(1, 'right'); }, step: 1, also: 0, quick: true }, press: { hands: ['hold:첫발 시작', 'hold:첫발 시작'], act: async () => hold('KeyW', 2500), step: 0 },
  edge: { hands: ['hold:첫발 시작', 'hold:첫발 시작'] }, 'edge-press': { hands: ['hold:첫발 시작', 'hold:첫발 시작'] }, overhang: { hands: ['hold:다시 디디기 5', 'hold:다시 디디기 6'], feetFree: true },
  'climb-top': { hands: ['free:', 'free:'], quick: true } };
// p3d-0.17.15(GPT 카드 화면 시안): 오른쪽 위 "다음 동작" 한 줄 · 벽에는 지금 단계의 표시만(1번은 단계 표시 없음) · 아래 키 줄(T·Esc·Enter·V) · 왼쪽 위는 카드 제목 한 줄(손·발 상태는 F2) · "전체 순서"를 누르면 펼침(손은 움직이지 않는다)
const NOMARK = { top: true };
for (const id of (E.ONLY ? E.ONLY.split(',') : Object.keys(EXPECT))) { const X = EXPECT[id];
  await pg.goto('file://' + build + '?noshadow&drill=' + id); await pg.waitForTimeout(1500);
  let s = await waitReady(); await pg.screenshot({ path: path.join(OUT, `${id}_1_준비.png`) });
  ok(`${id}: 준비가 끝남(손 ${X.hands.join(' / ')})`, !!s.S && s.S.ready && !s.S.fail && s.hands.join() === X.hands.join() && (!X.feetFree || s.feet.every(f => f === 'free')), `손 ${s.hands.join(' / ')} · 발 ${s.feet.join(' / ')}${s.S && s.S.fail ? ' · ' + s.S.fail : ''}`);
  const ui = await pg.evaluate(() => ({ keys: (document.getElementById('drillkeys') || {}).innerText || '', hud: document.getElementById('hud').innerText, shown: __p3.scene().marksShown }));
  ok(`${id}: "다음 동작" 한 줄 · 지금 단계의 표시만 · 손·발 이름표는 숨김`, /다음 동작/.test(s.panel) && (NOMARK[id] ? s.marks === 0 : s.marks > 0 && ui.shown.every(n => n === ui.shown[0])) && s.tagsShown === 0, `표시 ${s.marks}(단계 ${ui.shown.join(',') || '-'}) · 이름표 ${s.tagsShown} · ${s.panel.split('\n').slice(0, 3).join(' / ')}`);
  ok(`${id}: 아래 키 줄(다시 시작·훈련 선택·기록 저장·시점 보기) · 왼쪽 위에 손·발 상태 없음`, ['다시 시작', '훈련 선택', '기록 저장', '시점 보기'].every(t => ui.keys.includes(t)) && !/왼손 잡음|왼발 디딤|문맥/.test(ui.hud), `${ui.keys.replace(/\n/g, ' ')} | ${ui.hud.replace(/\n/g, ' / ')}`);
  if (id === 'edge') { const h0 = (await st()).hands.join(); const q = await pg.evaluate(() => { const r = document.querySelector('#scnpanel .more').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await pg.mouse.click(q[0], q[1]); await pg.waitForTimeout(800); const o = await st(), sh = await pg.evaluate(() => __p3.scene());
    ok(`${id}: "전체 순서"를 누르면 펼쳐지고 표시가 모두 보임 · 손은 그대로`, sh.open && new Set(sh.marksShown).size >= 4 && /준비/.test(o.panel) && o.hands.join() === h0, `표시 단계 ${sh.marksShown.join(',')} · 손 ${o.hands.join(' / ')}`); await pg.mouse.click(q[0], q[1]); await pg.waitForTimeout(400); }
  if (X.act) { const m = await X.act(); await pg.waitForTimeout(1500); s = await st(); await pg.screenshot({ path: path.join(OUT, `${id}_2_해봄.png`) });
    if (X.midTest) ok(`${id}: 올라가다 W를 떼면 멈춘다(✓) — 떨어지지 않음(스크립트 입력)`, !!m && !!m.S && m.S.done[X.mid] && m.on, `해 볼 것 ${JSON.stringify(m && m.S && m.S.done)} · 몸 높이 ${m ? m.y.toFixed(2) : '-'}`);
    ok(`${id}: "해 볼 것"을 해 보면 ✓(스크립트 입력)`, !!s.S && s.S.done[X.step] && (X.also === undefined || s.S.done[X.also]), `해 볼 것 ${JSON.stringify(s.S && s.S.done)} · 손 ${s.hands.join(' / ')} · 몸 높이 ${s.y.toFixed(2)}`); }
  await pg.keyboard.press('KeyT'); await pg.waitForTimeout(300); s = await st(); const busyAfterT = !!(s.S && s.S.busy); s = await waitReady();
  // 카드 6(quick)은 준비가 "시작 자리에 섬" 하나라 한 프레임에 끝난다 → 준비 중인 것을 못 본다. 대신 벽에서 내려와(on = false) 빈손으로 돌아왔는지 본다
  ok(`${id}: T로 다시 준비`, (busyAfterT || (X.quick && !s.on)) && s.S.ready && s.hands.join() === X.hands.join(), `손 ${s.hands.join(' / ')}${X.quick ? ' · 벽에 붙음 ' + s.on : ''}`); }
ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
console.log(`${res.filter(Boolean).length}/${res.length} · 그림 ${OUT}`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
