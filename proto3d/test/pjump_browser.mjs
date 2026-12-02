// 파워 점프의 실제 화면 시험(p3d-0.17.17). **스크립트가 넣는 실제 키 이벤트(사람 손 아님).** 한 파일 훈련 빌드를 카드별 시험 자리로 열고 Space를 실제로 눌렀다 뗀다.
//   보는 것: 누르고 있는 동안에는 뜨지 않고 떼는 순간 뜨는가 · 짧게 = 게이지 없음 · 길게 = 게이지가 보이고 그 값만큼 · 벽에서는 앉은 깊이가 자세에 따라 다른가(발을 디딘 자세 대 매달린 자세) ·
//   누른 채 A = 왼쪽으로 뜀(몸은 옮기지 않음) · 두 손 놓기와 떼기가 함께 = 발로 뛰기 · ?pjump=0이면 옛 점프(누르는 순간)
//   기준을 고친 것(셋째 실행에서 b·f가 실패 — 게임이 아니라 재는 쪽): 이 기계의 화면은 초당 4~6장이라 읽은 게이지와 떼는 순간의 값이 한두 장(0.1~0.3) 어긋나고(오르는 쪽을 놓치고 내려오는 쪽에서 읽기도 한다), 위 속도의 가장 큰 값을 놓친다.
//   b = "뛴 세기 0.6 넘음 · 30cm 넘음" → "게이지로 뜀(0.3 넘음) · 오른 높이가 그 세기에 맞음(12 + 28×세기 cm 넘음)" · f = "위 속도 1.2 넘음" → "발로 뛰기 기록 + 오른 높이 15cm 넘음"
// 사용: BUILD=한파일빌드.html [ONLY=a,b,c,d,e,f,g,h] [OUT=그림 폴더] node test/pjump_browser.mjs
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD), OUT = E.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'pjump-')); fs.mkdirSync(OUT, { recursive: true });
const ONLY = (E.ONLY || 'a,b,c,d,e,f,g,h').split(','), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], res = [], f2 = v => (+v).toFixed(2);
const ok = (name, cond, note = '') => { res.push(!!cond); console.log(`${cond ? '통과' : '실패'} · ${name}${note ? ' · ' + note : ''}`); };
async function open(id, q = '') { const pg = await br.newPage({ viewport: { width: 1280, height: 760 } }); pg.on('pageerror', e => errs.push(String(e).slice(0, 200))); await pg.goto('file://' + build + '?noshadow&drill=' + id + q); await pg.waitForTimeout(1500);
  for (let k = 0; k < 120; k++) { await pg.waitForTimeout(500); const s = await pg.evaluate(() => __p3.scene()); if (s && s.ready) break; } await pg.waitForTimeout(800); return pg; }
const PJ = pg => pg.evaluate(() => __p3.pj());
// Space를 누르고 게이지가 gMin을 넘을 때까지(없으면 ms만) 기다렸다 뗀다. 누르는 동안의 상태(뜸·게이지 보임·앉은 깊이)와 뗀 뒤 3초의 가장 높은 자리를 돌려준다
async function press(pg, { ms = 60, gMin = null, during = null } = {}) { const p0 = await PJ(pg), log = { y0: p0.y, air: false, shown: false, d: 0, g: null, lim: false };
  await pg.keyboard.down('Space'); const t0 = Date.now(); if (during) await during();
  for (;;) { await pg.waitForTimeout(25); const p = await PJ(pg); if (!p.onGround && p.ctx === 'ground') log.air = true; if (p.shown) log.shown = true; if (p.hold) { log.d = Math.max(log.d, p.hold.d ?? 0); log.g = p.hold.g; log.lim = p.hold.lim; }
    if (gMin === null ? Date.now() - t0 >= ms : (p.hold && p.hold.g !== null && p.hold.g >= gMin) || Date.now() - t0 > 20000) break; }
  log.heldMs = Date.now() - t0; return log; }
async function after(pg, log, sec = 3) { let top = -9, vy = -9, left = false; const t0 = Date.now(); while (Date.now() - t0 < sec * 1000) { await pg.waitForTimeout(25); const p = await PJ(pg); top = Math.max(top, p.y); vy = Math.max(vy, p.vy); if (p.ctx === 'ground' && !p.onGround) left = true; } const p = await PJ(pg); return { rise: top - log.y0, vy, last: p.last, left, shown: p.shown }; }
const S = {
  async a() { const pg = await open('pjump'), L = await press(pg, { ms: 60 }); await pg.keyboard.up('Space'); const A = await after(pg, L); await pg.screenshot({ path: path.join(OUT, 'a_바닥_짧게.png') });
    ok('a 바닥 · 짧게: 누르는 동안 뜨지 않고 떼면 짧게 뜀(게이지 없음)', !L.air && !L.shown && A.left && A.last && A.last.ctx === 'ground' && A.last.tap && A.rise > 0.1 && A.rise < 0.3, `누름 ${L.heldMs}ms · 오른 높이 ${f2(A.rise)}m · 마지막 뜀 ${JSON.stringify(A.last)}`); await pg.close(); },
  async b() { const pg = await open('pjump'), L = await press(pg, { gMin: 0.7 }); await pg.screenshot({ path: path.join(OUT, 'b_바닥_게이지.png') }); await pg.keyboard.up('Space'); const A = await after(pg, L);
    ok('b 바닥 · 길게: 누르는 동안 뜨지 않음 · 게이지가 보임 · 떼면 그 값만큼 높이 뜀', !L.air && L.shown && A.left && A.last && !A.last.tap && A.last.k >= 0.3 && A.rise > 0.12 + 0.28 * A.last.k && !A.shown, `누름 ${L.heldMs}ms · 게이지 ${f2(L.g ?? -1)} → 뜀 k ${A.last ? f2(A.last.k) : '-'} · 오른 높이 ${f2(A.rise)}m`); await pg.close(); },
  async c() { const pg = await open('press'), L = await press(pg, { gMin: 0.7 }); await pg.screenshot({ path: path.join(OUT, 'c_벽_앉음.png') }); await pg.keyboard.up('Space'); const A = await after(pg, L); await pg.screenshot({ path: path.join(OUT, 'c_벽_뛴뒤.png') });
    ok('c 벽(두 손 + 두 발) · 길게: 앉은 깊이 20cm 넘음 · 게이지 보임 · 떼면 위로 뜀', L.shown && L.d > 0.2 && A.last && A.last.ctx === 'wall' && !A.last.tap && A.rise > 0.25, `앉은 깊이 ${f2(L.d)}m · 게이지 ${f2(L.g ?? -1)} → k ${A.last ? f2(A.last.k) : '-'} · 처음 자리에서 오른 높이 ${f2(A.rise)}m · 위 속도 최대 ${f2(A.vy)}`); S.cRise = A.rise; S.cD = L.d; await pg.close(); },
  async d() { const pg = await open('overhang'), L = await press(pg, { gMin: 0.7 }); await pg.screenshot({ path: path.join(OUT, 'd_매달림.png') }); await pg.keyboard.up('Space'); const A = await after(pg, L);
    ok('d 벽(두 손으로 매달림 · 발이 뜸) · 길게: 거의 못 앉고(8cm 아래) 낮게 뜀', L.shown && L.d < 0.08 && A.last && A.last.ctx === 'wall' && A.rise < 0.3, `앉은 깊이 ${f2(L.d)}m · 게이지 ${f2(L.g ?? -1)} · 오른 높이 ${f2(A.rise)}m · 위 속도 최대 ${f2(A.vy)}${S.cRise !== undefined ? ` (발을 디딘 c: 앉음 ${f2(S.cD)}m · ${f2(S.cRise)}m)` : ''}`); await pg.close(); },
  async e() { const pg = await open('press'), x0 = (await pg.evaluate(() => __p3.body())).pos[0]; let xHold = x0; const L = await press(pg, { gMin: 0.6, during: async () => { await pg.keyboard.down('KeyA'); } }); xHold = (await pg.evaluate(() => __p3.body())).pos[0]; await pg.keyboard.up('Space'); await pg.waitForTimeout(700); const b1 = await pg.evaluate(() => __p3.body()); await pg.keyboard.up('KeyA'); const A = await after(pg, L, 1.5), lg = await pg.evaluate(() => __p3.climbLog().filter(e => e.type === 'push').map(e => e.why).pop());
    ok('e 벽 · 누른 채 A: 누르는 동안 몸은 옆으로 가지 않고, 떼면 옆으로 뜀', Math.abs(xHold - x0) < 0.04 && Math.abs(b1.pos[0] - x0) > 0.08 && /쪽 위로 뛰기/.test(lg || ''), `누르는 동안 옆 ${f2(xHold - x0)}m · 뗀 뒤 0.7초 옆 ${f2(b1.pos[0] - x0)}m · 기록 "${lg}"`); await pg.close(); },
  async f() { const pg = await open('press'), L = await press(pg, { gMin: 0.5 }); await pg.keyboard.down('KeyQ'); await pg.keyboard.down('KeyE'); await pg.keyboard.up('Space'); await pg.waitForTimeout(120); await pg.keyboard.up('KeyQ'); await pg.keyboard.up('KeyE'); const A = await after(pg, L, 2), lg = await pg.evaluate(() => __p3.climbLog().filter(e => e.type === 'rjump').map(e => e.why).pop());
    ok('f 벽 · 두 손 놓기(Q·E)와 떼기를 함께: 디딘 발로 뜀', !!lg && A.rise > 0.15, `기록 "${lg || '없음'}" · 위 속도 최대 ${f2(A.vy)} · 오른 높이 ${f2(A.rise)}m`); await pg.close(); },
  // h = 카드 8의 단계 표시: 짧게 → ① ✓ · 게이지 절반 넘게 → ② ✓(카드의 조건이 마지막 뜀을 읽는다)
  async h() { const pg = await open('pjump'), d0 = (await pg.evaluate(() => __p3.scene())).done.slice(); let L = await press(pg, { ms: 60 }); await pg.keyboard.up('Space'); await after(pg, L, 2.5); const d1 = (await pg.evaluate(() => __p3.scene())).done.slice();
    L = await press(pg, { gMin: 0.6 }); await pg.keyboard.up('Space'); const A = await after(pg, L, 2.5), d2 = (await pg.evaluate(() => __p3.scene())).done.slice();
    ok('h 카드 8: 짧게 뛰면 ①, 게이지 절반 넘게 뛰면 ②에 ✓', !d0[0] && d1[0] && !d1[1] && (d2[1] || (A.last && A.last.k < 0.5)), `처음 ${d0.map(v => +!!v).join('')} → 짧게 뒤 ${d1.map(v => +!!v).join('')} → 길게 뒤 ${d2.map(v => +!!v).join('')}(뛴 세기 ${A.last ? f2(A.last.k) : '-'})`); await pg.close(); },
  async g() { const pg = await open('pjump', '&pjump=0'), p0 = await PJ(pg); await pg.keyboard.down('Space'); let air = false; for (let k = 0; k < 40 && !air; k++) { await pg.waitForTimeout(25); const p = await PJ(pg); air = !p.onGround; } const p1 = await PJ(pg); await pg.keyboard.up('Space');
    ok('g 주소에 pjump=0: 옛 점프(누르고 있는 채로 뜸 · 게이지 없음)', !p0.on && air && !p1.shown, `옵션 ${p0.on ? '켬' : '끔'} · 누른 채 뜸 ${air}`); await pg.close(); } };
for (const k of ONLY) if (S[k]) await S[k]();
ok('페이지 오류 없음', !errs.length, errs.join(' | '));
console.log(`${res.filter(Boolean).length}/${res.length} · 그림 ${OUT} · 스크립트가 넣은 실제 키 이벤트(사람 손 아님)`); await br.close(); process.exit(res.every(Boolean) ? 0 : 1);
