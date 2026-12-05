// p3d-0.18.0 동작 중심 등반(clipClimb)을 골목 빌드에서 실제 키 이벤트로(스크립트 — 사람 손 아님): 창턱 앞에 세우고 W로 걸어 붙기 → 방향 키를 짧게 눌러 한 번씩 → 마지막 W는 누른 채(꼭대기 올라서기).
//   자리·시점만 시험 도우미(__p3.reset·setCam)로 정하고 키는 실제 이벤트다. 실제 시간이라 실행마다 갈릴 수 있다 — 여러 번 돌린다.
//   SHOTS=폴더면 EVERY초(실제 시간)마다 화면을 저장한다(영상 — 카메라는 게임 카메라 그대로).
// 사용: BUILD=assets_local/uta/climb3d_uta_p3d-0.18.0_골목.html [STEPS='D,D,WD,W,W,D,W*'] [N=번] [SHOTS=폴더 EVERY=0.2] node test/cc_alley_browser.mjs
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), E = process.env;
const build = path.resolve(E.BUILD || ''), N = +(E.N || 1), STEPS = (E.STEPS || 'D,D,WD,W,W,D,W*').split(','), EVERY = +(E.EVERY || 0.2);
const KEYS = { W: ['KeyW'], S: ['KeyS'], A: ['KeyA'], D: ['KeyD'], WA: ['KeyW', 'KeyA'], WD: ['KeyW', 'KeyD'], SA: ['KeyS', 'KeyA'], SD: ['KeyS', 'KeyD'] };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let ok = 0;
for (let run = 0; run < N; run++) {
  const pg = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('file://' + build); await pg.waitForTimeout(3000); const P = (f, a) => pg.evaluate(f, a);
  if (run === 0) { const e = await P(() => __p3.effect()); console.log(`빌드 ${path.basename(build)} · ${await P(() => __p3.VERSION)} · 동작 중심 ${e.cc ?? '?'} · 실제 키 이벤트(스크립트 — 사람 손 아님) · 단계 ${STEPS.join(' ')}`); }
  // 창턱 앞(골목 x −1.85 · 벽 앞면에서 0.7m) · 벽을 봄 · 시점은 등 뒤(W = 벽 쪽)
  await P(() => { __p3.reset({ pos: [-1.85, 0, 0.75], yaw: Math.PI }); __p3.setCam({ yaw: 0, pitch: 0.25, dist: 3.6 }); }); await pg.waitForTimeout(600);
  let shotN = 0, lastShot = 0; const dir = E.SHOTS ? path.join(E.SHOTS, `r${run + 1}`) : null; if (dir) fs.mkdirSync(dir, { recursive: true });
  const shot = async () => { if (!dir) return; const now = Date.now(); if (now - lastShot < EVERY * 1000) return; lastShot = now; await pg.screenshot({ path: path.join(dir, `f_${String(shotN++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 }); };
  const wait = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { await shot(); await pg.waitForTimeout(40); } };
  const st = () => P(() => ({ act: __p3.act(), cc: __p3.cc(), on: __p3.climb().on, pos: __p3.body().pos, g: __p3.body().onGround, tick: __p3.tick() }));
  const n0 = (await P(() => __p3.climbLog())).length;
  // 1) W로 걸어 붙기
  await pg.keyboard.down('KeyW'); for (let i = 0; i < 80 && !(await st()).on; i++) await wait(40); await pg.keyboard.up('KeyW');
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(); if (fn(s)) return s; await wait(40); } return st(); };
  await until(s => s.cc && s.cc.mode === 'idle', 4000); await wait(500);
  const rows = []; for (const k of STEPS) { const hold = k.endsWith('*'), ks = KEYS[k.replace('*', '')];
    for (const c of ks) await pg.keyboard.down(c);
    if (hold) await until(s => s.act !== 'cc' && s.g, 6000); else await wait(150);
    for (const c of ks) await pg.keyboard.up(c);
    const s = await until(s => !s.act || s.act !== 'cc' ? s.g || !s.act : s.cc.mode === 'idle', 5000); await wait(300);
    rows.push(`${k.padEnd(3)} ${s.act === 'cc' ? s.cc.mode : s.act || (s.g ? 'ground' : 'wall')} 손 ${s.cc ? s.cc.hw.map(p => p.map(v => v.toFixed(2)).join(',')).join(' | ') : '-'} · 몸 ${s.pos.map(v => v.toFixed(2)).join(',')}`); }
  await wait(1500);
  const L = (await P(() => __p3.climbLog())).slice(n0).filter(e => ['cc', 'mantle', 'exit'].includes(e.type)).map(e => `${(e.k / 120).toFixed(2)} [${e.type}] ${e.why}`);
  const s = await st(), top = s.g && s.pos[1] > 3.4;
  console.log(`[${run + 1}] ${top ? '테라스에 섬' : '테라스 아님'} · 몸 ${s.pos.map(v => v.toFixed(2)).join(',')} · 오류 ${errs.length}${dir ? ` · 그림 ${shotN}장` : ''}`); rows.forEach(r => console.log('   ' + r)); L.forEach(l => console.log('     ' + l));
  if (errs.length) console.log('   ' + errs.slice(0, 3).join('\n   ')); if (top && !errs.length) ok++; await pg.close(); }
console.log(`테라스에 섬 ${ok}/${N}`); await b.close();
