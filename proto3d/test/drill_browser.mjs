// 모드 카드(한 파일 빌드, p3d-0.17.11)를 실제 화면 조작으로 확인한다: 켜면 카드 화면 → 카드를 누르면 그 모드 → Esc로 다시 카드 화면 → 다른 카드 → Enter로 저장한 기록의 모드·벽·손 옵션.
// **스크립트가 넣은 실제 마우스·키 이벤트(사람 손 아님).** 사용: BUILD=한_파일_빌드.html [OUT=폴더] node test/drill_browser.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD), OUT = E.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'drill-')); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), ctx = await b.newContext({ viewport: { width: 1280, height: 760 }, acceptDownloads: true }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
const res = [], ok = (name, cond, note = '') => { res.push(cond); console.log(`${cond ? '통과' : '실패'} · ${name}${note ? ' · ' + note : ''}`); };
const state = () => pg.evaluate(() => { const c = document.getElementById('mode-cards'), d = __p3.drill(); return { ver: __p3.VERSION, title: document.title, hud: [...document.querySelectorAll('#hud .dtitle, #hud .ver')].map(e => e.textContent).join(' · '), d, cardsShown: !!c && getComputedStyle(c).display !== 'none',
  cards: [...document.querySelectorAll('#mode-cards .card')].map(x => ({ id: x.dataset.mode, no: +x.dataset.no, noShown: x.querySelector('.no').textContent, title: x.querySelector('h2 .tt').textContent, meta: x.querySelector('.meta').textContent, desc: x.querySelector('p').textContent.length, focus: x.querySelectorAll('li').length, cur: x.classList.contains('cur') })),
  frame: !!globalThis.GRIP_FRAME, palm: !!__p3.opt().palmPress, top: !!__p3.opt().topClip, hand: __p3.opt().handMode, search: location.search, n: __p3.worldBoxes().length, shallow: __p3.worldBoxes().filter(x => x.kind === 'ledge' && Math.min(x.max[2] - x.min[2], x.max[0] - x.min[0]) < 0.03).length, x: __p3.body().pos[0], tick: __p3.tick ? __p3.tick() : null }; });
// p3d-0.17.13: 카드를 고르면 그 카드의 시험 장면을 준비한다(잡은 상태까지) — 준비가 끝날 때까지 기다린다(준비 중에는 입력을 받지 않는다)
const pick = async id => { await Promise.all([pg.waitForNavigation(), pg.click(`#mode-cards .card[data-mode="${id}"]`)]); await pg.waitForTimeout(1500); for (let k = 0; k < 90; k++) { const r = await pg.evaluate(() => (__p3.scene ? __p3.scene() : null)); if (!r || (r.ready && !r.busy)) break; await pg.waitForTimeout(500); } };
const walk = async () => { const x0 = (await state()).x; await pg.keyboard.down('KeyA'); await pg.waitForTimeout(900); await pg.keyboard.up('KeyA'); return Math.abs((await state()).x - x0) * 100; };
await pg.goto('file://' + build + '?noshadow'); await pg.waitForTimeout(2500);
let s = await state(); await pg.screenshot({ path: path.join(OUT, '1_켜면_카드.png') }); console.log(JSON.stringify(s.cards));
ok('켜면 카드 화면이 나오고 게임은 멈춰 있음', s.cardsShown && s.d && s.d.mode === null && s.d.paused === true, `카드 ${s.cards.length}장`);
ok('카드마다 제목 · 벽·손 옵션 · 설명 · 중점적으로 볼 것', s.cards.length >= 3 && s.cards.every(c => c.title && c.meta && c.desc > 20 && c.focus >= 2), s.cards.map(c => `${c.title}[${c.focus}]`).join(' / '));
ok('카드마다 번호(1부터 · 겹치지 않음)가 제목 앞에', s.cards.every(c => c.no >= 1 && c.noShown === String(c.no)) && new Set(s.cards.map(c => c.no)).size === s.cards.length, s.cards.map(c => `${c.no} ${c.title}`).join(' / '));
ok('카드 화면에서 누른 키는 게임으로 가지 않음', (await walk()) < 0.5);
await pick('edge-press'); s = await state(); await pg.screenshot({ path: path.join(OUT, '2_모드_얕은턱_켬.png') });
ok('카드를 누르면 그 모드가 됨(얕은 턱 + 손바닥 누르기)', !s.cardsShown && s.d.mode === 'edge-press' && s.d.paused === false && s.frame && s.palm && s.shallow > 0 && /drill=edge-press/.test(s.search), `${s.hud}`);
ok('판 번호와 모드가 창 제목·화면 왼쪽 위에', s.title.includes(s.ver) && s.title.includes(`${s.d.no}번 ${s.d.title}`) && s.hud.includes(s.ver) && s.hud.includes(`${s.d.no}. ${s.d.title}`), `${s.title}`); // 화면 왼쪽 위는 GPT 시안의 "2. 홀드 위로 몸 올리기" 꼴(p3d-0.17.15)
const w1 = await walk(); ok('모드 안에서는 키가 게임으로 감(시험 장면을 준비한 뒤 — 벽에 붙은 채 A)', w1 > 5, `A 0.9초: ${w1.toFixed(0)}cm`);
const [dl] = await Promise.all([pg.waitForEvent('download'), pg.keyboard.press('Enter')]); const rp = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(rp); const R = JSON.parse(fs.readFileSync(rp, 'utf8'));
ok('저장한 기록에 모드·벽·손 옵션', R.drill && R.drill.mode === 'edge-press' && R.drill.no === 4 && R.drill.wall === 'shallow' && R.drill.hands === 'on' && R.drill.title && R.grip === 'frame' && /palm=1/.test(R.profile) && /drill=edge-press/.test(R.search) && R.version === s.ver, JSON.stringify({ file: dl.suggestedFilename(), drill: R.drill, grip: R.grip, search: R.search, world: R.world }));
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); s = await state(); await pg.screenshot({ path: path.join(OUT, '3_Esc_카드.png') });
ok('Esc를 누르면 카드 화면(게임 멈춤 · 하던 모드 표시)', s.cardsShown && s.d.paused === true && s.cards.filter(c => c.cur).map(c => c.id).join() === 'edge-press');
ok('카드 화면에서는 다시 키가 게임으로 가지 않음', (await walk()) < 0.5);
await pick('top'); s = await state(); await pg.screenshot({ path: path.join(OUT, '4_모드_꼭대기.png') });
ok('다른 카드(꼭대기 올라서기 — 수직 수정벽 · 끔)로 새로 시작', !s.cardsShown && s.d.mode === 'top' && !s.frame && !s.palm && s.shallow === 0 && s.top && s.hand === 2, s.hud);
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pick('overhang'); s = await state();
ok('기운 벽과 꼭대기(높인 오버행 · 켬)', s.d.mode === 'overhang' && s.frame && s.palm, s.hud);
await pg.goto('file://' + build + '?noshadow&drill=없는모드'); await pg.waitForTimeout(2500); s = await state();
ok('없는 모드를 적은 주소는 카드 화면', s.cardsShown && s.d.mode === null);
ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
console.log(`${res.filter(Boolean).length}/${res.length} · 그림 ${OUT}`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
