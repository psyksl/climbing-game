// 입력 소유권의 실제 화면 시험(p3d-0.17.35 — GPT 0.17.34 검토). **스크립트가 넣는 실제 키·마우스 이벤트(사람 손 아님).**
//   능선 컵 빌드(tools/play_build.mjs로 만든 한 파일)를 열고, 키·단추를 누른 채 코스 메뉴·일시정지·창 포커스 잃음으로 넘어가 그 안에서(또는 밖에서) 뗀다.
//   합격(GPT): 닫힌 뒤 이동 입력 0(살아 있는 눌린 키 0 · 몸이 1.5초 동안 5cm 넘게 움직이지 않음) · 뜸 0(뛴 사건 0 · 위 속도 0.5 아래) · 끌기 0(뻗던 손 0 · 시점 돌림 0) ·
//   닫힌 뒤 새로 누른 W는 다시 걷는다(입력이 돌아옴). 옛 동작(?sw=OLDINPUTOWN)에서 같은 장면이 실패하는지도 본다(시험이 결함을 잡는지).
// 사용: BUILD=능선컵빌드.html [ONLY=a,b,…] [OLD=1] node test/input_own_browser.mjs
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env, build = path.resolve(E.BUILD);
const OLD = E.OLD === '1', br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], res = [], f2 = v => (+v).toFixed(2);
const ok = (name, cond, note = '') => { res.push(!!cond); console.log(`${cond ? '통과' : '실패'} · ${name}${note ? ' · ' + note : ''}`); };
async function open() { const pg = await br.newPage({ viewport: { width: 1280, height: 760 } }); pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await pg.goto('file://' + build + '?noshadow' + (OLD ? '&sw=OLDINPUTOWN' : '')); await pg.waitForFunction(() => globalThis.__p3 && __p3.ui, null, { timeout: 120000 }); await pg.waitForTimeout(1500);
  await pg.mouse.move(640, 300); await pg.mouse.click(640, 300, { button: 'middle' }); await pg.waitForTimeout(300); return pg; } // 게임 화면에 포커스(가운데 단추 — 손·시점에 안 쓰는 단추)
const U = pg => pg.evaluate(() => __p3.ui()), B = pg => pg.evaluate(() => __p3.body()), C = pg => pg.evaluate(() => __p3.cam());
const box = async (pg, sel) => { const b = await pg.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const alive = u => u.keys.down.filter(k => !k[2]).map(k => k[0]);
// 닫힌 뒤 1.5초를 지켜본다: 움직인 거리 · 뛴 사건 · 가장 큰 위 속도 · 살아 있는 눌린 키 · 뻗던 손
async function watch(pg, ms = 1500) { const b0 = await B(pg), c0 = await C(pg), n0 = b0.events.filter(e => e.type === 'takeoff' || e.type === 'push').length; let vy = 0, n = n0; const t0 = Date.now();
  while (Date.now() - t0 < ms) { await pg.waitForTimeout(50); const b = await B(pg); vy = Math.max(vy, b.vel[1]); n = Math.max(n, b.events.filter(e => e.type === 'takeoff' || e.type === 'push').length); }
  const b1 = await B(pg), c1 = await C(pg), u = await U(pg); return { move: Math.hypot(b1.pos[0] - b0.pos[0], b1.pos[2] - b0.pos[2]), jumps: n - n0, vy, alive: alive(u), held: u.held.some(Boolean) || u.pick.some(Boolean), hands: u.hands, camTurn: Math.abs(c1.yaw - c0.yaw), u }; }
// 새로 누른 W가 다시 걷는가(입력이 돌아옴)
async function freshW(pg, key = 'KeyW') { const b0 = await B(pg); await pg.keyboard.down(key); const t0 = Date.now(); for (;;) { await pg.waitForTimeout(50); const b = await B(pg); if (b.t - b0.t >= (key === 'KeyW' ? 0.8 : 1.2) || Date.now() - t0 > 8000) break; } await pg.keyboard.up(key); await pg.waitForTimeout(300); const b1 = await B(pg); return Math.hypot(b1.pos[0] - b0.pos[0], b1.pos[2] - b0.pos[2]); } // 게임 시간으로 0.8초(뒤로는 1.2초) 누름 — 이 기계의 화면은 느려 실제 시간으로는 게임 시간이 들쭉날쭉하다
const pass = (w, extra = true) => w.alive.length === 0 && w.move < 0.05 && w.jumps === 0 && w.vy < 0.5 && !w.held && w.camTurn < 0.01 && extra;
const say = w => `움직임 ${f2(w.move)}m · 뜀 ${w.jumps} · 위 속도 ${f2(w.vy)} · 살아 있는 키 [${w.alive.join(',')}] · 뻗던 손 ${w.held} · 시점 ${f2(w.camTurn)}rad`;
// 키를 누른 채 코스 단추로 가서 눌러 메뉴를 연다 → keys를 메뉴 안에서 뗀다 → how로 닫는다
async function viaMenu(pg, keys, how = 'esc') { for (const k of keys) await pg.keyboard.down(k); await pg.waitForTimeout(500); const [px, py] = await box(pg, '.ridge-cup-menu .picker');
  await pg.mouse.move(px, py, { steps: 4 }); await pg.mouse.down(); await pg.mouse.up(); await pg.waitForTimeout(200); const u1 = await U(pg); for (const k of keys.slice().reverse()) await pg.keyboard.up(k); await pg.waitForTimeout(300);
  if (how === 'esc') await pg.keyboard.press('Escape'); else if (how === 'course') { const bs = await pg.locator('.ridge-cup-menu .routes button').all(); const b = await bs[1].boundingBox(); await pg.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
  else if (how === 'picker') { await pg.mouse.click(px, py); } await pg.waitForTimeout(200); await pg.mouse.move(640, 300, { steps: 3 }); return u1; }
const S = {
  async a() { const pg = await open(), u1 = await viaMenu(pg, ['KeyW']), w = await watch(pg), f = await freshW(pg);
    ok('a W를 누른 채 메뉴를 열고 메뉴 안에서 뗌 → Esc로 닫음: 계속 걷지 않음 · 새 W는 걸음', pass(w) && u1.menu && f > 0.3, `${say(w)} · 열 때 UI ${u1.ui} · 새 W ${f2(f)}m`); await pg.close(); },
  async b() { const pg = await open(), u1 = await viaMenu(pg, ['KeyA', 'KeyD']), w = await watch(pg), f = await freshW(pg);
    ok('b A+D를 누른 채 메뉴 → 안에서 뗌 → Esc', pass(w) && f > 0.3, `${say(w)} · 새 W ${f2(f)}m`); await pg.close(); },
  async c() { const pg = await open(), u1 = await viaMenu(pg, ['ShiftLeft', 'KeyW'], 'picker'), w = await watch(pg), f = await freshW(pg);
    ok('c Shift+W(달리기)를 누른 채 메뉴 → 안에서 뗌 → 코스 단추로 닫음', pass(w) && f > 0.3, `${say(w)} · 새 W ${f2(f)}m`); await pg.close(); },
  async d() { const pg = await open(); await pg.keyboard.down('Space'); await pg.waitForTimeout(700); const g = await pg.evaluate(() => __p3.pj()); const u1 = await viaMenu(pg, [], 'none'); await pg.keyboard.up('Space'); await pg.waitForTimeout(300); const wIn = await watch(pg, 800);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); const w = await watch(pg), f = await freshW(pg);
    ok('d Space를 길게 눌러 앉은 채 메뉴 → 메뉴 안에서 뗌: 뜨지 않음(메뉴 안·닫은 뒤)', pass(w) && wIn.jumps === 0 && wIn.vy < 0.5 && g.hold && f > 0.3, `누를 때 앉기 ${g.hold ? `t ${g.hold.t}` : '없음'} · 메뉴 안 뜀 ${wIn.jumps} · 위 속도 ${f2(wIn.vy)} · ${say(w)} · 새 W ${f2(f)}m`); await pg.close(); },
  async e() { const pg = await open(), c0 = await C(pg); await pg.mouse.move(700, 250); await pg.mouse.down({ button: 'left' }); await pg.waitForTimeout(400); const u0 = await U(pg); const [px, py] = await box(pg, '.ridge-cup-menu .picker');
    await pg.mouse.move(px, py, { steps: 6 }); await pg.mouse.up({ button: 'left' }); await pg.waitForTimeout(200); await pg.mouse.click(px, py); await pg.waitForTimeout(300); const u1 = await U(pg); await pg.keyboard.press('Escape'); await pg.mouse.move(640, 300, { steps: 3 }); const w = await watch(pg);
    ok('e 좌클릭(손 뻗기)을 누른 채 메뉴 단추 위에서 뗌 → 메뉴 열고 닫음: 손이 남아 뻗지 않음', pass(w) && u1.menu, `누르는 동안 뻗음 ${u0.held} · ${say(w)} · 손 ${w.hands.join(',')}`); await pg.close(); },
  async f() { const pg = await open(); await pg.mouse.move(700, 300); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(760, 300, { steps: 5 }); await pg.waitForTimeout(200); const [px, py] = await box(pg, '.ridge-cup-menu .picker');
    await pg.mouse.move(px, py, { steps: 6 }); await pg.mouse.up({ button: 'right' }); await pg.waitForTimeout(200); await pg.mouse.click(px, py); await pg.waitForTimeout(200); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
    const c0 = await C(pg); await pg.mouse.move(640, 300, { steps: 8 }); await pg.mouse.move(500, 300, { steps: 8 }); const c1 = await C(pg), w = await watch(pg);
    ok('f 우클릭으로 시점을 끄는 채 메뉴 단추 위에서 뗌 → 닫은 뒤 마우스를 움직여도 시점이 돌지 않음', pass(w) && Math.abs(c1.yaw - c0.yaw) < 0.01, `닫은 뒤 마우스로 돈 시점 ${f2(Math.abs(c1.yaw - c0.yaw))}rad · ${say(w)}`); await pg.close(); },
  async g() { const pg = await open(); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(500); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); const u1 = await U(pg), b0 = await B(pg); await pg.waitForTimeout(600); const b1 = await B(pg); await pg.keyboard.up('KeyW');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); const w = await watch(pg), f = await freshW(pg);
    ok('g W를 누른 채 Esc(일시정지) → 멈춘 동안 뗌 → Esc로 계속: 멈춘 동안 안 움직이고 계속한 뒤 걷지 않음', pass(w) && u1.pause && u1.paused && Math.hypot(b1.pos[0] - b0.pos[0], b1.pos[2] - b0.pos[2]) < 0.01 && f > 0.3, `멈춘 동안 ${f2(Math.hypot(b1.pos[0] - b0.pos[0], b1.pos[2] - b0.pos[2]))}m · ${say(w)} · 새 W ${f2(f)}m`); await pg.close(); },
  async h() { const pg = await open(); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(500); await pg.evaluate(() => dispatchEvent(new Event('blur'))); await pg.waitForTimeout(200);
    for (let k = 0; k < 6; k++) { await pg.keyboard.down('KeyW'); await pg.waitForTimeout(60); } // 누른 채 돌아온 키의 자동 반복(e.repeat)
    const w = await watch(pg, 1000); await pg.keyboard.up('KeyW'); const f = await freshW(pg);
    ok('h W를 누른 채 창이 포커스를 잃고 자동 반복이 이어짐: 다시 걷지 않음 · 떼고 새로 누르면 걸음', w.move < 0.05 && w.alive.length === 0 && f > 0.3, `${say(w)} · 새 W ${f2(f)}m`); await pg.close(); },
  async i() { const pg = await open(), [px, py] = await box(pg, '.ridge-cup-menu .picker'); await pg.mouse.click(px, py); await pg.waitForTimeout(200); const u1 = await U(pg);
    await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400); const u2 = await U(pg); await pg.mouse.move(640, 300, { steps: 3 }); const w = await watch(pg, 800), f = await freshW(pg, 'KeyS'); // 코스 시작 자리는 벽을 보고 서 있어 W는 벽에 막힌다 — 뒤로(S)
    const label = await pg.locator('.ridge-cup-menu .picker').textContent();
    ok('i 키보드로 코스 고르기(열면 지금 코스에 포커스 · ↓↓ Enter): 코스가 바뀌고 메뉴가 닫히고 새 S는 걸음', u1.menu && /BUTTON/.test(u1.focus || '') && !u2.menu && !!u2.course && w.move < 0.05 && f > 0.3, `연 뒤 포커스 ${u1.focus} · 고른 코스 ${u2.course} · 단추 "${label}" · 새 S ${f2(f)}m`); await pg.close(); },
  async j() { const pg = await open(); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); const u1 = await U(pg); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300); const u2 = await U(pg);
    await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400); const u3 = await U(pg); await pg.mouse.move(640, 300, { steps: 3 }); const w = await watch(pg, 800);
    ok('j Esc 일시정지 → ↓ Enter = 코스 선택(메뉴가 열림) → ↓ Enter로 코스 고름 · 게임이 이어짐', u1.pause && u1.paused && !u2.pause && u2.menu && !u2.paused && !u3.menu && !!u3.course && !u3.ui, `일시정지 ${u1.pause} → 메뉴 ${u2.menu} → 코스 ${u3.course} · UI ${u3.ui} · 움직임 ${f2(w.move)}m`); await pg.close(); },
  async k() { const pg = await open(), [px, py] = await box(pg, '.ridge-cup-menu .picker'); await pg.mouse.click(px, py); await pg.waitForTimeout(200); await pg.mouse.click(700, 300); await pg.waitForTimeout(400); const u = await U(pg), w = await watch(pg, 800);
    ok('k 메뉴가 열린 채 게임 화면을 누름: 메뉴만 닫히고 그 누름은 손 뻗기가 되지 않음', !u.menu && !w.held && w.hands.every(h => h !== 'reach'), `메뉴 ${u.menu} · ${say(w)} · 손 ${w.hands.join(',')}`); await pg.close(); },
};
for (const k of (E.ONLY || Object.keys(S).join(',')).split(',')) if (S[k]) await S[k]();
console.log(`\n${OLD ? '[옛 동작 OLDINPUTOWN] ' : ''}통과 ${res.filter(Boolean).length} / ${res.length}${errs.length ? ' · 화면 오류 ' + errs.length + ': ' + errs.slice(0, 3).join(' | ') : ''}`);
await br.close();
