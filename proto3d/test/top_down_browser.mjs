// 꼭대기에서 내려가 매달리기(p3d-0.17.29, 옵션 topDown)의 실제 키 이벤트 시험(**스크립트 — 사람 손 아님**): 볼더링 벽 윗면에 세워 두고 실제 키 C(웅크리기)와 W를 누른다.
//   내려가기가 시작되면 W를 떼고 C는 누른 채 → 두 손으로 모서리에 매달리는지 · 그 뒤 2초 두 손이 남는지. REL=초면 시작 그만큼 뒤에 C를 떼어 선 자세로 돌아가는지.
//   자리 잡기만 시험 도우미(__p3.reset)로 하고 키는 실제 이벤트다. 실제 시간으로 넣으니 실행마다 갈릴 수 있다 — 여러 번 돌린다.
// 사용: BUILD=빌드.html(산 동작이 든 개인 빌드 — 저장소 밖) [Q=topclip=1&utatop=1&down=1&hand=2] [X=-6.2] [D=0.3] [REL=초] [N=번] node test/top_down_browser.mjs
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), { chromium } = require('playwright');
const { makeGym } = await import(pathToFileURL(path.join(HERE, '../src/world.js')).href);
const E = process.env, build = path.resolve(E.BUILD || ''), X0 = +(E.X || -6.2), D = +(E.D || 0.3), REL = E.REL ? +E.REL : null, N = +(E.N || 1);
const world = makeGym(), T = world.boxes.find(b => b.name === '볼더링 벽');
let fails = 0; const say = s => console.log(s), check = (name, ok, d = '') => { say(`${ok ? 'PASS' : 'FAIL'}  ${name} ${d}`); if (!ok) fails++; };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (let run = 0; run < N; run++) {
  const pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('file://' + build + (/\?/.test(build) ? '' : '?' + (E.Q || 'topclip=1&utatop=1&down=1&hand=2'))); await pg.waitForTimeout(2500);
  const P = (f, a) => pg.evaluate(f, a);
  if (run === 0) { say(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)} · 동작 ${await P(() => __p3.mode())} · 실제 키 이벤트(스크립트 — 사람 손 아님) · x ${X0} · 앞면에서 ${D}m${REL !== null ? ` · 시작 ${REL}초 뒤 C를 뗌` : ''}`);
    const e = await P(() => __p3.effect()); say(`설정 ${JSON.stringify({ 받은_동작: e.topc, 산_동작: e.utat, 내려가기: e.down })}`); check('내려가기 옵션이 켜져 있다', e.down === true); }
  // 시점: 화면 위(W) = 벽 앞면 쪽(+z) — cam.yaw = π
  await P(([p]) => __p3.reset({ pos: p, yaw: 0 }), [[X0, T.max.y, T.max.z - D]]); await P(() => __p3.setCam({ yaw: Math.PI, pitch: 0.35, dist: 4.2 })); await pg.waitForTimeout(800);
  const n0 = (await P(() => __p3.climbLog())).length, t0 = await P(() => __p3.tick());
  await pg.keyboard.down('KeyC'); await pg.waitForTimeout(150); await pg.keyboard.down('KeyW');
  let tS = null, tE = null, tC = null, why = '', wUp = false, cUp = false, tick = 0;
  for (let k = 0; k < 400; k++) { await pg.waitForTimeout(40); tick = await P(() => __p3.tick());
    const L = (await P(() => __p3.climbLog())).slice(n0);
    for (const e of L) { const w = e.why || ''; if (tS === null && /내려가기 시작/.test(w)) tS = tick; if (/내려가 매달림\(받은/.test(w)) tE = tE ?? tick; if (/내려가기를 그만둠/.test(w)) tC = tC ?? tick; if (!why && /내려가 매달리지 못함/.test(w)) why = w; }
    if (tS !== null && !wUp) { await pg.keyboard.up('KeyW'); wUp = true; }
    if (REL !== null && tS !== null && !cUp && tick - tS >= REL * 120) { await pg.keyboard.up('KeyC'); cUp = true; }
    if (tE !== null || tC !== null || why) break; if (tS === null && tick - t0 > 600) break; }
  if (!wUp) await pg.keyboard.up('KeyW'); if (!cUp) await pg.keyboard.up('KeyC');
  if (tE !== null) { const te = await P(() => __p3.tick()); for (let k = 0; k < 200 && (await P(() => __p3.tick())) - te < 240; k++) await pg.waitForTimeout(50); }
  const s = await P(() => { const L = __p3.climb(), B = __p3.body(); return { h: L.hands.map(h => (h.st === 'hold' ? h.box || 'hold' : h.st)), on: L.on, y: B.pos[1], ground: B.onGround }; });
  const res = tS === null ? `시작 안 함${why ? ' — ' + why : ''}` : tC !== null ? (s.ground && Math.abs(s.y - T.max.y) < 0.05 ? '그만두고 윗면에 섬' : `그만둠(?) 골반 y ${s.y.toFixed(2)}`) : tE === null ? '끝나지 않음' : s.on && s.h.every(h => h !== 'free' && h !== 'reach') ? '두 손 매달림' : `매달림 뒤 ${s.h.join('/')}`;
  say(`[${run + 1}] ${res} · 동작 ${tE !== null ? ((tE - tS) / 120).toFixed(2) + '초' : '-'} · 손 ${s.h.join(' / ')} · 벽 ${s.on ? '위' : '아님'} · 오류 ${errs.length}`);
  if (REL !== null && REL < 0.47) check(`[${run + 1}] C를 일찍 떼면 선 자세로`, res === '그만두고 윗면에 섬', res); else check(`[${run + 1}] 두 손으로 매달림 · 2초 유지`, res === '두 손 매달림', res);
  if (errs.length) say('  ' + errs.slice(0, 3).join('\n  '));
  await pg.close(); }
await b.close(); say(`\n실패 ${fails}`); process.exit(fails ? 1 : 0);
