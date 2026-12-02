// 훈련 설정(한 파일 빌드, p3d-0.17.10)을 실제 화면 조작으로 확인한다: 기본으로 열림 → 훈련 설정 상자에서 벽·손 옵션을 골라 "적용하고 다시 시작" → 다시 열린 화면의 벽·옵션 → Enter로 저장한 기록의 선택.
// **스크립트가 넣은 실제 마우스·키 이벤트(사람 손 아님).** 사용: BUILD=한_파일_훈련_빌드.html [OUT=폴더] node test/drill_browser.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD), OUT = E.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'drill-')); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), ctx = await b.newContext({ viewport: { width: 1100, height: 700 }, acceptDownloads: true }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
const res = [], ok = (name, cond, note = '') => { res.push(cond); console.log(`${cond ? '통과' : '실패'} · ${name}${note ? ' · ' + note : ''}`); };
const state = () => pg.evaluate(() => ({ ver: __p3.VERSION, title: document.title, cur: document.getElementById('drill-current')?.textContent || '', hud: document.querySelector('#hud .ver')?.textContent || '', frame: !!globalThis.GRIP_FRAME, palm: !!__p3.opt().palmPress, top: !!__p3.opt().topClip, hand: __p3.opt().handMode, search: location.search,
  shallow: __p3.worldBoxes().filter(x => x.kind === 'ledge' && Math.min(x.max[2] - x.min[2], x.max[0] - x.min[0]) < 0.03).length, stair: Math.round(Math.max(0, ...__p3.worldBoxes().filter(x => x.kind === 'wall' && x.min[0] > 0.1 && x.max[0] < 4).map(x => x.max[1])) * 100), n: __p3.worldBoxes().length, btn: document.querySelector('#drill-form button')?.disabled }));
const pick = async (wall, hands, shot) => { await pg.click('#drill-picker summary'); await pg.selectOption('#drill-wall', wall); await pg.selectOption('#drill-hands', hands); if (shot) await pg.screenshot({ path: path.join(OUT, shot) }); await Promise.all([pg.waitForNavigation(), pg.click('#drill-form button')]); await pg.waitForTimeout(2500); };
await pg.goto('file://' + build + '?noshadow'); await pg.waitForTimeout(2500);
let s = await state(); console.log(JSON.stringify(s)); await pg.screenshot({ path: path.join(OUT, '1_기본.png') }); const n0 = s.n;
ok('기본으로 열림 = 수직 수정벽 · 손 옵션 끔', /수직 수정벽/.test(s.cur) && /끔/.test(s.cur) && !s.frame && !s.palm && s.shallow === 0 && s.stair < 300, s.cur);
ok('판 번호와 선택이 창 제목·화면 왼쪽 위에', s.title.includes(s.ver) && s.title.includes('수직 수정벽') && s.hud.includes(s.ver) && s.hud.includes('수직 수정벽'), `${s.title} / ${s.hud}`);
ok('드릴 설정이 켜짐(손 조작 2 · 꼭대기 올라서기)', s.hand === 2 && s.top); ok('고른 것이 지금과 같으면 적용 단추가 꺼져 있음', s.btn === true);
// 상자 안에서 누른 키가 게임 입력으로 가지 않는가: 상자를 열고 선택 칸에 초점을 둔 채 A 0.9초 → 몸이 움직이지 않음 / 상자 밖에서 A 0.9초 → 옆으로 걸음
const posZ = () => pg.evaluate(() => __p3.body().pos[0]); await pg.click('#drill-picker summary'); await pg.focus('#drill-wall'); const z0 = await posZ(); await pg.keyboard.down('KeyA'); await pg.waitForTimeout(900); await pg.keyboard.up('KeyA'); const z1 = await posZ();
await pg.click('#drill-picker summary'); await pg.waitForTimeout(200); const act = await pg.evaluate(() => document.activeElement && document.activeElement.id || document.activeElement.tagName); await pg.keyboard.down('KeyA'); await pg.waitForTimeout(900); await pg.keyboard.up('KeyA'); const z2 = await posZ();
ok('훈련 설정 상자 안의 키는 게임으로 가지 않고, 밖에서는 간다', Math.abs(z1 - z0) < 0.005 && Math.abs(z2 - z1) > 0.02, `상자 안 A: ${(Math.abs(z1 - z0) * 100).toFixed(1)}cm · 상자를 닫은 뒤 A: ${(Math.abs(z2 - z1) * 100).toFixed(1)}cm(초점 ${act})`);
await pick('shallow', 'on', '2_고르는_중.png'); s = await state(); console.log(JSON.stringify(s)); await pg.screenshot({ path: path.join(OUT, '3_얕은턱_켬.png') });
ok('얕고 좁은 턱 · 켬으로 다시 시작', /얕고 좁은 턱/.test(s.cur) && /켬/.test(s.cur) && s.frame && s.palm && s.shallow > 0 && /drillWall=shallow/.test(s.search) && /drillHands=on/.test(s.search), `${s.cur} · 얕은 턱 상자 ${s.shallow} · ${s.search}`);
// 기록 저장(Enter)
const [dl] = await Promise.all([pg.waitForEvent('download'), pg.keyboard.press('Enter')]); const rp = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(rp); const R = JSON.parse(fs.readFileSync(rp, 'utf8'));
ok('저장한 기록에 고른 벽·손 옵션', R.drill && R.drill.wall === 'shallow' && R.drill.hands === 'on' && R.drill.wallLabel === '얕고 좁은 턱' && R.grip === 'frame' && /palm=1/.test(R.profile) && /drillWall=shallow/.test(R.search) && R.version === s.ver, JSON.stringify({ file: dl.suggestedFilename(), drill: R.drill, grip: R.grip, profile: R.profile, search: R.search, world: R.world }));
await pick('overhang', 'off'); s = await state(); console.log(JSON.stringify(s)); await pg.screenshot({ path: path.join(OUT, '4_오버행_끔.png') });
ok('높인 오버행 · 끔으로 다시 시작(지형 상자 수가 수직 수정벽과 다름)', /높인 오버행/.test(s.cur) && /끔/.test(s.cur) && !s.frame && !s.palm && s.n !== n0, `${s.cur} · 상자 ${n0} → ${s.n}`);
await pg.goto('file://' + build + '?noshadow&drillWall=overhang'); await pg.waitForTimeout(2500); s = await state();
ok('벽만 적은 주소 — 높인 오버행의 기본 손 옵션은 켬(GPT 시안)', /켬/.test(s.cur) && s.frame && s.palm, s.cur);
await pg.goto('file://' + build + '?noshadow&drillWall=없는벽&drillHands=이상'); await pg.waitForTimeout(2500); s = await state();
ok('없는 값은 기본으로', /수직 수정벽/.test(s.cur) && /끔/.test(s.cur), s.cur);
ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
console.log(`${res.filter(Boolean).length}/${res.length} · 그림 ${OUT}`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
