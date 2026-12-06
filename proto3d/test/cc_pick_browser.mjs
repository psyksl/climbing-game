// p3d-0.18.1 동작 중심 등반의 손발 고르기(옵션 ccPick)를 골목 빌드에서 실제 키·마우스 이벤트로(스크립트 — 사람 손 아님).
//   창턱 앞에 세우고 W로 걸어 붙기 → 정해 둔 순서: D(몸 오른쪽) · 우클릭(오른손) · Shift+좌·우클릭(왼·오른발) · 좌클릭(왼손) · W(몸 위로) …
//   키는 게임 시간으로 그만큼 누른다(이 기계의 화면은 느려 실제 시간과 게임 시간이 다르다).
//   클릭은 화면에서 그 자리(세계 좌표 → __p3.screenOf)를 겨눈 뒤 누른다. 자리·시점만 시험 도우미(__p3.reset·setCam)로 정한다. 실제 시간이라 실행마다 갈릴 수 있다.
//   단계마다: 결과(옮김 끝 / 못 옮김 까닭) · 몸 키는 손발이 그대로인지(손발 자리의 가장 큰 변화)와 몸(골반)이 움직인 양.
// 사용: BUILD=assets_local/uta/climb3d_uta_p3d-0.18.1_골목.html [N=번] [SHOTS=폴더 EVERY=0.2] node test/cc_pick_browser.mjs
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const build = path.resolve(E.BUILD || ''), N = +(E.N || 1), EVERY = +(E.EVERY || 0.2);
// 순서(시작 x −1.85 · 명령 수준 봇 test/cc_pick.mjs가 간 자리): [종류, 손발(0 왼 · 1 오른), 자리 또는 키, 누르는 초]
const STEPS = [['key', 'D', +(E.DT || 0.8)], ['hand', 1, [-0.83, 1.43, 0.34]], ['foot', 0, [-1.73, 0.23, 0.11]], ['foot', 1, [-1.46, 0.23, 0.11]], ['hand', 0, [-1.18, 1.43, 0.34]],
  ['foot', 1, [-1.38, 0.41, 0.08]], ['foot', 0, [-1.64, 0.41, 0.08]], ['key', 'W', 0.5], ['key', 'A', 0.4],
  // p3d-0.18.5: 몸 쓰기 키(X·C·1·2 — 누르는 동안 · 손발은 그대로) · Q = 왼손 놓기 → 좌클릭으로 다시 잡기 · E = 오른손 놓기 → 우클릭으로 다시 잡기 (S는 바닥으로 내려서므로 그 앞에)
  ['key', 'X', 0.8], ['key', 'C', 0.8], ['key', '1', 0.8], ['key', '2', 0.8], ['rel', 0], ['regrab', 0], ['rel', 1], ['regrab', 1], ['relboth', 0], ['enter', 0], ['key', 'S', 0.4],
];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let okAll = 0;
for (let run = 0; run < N; run++) {
  const pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('file://' + build); await pg.waitForTimeout(3000); const P = (f, a) => pg.evaluate(f, a);
  if (run === 0) { const e = await P(() => __p3.effect()); console.log(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)} · 동작 중심 ${e.cc ?? '?'} · 손발 고르기 ${e.ccpick ?? '?'} · 실제 키·마우스 이벤트(스크립트 — 사람 손 아님)`); }
  await P(() => { __p3.reset({ pos: [-1.85, 0, 0.75], yaw: Math.PI }); __p3.setCam({ yaw: 0, pitch: 0.25, dist: 3.6 }); }); await pg.waitForTimeout(600);
  let shotN = 0, lastShot = 0; const dir = E.SHOTS ? path.join(E.SHOTS, `r${run + 1}`) : null; if (dir) fs.mkdirSync(dir, { recursive: true });
  const shot = async () => { if (!dir) return; const now = Date.now(); if (now - lastShot < EVERY * 1000) return; lastShot = now; await pg.screenshot({ path: path.join(dir, `f_${String(shotN++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 }); };
  const wait = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { await shot(); await pg.waitForTimeout(40); } };
  const st = () => P(() => ({ act: __p3.act(), cc: __p3.cc(), on: __p3.climb().on, pos: __p3.body().pos, g: __p3.body().onGround }));
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(); if (fn(s)) return s; await wait(40); } return st(); };
  const idle = () => until(s => s.cc && s.cc.mode === 'idle', 5000);
  const aimAt = async p => { let s = null; for (let k = 0; k < 8; k++) { const s1 = await P(p => __p3.screenOf(p), p); await pg.waitForTimeout(120); s = await P(p => __p3.screenOf(p), p); if (Math.hypot(s1.x - s.x, s1.y - s.y) < 1.5) break; }
    await pg.mouse.move(s.x - 16, s.y + 10); await pg.mouse.move(s.x, s.y, { steps: 5 }); await pg.waitForTimeout(200); return s; };
  const limbs = s => !s.cc ? [[0, -9, 0], [0, -9, 0], [0, -9, 0], [0, -9, 0]] : [...s.cc.hw, ...s.cc.fb.map(p => p || [0, -9, 0])], f2 = v => v.toFixed(2), d3 = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
  const rows = []; let ok = 0;
  // 1) 붙기 — p3d-0.18.5: W로 0.7초 다가가도 붙지 않는가 → 창턱(G0)을 실제 좌클릭해 붙기 · ENTER=w = 옛 걸어 붙기(OLDCCWENTER)
  const G0 = (E.G0 || '-1.84,1.49,0.29').split(',').map(Number); let enterRow = '';
  if (E.ENTER === 'w') { await P(() => { globalThis.OLDCCWENTER = 1; }); await pg.keyboard.down('KeyW'); for (let t = Date.now(); Date.now() - t < 10000 && !(await st()).on; ) await wait(40); await pg.keyboard.up('KeyW'); await P(() => { globalThis.OLDCCWENTER = 0; }); enterRow = '옛 걸어 붙기'; }
  else { const k0 = await P(() => __p3.tick()); await pg.keyboard.down('KeyW'); while ((await P(() => __p3.tick())) - k0 < 84) await wait(30); await pg.keyboard.up('KeyW'); await wait(300); const on0 = (await st()).on;
    await aimAt(G0); await pg.mouse.down({ button: 'left' }); await pg.waitForTimeout(70); await pg.mouse.up({ button: 'left' }); for (let t = Date.now(); Date.now() - t < 6000 && !(await st()).on; ) await wait(40);
    const on1 = (await st()).on, L0 = (await P(() => __p3.climbLog())).filter(e => e.type === 'cc').map(e => e.why).slice(-3); enterRow = `W 0.7초 → ${on0 ? '붙어 버림(실패)' : '붙지 않음'} · 창턱 좌클릭 → ${on1 ? '붙음' : '못 붙음'} · ${L0.join(' / ')}`; if (!on0 && on1) ok++; }
  rows.push(`${'붙기'.padEnd(40)} ${enterRow}`); const NSTEP = STEPS.length + (E.ENTER === 'w' ? 0 : 1);
  // 붙는 동작이 끝나 손발이 멈출 때까지(쉬는 자세 · 0.5초 동안 손발 변화 < 1mm)
  for (let t = Date.now(), prev = null; Date.now() - t < 8000; await wait(250)) { const s = await st(); if (s.cc && s.cc.mode === 'idle') { const l = limbs(s); if (prev && Math.max(...l.map((p, i) => d3(p, prev[i]))) < 0.001) break; prev = l; } else prev = null; }
  
  const held = [null, null]; for (const [kind, a, c] of STEPS) { const s0 = await st(), n0 = (await P(() => __p3.climbLog())).length; let res = '', tag = '';
    if (kind === 'key') { tag = `${a} ${c}초`; if (E.VERB) console.log(`   ${a} 전 손발 ${limbs(s0).map(p => p.map(f2).join(',')).join(' | ')}`); const k0 = await P(() => __p3.tick()); await pg.keyboard.down(/^[0-9]$/.test(a) ? 'Digit' + a : 'Key' + a); for (let t = Date.now(); Date.now() - t < 20000 && (await P(() => __p3.tick())) - k0 < c * 120; ) await wait(30); await pg.keyboard.up(/^[0-9]$/.test(a) ? 'Digit' + a : 'Key' + a); await wait(300); tag += ` (게임 ${(((await P(() => __p3.tick())) - k0) / 120).toFixed(2)}초)`;
      const s1 = await st(); if (E.VERB) console.log(`   ${a} 뒤 손발 ${limbs(s1).map(p => p.map(f2).join(',')).join(' | ')}`); const dl = Math.max(...limbs(s0).map((p, i) => d3(p, limbs(s1)[i]))), dh = d3(s0.pos, s1.pos);
      const L = (await P(() => __p3.climbLog())).slice(n0).filter(e => e.type === 'cc').map(e => e.why);
      res = `몸 ${(dh * 100).toFixed(1)}cm 움직임 · 손발 가장 큰 변화 ${(dl * 100).toFixed(1)}cm${L.length ? ' · ' + L.join(' / ') : ''}`; if (dl < 0.01) ok++; }
    else if (kind === 'rel') { tag = `${a ? 'E(오른손 놓기)' : 'Q(왼손 놓기)'}`; held[a] = limbs(s0)[a]; await pg.keyboard.down(a ? 'KeyE' : 'KeyQ'); await pg.waitForTimeout(90); await pg.keyboard.up(a ? 'KeyE' : 'KeyQ');
      let L = []; for (let t = Date.now(); Date.now() - t < 4000; await wait(60)) { L = (await P(() => __p3.climbLog())).slice(n0).filter(e => e.type === 'cc').map(e => e.why); if (L.some(l => /놓음/.test(l))) break; }
      const s1 = await idle(); await wait(200); const free = s1.cc && !s1.cc.hw[a], other = s1.cc && s1.cc.hw[1 - a]; if (free && other) ok++; res = `${free ? '놓음' : '안 놓음'} · 다른 손 ${other ? '잡은 채' : '없음'} · ${L.join(' / ') || '기록 없음'} · ${s1.act || (s1.g ? 'ground' : 'wall')}`; }
    // p3d-0.18.6: Q·E를 함께(같은 때 누르고 같은 때 뗌) — 화면이 느리면 한 장에 둘이 같이 읽힌다. 두 손이 다 놓여 땅에 서야 뜻대로
    else if (kind === 'relboth') { tag = 'Q·E 함께(두 손 놓기)'; await pg.keyboard.down('KeyQ'); await pg.keyboard.down('KeyE'); await pg.waitForTimeout(90); await pg.keyboard.up('KeyQ'); await pg.keyboard.up('KeyE');
      const s1 = await until(s => !s.on, 4000); await wait(300); const L = (await P(() => __p3.climbLog())).slice(n0).filter(e => e.type === 'cc' || e.type === 'exit').map(e => e.why), both = L.some(l => /왼손 놓음/.test(l)) && L.some(l => /오른손 놓음/.test(l));
      if (both && !s1.on) ok++; res = `${both ? '두 손 놓음' : '한 손만'} · ${s1.on ? '벽에 남음' : '땅'} · ${L.join(' / ') || '기록 없음'}`; }
    // 땅에서 창턱(G0)을 다시 좌클릭해 붙기(Q·E 함께로 땅에 선 뒤 — S 내려서기 단계를 벽에서 재려고)
    else if (kind === 'enter') { tag = '창턱 다시 좌클릭(붙기)'; await aimAt(G0); await pg.mouse.down({ button: 'left' }); await pg.waitForTimeout(70); await pg.mouse.up({ button: 'left' });
      const s1 = await until(s => s.on && s.cc && s.cc.mode === 'idle', 8000); await wait(400); if (s1.on) ok++; const L = (await P(() => __p3.climbLog())).slice(n0).filter(e => e.type === 'cc').map(e => e.why); res = `${s1.on ? '붙음' : '못 붙음'} · ${L.join(' / ') || '기록 없음'}`; }
    else if (kind === 'regrab') { const c = held[a]; c[1] += 0.06; tag = `다시 잡기(${a ? '우' : '좌'}클릭) → ${c.map(f2).join(',')}`; await aimAt(c);
      await pg.mouse.down({ button: a ? 'right' : 'left' }); await pg.waitForTimeout(70); await pg.mouse.up({ button: a ? 'right' : 'left' });
      let L = []; for (let t = Date.now(); Date.now() - t < 6000; await wait(60)) { L = (await P(() => __p3.climbLog())).slice(n0).filter(e => e.type === 'cc').map(e => e.why); if (L.some(l => /못 옮김|옮김 끝/.test(l))) break; }
      const s1 = await idle(); await wait(200); const got = s1.cc && s1.cc.hw[a]; const done = !!got && L.some(l => /옮김 끝/.test(l)); if (done) ok++; res = `${done ? '잡음' : '못 잡음'} · ${L.join(' / ') || '기록 없음'}${got ? ' · 지금 ' + got.map(f2).join(',') : ''}`; }
    else { tag = `${kind === 'hand' ? (a ? '오른손' : '왼손') + ' 클릭' : 'Shift+' + (a ? '우' : '좌') + '클릭(' + (a ? '오른발' : '왼발') + ')'} → ${c.map(f2).join(',')}`;
      await aimAt(c); if (kind === 'foot') await pg.keyboard.down('ShiftLeft');
      await pg.mouse.down({ button: a ? 'right' : 'left' }); await pg.waitForTimeout(70); await pg.mouse.up({ button: a ? 'right' : 'left' }); await pg.waitForTimeout(60); if (kind === 'foot') await pg.keyboard.up('ShiftLeft');
      // 화면이 느리면(초당 4~6장) 명령이 몇백 ms 뒤에 읽힌다 — 이 명령의 기록 줄(옮김 · 못 옮김)이 나올 때까지 기다리고, 옮기면 끝까지
      const logs = async () => (await P(() => __p3.climbLog())).slice(n0).filter(e => e.type === 'cc').map(e => e.why);
      let L = []; for (let t = Date.now(); Date.now() - t < 6000; await wait(60)) { L = await logs(); if (L.some(l => /못 옮김|옮김 끝/.test(l))) break; }
      const s1 = await idle(); await wait(200); L = await logs(); const k = (kind === 'foot' ? 2 : 0) + a, got = limbs(s1)[k];
      const done = L.some(l => /옮김 끝/.test(l)); if (done) ok++;
      res = `${done ? '옮김' : '못 옮김'} · ${L.join(' / ') || '기록 없음'} · 지금 ${got.map(f2).join(',')} (겨눈 자리와 ${(d3(got, c) * 100).toFixed(0)}cm)`; }
    rows.push(`${tag.padEnd(40)} ${res}`); }
  const s = await st();
  console.log(`[${run + 1}] 뜻대로 ${ok}/${NSTEP} · 몸 ${s.pos.map(f2).join(',')} · ${s.act || (s.g ? 'ground' : 'wall')} · 오류 ${errs.length}${dir ? ` · 그림 ${shotN}장` : ''}`); rows.forEach(r => console.log('   ' + r));
  if (errs.length) console.log('   ' + errs.slice(0, 3).join('\n   ')); if (ok === NSTEP && !errs.length) okAll++; await pg.close(); }
console.log(`모두 뜻대로 ${okAll}/${N}`); await b.close();
